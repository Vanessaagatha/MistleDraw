/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional self-hosted PeerJS signaling server. Leave unset to use the free PeerJS cloud. */
  readonly VITE_PEER_HOST?: string;
  readonly VITE_PEER_PORT?: string;
  readonly VITE_PEER_PATH?: string;
  readonly VITE_PEER_SECURE?: string;
  /** Supabase project URL (public). Without it and the key below, accounts are switched off. */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase publishable key (`sb_publishable_…`, public by design; Row Level Security protects data). Never a secret key. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
