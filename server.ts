import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import { WebSocketServer, WebSocket } from 'ws';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface StoredUser {
  id: string;
  name: string;
  avatar: string;
  status: 'available' | 'busy' | 'away' | 'invisible';
  statusMessage: string;
  color: string;
  activeRoomId: string;
  linkedProfiles?: {
    grindr?: string;
    yahoo?: string;
    hotmail?: string;
    youtube?: string;
  };
}

interface StoredFile {
  id: string;
  storedName: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  isImage: boolean;
  isAudio: boolean;
  isVideo: boolean;
  uploadedAt: number;
}

interface StoredRoom {
  id: string;
  name: string;
  category: string;
  topic: string;
  voicePreferred: boolean;
  createdBy: string;
  createdAt: number;
}

interface StoredMessage {
  id: string;
  channelId: string;
  kind: 'text' | 'buzz' | 'system' | 'location';
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderColor: string;
  text: string;
  formatting?: { bold?: boolean; italic?: boolean; color?: string };
  attachments?: Array<{
    id: string;
    originalName: string;
    mimeType: string;
    size: number;
    url: string;
    isImage: boolean;
    isAudio: boolean;
    isVideo: boolean;
  }>;
  location?: {
    lat: number;
    lng: number;
    note: string;
    expiresAt: number;
  };
  timestamp: number;
}

interface StoredEmoticon {
  id: string;
  code: string;
  label: string;
  dataUrl: string;
  createdBy: string;
  createdByName: string;
  createdAt: number;
}

interface StoredGalleryPhoto {
  id: string;
  fileId: string;
  url: string;
  title: string;
  caption: string;
  album: string;
  mimeType: string;
  size: number;
  uploadedBy: string;
  uploadedByName: string;
  uploadedByAvatar: string;
  likes: string[];
  createdAt: number;
}

interface PersistedState {
  rooms: StoredRoom[];
  messages: Record<string, StoredMessage[]>;
  customEmoticons: StoredEmoticon[];
  files: Record<string, StoredFile>;
  galleryPhotos: StoredGalleryPhoto[];
}

const DEFAULT_ROOMS: StoredRoom[] = [
  {
    id: 'general',
    name: 'General Lounge',
    category: 'Lounge',
    topic: 'Everyday conversation, greetings, and quick links',
    voicePreferred: false,
    createdBy: 'system',
    createdAt: 1735600000000,
  },
  {
    id: 'nostalgia',
    name: '90s & 00s Cafe',
    category: 'Culture',
    topic: 'Throwback music, classic games, and vintage desktop memories',
    voicePreferred: false,
    createdBy: 'system',
    createdAt: 1735600001000,
  },
  {
    id: 'technology',
    name: 'Builders & Code',
    category: 'Tech',
    topic: 'Share screenshots, snippets, and tools you are working on',
    voicePreferred: false,
    createdBy: 'system',
    createdAt: 1735600002000,
  },
  {
    id: 'music',
    name: 'Music & Media',
    category: 'Culture',
    topic: 'Swap playlists, audio clips, and album artwork',
    voicePreferred: false,
    createdBy: 'system',
    createdAt: 1735600003000,
  },
  {
    id: 'voice-hangout',
    name: 'Open Voice Room',
    category: 'Voice',
    topic: 'Drop in for live peer-to-peer voice chat anytime',
    voicePreferred: true,
    createdBy: 'system',
    createdAt: 1735600004000,
  },
];

function loadState(): PersistedState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')) as Partial<PersistedState>;
      return {
        rooms: Array.isArray(parsed.rooms) && parsed.rooms.length > 0 ? parsed.rooms : [...DEFAULT_ROOMS],
        messages: parsed.messages && typeof parsed.messages === 'object' ? parsed.messages : {},
        customEmoticons: Array.isArray(parsed.customEmoticons) ? parsed.customEmoticons : [],
        files: parsed.files && typeof parsed.files === 'object' ? parsed.files : {},
        galleryPhotos: Array.isArray(parsed.galleryPhotos) ? parsed.galleryPhotos : [],
      };
    }
  } catch (err) {
    console.error('Failed to load persisted state, initializing fresh:', err);
  }
  return {
    rooms: [...DEFAULT_ROOMS],
    messages: {},
    customEmoticons: [],
    files: {},
    galleryPhotos: [],
  };
}

const state: PersistedState = loadState();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const tmpPath = `${STATE_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
      fs.renameSync(tmpPath, STATE_FILE);
    } catch (err) {
      console.error('Failed to persist state:', err);
    }
  }, 400);
}

const MAX_MESSAGES_PER_CHANNEL = 200;

function addMessage(channelId: string, msg: StoredMessage) {
  if (!state.messages[channelId]) state.messages[channelId] = [];
  const list = state.messages[channelId];
  if (list.some((m) => m.id === msg.id)) return false;
  list.push(msg);
  if (list.length > MAX_MESSAGES_PER_CHANNEL) {
    state.messages[channelId] = list.slice(list.length - MAX_MESSAGES_PER_CHANNEL);
  }
  scheduleSave();
  return true;
}

// Active WebSocket connections
interface ClientConn {
  ws: WebSocket;
  user: StoredUser;
  alive: boolean;
}

const clients = new Map<string, ClientConn>();
// channelId -> Map<userId, { muted, deafened, videoEnabled, screenSharing }>
const voiceRooms = new Map<
  string,
  Map<string, { muted: boolean; deafened: boolean; videoEnabled: boolean; screenSharing: boolean }>
>();

interface ActiveGlimpse {
  userId: string;
  name: string;
  avatar: string;
  color: string;
  lat: number;
  lng: number;
  accuracy?: number;
  speed?: number | null;
  heading?: number | null;
  note: string;
  channelId: string;
  startedAt: number;
  expiresAt: number;
  updatedAt: number;
  trail: Array<{ lat: number; lng: number }>;
}

// Temporary real-time GPS shares (never persisted permanently to disk)
const glimpses = new Map<string, ActiveGlimpse>();

function getActiveGlimpses(): ActiveGlimpse[] {
  const now = Date.now();
  const list: ActiveGlimpse[] = [];
  for (const [uid, g] of glimpses.entries()) {
    if (g.expiresAt <= now) {
      glimpses.delete(uid);
      continue;
    }
    list.push(g);
  }
  return list;
}

function broadcastGlimpses() {
  broadcastAll({
    type: 'glimpse:sync',
    glimpses: getActiveGlimpses(),
  });
}

interface StoredYouTubeVideo {
  id: string;
  videoId: string;
  title: string;
  author: string;
  thumbnail: string;
  addedBy: string;
  addedByName: string;
  addedAt: number;
}

interface StoredYouTubeRoomState {
  channelId: string;
  current: StoredYouTubeVideo | null;
  queue: StoredYouTubeVideo[];
  playing: boolean;
  positionSec: number;
  updatedAt: number;
}

const YT_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const ytRooms = new Map<string, StoredYouTubeRoomState>();

function getOrCreateYtRoom(channelId: string): StoredYouTubeRoomState {
  let room = ytRooms.get(channelId);
  if (!room) {
    room = {
      channelId,
      current: null,
      queue: [],
      playing: false,
      positionSec: 0,
      updatedAt: Date.now(),
    };
    ytRooms.set(channelId, room);
  }
  return room;
}

function getYouTubeSnapshot(): StoredYouTubeRoomState[] {
  const list: StoredYouTubeRoomState[] = [];
  for (const room of ytRooms.values()) {
    if (room.current || room.queue.length > 0) {
      list.push(room);
    }
  }
  return list;
}

function broadcastYouTubeState(channelId: string) {
  const room = ytRooms.get(channelId) || {
    channelId,
    current: null,
    queue: [],
    playing: false,
    positionSec: 0,
    updatedAt: Date.now(),
  };
  broadcastAll({ type: 'yt:sync', state: room });
}

function isDmChannel(channelId: string) {
  return channelId.startsWith('dm:');
}

function getDmMembers(channelId: string): string[] {
  if (!isDmChannel(channelId)) return [];
  return channelId.slice(3).split('__');
}

function getPublicUsers() {
  const list: StoredUser[] = [];
  for (const conn of clients.values()) {
    list.push({ ...conn.user });
  }
  return list;
}

function getVisibleUsersFor(viewerId: string) {
  return getPublicUsers().filter(
    (u) => u.id === viewerId || u.status !== 'invisible'
  );
}

function getRoomCounts() {
  const counts: Record<string, number> = {};
  for (const room of state.rooms) counts[room.id] = 0;
  for (const conn of clients.values()) {
    if (conn.user.status === 'invisible') continue;
    if (conn.user.activeRoomId) {
      counts[conn.user.activeRoomId] = (counts[conn.user.activeRoomId] || 0) + 1;
    }
  }
  return counts;
}

function getVoiceSnapshot() {
  const result: Array<{
    channelId: string;
    participants: Array<{
      userId: string;
      name: string;
      avatar: string;
      muted: boolean;
      deafened: boolean;
      videoEnabled: boolean;
      screenSharing: boolean;
    }>;
  }> = [];
  for (const [channelId, members] of voiceRooms.entries()) {
    if (members.size === 0) continue;
    const participants: Array<{
      userId: string;
      name: string;
      avatar: string;
      muted: boolean;
      deafened: boolean;
      videoEnabled: boolean;
      screenSharing: boolean;
    }> = [];
    for (const [userId, vState] of members.entries()) {
      const conn = clients.get(userId);
      if (conn) {
        participants.push({
          userId,
          name: conn.user.name,
          avatar: conn.user.avatar,
          muted: vState.muted,
          deafened: vState.deafened,
          videoEnabled: vState.videoEnabled,
          screenSharing: vState.screenSharing,
        });
      }
    }
    if (participants.length > 0) {
      result.push({ channelId, participants });
    }
  }
  return result;
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastAll(payload: unknown, excludeUserId?: string) {
  const raw = JSON.stringify(payload);
  for (const [uid, conn] of clients.entries()) {
    if (excludeUserId && uid === excludeUserId) continue;
    if (conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(raw);
    }
  }
}

function broadcastPresence() {
  const counts = getRoomCounts();
  for (const [uid, conn] of clients.entries()) {
    sendJson(conn.ws, {
      type: 'presence:sync',
      users: getVisibleUsersFor(uid),
      roomCounts: counts,
    });
  }
}

function broadcastVoiceState() {
  broadcastAll({
    type: 'voice:sync',
    voiceRooms: getVoiceSnapshot(),
  });
}

function broadcastToChannel(channelId: string, payload: unknown, excludeUserId?: string) {
  const raw = JSON.stringify(payload);
  if (isDmChannel(channelId)) {
    const members = getDmMembers(channelId);
    for (const memberId of members) {
      if (excludeUserId && memberId === excludeUserId) continue;
      const conn = clients.get(memberId);
      if (conn && conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(raw);
      }
    }
  } else {
    for (const [uid, conn] of clients.entries()) {
      if (excludeUserId && uid === excludeUserId) continue;
      if (conn.user.activeRoomId === channelId && conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(raw);
      }
    }
  }
}

function removeUserFromAllVoiceRooms(userId: string) {
  let changed = false;
  for (const [channelId, members] of voiceRooms.entries()) {
    if (members.has(userId)) {
      members.delete(userId);
      changed = true;
      for (const peerId of members.keys()) {
        const peer = clients.get(peerId);
        if (peer) {
          sendJson(peer.ws, {
            type: 'voice:user-left',
            channelId,
            userId,
          });
        }
      }
      if (members.size === 0) {
        voiceRooms.delete(channelId);
      }
    }
  }
  if (changed) broadcastVoiceState();
}

function safeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeAvatar(avatar: unknown): string {
  if (typeof avatar !== 'string') {
    return '/src/assets/images/avatar_ho_icon_1798688075425.jpg';
  }
  const trimmed = avatar.trim();
  if (trimmed.startsWith('/src/assets/images/')) return trimmed;
  if (/^https:\/\/[a-z0-9.-]*googleusercontent\.com\//i.test(trimmed) && trimmed.length < 1000) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(trimmed) && trimmed.length < 350_000) {
    return trimmed;
  }
  return '/src/assets/images/avatar_ho_icon_1798688075425.jpg';
}

function sanitizeMessageColor(color: unknown): string | undefined {
  if (typeof color !== 'string') return undefined;
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : undefined;
}

function sanitizeProfileField(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
  if (!cleaned) return undefined;
  // Block dangerous URI schemes if someone pastes a URL
  if (/^(javascript|data|vbscript):/i.test(cleaned)) return undefined;
  return cleaned;
}

function sanitizeLinkedProfiles(raw: unknown): StoredUser['linkedProfiles'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const grindr = sanitizeProfileField(obj.grindr, 120);
  const yahoo = sanitizeProfileField(obj.yahoo, 120);
  const hotmail = sanitizeProfileField(obj.hotmail, 120);
  const youtube = sanitizeProfileField(obj.youtube, 120);
  if (!grindr && !yahoo && !hotmail && !youtube) return undefined;
  return {
    ...(grindr ? { grindr } : {}),
    ...(yahoo ? { yahoo } : {}),
    ...(hotmail ? { hotmail } : {}),
    ...(youtube ? { youtube } : {}),
  };
}

// Express setup
const app = express();
app.use(express.json({ limit: '2mb' }));

// File upload configuration
const BLOCKED_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.svg',
  '.xhtml',
  '.js',
  '.mjs',
  '.cjs',
  '.php',
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.dll',
  '.scr',
]);

const SAFE_INLINE_IMAGES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp']);
const SAFE_INLINE_AUDIO = new Set(['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/webm', 'audio/mp4', 'audio/x-m4a']);
const SAFE_INLINE_VIDEO = new Set(['video/mp4', 'video/webm', 'video/ogg']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 10);
    const id = crypto.randomUUID();
    cb(null, `${id}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext) || file.mimetype === 'image/svg+xml' || file.mimetype === 'text/html') {
      cb(new Error('This file type is blocked for safety.'));
      return;
    }
    cb(null, true);
  },
});

app.post('/api/upload', (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Upload failed' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }
    const id = crypto.randomUUID();
    const mime = req.file.mimetype || 'application/octet-stream';
    const originalName = path.basename(req.file.originalname || 'file').slice(0, 180);
    const record: StoredFile = {
      id,
      storedName: req.file.filename,
      originalName,
      mimeType: mime,
      size: req.file.size,
      url: `/api/files/${id}`,
      isImage: SAFE_INLINE_IMAGES.has(mime.toLowerCase()),
      isAudio: SAFE_INLINE_AUDIO.has(mime.toLowerCase()),
      isVideo: SAFE_INLINE_VIDEO.has(mime.toLowerCase()),
      uploadedAt: Date.now(),
    };
    state.files[id] = record;
    scheduleSave();

    res.json({
      id: record.id,
      originalName: record.originalName,
      mimeType: record.mimeType,
      size: record.size,
      url: record.url,
      isImage: record.isImage,
      isAudio: record.isAudio,
      isVideo: record.isVideo,
    });
  });
});

app.get('/api/files/:id', (req, res) => {
  const record = state.files[req.params.id];
  if (!record) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  const safePath = path.join(UPLOADS_DIR, path.basename(record.storedName));
  if (!fs.existsSync(safePath)) {
    res.status(404).json({ error: 'File missing on disk' });
    return;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', record.mimeType || 'application/octet-stream');
  const encodedName = encodeURIComponent(record.originalName).replace(/['()]/g, escape);
  const canInline = record.isImage || record.isAudio || record.isVideo;
  const forceDownload = req.query.download === '1';
  res.setHeader(
    'Content-Disposition',
    `${canInline && !forceDownload ? 'inline' : 'attachment'}; filename*=UTF-8''${encodedName}`
  );
  res.sendFile(safePath);
});

app.get('/api/gallery', (_req, res) => {
  res.json({ photos: state.galleryPhotos });
});

app.post('/api/gallery', (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const fileId = safeString(body.fileId, 80);
  const record = state.files[fileId];
  if (!record || !record.isImage) {
    res.status(400).json({ error: 'Valid uploaded image fileId is required.' });
    return;
  }
  const photo: StoredGalleryPhoto = {
    id: crypto.randomUUID(),
    fileId: record.id,
    url: record.url,
    title: safeString(body.title, 80) || path.parse(record.originalName).name || 'Untitled Photo',
    caption: safeString(body.caption, 280),
    album: safeString(body.album, 32) || 'Moments',
    mimeType: record.mimeType,
    size: record.size,
    uploadedBy: safeString(body.uploadedBy, 64) || 'guest',
    uploadedByName: safeString(body.uploadedByName, 32) || 'Guest',
    uploadedByAvatar: sanitizeAvatar(body.uploadedByAvatar),
    likes: [],
    createdAt: Date.now(),
  };
  state.galleryPhotos.unshift(photo);
  if (state.galleryPhotos.length > 200) {
    state.galleryPhotos = state.galleryPhotos.slice(0, 200);
  }
  scheduleSave();
  broadcastAll({ type: 'gallery:added', photo });
  res.status(201).json({ photo });
});

app.post('/api/gallery/:id/like', (req, res) => {
  const userId = safeString((req.body as Record<string, unknown>)?.userId, 64);
  if (!userId) {
    res.status(400).json({ error: 'userId is required' });
    return;
  }
  const photo = state.galleryPhotos.find((p) => p.id === req.params.id);
  if (!photo) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }
  const idx = photo.likes.indexOf(userId);
  if (idx >= 0) photo.likes.splice(idx, 1);
  else photo.likes.push(userId);
  scheduleSave();
  broadcastAll({ type: 'gallery:updated', photo });
  res.json({ photo });
});

app.delete('/api/gallery/:id', (req, res) => {
  const idx = state.galleryPhotos.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }
  const [removed] = state.galleryPhotos.splice(idx, 1);
  scheduleSave();
  broadcastAll({ type: 'gallery:deleted', id: removed.id });
  res.json({ ok: true, id: removed.id });
});

app.get('/api/youtube/oembed', async (req, res) => {
  const videoId = safeString(req.query.videoId, 20);
  if (!YT_ID_REGEX.test(videoId)) {
    res.status(400).json({ error: 'Invalid YouTube video ID.' });
    return;
  }
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
  const fallback = {
    videoId,
    title: `YouTube Video (${videoId})`,
    author: 'YouTube',
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  };
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(oembedUrl, { signal: controller.signal });
    clearTimeout(timeout);
    if (!resp.ok) {
      res.json(fallback);
      return;
    }
    const data = (await resp.json()) as Record<string, unknown>;
    const rawThumb = typeof data.thumbnail_url === 'string' ? data.thumbnail_url : '';
    const safeThumb = rawThumb.startsWith('https://i.ytimg.com/')
      ? rawThumb
      : fallback.thumbnail;
    res.json({
      videoId,
      title: safeString(data.title, 140) || fallback.title,
      author: safeString(data.author_name, 80) || fallback.author,
      thumbnail: safeThumb,
    });
  } catch {
    res.json(fallback);
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: state.rooms.length, connected: clients.size });
});

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let userId: string | null = null;
    const connRef: { current: ClientConn | null } = { current: null };

    ws.on('pong', () => {
      if (connRef.current) connRef.current.alive = true;
    });

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'auth:join') {
        const incoming = (msg.user || {}) as Record<string, unknown>;
        const id = safeString(incoming.id, 64) || crypto.randomUUID();
        const name = safeString(incoming.name, 32) || 'Guest';
        const requestedRoom = safeString(msg.roomId, 64);
        const validRoom = state.rooms.find((r) => r.id === requestedRoom)?.id || state.rooms[0].id;
        const statusRaw = String(incoming.status || 'available');
        const status: StoredUser['status'] =
          statusRaw === 'busy' || statusRaw === 'away' || statusRaw === 'invisible'
            ? statusRaw
            : 'available';

        const user: StoredUser = {
          id,
          name,
          avatar: sanitizeAvatar(incoming.avatar),
          status,
          statusMessage: safeString(incoming.statusMessage, 120),
          color: sanitizeMessageColor(incoming.color) || '#E0BE5D',
          activeRoomId: validRoom,
          linkedProfiles: sanitizeLinkedProfiles(incoming.linkedProfiles),
        };

        // Disconnect any previous socket for the same tab/userId
        const existing = clients.get(id);
        if (existing && existing.ws !== ws) {
          existing.ws.close(1000, 'Replaced by new session');
        }

        userId = id;
        const conn: ClientConn = { ws, user, alive: true };
        connRef.current = conn;
        clients.set(id, conn);

        sendJson(ws, {
          type: 'sync:init',
          self: user,
          rooms: state.rooms,
          roomCounts: getRoomCounts(),
          users: getVisibleUsersFor(id),
          customEmoticons: state.customEmoticons,
          galleryPhotos: state.galleryPhotos,
          voiceRooms: getVoiceSnapshot(),
          glimpses: getActiveGlimpses(),
          youtubeRooms: getYouTubeSnapshot(),
          activeRoomId: validRoom,
          messages: state.messages[validRoom] || [],
        });

        broadcastPresence();
        return;
      }

      if (!userId || !connRef.current) return;
      const conn = connRef.current;

      if (type === 'user:update') {
        if (typeof msg.name === 'string') {
          const nextName = safeString(msg.name, 32);
          if (nextName) conn.user.name = nextName;
        }
        if (typeof msg.avatar === 'string') {
          conn.user.avatar = sanitizeAvatar(msg.avatar);
        }
        if (
          msg.status === 'available' ||
          msg.status === 'busy' ||
          msg.status === 'away' ||
          msg.status === 'invisible'
        ) {
          conn.user.status = msg.status;
        }
        if (typeof msg.statusMessage === 'string') {
          conn.user.statusMessage = safeString(msg.statusMessage, 120);
        }
        if (typeof msg.color === 'string') {
          conn.user.color = sanitizeMessageColor(msg.color) || conn.user.color;
        }
        if ('linkedProfiles' in msg) {
          conn.user.linkedProfiles = sanitizeLinkedProfiles(msg.linkedProfiles);
        }
        broadcastPresence();
        broadcastVoiceState();
        return;
      }

      if (type === 'room:join') {
        const roomId = safeString(msg.roomId, 64);
        const room = state.rooms.find((r) => r.id === roomId);
        if (!room) return;
        conn.user.activeRoomId = roomId;
        sendJson(ws, {
          type: 'channel:messages',
          channelId: roomId,
          messages: state.messages[roomId] || [],
        });
        broadcastPresence();
        return;
      }

      if (type === 'room:create') {
        const name = safeString(msg.name, 40);
        if (!name) return;
        const slug = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 28);
        const id = `${slug || 'room'}-${crypto.randomBytes(2).toString('hex')}`;
        const room: StoredRoom = {
          id,
          name,
          category: safeString(msg.category, 24) || 'Community',
          topic: safeString(msg.topic, 120) || `Created by ${conn.user.name}`,
          voicePreferred: Boolean(msg.voicePreferred),
          createdBy: conn.user.id,
          createdAt: Date.now(),
        };
        state.rooms.push(room);
        state.messages[id] = [];
        scheduleSave();
        broadcastAll({ type: 'room:created', room });
        conn.user.activeRoomId = id;
        sendJson(ws, { type: 'channel:messages', channelId: id, messages: [] });
        broadcastPresence();
        return;
      }

      if (type === 'dm:open') {
        const channelId = safeString(msg.channelId, 160);
        const members = getDmMembers(channelId);
        if (!members.includes(userId)) return;
        sendJson(ws, {
          type: 'channel:messages',
          channelId,
          messages: state.messages[channelId] || [],
        });
        return;
      }

      if (type === 'message:send') {
        const channelId = safeString(msg.channelId, 160);
        if (!channelId) return;
        if (isDmChannel(channelId)) {
          if (!getDmMembers(channelId).includes(userId)) return;
        } else if (!state.rooms.some((r) => r.id === channelId)) {
          return;
        }

        const text = typeof msg.text === 'string' ? msg.text.slice(0, 2000) : '';
        const rawAttachments = Array.isArray(msg.attachments) ? msg.attachments : [];
        const validAttachments = rawAttachments
          .map((a) => {
            const id = safeString((a as Record<string, unknown>)?.id, 80);
            const rec = state.files[id];
            if (!rec) return null;
            return {
              id: rec.id,
              originalName: rec.originalName,
              mimeType: rec.mimeType,
              size: rec.size,
              url: rec.url,
              isImage: rec.isImage,
              isAudio: rec.isAudio,
              isVideo: rec.isVideo,
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
          .slice(0, 6);

        if (!text.trim() && validAttachments.length === 0) return;

        const fmt = (msg.formatting || {}) as Record<string, unknown>;
        const message: StoredMessage = {
          id: safeString(msg.id, 80) || crypto.randomUUID(),
          channelId,
          kind: 'text',
          senderId: conn.user.id,
          senderName: conn.user.name,
          senderAvatar: conn.user.avatar,
          senderColor: conn.user.color,
          text,
          formatting: {
            bold: Boolean(fmt.bold),
            italic: Boolean(fmt.italic),
            color: sanitizeMessageColor(fmt.color),
          },
          attachments: validAttachments.length > 0 ? validAttachments : undefined,
          timestamp: Date.now(),
        };

        if (addMessage(channelId, message)) {
          broadcastToChannel(channelId, { type: 'message:new', message });
        }
        return;
      }

      if (type === 'buzz:send') {
        const channelId = safeString(msg.channelId, 160);
        if (!channelId) return;
        if (isDmChannel(channelId) && !getDmMembers(channelId).includes(userId)) return;

        const message: StoredMessage = {
          id: crypto.randomUUID(),
          channelId,
          kind: 'buzz',
          senderId: conn.user.id,
          senderName: conn.user.name,
          senderAvatar: conn.user.avatar,
          senderColor: conn.user.color,
          text: `${conn.user.name} sent a BUZZ!`,
          timestamp: Date.now(),
        };
        addMessage(channelId, message);
        broadcastToChannel(channelId, { type: 'message:new', message });
        broadcastToChannel(channelId, {
          type: 'buzz:received',
          channelId,
          senderId: conn.user.id,
          senderName: conn.user.name,
        });
        return;
      }

      if (type === 'typing:update') {
        const channelId = safeString(msg.channelId, 160);
        const isTyping = Boolean(msg.isTyping);
        if (!channelId) return;
        broadcastToChannel(
          channelId,
          {
            type: 'typing:changed',
            channelId,
            userId: conn.user.id,
            name: conn.user.name,
            isTyping,
          },
          userId
        );
        return;
      }

      if (type === 'emoticon:create') {
        const rawCode = safeString(msg.code, 24).toLowerCase().replace(/[^a-z0-9_]/g, '');
        const label = safeString(msg.label, 32) || rawCode;
        const dataUrl = typeof msg.dataUrl === 'string' ? msg.dataUrl.trim() : '';

        if (rawCode.length < 2) {
          sendJson(ws, { type: 'error', message: 'Shortcode must be at least 2 letters or numbers.' });
          return;
        }
        if (
          !/^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(dataUrl) ||
          dataUrl.length > 750_000
        ) {
          sendJson(ws, {
            type: 'error',
            message: 'Emoticon must be a PNG, JPG, GIF, or WebP image under 500 KB.',
          });
          return;
        }

        // Replace existing with same shortcode or append
        const existingIdx = state.customEmoticons.findIndex((e) => e.code === rawCode);
        const emoticon: StoredEmoticon = {
          id: existingIdx >= 0 ? state.customEmoticons[existingIdx].id : crypto.randomUUID(),
          code: rawCode,
          label,
          dataUrl,
          createdBy: conn.user.id,
          createdByName: conn.user.name,
          createdAt: Date.now(),
        };

        if (existingIdx >= 0) {
          state.customEmoticons[existingIdx] = emoticon;
        } else {
          state.customEmoticons.push(emoticon);
        }
        scheduleSave();
        broadcastAll({ type: 'emoticon:created', emoticon });
        return;
      }

      if (type === 'emoticon:delete') {
        const id = safeString(msg.id, 80);
        const idx = state.customEmoticons.findIndex((e) => e.id === id);
        if (idx === -1) return;
        state.customEmoticons.splice(idx, 1);
        scheduleSave();
        broadcastAll({ type: 'emoticon:deleted', id });
        return;
      }

      // Voice & video conference WebRTC signaling
      if (type === 'voice:join') {
        const channelId = safeString(msg.channelId, 160);
        if (!channelId) return;
        removeUserFromAllVoiceRooms(userId);
        if (!voiceRooms.has(channelId)) voiceRooms.set(channelId, new Map());
        const roomMembers = voiceRooms.get(channelId)!;
        const existingPeerIds = Array.from(roomMembers.keys());
        roomMembers.set(userId, {
          muted: Boolean(msg.muted),
          deafened: Boolean(msg.deafened),
          videoEnabled: Boolean(msg.videoEnabled),
          screenSharing: Boolean(msg.screenSharing),
        });

        // Tell the joiner who is already in the call/conference so joiner initiates offers
        sendJson(ws, {
          type: 'voice:peers',
          channelId,
          peerIds: existingPeerIds,
        });

        // Notify existing peers
        for (const peerId of existingPeerIds) {
          const peer = clients.get(peerId);
          if (peer) {
            sendJson(peer.ws, {
              type: 'voice:user-joined',
              channelId,
              userId,
              name: conn.user.name,
              avatar: conn.user.avatar,
            });
          }
        }
        broadcastVoiceState();
        return;
      }

      if (type === 'voice:leave') {
        removeUserFromAllVoiceRooms(userId);
        return;
      }

      if (type === 'voice:mute') {
        const channelId = safeString(msg.channelId, 160);
        const roomMembers = voiceRooms.get(channelId);
        if (roomMembers && roomMembers.has(userId)) {
          const prev = roomMembers.get(userId)!;
          roomMembers.set(userId, {
            muted: typeof msg.muted === 'boolean' ? msg.muted : prev.muted,
            deafened: typeof msg.deafened === 'boolean' ? msg.deafened : prev.deafened,
            videoEnabled:
              typeof msg.videoEnabled === 'boolean' ? msg.videoEnabled : prev.videoEnabled,
            screenSharing:
              typeof msg.screenSharing === 'boolean' ? msg.screenSharing : prev.screenSharing,
          });
          broadcastVoiceState();
        }
        return;
      }

      if (type === 'voice:signal') {
        const targetUserId = safeString(msg.targetUserId, 80);
        const channelId = safeString(msg.channelId, 160);
        const target = clients.get(targetUserId);
        if (!target) return;
        sendJson(target.ws, {
          type: 'voice:signal',
          channelId,
          fromUserId: userId,
          signal: msg.signal,
        });
        return;
      }

      if (type === 'voice:invite') {
        const targetUserId = safeString(msg.targetUserId, 80);
        const channelId = safeString(msg.channelId, 160);
        const callMode = msg.callMode === 'video' ? 'video' : 'audio';
        const target = clients.get(targetUserId);
        if (!target) return;
        sendJson(target.ws, {
          type: 'voice:incoming-call',
          fromUserId: userId,
          fromUserName: conn.user.name,
          fromUserAvatar: conn.user.avatar,
          channelId,
          callMode,
        });
        return;
      }

      // Temporary Glympse-style live GPS location sharing
      if (type === 'glimpse:start') {
        const lat = Number(msg.lat);
        const lng = Number(msg.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
          sendJson(ws, { type: 'error', message: 'Invalid GPS coordinates.' });
          return;
        }
        const durationMinRaw = Number(msg.durationMinutes || 30);
        const durationMinutes = Math.max(5, Math.min(120, Number.isFinite(durationMinRaw) ? durationMinRaw : 30));
        const now = Date.now();
        const expiresAt = now + durationMinutes * 60_000;
        const note = safeString(msg.note, 80) || 'Sharing live location';
        const channelId = safeString(msg.channelId, 160) || conn.user.activeRoomId || 'general';
        const accuracy = Number.isFinite(Number(msg.accuracy)) ? Number(msg.accuracy) : undefined;
        const speed = msg.speed !== null && msg.speed !== undefined && Number.isFinite(Number(msg.speed)) ? Number(msg.speed) : null;
        const heading = msg.heading !== null && msg.heading !== undefined && Number.isFinite(Number(msg.heading)) ? Number(msg.heading) : null;

        glimpses.set(userId, {
          userId,
          name: conn.user.name,
          avatar: conn.user.avatar,
          color: conn.user.color,
          lat,
          lng,
          accuracy,
          speed,
          heading,
          note,
          channelId,
          startedAt: now,
          expiresAt,
          updatedAt: now,
          trail: [{ lat, lng }],
        });
        broadcastGlimpses();

        const locMsg: StoredMessage = {
          id: crypto.randomUUID(),
          channelId,
          kind: 'location',
          senderId: conn.user.id,
          senderName: conn.user.name,
          senderAvatar: conn.user.avatar,
          senderColor: conn.user.color,
          text: note,
          location: { lat, lng, note, expiresAt },
          timestamp: now,
        };
        if (addMessage(channelId, locMsg)) {
          broadcastToChannel(channelId, { type: 'message:new', message: locMsg });
        }
        return;
      }

      if (type === 'glimpse:update') {
        const existing = glimpses.get(userId);
        if (!existing) return;
        const lat = Number(msg.lat);
        const lng = Number(msg.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
          return;
        }
        existing.lat = lat;
        existing.lng = lng;
        existing.updatedAt = Date.now();
        existing.name = conn.user.name;
        existing.avatar = conn.user.avatar;
        if (Number.isFinite(Number(msg.accuracy))) existing.accuracy = Number(msg.accuracy);
        if (msg.speed !== null && msg.speed !== undefined && Number.isFinite(Number(msg.speed))) {
          existing.speed = Number(msg.speed);
        }
        if (msg.heading !== null && msg.heading !== undefined && Number.isFinite(Number(msg.heading))) {
          existing.heading = Number(msg.heading);
        }
        const last = existing.trail[existing.trail.length - 1];
        if (!last || Math.abs(last.lat - lat) > 0.00005 || Math.abs(last.lng - lng) > 0.00005) {
          existing.trail.push({ lat, lng });
          if (existing.trail.length > 40) existing.trail = existing.trail.slice(-40);
        }
        broadcastGlimpses();
        return;
      }

      if (type === 'glimpse:stop') {
        if (glimpses.delete(userId)) {
          broadcastGlimpses();
        }
        return;
      }

      // Synchronized YouTube Watch Together lounge
      if (type === 'yt:play' || type === 'yt:queue') {
        const channelId = safeString(msg.channelId, 160) || conn.user.activeRoomId || 'general';
        if (isDmChannel(channelId) && !getDmMembers(channelId).includes(userId)) return;
        const rawVideo = (msg.video || {}) as Record<string, unknown>;
        const videoId = safeString(rawVideo.videoId, 20);
        if (!YT_ID_REGEX.test(videoId)) return;

        const item: StoredYouTubeVideo = {
          id: crypto.randomUUID(),
          videoId,
          title: safeString(rawVideo.title, 140) || `YouTube Video (${videoId})`,
          author: safeString(rawVideo.author, 80) || 'YouTube',
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          addedBy: conn.user.id,
          addedByName: conn.user.name,
          addedAt: Date.now(),
        };

        const ytRoom = getOrCreateYtRoom(channelId);
        const removeQueueId = safeString(msg.removeQueueId, 80);
        if (removeQueueId) {
          ytRoom.queue = ytRoom.queue.filter((q) => q.id !== removeQueueId);
        }

        if (type === 'yt:play' || !ytRoom.current) {
          ytRoom.current = item;
          ytRoom.playing = true;
          ytRoom.positionSec = 0;
          ytRoom.updatedAt = Date.now();
        } else {
          ytRoom.queue.push(item);
          if (ytRoom.queue.length > 25) ytRoom.queue = ytRoom.queue.slice(0, 25);
        }
        broadcastYouTubeState(channelId);
        return;
      }

      if (type === 'yt:control') {
        const channelId = safeString(msg.channelId, 160) || conn.user.activeRoomId || 'general';
        const ytRoom = ytRooms.get(channelId);
        if (!ytRoom || !ytRoom.current) return;
        const playing = Boolean(msg.playing);
        const pos = Number(msg.positionSec);
        ytRoom.playing = playing;
        if (Number.isFinite(pos) && pos >= 0) ytRoom.positionSec = pos;
        ytRoom.updatedAt = Date.now();
        broadcastYouTubeState(channelId);
        return;
      }

      if (type === 'yt:next') {
        const channelId = safeString(msg.channelId, 160) || conn.user.activeRoomId || 'general';
        const ytRoom = ytRooms.get(channelId);
        if (!ytRoom) return;
        const nextItem = ytRoom.queue.shift() || null;
        ytRoom.current = nextItem;
        ytRoom.playing = Boolean(nextItem);
        ytRoom.positionSec = 0;
        ytRoom.updatedAt = Date.now();
        broadcastYouTubeState(channelId);
        return;
      }

      if (type === 'yt:queue:remove') {
        const channelId = safeString(msg.channelId, 160) || conn.user.activeRoomId || 'general';
        const itemId = safeString(msg.itemId, 80);
        const ytRoom = ytRooms.get(channelId);
        if (!ytRoom || !itemId) return;
        ytRoom.queue = ytRoom.queue.filter((q) => q.id !== itemId);
        broadcastYouTubeState(channelId);
        return;
      }

      if (type === 'yt:clear') {
        const channelId = safeString(msg.channelId, 160) || conn.user.activeRoomId || 'general';
        ytRooms.delete(channelId);
        broadcastYouTubeState(channelId);
        return;
      }
    });

    ws.on('close', () => {
      if (userId) {
        const current = clients.get(userId);
        if (current && current.ws === ws) {
          clients.delete(userId);
          removeUserFromAllVoiceRooms(userId);
          if (glimpses.delete(userId)) {
            broadcastGlimpses();
          }
          broadcastPresence();
        }
      }
    });
  });

  // Keepalive ping and expired Glimpse cleanup
  const interval = setInterval(() => {
    for (const [uid, conn] of clients.entries()) {
      if (!conn.alive) {
        conn.ws.terminate();
        clients.delete(uid);
        removeUserFromAllVoiceRooms(uid);
        glimpses.delete(uid);
        broadcastPresence();
        continue;
      }
      conn.alive = false;
      conn.ws.ping();
    }
    const before = glimpses.size;
    getActiveGlimpses();
    if (glimpses.size !== before) broadcastGlimpses();
  }, 15_000);

  wss.on('close', () => clearInterval(interval));

  // Vite middleware (dev) or static dist serving (prod)
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8's @vite/client still invokes transport.connect() against port 24678
    // even when hmr/ws are false in middleware mode; keep all client exports
    // (updateStyle, removeStyle, injectQuery, etc.) intact while skipping the
    // dead HMR socket so the app's own /ws server runs error-free.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in middleware mode */'
          )
          .replace('wsTransport.send(data);', '/* HMR send disabled in middleware mode */');
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`The T Messenger listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
