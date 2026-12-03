// Copies MediaPipe's WebAssembly runtime into /public and downloads the
// Hand Landmarker model, so the app serves everything from its own origin.
// Runs automatically before `npm run dev` and `npm run build`.
import { copyFile, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wasmSrc = join(root, "node_modules/@mediapipe/tasks-vision/wasm");
const wasmDest = join(root, "public/mediapipe/wasm");
const modelDest = join(root, "public/models/hand_landmarker.task");
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

async function exists(path) {
  try {
    return (await stat(path)).size > 0;
  } catch {
    return false;
  }
}

// Only the classic (non-module) runtime is used by FilesetResolver.forVisionTasks(path).
const WASM_FILES = ["vision_wasm_internal.js", "vision_wasm_internal.wasm"];
await rm(wasmDest, { recursive: true, force: true });
await mkdir(wasmDest, { recursive: true });
for (const file of WASM_FILES) {
  await copyFile(join(wasmSrc, file), join(wasmDest, file));
}
console.log(`[mediapipe] WASM runtime copied to public/mediapipe/wasm`);

if (await exists(modelDest)) {
  console.log("[mediapipe] Hand Landmarker model already present");
} else {
  try {
    console.log("[mediapipe] Downloading Hand Landmarker model (~7.8 MB)…");
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await mkdir(dirname(modelDest), { recursive: true });
    await writeFile(modelDest, Buffer.from(await res.arrayBuffer()));
    console.log("[mediapipe] Model saved to public/models/hand_landmarker.task");
  } catch (err) {
    // Not fatal: the app falls back to loading the model from Google's CDN at runtime.
    console.warn(`[mediapipe] Could not download the model (${err.message}). The app will load it from the CDN instead.`);
  }
}
