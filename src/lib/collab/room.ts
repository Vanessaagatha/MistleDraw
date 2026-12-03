import { COLORS } from "../../config/palette";
import Peer, { type DataConnection, type PeerOptions } from "peerjs";
import { StrokeStore } from "../drawing/strokeStore";
import type { DrawOp } from "../drawing/types";
import {
  MAX_PARTICIPANTS,
  parseGuestMessage,
  parseHostMessage,
  PROTOCOL_VERSION,
  type GuestMessage,
  type HostMessage,
  type Participant,
} from "./protocol";

export type RoomStatus = "idle" | "connecting" | "hosting" | "joined" | "ended" | "error";
export type RoomError = "not-found" | "full" | "version" | "network" | "unsupported" | "timeout" | "unknown";

export interface Presence {
  u: number;
  v: number;
  drawing: boolean;
  at: number;
}

export type RoomEvent =
  | { type: "status"; status: RoomStatus; error?: RoomError; reason?: "host-left" | "connection-lost" }
  | { type: "participants"; participants: Participant[] }
  | { type: "activity"; kind: "joined" | "left" | "cleared"; name: string };

/** Signaling server: PeerJS's free cloud by default; override with VITE_PEER_* env vars to self-host. */
function peerOptions(): PeerOptions {
  const env = import.meta.env;
  const opts: PeerOptions = { debug: 0 };
  if (env.VITE_PEER_HOST) {
    opts.host = env.VITE_PEER_HOST;
    if (env.VITE_PEER_PORT) opts.port = Number(env.VITE_PEER_PORT);
    if (env.VITE_PEER_PATH) opts.path = env.VITE_PEER_PATH;
    opts.secure = env.VITE_PEER_SECURE !== "false";
  }
  return opts;
}

const randomRoomId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return "mistle-" + Array.from(bytes, (b) => (b % 36).toString(36)).join("");
};

/**
 * A drawing session shared peer-to-peer (WebRTC data channels).
 * Star topology: the host keeps the canvas and relays every message to the guests.
 * Only drawing operations and cursor positions are sent — never camera video.
 */
export class CollabRoom {
  status: RoomStatus = "idle";
  role: "host" | "guest" | null = null;
  roomId: string | null = null;
  participants: Participant[] = [];
  /** Live cursors of everyone else, read by the renderer every frame. */
  readonly presences = new Map<string, Presence>();

  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guests = new Map<string, { conn: DataConnection; participant: Participant }>();
  private listeners = new Set<(e: RoomEvent) => void>();
  private readonly me: Participant;
  private readonly store: StrokeStore;

  constructor(me: { id: string; name: string; color: string }, store: StrokeStore) {
    this.me = { ...me, host: false };
    this.store = store;
  }

  on(fn: (e: RoomEvent) => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(e: RoomEvent) {
    this.listeners.forEach((fn) => fn(e));
  }

  private setStatus(status: RoomStatus, error?: RoomError, reason?: "host-left" | "connection-lost") {
    this.status = status;
    this.emit({ type: "status", status, error, reason });
  }

  private setParticipants(list: Participant[]) {
    this.participants = list;
    this.emit({ type: "participants", participants: list });
  }

  nameOf(id: string) {
    return this.participants.find((p) => p.id === id)?.name ?? "Someone";
  }

  colorOf(id: string) {
    return this.participants.find((p) => p.id === id)?.color ?? COLORS.paper;
  }

  // ------------------------------------------------------------------ host
  host(): Promise<string> {
    if (!("RTCPeerConnection" in window)) {
      this.setStatus("error", "unsupported");
      return Promise.reject(new Error("unsupported"));
    }
    this.role = "host";
    this.me.host = true;
    this.setStatus("connecting");
    const id = randomRoomId();

    return new Promise((resolve, reject) => {
      const peer = new Peer(id, peerOptions());
      this.peer = peer;
      peer.on("open", () => {
        this.roomId = id;
        this.setParticipants([this.me]);
        this.setStatus("hosting");
        resolve(id);
      });
      peer.on("connection", (conn) => this.acceptGuest(conn));
      peer.on("disconnected", () => {
        // Lost the signaling server; live data channels keep working. Try to get the id back.
        if (this.status === "hosting") peer.reconnect();
      });
      peer.on("error", (err) => {
        if (this.status === "connecting") {
          this.cleanup();
          this.setStatus("error", err.type === "browser-incompatible" ? "unsupported" : "network");
          reject(err);
        }
      });
    });
  }

  private acceptGuest(conn: DataConnection) {
    let participant: Participant | null = null;
    conn.on("data", (raw) => {
      const msg = parseGuestMessage(raw);
      if (!msg) return;
      if (msg.t === "hello") {
        if (participant) return;
        if (msg.v !== PROTOCOL_VERSION) return this.sendTo(conn, { t: "reject", reason: "version" });
        if (this.guests.size + 1 >= MAX_PARTICIPANTS) return this.sendTo(conn, { t: "reject", reason: "full" });
        participant = { id: msg.id, name: msg.name, color: msg.color, host: false };
        this.guests.set(participant.id, { conn, participant });
        const list = [this.me, ...[...this.guests.values()].map((g) => g.participant)];
        this.sendTo(conn, { t: "welcome", participants: list, strokes: this.store.all() });
        this.setParticipants(list);
        this.broadcast({ t: "participants", participants: list }, participant.id);
        this.emit({ type: "activity", kind: "joined", name: participant.name });
        return;
      }
      if (!participant) return;
      const from = participant.id;
      if (msg.t === "op") {
        const op = msg.op;
        // A guest may only start strokes as itself and only remove its own strokes.
        if (op.type === "start" && op.author !== from) return;
        if (op.type === "remove" && this.store.all().find((s) => s.id === op.id)?.author !== from) return;
        if ((op.type === "append" || op.type === "end") && this.store.all().find((s) => s.id === op.id)?.author !== from) return;
        this.store.apply(op);
        this.broadcast({ t: "op", op, from }, from);
        if (op.type === "clear") this.emit({ type: "activity", kind: "cleared", name: participant.name });
      } else if (msg.t === "presence") {
        this.presences.set(from, { u: msg.u, v: msg.v, drawing: msg.drawing, at: performance.now() });
        this.broadcast({ t: "presence", from, u: msg.u, v: msg.v, drawing: msg.drawing }, from);
      } else if (msg.t === "presence-off") {
        this.presences.delete(from);
        this.broadcast({ t: "presence-off", from }, from);
      }
    });
    conn.on("close", () => {
      if (!participant || !this.guests.has(participant.id)) return;
      this.guests.delete(participant.id);
      this.presences.delete(participant.id);
      // End any stroke they were in the middle of, so it doesn't stay "live" forever.
      for (const s of this.store.active()) if (s.author === participant.id) this.store.apply({ type: "end", id: s.id });
      const list = [this.me, ...[...this.guests.values()].map((g) => g.participant)];
      this.setParticipants(list);
      this.broadcast({ t: "participants", participants: list });
      this.broadcast({ t: "presence-off", from: participant.id });
      this.emit({ type: "activity", kind: "left", name: participant.name });
    });
    conn.on("error", () => conn.close());
  }

  // ------------------------------------------------------------------ guest
  join(roomId: string): Promise<void> {
    if (!("RTCPeerConnection" in window)) {
      this.setStatus("error", "unsupported");
      return Promise.reject(new Error("unsupported"));
    }
    this.role = "guest";
    this.roomId = roomId;
    this.setStatus("connecting");

    return new Promise((resolve, reject) => {
      const fail = (error: RoomError) => {
        clearTimeout(timer);
        this.cleanup();
        this.setStatus("error", error);
        reject(new Error(error));
      };
      const timer = setTimeout(() => fail("timeout"), 15000);
      const peer = new Peer(peerOptions());
      this.peer = peer;

      peer.on("open", () => {
        const conn = peer.connect(roomId, { reliable: true, serialization: "json" });
        this.hostConn = conn;
        conn.on("open", () =>
          this.sendTo(conn, { t: "hello", v: PROTOCOL_VERSION, id: this.me.id, name: this.me.name, color: this.me.color }),
        );
        conn.on("data", (raw) => {
          const msg = parseHostMessage(raw);
          if (!msg) return;
          switch (msg.t) {
            case "welcome":
              clearTimeout(timer);
              this.store.load(msg.strokes);
              this.setParticipants(msg.participants);
              this.setStatus("joined");
              resolve();
              return;
            case "reject":
              fail(msg.reason);
              return;
            case "participants": {
              const before = new Set(this.participants.map((p) => p.id));
              const after = new Set(msg.participants.map((p) => p.id));
              msg.participants.filter((p) => !before.has(p.id)).forEach((p) => this.emit({ type: "activity", kind: "joined", name: p.name }));
              this.participants.filter((p) => !after.has(p.id)).forEach((p) => {
                this.presences.delete(p.id);
                this.emit({ type: "activity", kind: "left", name: p.name });
              });
              this.setParticipants(msg.participants);
              return;
            }
            case "op":
              this.store.apply(msg.op);
              if (msg.op.type === "clear") this.emit({ type: "activity", kind: "cleared", name: this.nameOf(msg.from) });
              return;
            case "presence":
              this.presences.set(msg.from, { u: msg.u, v: msg.v, drawing: msg.drawing, at: performance.now() });
              return;
            case "presence-off":
              this.presences.delete(msg.from);
              return;
            case "ended":
              this.endAsGuest("host-left");
              return;
          }
        });
        conn.on("close", () => this.status === "joined" && this.endAsGuest("connection-lost"));
      });
      peer.on("error", (err) => {
        if (this.status === "connecting") fail(err.type === "peer-unavailable" ? "not-found" : err.type === "browser-incompatible" ? "unsupported" : "network");
      });
    });
  }

  private endAsGuest(reason: "host-left" | "connection-lost") {
    for (const s of this.store.active()) this.store.apply({ type: "end", id: s.id });
    this.cleanup();
    this.setStatus("ended", undefined, reason);
  }

  // ------------------------------------------------------------------ both
  /** Send an operation that was already applied locally. */
  sendOp(op: DrawOp) {
    if (this.role === "host") this.broadcast({ t: "op", op, from: this.me.id });
    else if (this.role === "guest" && this.status === "joined" && this.hostConn) this.sendTo(this.hostConn, { t: "op", op });
  }

  sendPresence(p: { u: number; v: number; drawing: boolean } | null) {
    if (this.role === "host") {
      this.broadcast(p ? { t: "presence", from: this.me.id, ...p } : { t: "presence-off", from: this.me.id });
    } else if (this.role === "guest" && this.status === "joined" && this.hostConn) {
      this.sendTo(this.hostConn, p ? { t: "presence", ...p } : { t: "presence-off" });
    }
  }

  get active() {
    return this.status === "hosting" || this.status === "joined";
  }

  leave() {
    if (this.role === "host") this.broadcast({ t: "ended" });
    // Give the goodbye message a moment to leave before tearing down.
    const peer = this.peer;
    setTimeout(() => peer?.destroy(), 150);
    this.peer = null;
    this.hostConn = null;
    this.guests.clear();
    this.presences.clear();
    this.role = null;
    this.roomId = null;
    this.setParticipants([]);
    this.setStatus("idle");
  }

  private cleanup() {
    this.peer?.destroy();
    this.peer = null;
    this.hostConn = null;
    this.guests.clear();
    this.presences.clear();
    this.setParticipants([]);
  }

  private sendTo(conn: DataConnection, msg: GuestMessage | HostMessage) {
    if (conn.open) conn.send(msg);
  }

  private broadcast(msg: HostMessage, except?: string) {
    for (const [id, g] of this.guests) if (id !== except) this.sendTo(g.conn, msg);
  }
}
