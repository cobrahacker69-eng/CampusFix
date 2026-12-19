export type AuthSyncEventType = "SIGNED_IN" | "SIGNED_OUT" | "CAMPUS_SWITCHED";

export interface AuthSyncPayload {
  type: AuthSyncEventType;
  userId: string | null;
  ts: number;
}

const CHANNEL_NAME = "campusfix-auth-sync";
const STORAGE_KEY = "campusfix:auth-sync";

export function broadcastAuthChange(type: AuthSyncEventType, userId: string | null): void {
  if (typeof window === "undefined") return;
  const payload: AuthSyncPayload = { type, userId, ts: Date.now() };
  try {
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function subscribeAuthSync(onEvent: (payload: AuthSyncPayload) => void): () => void {
  if (typeof window === "undefined") return () => {};

  let channel: BroadcastChannel | null = null;
  try {
    if ("BroadcastChannel" in window) {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event) => {
        const data = event.data as AuthSyncPayload | undefined;
        if (data?.type) onEvent(data);
      };
    }
  } catch {
    channel = null;
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const parsed = JSON.parse(event.newValue) as AuthSyncPayload;
      if (parsed?.type) onEvent(parsed);
    } catch {
      // Ignore malformed payloads
    }
  };

  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("storage", onStorage);
    try {
      channel?.close();
    } catch {
      // Ignore close errors
    }
  };
}
