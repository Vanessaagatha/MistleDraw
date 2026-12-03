import { execFileSync } from "node:child_process";

/** Builds the fake-webcam videos once (skipped when they already exist). */
export default function globalSetup() {
  execFileSync("node", ["tests/fixtures/build-videos.mjs"], { stdio: "inherit" });
}
