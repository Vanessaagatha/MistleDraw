import { defineConfig } from "@playwright/test";

/** Fake webcam: Chromium plays one of our generated videos as the camera. */
export const fakeCamera = (video: "draw.y4m" | "hand.y4m") => [
  "--use-fake-ui-for-media-stream",
  "--use-fake-device-for-media-stream",
  `--use-file-for-fake-video-capture=tests/fixtures/video/${video}`,
  "--disable-features=WebRtcHideLocalIpsWithMdns",
];

export const BASE_URL = "http://localhost:4180";

export default defineConfig({
  testDir: "tests",
  projects: [
    // Plain logic in Node (no browser), e.g. the album store on an in-memory IndexedDB.
    { name: "unit", testDir: "tests/unit" },
    // The real app in Chromium with a fake webcam.
    { name: "e2e", testDir: "tests/e2e" },
  ],
  timeout: 150_000,
  expect: { timeout: 20_000 },
  // Hand tracking is CPU-heavy (software WebGL in CI): run one test at a time.
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  globalSetup: "./tests/global-setup.ts",
  use: {
    baseURL: BASE_URL,
    channel: "chromium", // full Chromium: real permission handling + fake media devices
    viewport: { width: 1440, height: 900 },
    permissions: ["camera"],
    acceptDownloads: true,
    trace: "off",
    launchOptions: { args: fakeCamera("draw.y4m") },
  },
  webServer: [
    {
      command: "node tests/peer-server.mjs",
      url: "http://127.0.0.1:9000/myapp/peerjs/id",
      reuseExistingServer: true,
    },
    {
      command: "npm run build:e2e && npx vite preview --mode e2e --outDir dist-e2e --port 4180 --strictPort --bypass-lock",
      url: BASE_URL,
      reuseExistingServer: true,
      timeout: 240_000,
    },
  ],
});
