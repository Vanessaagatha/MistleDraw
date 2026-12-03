// Local PeerJS signaling server for the "Draw together" tests (the app is built
// against it with `--mode e2e`, see .env.e2e).
import { PeerServer } from "peer";

PeerServer({ port: 9000, host: "127.0.0.1", path: "/myapp" }, () => console.log("[peer] listening on 127.0.0.1:9000/myapp"));
