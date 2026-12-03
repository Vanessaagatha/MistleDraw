import type { DrawOp, Stroke } from "../drawing/types";

/** Bump when messages change incompatibly; peers on another version are turned away. */
export const PROTOCOL_VERSION = 1;
export const MAX_PARTICIPANTS = 6;

export interface Participant {
  id: string;
  name: string;
  color: string;
  host: boolean;
}

export type GuestMessage =
  | { t: "hello"; v: number; id: string; name: string; color: string }
  | { t: "op"; op: DrawOp }
  | { t: "presence"; u: number; v: number; drawing: boolean }
  | { t: "presence-off" };

export type HostMessage =
  | { t: "welcome"; participants: Participant[]; strokes: Stroke[] }
  | { t: "reject"; reason: "full" | "version" }
  | { t: "participants"; participants: Participant[] }
  | { t: "op"; op: DrawOp; from: string }
  | { t: "presence"; from: string; u: number; v: number; drawing: boolean }
  | { t: "presence-off"; from: string }
  | { t: "ended" };

// ---------------------------------------------------------------------------
// Validation: everything arriving from another browser is untrusted input.
// ---------------------------------------------------------------------------
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isId = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 80 && /^[\w-]+$/.test(x);
const isColor = (x: unknown): x is string => typeof x === "string" && /^#[0-9a-fA-F]{6}$/.test(x);
const isCoord = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= -0.5 && x <= 1.5;
const isSize = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 2 && x <= 80;

export function cleanName(x: unknown): string {
  const s = typeof x === "string" ? x : "";
  // Strip control characters; keep it short.
  const cleaned = s.replace(/\p{Cc}/gu, "").trim().slice(0, 24);
  return cleaned || "Guest";
}

export function parseOp(x: unknown): DrawOp | null {
  if (!isObj(x)) return null;
  switch (x.type) {
    case "start":
      return isId(x.id) && isId(x.author) && isColor(x.color) && isSize(x.size) && isCoord(x.u) && isCoord(x.v)
        ? { type: "start", id: x.id, author: x.author, color: x.color, size: x.size, u: x.u, v: x.v }
        : null;
    case "append":
      return isId(x.id) &&
        Array.isArray(x.points) &&
        x.points.length > 0 &&
        x.points.length <= 2000 &&
        x.points.length % 2 === 0 &&
        x.points.every(isCoord)
        ? { type: "append", id: x.id, points: x.points as number[] }
        : null;
    case "end":
    case "remove":
      return isId(x.id) ? { type: x.type, id: x.id } : null;
    case "clear":
      return { type: "clear" };
    default:
      return null;
  }
}

function parseStroke(x: unknown): Stroke | null {
  if (!isObj(x)) return null;
  if (!isId(x.id) || !isId(x.author) || !isColor(x.color) || !isSize(x.size)) return null;
  if (!Array.isArray(x.points) || x.points.length < 2 || x.points.length > 20000 || x.points.length % 2 !== 0) return null;
  if (!x.points.every(isCoord)) return null;
  // Strokes still being drawn are included too, so their next points have somewhere to land.
  return { id: x.id, author: x.author, color: x.color, size: x.size, points: x.points as number[], done: x.done !== false };
}

function parseParticipants(x: unknown): Participant[] | null {
  if (!Array.isArray(x) || x.length > MAX_PARTICIPANTS) return null;
  const out: Participant[] = [];
  for (const p of x) {
    if (!isObj(p) || !isId(p.id) || !isColor(p.color)) return null;
    out.push({ id: p.id, name: cleanName(p.name), color: p.color, host: p.host === true });
  }
  return out;
}

export function parseGuestMessage(x: unknown): GuestMessage | null {
  if (!isObj(x)) return null;
  switch (x.t) {
    case "hello":
      return typeof x.v === "number" && isId(x.id) && isColor(x.color)
        ? { t: "hello", v: x.v, id: x.id, name: cleanName(x.name), color: x.color }
        : null;
    case "op": {
      const op = parseOp(x.op);
      return op ? { t: "op", op } : null;
    }
    case "presence":
      return isCoord(x.u) && isCoord(x.v) ? { t: "presence", u: x.u, v: x.v, drawing: x.drawing === true } : null;
    case "presence-off":
      return { t: "presence-off" };
    default:
      return null;
  }
}

export function parseHostMessage(x: unknown): HostMessage | null {
  if (!isObj(x)) return null;
  switch (x.t) {
    case "welcome": {
      const participants = parseParticipants(x.participants);
      if (!participants || !Array.isArray(x.strokes) || x.strokes.length > 2000) return null;
      const strokes = x.strokes.map(parseStroke).filter((s): s is Stroke => s !== null);
      return { t: "welcome", participants, strokes };
    }
    case "reject":
      return { t: "reject", reason: x.reason === "version" ? "version" : "full" };
    case "participants": {
      const participants = parseParticipants(x.participants);
      return participants ? { t: "participants", participants } : null;
    }
    case "op": {
      const op = parseOp(x.op);
      return op && isId(x.from) ? { t: "op", op, from: x.from } : null;
    }
    case "presence":
      return isId(x.from) && isCoord(x.u) && isCoord(x.v)
        ? { t: "presence", from: x.from, u: x.u, v: x.v, drawing: x.drawing === true }
        : null;
    case "presence-off":
      return isId(x.from) ? { t: "presence-off", from: x.from } : null;
    case "ended":
      return { t: "ended" };
    default:
      return null;
  }
}
