import type { RoomError } from "./room";

export const ROOM_ERROR_TEXT: Record<RoomError, string> = {
  "not-found": "This invite has expired, or the host has left. Ask them for a new link.",
  full: "This canvas is full (6 people). Try again when someone leaves.",
  version: "Your friend is on a different version of MistleDraw. Both of you: refresh the page.",
  network: "Couldn't reach the connection server. Check your internet connection and try again.",
  unsupported: "This browser can't make peer-to-peer connections. Try the latest Chrome, Edge, Firefox or Safari.",
  timeout: "Couldn't connect to your friend. Their network (or yours) may block peer-to-peer connections.",
  unknown: "Something went wrong while connecting.",
};
