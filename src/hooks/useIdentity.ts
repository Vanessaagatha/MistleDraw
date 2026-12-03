import { PEOPLE_COLORS } from "../config/palette";
import { useCallback, useState } from "react";

const NAME_KEY = "mistledraw:name";

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return "p" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function readName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Who "I" am in a drawing session. The id is per page load, so two tabs never collide. */
export function useIdentity() {
  const [id] = useState(randomId);
  const [color] = useState(() => PEOPLE_COLORS[Math.floor(Math.random() * PEOPLE_COLORS.length)]);
  const [name, setNameState] = useState(readName);

  const setName = useCallback((n: string) => {
    const clean = n.replace(/\p{Cc}/gu, "").trim().slice(0, 24);
    setNameState(clean);
    try {
      localStorage.setItem(NAME_KEY, clean);
    } catch {
      /* private mode: fine, just not remembered */
    }
  }, []);

  return { id, color, name, setName };
}
