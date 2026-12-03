/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional self-hosted PeerJS signaling server. Leave unset to use the free PeerJS cloud. */
  readonly VITE_PEER_HOST?: string;
  readonly VITE_PEER_PORT?: string;
  readonly VITE_PEER_PATH?: string;
  readonly VITE_PEER_SECURE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
