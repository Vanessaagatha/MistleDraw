import { useCallback, useEffect, useRef, useState } from "react";
import { CollabRoom, type RoomError, type RoomStatus } from "../lib/collab/room";
import type { Participant } from "../lib/collab/protocol";
import type { StrokeStore } from "../lib/drawing/strokeStore";

export interface CollabState {
  status: RoomStatus;
  error: RoomError | null;
  endReason: "host-left" | "connection-lost" | null;
  participants: Participant[];
  roomId: string | null;
  role: "host" | "guest" | null;
}

/** React wrapper around one CollabRoom for the life of the studio. Leaving the studio leaves the room. */
export function useCollab(
  me: { id: string; name: string; color: string },
  store: StrokeStore,
  onActivity: (text: string) => void,
) {
  const roomRef = useRef<CollabRoom | null>(null);
  const [state, setState] = useState<CollabState>({
    status: "idle",
    error: null,
    endReason: null,
    participants: [],
    roomId: null,
    role: null,
  });
  const activityRef = useRef(onActivity);
  useEffect(() => {
    activityRef.current = onActivity;
  }, [onActivity]);

  const getRoom = useCallback(() => {
    // A fresh room object per session keeps old listeners and peers from leaking into the next one.
    roomRef.current?.leave();
    const room = new CollabRoom(me, store);
    roomRef.current = room;
    room.on((e) => {
      if (roomRef.current !== room) return;
      if (e.type === "activity") {
        const text =
          e.kind === "joined" ? `${e.name} joined the canvas` : e.kind === "left" ? `${e.name} left` : `${e.name} cleared the canvas`;
        activityRef.current(text);
      }
      setState({
        status: room.status,
        error: e.type === "status" ? (e.error ?? null) : null,
        endReason: e.type === "status" ? (e.reason ?? null) : null,
        participants: room.participants,
        roomId: room.roomId,
        role: room.role,
      });
    });
    return room;
  }, [me, store]);

  const host = useCallback(() => getRoom().host(), [getRoom]);
  const join = useCallback((roomId: string) => getRoom().join(roomId), [getRoom]);
  const leave = useCallback(() => {
    roomRef.current?.leave();
    roomRef.current = null;
    setState({ status: "idle", error: null, endReason: null, participants: [], roomId: null, role: null });
  }, []);

  useEffect(() => () => roomRef.current?.leave(), []);

  return { ...state, roomRef, host, join, leave };
}
