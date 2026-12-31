import type { ChatMessage } from './types';

const CACHE_KEY = 'the_t_messenger_offline_messages_v1';
const MAX_CHANNELS = 16;
const MAX_MESSAGES_PER_CHANNEL = 60;

interface CachedChannelEntry {
  messages: ChatMessage[];
  updatedAt: number;
}

type CacheStore = Record<string, CachedChannelEntry>;

function readStore(): CacheStore {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as CacheStore;
  } catch {
    return {};
  }
}

function writeStore(store: CacheStore): void {
  const entries = Object.entries(store).sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  let trimmed: CacheStore = Object.fromEntries(entries.slice(0, MAX_CHANNELS));

  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(trimmed));
      return;
    } catch {
      // Storage quota tight — drop the oldest cached channel and retry
      const keys = Object.entries(trimmed).sort((a, b) => a[1].updatedAt - b[1].updatedAt);
      if (keys.length <= 1) return;
      delete trimmed[keys[0][0]];
      trimmed = { ...trimmed };
    }
  }
}

export function loadAllCachedMessages(): Record<string, ChatMessage[]> {
  const store = readStore();
  const map: Record<string, ChatMessage[]> = {};
  for (const [channelId, entry] of Object.entries(store)) {
    if (entry && Array.isArray(entry.messages)) {
      map[channelId] = entry.messages;
    }
  }
  return map;
}

export function saveChannelMessages(channelId: string, messages: ChatMessage[]): void {
  if (!channelId || !Array.isArray(messages)) return;
  const store = readStore();
  store[channelId] = {
    messages: messages.slice(-MAX_MESSAGES_PER_CHANNEL),
    updatedAt: Date.now(),
  };
  writeStore(store);
}

export function appendCachedMessage(channelId: string, message: ChatMessage): void {
  if (!channelId || !message?.id) return;
  const store = readStore();
  const existing = store[channelId]?.messages || [];
  if (existing.some((m) => m.id === message.id)) return;
  store[channelId] = {
    messages: [...existing, message].slice(-MAX_MESSAGES_PER_CHANNEL),
    updatedAt: Date.now(),
  };
  writeStore(store);
}
