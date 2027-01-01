export type PresenceStatus = 'available' | 'busy' | 'away' | 'invisible';

export interface LinkedProfiles {
  grindr?: string;
  yahoo?: string;
  hotmail?: string;
  youtube?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  avatar: string;
  status: PresenceStatus;
  statusMessage: string;
  color: string;
  activeRoomId?: string;
  linkedProfiles?: LinkedProfiles;
}

export interface ChatRoom {
  id: string;
  name: string;
  category: string;
  topic: string;
  voicePreferred: boolean;
  createdBy: string;
  createdAt: number;
}

export interface FileAttachment {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  isImage: boolean;
  isAudio: boolean;
  isVideo: boolean;
}

export interface MessageFormatting {
  bold?: boolean;
  italic?: boolean;
  color?: string;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  kind: 'text' | 'buzz' | 'system' | 'location';
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderColor: string;
  text: string;
  formatting?: MessageFormatting;
  attachments?: FileAttachment[];
  location?: {
    lat: number;
    lng: number;
    note: string;
    expiresAt: number;
  };
  timestamp: number;
}

export interface CustomEmoticon {
  id: string;
  code: string; // e.g. "partyhat" -> rendered for :partyhat:
  label: string;
  dataUrl: string;
  createdBy: string;
  createdByName: string;
  createdAt: number;
}

export interface VoiceParticipant {
  userId: string;
  name: string;
  avatar: string;
  muted: boolean;
  deafened: boolean;
  videoEnabled?: boolean;
  screenSharing?: boolean;
}

export interface VoiceRoomState {
  channelId: string;
  participants: VoiceParticipant[];
}

export interface IncomingCallEvent {
  fromUserId: string;
  fromUserName: string;
  fromUserAvatar: string;
  channelId: string;
  callMode?: 'audio' | 'video';
}

export interface TypingUser {
  userId: string;
  name: string;
  channelId: string;
}

export interface GalleryPhoto {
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

export const GALLERY_ALBUMS = ['Moments', 'Portraits', 'Art', 'Rooms', 'Edited'] as const;

export interface GlimpseShare {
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

export interface YouTubeVideoItem {
  id: string;
  videoId: string;
  title: string;
  author: string;
  thumbnail: string;
  addedBy: string;
  addedByName: string;
  addedAt: number;
}

export interface YouTubeRoomState {
  channelId: string;
  current: YouTubeVideoItem | null;
  queue: YouTubeVideoItem[];
  playing: boolean;
  positionSec: number;
  updatedAt: number;
}

export function getDmChannelId(userA: string, userB: string): string {
  return [userA, userB].sort().join('__').replace(/^/, 'dm:');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export const AVATAR_PRESETS = [
  {
    id: 'ho',
    label: 'HO Icon',
    url: '/src/assets/images/avatar_ho_icon_1798688075425.jpg',
  },
  {
    id: 'g',
    label: 'G Icon',
    url: '/src/assets/images/avatar_g_icon_1798688075702.jpg',
  },
  {
    id: 'og',
    label: 'OG Icon',
    url: '/src/assets/images/avatar_og_icon_1798688075148.jpg',
  },
  {
    id: 'p',
    label: 'P Icon',
    url: '/src/assets/images/avatar_p_icon_1798688077612.jpg',
  },
];

export const NAME_COLORS = [
  '#E0BE5D', // Champagne Gold
  '#7DD3C8', // Soft Jade
  '#93C5FD', // Mist Blue
  '#F5B971', // Warm Amber
  '#FDA4AF', // Dusty Rose
  '#C4B5FD', // Pale Lavender
  '#86EFAC', // Soft Sage
  '#D6C7B2', // Warm Sand
];

export const MESSAGE_COLORS = [
  { label: 'Default', value: '' },
  { label: 'Gold', value: '#E0BE5D' },
  { label: 'Ivory', value: '#F3EFE6' },
  { label: 'Jade', value: '#7DD3C8' },
  { label: 'Sky', value: '#93C5FD' },
  { label: 'Rose', value: '#FDA4AF' },
];

export const STATUS_META: Record<
  PresenceStatus,
  { label: string; dotColor: string; textClass: string }
> = {
  available: {
    label: 'Available',
    dotColor: '#34D399',
    textClass: 'text-emerald-400',
  },
  busy: {
    label: 'Busy',
    dotColor: '#F87171',
    textClass: 'text-rose-400',
  },
  away: {
    label: 'Away',
    dotColor: '#E0BE5D',
    textClass: 'text-[#E0BE5D]',
  },
  invisible: {
    label: 'Invisible',
    dotColor: '#8B8578',
    textClass: 'text-[#A8A399]',
  },
};

export const STATUS_PRESETS = [
  'Listening to late-night playlists',
  'Grabbing a cup of coffee',
  'Heads down building something new',
  'Available to chat or hop on voice',
  'Be right back in a few',
];
