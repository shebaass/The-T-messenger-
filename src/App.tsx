import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Check,
  Download,
  FileText,
  Hash,
  Headphones,
  HeadphoneOff,
  Image as ImageIcon,
  Italic,
  Link2,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  Navigation,
  Palette,
  PanelRight,
  Paperclip,
  PhoneCall,
  PhoneOff,
  Plus,
  Send,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Tv,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  formatFileSize,
  formatTime,
  getDmChannelId,
  MESSAGE_COLORS,
  STATUS_META,
  STATUS_PRESETS,
  type ChatMessage,
  type ChatRoom,
  type CustomEmoticon,
  type FileAttachment,
  type GalleryPhoto,
  type GlimpseShare,
  type IncomingCallEvent,
  type LinkedProfiles,
  type PresenceStatus,
  type UserProfile,
  type VoiceRoomState,
  type YouTubeRoomState,
} from './types';
import { BUILT_IN_EMOTICONS, renderTextWithEmoticons } from './emoticons';
import { extractYouTubeIdsFromText } from './youtube';
import { playBuzzSound, playMessageSound } from './sound';
import { useVoiceChat } from './useVoiceChat';
import { Avatar } from './components/Avatar';
import { AgeGateModal, isAgeVerified } from './components/AgeGateModal';
import { SignInModal } from './components/SignInModal';
import { EmoticonStudioModal } from './components/EmoticonStudioModal';
import { CreateRoomModal } from './components/CreateRoomModal';
import { EmoticonPicker } from './components/EmoticonPicker';
import { PhotoGallery } from './components/PhotoGallery';
import { PhotoStudio } from './components/PhotoStudio';
import { LiveGpsView } from './components/LiveGpsView';
import { YouTubeView } from './components/YouTubeView';
import { ChatYouTubeCard } from './components/ChatYouTubeCard';
import {
  countLinkedProfiles,
  EditLinkedProfilesModal,
  LinkedProfileChips,
  MemberProfileModal,
} from './components/LinkedProfilesModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { VideoConferenceView } from './components/VideoConferenceView';
import {
  auth,
  loadSavedUserProfile,
  signOutGoogle,
  updateSavedUserProfile,
} from './firebase';
import {
  appendCachedMessage,
  loadAllCachedMessages,
  saveChannelMessages,
} from './messageCache';

function getInitialRoomFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get('room') || 'general';
}

function getWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export default function App() {
  // User profile stored per-tab in sessionStorage so opening a second tab
  // lets you sign in with a different handle to test real-time multi-user chat.
  const [self, setSelf] = useState<UserProfile | null>(() => {
    try {
      const saved = sessionStorage.getItem('yodel_profile');
      return saved ? (JSON.parse(saved) as UserProfile) : null;
    } catch {
      return null;
    }
  });

  const [ageVerified, setAgeVerified] = useState<boolean>(() => isAgeVerified());
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<User | null>(null);

  const [connectionState, setConnectionState] = useState<'connecting' | 'connected' | 'offline'>('offline');
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [roomCounts, setRoomCounts] = useState<Record<string, number>>({});
  const [onlineUsers, setOnlineUsers] = useState<UserProfile[]>([]);
  const [customEmoticons, setCustomEmoticons] = useState<CustomEmoticon[]>([]);
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>([]);
  const [glimpses, setGlimpses] = useState<GlimpseShare[]>([]);
  const [youtubeRooms, setYoutubeRooms] = useState<Record<string, YouTubeRoomState>>({});
  const [voiceRooms, setVoiceRooms] = useState<VoiceRoomState[]>([]);
  const [messagesByChannel, setMessagesByChannel] = useState<Record<string, ChatMessage[]>>(() =>
    loadAllCachedMessages()
  );
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [typingByChannel, setTypingByChannel] = useState<Record<string, Record<string, string>>>({});

  // Active conversation (either room id or dm:<u1>__<u2>)
  const [activeChannelId, setActiveChannelId] = useState<string>(getInitialRoomFromUrl);
  const [dmPeers, setDmPeers] = useState<Record<string, UserProfile>>({});

  // Workspace view & cross-view state
  const [activeView, setActiveView] = useState<
    'chat' | 'gallery' | 'studio' | 'gps' | 'youtube' | 'video'
  >('chat');
  const [studioSourcePhoto, setStudioSourcePhoto] = useState<GalleryPhoto | null>(null);
  const [gpsFocusUserId, setGpsFocusUserId] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // UI chrome state
  const [sidebarTab, setSidebarTab] = useState<'rooms' | 'people'>('rooms');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(true);
  const [rightTab, setRightTab] = useState<'members' | 'files'>('members');
  const [emoticonPickerOpen, setEmoticonPickerOpen] = useState(false);
  const [emoticonStudioOpen, setEmoticonStudioOpen] = useState(false);
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [editLinksOpen, setEditLinksOpen] = useState(false);
  const [inspectMember, setInspectMember] = useState<UserProfile | null>(null);
  const [statusPresetsOpen, setStatusPresetsOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [buzzing, setBuzzing] = useState(false);
  const [incomingCall, setIncomingCall] = useState<IncomingCallEvent | null>(null);
  const [lightboxImage, setLightboxImage] = useState<FileAttachment | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Composer state
  const [draft, setDraft] = useState('');
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  const [textColor, setTextColor] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<FileAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  // Inline status message edit draft
  const [statusDraft, setStatusDraft] = useState(self?.statusMessage || '');

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const activeChannelRef = useRef(activeChannelId);
  const selfRef = useRef(self);
  const soundEnabledRef = useRef(soundEnabled);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const isTypingSentRef = useRef(false);
  const voiceHandlerRef = useRef<(msg: Record<string, unknown>) => void>(() => {});

  useEffect(() => {
    activeChannelRef.current = activeChannelId;
  }, [activeChannelId]);

  useEffect(() => {
    selfRef.current = self;
  }, [self]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Restore saved Google profile when Remember Me (or current session) is active
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      if (!user) {
        setPendingGoogleUser(null);
        setAuthChecking(false);
        return;
      }

      try {
        const saved = await loadSavedUserProfile(user.uid);
        if (!active) return;
        if (saved) {
          const fullProfile: UserProfile = {
            id: saved.id,
            name: saved.name,
            avatar: saved.avatar,
            status: saved.status,
            statusMessage: saved.statusMessage,
            color: saved.color,
            linkedProfiles: saved.linkedProfiles,
            activeRoomId: getInitialRoomFromUrl(),
          };
          setPendingGoogleUser(null);
          setSelf(fullProfile);
          setStatusDraft(fullProfile.statusMessage);
          sessionStorage.setItem('yodel_profile', JSON.stringify(fullProfile));
        } else {
          setPendingGoogleUser(user);
        }
      } catch (err) {
        console.error('Failed to load Google profile:', err);
        setPendingGoogleUser(user);
      } finally {
        if (active) setAuthChecking(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => {
      setToast((prev) => (prev === text ? null : prev));
    }, 3200);
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const voice = useVoiceChat({
    selfId: self?.id || '',
    sendWs,
    soundEnabled,
  });

  useEffect(() => {
    voiceHandlerRef.current = voice.handleVoiceEvent;
  }, [voice.handleVoiceEvent]);

  // WebSocket lifecycle with automatic reconnection & state reconciliation
  useEffect(() => {
    if (!self) return;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      setConnectionState('connecting');
      const socket = new WebSocket(getWsUrl());
      wsRef.current = socket;

      socket.onopen = () => {
        if (disposed) {
          socket.close();
          return;
        }
        setConnectionState('connected');
        const profile = selfRef.current;
        if (profile) {
          const ch = activeChannelRef.current;
          socket.send(
            JSON.stringify({
              type: 'auth:join',
              user: profile,
              roomId: ch.startsWith('dm:') ? getInitialRoomFromUrl() : ch,
            })
          );
          if (ch.startsWith('dm:')) {
            socket.send(JSON.stringify({ type: 'dm:open', channelId: ch }));
          }
        }
      };

      socket.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = String(msg.type || '');

        if (type === 'sync:init') {
          const srvRooms = (msg.rooms || []) as ChatRoom[];
          const srvActiveRoom = String(msg.activeRoomId || 'general');
          setRooms(srvRooms);
          setRoomCounts((msg.roomCounts || {}) as Record<string, number>);
          setOnlineUsers((msg.users || []) as UserProfile[]);
          setCustomEmoticons((msg.customEmoticons || []) as CustomEmoticon[]);
          setGalleryPhotos((msg.galleryPhotos || []) as GalleryPhoto[]);
          setGlimpses((msg.glimpses || []) as GlimpseShare[]);
          const ytList = (msg.youtubeRooms || []) as YouTubeRoomState[];
          const ytMap: Record<string, YouTubeRoomState> = {};
          for (const item of ytList) ytMap[item.channelId] = item;
          setYoutubeRooms(ytMap);
          setVoiceRooms((msg.voiceRooms || []) as VoiceRoomState[]);
          const initMessages = (msg.messages || []) as ChatMessage[];
          saveChannelMessages(srvActiveRoom, initMessages);
          setMessagesByChannel((prev) => ({
            ...prev,
            [srvActiveRoom]: initMessages,
          }));
          if (!activeChannelRef.current.startsWith('dm:')) {
            setActiveChannelId(srvActiveRoom);
          }
          return;
        }

        if (type === 'presence:sync') {
          const users = (msg.users || []) as UserProfile[];
          setOnlineUsers(users);
          setRoomCounts((msg.roomCounts || {}) as Record<string, number>);
          // Refresh cached DM peer info
          setDmPeers((prev) => {
            const next = { ...prev };
            for (const u of users) next[u.id] = u;
            return next;
          });
          return;
        }

        if (type === 'room:created') {
          const room = msg.room as ChatRoom;
          setRooms((prev) => (prev.some((r) => r.id === room.id) ? prev : [...prev, room]));
          return;
        }

        if (type === 'channel:messages') {
          const channelId = String(msg.channelId || '');
          const list = (msg.messages || []) as ChatMessage[];
          saveChannelMessages(channelId, list);
          setMessagesByChannel((prev) => ({ ...prev, [channelId]: list }));
          return;
        }

        if (type === 'message:new') {
          const incoming = msg.message as ChatMessage;
          appendCachedMessage(incoming.channelId, incoming);
          setMessagesByChannel((prev) => {
            const current = prev[incoming.channelId] || [];
            if (current.some((m) => m.id === incoming.id)) return prev;
            return { ...prev, [incoming.channelId]: [...current, incoming] };
          });

          const isSelf = incoming.senderId === selfRef.current?.id;
          if (!isSelf && incoming.kind === 'text' && soundEnabledRef.current) {
            playMessageSound();
          }

          if (incoming.channelId !== activeChannelRef.current && !isSelf) {
            setUnreadCounts((prev) => ({
              ...prev,
              [incoming.channelId]: (prev[incoming.channelId] || 0) + 1,
            }));
          }
          return;
        }

        if (type === 'buzz:received') {
          const channelId = String(msg.channelId || '');
          if (channelId === activeChannelRef.current) {
            setBuzzing(true);
            window.setTimeout(() => setBuzzing(false), 520);
          }
          if (soundEnabledRef.current) playBuzzSound();
          if (msg.senderId !== selfRef.current?.id) {
            showToast(`${String(msg.senderName || 'Someone')} sent a BUZZ!`);
          }
          return;
        }

        if (type === 'typing:changed') {
          const channelId = String(msg.channelId || '');
          const userId = String(msg.userId || '');
          const name = String(msg.name || '');
          const isTyping = Boolean(msg.isTyping);
          setTypingByChannel((prev) => {
            const nextMap = { ...(prev[channelId] || {}) };
            if (isTyping) nextMap[userId] = name;
            else delete nextMap[userId];
            return { ...prev, [channelId]: nextMap };
          });
          return;
        }

        if (type === 'emoticon:created') {
          const em = msg.emoticon as CustomEmoticon;
          setCustomEmoticons((prev) => {
            const idx = prev.findIndex((x) => x.id === em.id || x.code === em.code);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = em;
              return copy;
            }
            return [...prev, em];
          });
          return;
        }

        if (type === 'emoticon:deleted') {
          const id = String(msg.id || '');
          setCustomEmoticons((prev) => prev.filter((x) => x.id !== id));
          return;
        }

        if (type === 'gallery:added') {
          const photo = msg.photo as GalleryPhoto;
          setGalleryPhotos((prev) => (prev.some((p) => p.id === photo.id) ? prev : [photo, ...prev]));
          return;
        }

        if (type === 'gallery:updated') {
          const photo = msg.photo as GalleryPhoto;
          setGalleryPhotos((prev) => prev.map((p) => (p.id === photo.id ? photo : p)));
          return;
        }

        if (type === 'gallery:deleted') {
          const id = String(msg.id || '');
          setGalleryPhotos((prev) => prev.filter((p) => p.id !== id));
          return;
        }

        if (type === 'glimpse:sync') {
          setGlimpses((msg.glimpses || []) as GlimpseShare[]);
          return;
        }

        if (type === 'yt:sync') {
          const st = msg.state as YouTubeRoomState | undefined;
          if (st?.channelId) {
            setYoutubeRooms((prev) => ({ ...prev, [st.channelId]: st }));
          }
          return;
        }

        if (type === 'voice:sync') {
          setVoiceRooms((msg.voiceRooms || []) as VoiceRoomState[]);
          return;
        }

        if (
          type === 'voice:peers' ||
          type === 'voice:user-joined' ||
          type === 'voice:user-left' ||
          type === 'voice:signal'
        ) {
          voiceHandlerRef.current(msg);
          return;
        }

        if (type === 'voice:incoming-call') {
          setIncomingCall({
            fromUserId: String(msg.fromUserId || ''),
            fromUserName: String(msg.fromUserName || 'Someone'),
            fromUserAvatar: String(msg.fromUserAvatar || ''),
            channelId: String(msg.channelId || ''),
            callMode: msg.callMode === 'video' ? 'video' : 'audio',
          });
          if (soundEnabledRef.current) playBuzzSound();
          return;
        }

        if (type === 'error' && msg.message) {
          showToast(String(msg.message));
        }
      };

      socket.onclose = () => {
        if (disposed) return;
        setConnectionState('offline');
        reconnectTimerRef.current = window.setTimeout(connect, 1800);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [self?.id, showToast]);

  // Derived active channel context
  const isDm = activeChannelId.startsWith('dm:');
  const activeRoom = useMemo(
    () => (isDm ? undefined : rooms.find((r) => r.id === activeChannelId)),
    [isDm, rooms, activeChannelId]
  );

  const activeDmPeer = useMemo(() => {
    if (!isDm || !self) return undefined;
    const parts = activeChannelId.slice(3).split('__');
    const peerId = parts.find((id) => id !== self.id) || parts[0];
    return onlineUsers.find((u) => u.id === peerId) || dmPeers[peerId];
  }, [isDm, activeChannelId, self, onlineUsers, dmPeers]);

  const activeMessages = useMemo(
    () => messagesByChannel[activeChannelId] || [],
    [messagesByChannel, activeChannelId]
  );

  const activeFiles = useMemo(() => {
    const items: Array<{ attachment: FileAttachment; senderName: string; timestamp: number }> = [];
    for (const m of activeMessages) {
      if (m.attachments) {
        for (const a of m.attachments) {
          items.push({ attachment: a, senderName: m.senderName, timestamp: m.timestamp });
        }
      }
    }
    return items.reverse();
  }, [activeMessages]);

  const activeVoiceRoom = useMemo(
    () => voiceRooms.find((vr) => vr.channelId === activeChannelId),
    [voiceRooms, activeChannelId]
  );

  const roomMembers = useMemo(() => {
    if (isDm) {
      return [self, activeDmPeer].filter((u): u is UserProfile => Boolean(u));
    }
    return onlineUsers.filter((u) => u.activeRoomId === activeChannelId);
  }, [isDm, self, activeDmPeer, onlineUsers, activeChannelId]);

  const activeTypers = useMemo(() => {
    const map = typingByChannel[activeChannelId] || {};
    return Object.values(map);
  }, [typingByChannel, activeChannelId]);

  // Rooms grouped by category
  const groupedRooms = useMemo(() => {
    const groups: Record<string, ChatRoom[]> = {};
    for (const room of rooms) {
      if (!groups[room.category]) groups[room.category] = [];
      groups[room.category].push(room);
    }
    return Object.entries(groups);
  }, [rooms]);

  // Scroll message list to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, activeChannelId]);

  // Shortcode autocomplete popup when typing `:abc`
  const shortcodeSuggestions = useMemo(() => {
    const match = draft.match(/(?:^|\s):([a-z0-9_]{1,20})$/i);
    if (!match) return [];
    const query = match[1].toLowerCase();
    const customMatches = customEmoticons
      .filter((c) => c.code.includes(query) || c.label.toLowerCase().includes(query))
      .map((c) => ({
        code: `:${c.code}:`,
        label: c.label,
        preview: (
          <img
            src={c.dataUrl}
            alt={c.code}
            referrerPolicy="no-referrer"
            className="w-5 h-5 object-contain"
          />
        ),
      }));
    const builtInMatches = BUILT_IN_EMOTICONS.filter(
      (b) => b.code.toLowerCase().includes(query) || b.label.toLowerCase().includes(query)
    ).map((b) => ({
      code: b.code,
      label: b.label,
      preview: b.render(20),
    }));
    return [...customMatches, ...builtInMatches].slice(0, 6);
  }, [draft, customEmoticons]);

  // Handlers
  const handleSignIn = (profile: Omit<UserProfile, 'activeRoomId'>) => {
    const fullProfile: UserProfile = { ...profile, activeRoomId: getInitialRoomFromUrl() };
    sessionStorage.setItem('yodel_profile', JSON.stringify(fullProfile));
    setSelf(fullProfile);
    setStatusDraft(fullProfile.statusMessage);
  };

  const handleGoogleProfileReady = (
    profile: Omit<UserProfile, 'activeRoomId'>,
    rememberMe: boolean
  ) => {
    setPendingGoogleUser(null);
    handleSignIn(profile);
    showToast(rememberMe ? 'Signed in — remembered on this device' : 'Signed in for this session');
  };

  const handleSignOut = async () => {
    voice.leaveVoice();
    wsRef.current?.close();
    sessionStorage.removeItem('yodel_profile');
    setSelf(null);
    setPendingGoogleUser(null);
    setOnlineUsers([]);
    setUnreadCounts({});
    if (firebaseUser) {
      await signOutGoogle().catch(() => {});
    }
  };

  const updateProfile = useCallback(
    (
      patch: Partial<
        Pick<UserProfile, 'status' | 'statusMessage' | 'name' | 'color' | 'linkedProfiles'>
      >
    ) => {
      setSelf((prev) => {
        if (!prev) return prev;
        const next = { ...prev, ...patch };
        sessionStorage.setItem('yodel_profile', JSON.stringify(next));
        return next;
      });
      sendWs({ type: 'user:update', ...patch });
      if (firebaseUser && auth.currentUser) {
        updateSavedUserProfile(firebaseUser.uid, patch).catch((err) => {
          console.error('Could not sync profile update to Firestore:', err);
        });
      }
    },
    [firebaseUser, sendWs]
  );

  const joinRoom = (roomId: string) => {
    setActiveChannelId(roomId);
    setActiveView('chat');
    setUnreadCounts((prev) => ({ ...prev, [roomId]: 0 }));
    setMobileMenuOpen(false);
    sendWs({ type: 'room:join', roomId });
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    window.history.replaceState({}, '', url.toString());
  };

  const openDm = (peer: UserProfile) => {
    if (!self || peer.id === self.id) return;
    const dmId = getDmChannelId(self.id, peer.id);
    setDmPeers((prev) => ({ ...prev, [peer.id]: peer }));
    setActiveChannelId(dmId);
    setActiveView('chat');
    setUnreadCounts((prev) => ({ ...prev, [dmId]: 0 }));
    setMobileMenuOpen(false);
    sendWs({ type: 'dm:open', channelId: dmId });
  };

  const uploadGalleryFile = async (payload: {
    file: File;
    title: string;
    caption: string;
    album: string;
  }) => {
    if (!self) return;
    const form = new FormData();
    form.append('file', payload.file);
    const upRes = await fetch('/api/upload', { method: 'POST', body: form });
    const upData = await upRes.json();
    if (!upRes.ok) throw new Error(upData.error || 'Image upload failed');

    const galRes = await fetch('/api/gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileId: upData.id,
        title: payload.title,
        caption: payload.caption,
        album: payload.album,
        uploadedBy: self.id,
        uploadedByName: self.name,
        uploadedByAvatar: self.avatar,
      }),
    });
    const galData = await galRes.json();
    if (!galRes.ok) throw new Error(galData.error || 'Could not publish to gallery');
    if (galData.photo) {
      setGalleryPhotos((prev) =>
        prev.some((p) => p.id === galData.photo.id) ? prev : [galData.photo as GalleryPhoto, ...prev]
      );
    }
    showToast('Published to Photo Gallery');
  };

  const saveStudioToGallery = async (payload: {
    blob: Blob;
    title: string;
    caption: string;
    album: string;
  }) => {
    const safeName = `${payload.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'studio-edit'}.jpg`;
    const file = new File([payload.blob], safeName, { type: payload.blob.type || 'image/jpeg' });
    await uploadGalleryFile({
      file,
      title: payload.title,
      caption: payload.caption,
      album: payload.album,
    });
  };

  const postStudioBlobToChat = async (payload: { blob: Blob; title: string }) => {
    const safeName = `${payload.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'studio-photo'}.jpg`;
    const file = new File([payload.blob], safeName, { type: payload.blob.type || 'image/jpeg' });
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/upload', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Could not share photo');
      return;
    }
    sendWs({
      type: 'message:send',
      id: crypto.randomUUID(),
      channelId: activeChannelId,
      text: payload.title ? `Shared from Photo Studio: ${payload.title}` : '',
      attachments: [data as FileAttachment],
    });
    setActiveView('chat');
    showToast('Posted to chat');
  };

  const toggleGalleryLike = async (photoId: string) => {
    if (!self) return;
    try {
      const res = await fetch(`/api/gallery/${photoId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: self.id }),
      });
      const data = await res.json();
      if (res.ok && data.photo) {
        setGalleryPhotos((prev) =>
          prev.map((p) => (p.id === photoId ? (data.photo as GalleryPhoto) : p))
        );
      }
    } catch {
      showToast('Could not update like right now.');
    }
  };

  const deleteGalleryPhoto = async (photoId: string) => {
    try {
      const res = await fetch(`/api/gallery/${photoId}`, { method: 'DELETE' });
      if (res.ok) {
        setGalleryPhotos((prev) => prev.filter((p) => p.id !== photoId));
        showToast('Photo removed from gallery');
      }
    } catch {
      showToast('Could not delete photo.');
    }
  };

  const shareGalleryPhotoToChat = (photo: GalleryPhoto) => {
    sendWs({
      type: 'message:send',
      id: crypto.randomUUID(),
      channelId: activeChannelId,
      text: photo.caption ? `${photo.title} — ${photo.caption}` : photo.title,
      attachments: [
        {
          id: photo.fileId,
          originalName: `${photo.title}.jpg`,
          mimeType: photo.mimeType,
          size: photo.size,
          url: photo.url,
          isImage: true,
          isAudio: false,
          isVideo: false,
        },
      ],
    });
    setActiveView('chat');
    showToast('Shared photo to chat');
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).slice(0, 5);
    if (files.length === 0) return;
    setUploading(true);
    try {
      for (const file of files) {
        const form = new FormData();
        form.append('file', file);
        const res = await fetch('/api/upload', { method: 'POST', body: form });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || `Failed to upload ${file.name}`);
          continue;
        }
        setPendingAttachments((prev) => [...prev, data as FileAttachment]);
      }
    } catch {
      showToast('Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const sendTyping = (isTyping: boolean) => {
    if (isTypingSentRef.current === isTyping) return;
    isTypingSentRef.current = isTyping;
    sendWs({ type: 'typing:update', channelId: activeChannelId, isTyping });
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (val.trim()) {
      sendTyping(true);
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = window.setTimeout(() => sendTyping(false), 1800);
    } else {
      sendTyping(false);
    }
  };

  const handleSend = () => {
    const text = draft.trim();
    if (!text && pendingAttachments.length === 0) return;
    if (!navigator.onLine || wsRef.current?.readyState !== WebSocket.OPEN) {
      showToast('You are offline — reconnect to send new messages.');
      return;
    }
    sendWs({
      type: 'message:send',
      id: crypto.randomUUID(),
      channelId: activeChannelId,
      text,
      formatting: {
        bold: bold || undefined,
        italic: italic || undefined,
        color: textColor || undefined,
      },
      attachments: pendingAttachments,
    });
    setDraft('');
    setPendingAttachments([]);
    setEmoticonPickerOpen(false);
    sendTyping(false);
    composerRef.current?.focus();
  };

  const handleBuzz = () => {
    sendWs({ type: 'buzz:send', channelId: activeChannelId });
  };

  const handleCopyInvite = () => {
    const url = new URL(window.location.href);
    if (!isDm) url.searchParams.set('room', activeChannelId);
    navigator.clipboard
      ?.writeText(url.toString())
      .then(() => {
        setCopiedInvite(true);
        showToast('Room invite link copied');
        window.setTimeout(() => setCopiedInvite(false), 2000);
      })
      .catch(() => showToast('Copy failed — share the URL from your address bar.'));
  };

  const handleVoiceToggle = async () => {
    if (voice.activeChannelId === activeChannelId) {
      voice.leaveVoice();
    } else {
      const ok = await voice.joinVoice(activeChannelId, { video: false });
      if (ok && isDm && activeDmPeer) {
        sendWs({
          type: 'voice:invite',
          targetUserId: activeDmPeer.id,
          channelId: activeChannelId,
          callMode: 'audio',
        });
      }
    }
  };

  const handleStartVideoCall = async (audioOnly = false) => {
    setActiveView('video');
    if (voice.activeChannelId === activeChannelId) return;
    const ok = await voice.joinVoice(activeChannelId, { video: !audioOnly });
    if (ok && isDm && activeDmPeer) {
      sendWs({
        type: 'voice:invite',
        targetUserId: activeDmPeer.id,
        channelId: activeChannelId,
        callMode: audioOnly ? 'audio' : 'video',
      });
    }
  };

  const insertEmoticon = (token: string) => {
    const spaced = draft && !draft.endsWith(' ') ? `${draft} ${token} ` : `${draft}${token} `;
    setDraft(spaced);
    composerRef.current?.focus();
  };

  const applyAutocomplete = (token: string) => {
    setDraft((prev) => prev.replace(/(:[a-z0-9_]{1,20})$/i, `${token} `));
    composerRef.current?.focus();
  };

  // 18+ Adults Only age gate
  if (!ageVerified) {
    return <AgeGateModal onConfirm={() => setAgeVerified(true)} />;
  }

  // Sign-in gate (Google Profiles + Remember Me, with optional guest fallback)
  if (!self) {
    const requested = getInitialRoomFromUrl();
    return (
      <SignInModal
        initialRoomName={requested !== 'general' ? `#${requested}` : undefined}
        pendingGoogleUser={pendingGoogleUser}
        authChecking={authChecking}
        onGoogleProfileReady={handleGoogleProfileReady}
        onSignInGuest={handleSignIn}
        onClearPendingGoogle={() => setPendingGoogleUser(null)}
      />
    );
  }

  const otherUsers = onlineUsers.filter((u) => u.id !== self.id);
  const totalInVoiceHere = activeVoiceRoom?.participants.length || 0;
  const selfInVoiceHere = voice.activeChannelId === activeChannelId;
  const activeChannelLabel =
    isDm && activeDmPeer ? activeDmPeer.name : `#${activeRoom?.name || activeChannelId}`;
  const selfLinkedCount = countLinkedProfiles(self.linkedProfiles);
  const activeYouTubeRoom = youtubeRooms[activeChannelId];

  return (
    <div className="h-[100dvh] w-screen overflow-hidden bg-[#0E0F12] flex flex-col text-[#F3EFE6]">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm shrink-0">
          This demo map has hit its shared usage limit. To keep using it with higher limits,{' '}
          <a
            href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline hover:text-amber-700"
          >
            configure your own Google Maps API key
          </a>
          .
        </div>
      )}

      <OfflineIndicator />

      <div className={`flex-1 min-h-0 flex overflow-hidden ${buzzing ? 'animate-buzz' : ''}`}>
      {/* Mobile sidebar backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/65 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Navigation Rail: Profile, Status, Chat Rooms, Online People */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[min(86vw,296px)] lg:w-[280px] shrink-0 bg-[#14161B] border-r border-[#C9A44C]/22 flex flex-col transition-transform duration-200 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] ${
          mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="h-14 px-4 border-b border-[#C9A44C]/22 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="The T"
              className="w-6 h-6 rounded-md border border-[#C9A44C]/40 shrink-0"
            />
            <span className="font-display text-base font-bold tracking-tight text-[#E8C96D] whitespace-nowrap">
              The T Messenger
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 border border-[#C9A44C]/40 text-[9px] font-bold text-[#E8C96D] shrink-0">
              18+
            </span>
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              title={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className="min-w-[40px] min-h-[40px] lg:min-w-0 lg:min-h-0 p-2 lg:p-1.5 inline-flex items-center justify-center rounded-lg text-[#A8A399] hover:bg-[#1E2128] hover:text-[#E8C96D]"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close sidebar"
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[#A8A399] hover:bg-[#1E2128] lg:hidden"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* User Profile & Status Message Controls */}
        <div className="p-3.5 border-b border-[#C9A44C]/18 bg-[#111318] space-y-2.5 shrink-0">
          <div className="flex items-center gap-2.5">
            <Avatar src={self.avatar} name={self.name} size={40} status={self.status} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-[#F3EFE6] truncate">{self.name}</div>
              <select
                aria-label="Presence status"
                value={self.status}
                onChange={(e) => updateProfile({ status: e.target.value as PresenceStatus })}
                className={`mt-0.5 text-xs font-medium bg-transparent cursor-pointer focus:outline-none ${
                  STATUS_META[self.status].textClass
                }`}
              >
                {(Object.keys(STATUS_META) as PresenceStatus[]).map((st) => (
                  <option key={st} value={st} className="bg-[#14161B] text-[#F3EFE6]">
                    {STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="relative">
            <input
              type="text"
              maxLength={120}
              value={statusDraft}
              onChange={(e) => setStatusDraft(e.target.value)}
              onFocus={() => setStatusPresetsOpen(true)}
              onBlur={() => {
                updateProfile({ statusMessage: statusDraft.trim() });
                window.setTimeout(() => setStatusPresetsOpen(false), 160);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
              placeholder="Set a status message..."
              className="w-full h-8 px-2.5 text-xs bg-[#0E0F12] border border-[#2C2D33] rounded-md text-[#E6E0D4] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none transition-colors"
            />
            {statusPresetsOpen && (
              <div className="absolute left-0 right-0 top-9 z-20 bg-[#181B22] border border-[#C9A44C]/35 rounded-lg shadow-2xl py-1">
                {STATUS_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setStatusDraft(preset);
                      updateProfile({ statusMessage: preset });
                      setStatusPresetsOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#D6D0C4] hover:bg-[#D4AF37]/12 hover:text-[#E8C96D] truncate"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <LinkedProfileChips profiles={self.linkedProfiles} compact />
            <button
              type="button"
              onClick={() => setEditLinksOpen(true)}
              className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-[#E0BE5D] hover:text-[#F0D685] whitespace-nowrap"
            >
              <Link2 className="w-3 h-3" />
              {selfLinkedCount > 0 ? `Links (${selfLinkedCount})` : 'Link Profiles'}
            </button>
          </div>
        </div>

        {/* Workspace Navigation: Chat / Video / Gallery / Studio / GPS / YouTube */}
        <div className="px-3 pt-2.5 pb-1 shrink-0">
          <div className="grid grid-cols-6 gap-0.5 p-1 bg-[#0E0F12] border border-[#25272E] rounded-lg">
            {([
              { id: 'chat', label: 'Chat', icon: MessageSquare },
              { id: 'video', label: 'Call', icon: Video },
              { id: 'gallery', label: 'Pics', icon: ImageIcon },
              { id: 'studio', label: 'Edit', icon: SlidersHorizontal },
              { id: 'gps', label: 'GPS', icon: Navigation },
              { id: 'youtube', label: 'YT', icon: Tv },
            ] as const).map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  title={
                    item.id === 'video'
                      ? 'Video Calls & Conferences'
                      : item.id === 'youtube'
                      ? 'YouTube Watch Together'
                      : item.id === 'gallery'
                      ? 'Photo Gallery'
                      : item.id === 'studio'
                      ? 'Photo Studio'
                      : item.label
                  }
                  className={`h-11 rounded-md flex flex-col items-center justify-center gap-0.5 text-[9px] font-medium transition-colors relative ${
                    active
                      ? 'bg-[#1F222A] text-[#E8C96D] border border-[#C9A44C]/35'
                      : 'text-[#A8A399] hover:text-[#F3EFE6] border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.id === 'video' && (totalInVoiceHere > 0 || selfInVoiceHere) && (
                    <span className="absolute top-0.5 right-0.5 min-w-[13px] h-[13px] px-0.5 rounded-full bg-emerald-500 text-[#090A0D] text-[8.5px] font-bold inline-flex items-center justify-center tabular-nums">
                      {Math.max(totalInVoiceHere, selfInVoiceHere ? 1 : 0)}
                    </span>
                  )}
                  {item.id === 'gps' && glimpses.length > 0 && (
                    <span className="absolute top-0.5 right-0.5 min-w-[13px] h-[13px] px-0.5 rounded-full bg-emerald-500 text-[#090A0D] text-[8.5px] font-bold inline-flex items-center justify-center tabular-nums">
                      {glimpses.length}
                    </span>
                  )}
                  {item.id === 'youtube' && activeYouTubeRoom?.current && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Rooms / People Switcher */}
        <div className="px-3 pt-3 pb-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-[#0E0F12] border border-[#25272E] rounded-lg">
            <button
              type="button"
              onClick={() => setSidebarTab('rooms')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 h-8 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sidebarTab === 'rooms'
                  ? 'bg-[#1F222A] text-[#E8C96D] border border-[#C9A44C]/30'
                  : 'text-[#A8A399] hover:text-[#F3EFE6]'
              }`}
            >
              <Hash className="w-3.5 h-3.5" />
              Rooms
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('people')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 h-8 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sidebarTab === 'people'
                  ? 'bg-[#1F222A] text-[#E8C96D] border border-[#C9A44C]/30'
                  : 'text-[#A8A399] hover:text-[#F3EFE6]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              People ({otherUsers.length})
            </button>
          </div>
        </div>

        {/* Scrollable List Body */}
        <div className="flex-1 overflow-y-auto messenger-scroll px-3 py-2 space-y-4">
          {sidebarTab === 'rooms' ? (
            <>
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-[#8C867A]">Chat Rooms</span>
                <button
                  type="button"
                  onClick={() => setCreateRoomOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#E0BE5D] hover:text-[#F0D685] whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Room
                </button>
              </div>

              {groupedRooms.map(([category, catRooms]) => (
                <div key={category} className="space-y-1">
                  <div className="px-2 text-[11px] font-medium text-[#6B675E]">{category}</div>
                  {catRooms.map((room) => {
                    const active = activeChannelId === room.id;
                    const count = roomCounts[room.id] || 0;
                    const unread = unreadCounts[room.id] || 0;
                    const vr = voiceRooms.find((v) => v.channelId === room.id);
                    const inVoice = vr?.participants.length || 0;

                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => joinRoom(room.id)}
                        className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-center justify-between gap-2 border ${
                          active
                            ? 'bg-[#D4AF37]/12 text-[#F3EFE6] border-[#C9A44C]/40'
                            : 'text-[#C8C2B6] border-transparent hover:bg-[#1C1F26] hover:text-[#F3EFE6]'
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          {room.voicePreferred ? (
                            <Headphones
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active ? 'text-[#E0BE5D]' : 'text-[#7E7970]'
                              }`}
                            />
                          ) : (
                            <Hash
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active ? 'text-[#E0BE5D]' : 'text-[#7E7970]'
                              }`}
                            />
                          )}
                          <span className={`text-sm truncate ${active ? 'font-semibold text-[#F3EFE6]' : 'font-medium'}`}>
                            {room.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 text-xs tabular-nums">
                          {inVoice > 0 && (
                            <span
                              title={`${inVoice} in voice chat`}
                              className="inline-flex items-center gap-0.5 text-emerald-400 font-medium"
                            >
                              <Mic className="w-3 h-3" />
                              {inVoice}
                            </span>
                          )}
                          {unread > 0 ? (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#D4AF37] text-[#111216] text-[11px] font-semibold inline-flex items-center justify-center">
                              {unread}
                            </span>
                          ) : (
                            <span className="text-[#7E7970]">{count}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </>
          ) : (
            <div className="space-y-1.5">
              {otherUsers.length === 0 ? (
                <div className="px-3 py-8 text-center">
                  <p className="text-xs font-medium text-[#D6D0C4]">Just you here right now</p>
                  <p className="text-xs text-[#8C867A] mt-1 leading-relaxed">
                    Open a second browser tab or share your room link to chat directly with others.
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E8C96D] bg-[#D4AF37]/12 hover:bg-[#D4AF37]/20 border border-[#C9A44C]/35 rounded-lg"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Copy Invite Link
                  </button>
                </div>
              ) : (
                otherUsers.map((user) => {
                  const dmId = getDmChannelId(self.id, user.id);
                  const active = activeChannelId === dmId;
                  const unread = unreadCounts[dmId] || 0;
                  return (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => openDm(user)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-center gap-2.5 border ${
                        active
                          ? 'bg-[#D4AF37]/12 border-[#C9A44C]/40'
                          : 'border-transparent hover:bg-[#1C1F26]'
                      }`}
                    >
                      <Avatar src={user.avatar} name={user.name} size={34} status={user.status} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#F3EFE6] truncate">
                            {user.name}
                          </span>
                          {unread > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#D4AF37] text-[#111216] text-[11px] font-semibold inline-flex items-center justify-center tabular-nums">
                              {unread}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#A8A399] truncate">
                          {user.statusMessage || STATUS_META[user.status].label}
                        </div>
                        {countLinkedProfiles(user.linkedProfiles) > 0 && (
                          <div className="mt-1">
                            <LinkedProfileChips profiles={user.linkedProfiles} compact />
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Bottom Utility Actions */}
        <div className="p-3 border-t border-[#C9A44C]/22 space-y-2 shrink-0 bg-[#111318]">
          <PWAInstallButton variant="drawer" />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setEmoticonStudioOpen(true)}
              className="flex-1 min-h-[40px] lg:min-h-0 lg:h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#E8C96D] bg-[#1A1D24] hover:bg-[#22262F] border border-[#C9A44C]/30 rounded-lg transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              Custom Emoticons
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out and switch name"
              className="min-w-[40px] min-h-[40px] lg:min-w-0 lg:min-h-0 lg:h-9 px-2.5 inline-flex items-center justify-center text-[#A8A399] hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Center Stage: Chat / Photo Gallery / Photo Studio / Live GPS */}
      {activeView === 'gallery' ? (
        <PhotoGallery
          photos={galleryPhotos}
          self={self}
          activeChannelLabel={activeChannelLabel}
          onOpenMenu={() => setMobileMenuOpen(true)}
          onOpenStudio={(sourcePhoto) => {
            setStudioSourcePhoto(sourcePhoto || null);
            setActiveView('studio');
          }}
          onUploadPhoto={uploadGalleryFile}
          onToggleLike={toggleGalleryLike}
          onDeletePhoto={deleteGalleryPhoto}
          onShareToChat={shareGalleryPhotoToChat}
        />
      ) : activeView === 'studio' ? (
        <PhotoStudio
          initialPhoto={studioSourcePhoto}
          galleryPhotos={galleryPhotos}
          activeChannelLabel={activeChannelLabel}
          onOpenMenu={() => setMobileMenuOpen(true)}
          onSaveToGallery={saveStudioToGallery}
          onPostToChat={postStudioBlobToChat}
          onOpenGallery={() => setActiveView('gallery')}
        />
      ) : activeView === 'gps' ? (
        <LiveGpsView
          self={self}
          glimpses={glimpses}
          activeChannelId={activeChannelId}
          activeChannelLabel={activeChannelLabel}
          focusUserId={gpsFocusUserId}
          onClearFocus={() => setGpsFocusUserId(null)}
          sendWs={sendWs}
          onOpenMenu={() => setMobileMenuOpen(true)}
          showToast={showToast}
        />
      ) : activeView === 'youtube' ? (
        <YouTubeView
          self={self}
          channelId={activeChannelId}
          channelLabel={activeChannelLabel}
          ytState={activeYouTubeRoom}
          messages={activeMessages}
          customEmoticons={customEmoticons}
          onOpenMenu={() => setMobileMenuOpen(true)}
          onSendChat={(text) => {
            sendWs({
              type: 'message:send',
              id: crypto.randomUUID(),
              channelId: activeChannelId,
              text,
            });
          }}
          sendWs={sendWs}
          showToast={showToast}
        />
      ) : activeView === 'video' ? (
        <VideoConferenceView
          self={self}
          channelLabel={activeChannelLabel}
          isDm={isDm}
          participants={activeVoiceRoom?.participants || []}
          localStream={voice.localStream}
          remoteStreams={voice.remoteStreams}
          speakingUsers={voice.speakingUsers}
          muted={voice.muted}
          deafened={voice.deafened}
          videoEnabled={voice.videoEnabled}
          screenSharing={voice.screenSharing}
          inThisCall={selfInVoiceHere}
          voiceError={voice.voiceError}
          onClearError={voice.clearVoiceError}
          onOpenMenu={() => setMobileMenuOpen(true)}
          onBackToChat={() => setActiveView('chat')}
          onJoinVideo={() => void handleStartVideoCall(false)}
          onJoinAudio={() => void handleStartVideoCall(true)}
          onToggleMute={voice.toggleMute}
          onToggleDeafen={voice.toggleDeafen}
          onToggleVideo={() => void voice.toggleVideo()}
          onToggleScreenShare={() => void voice.toggleScreenShare()}
          onLeave={voice.leaveVoice}
          onCopyInvite={handleCopyInvite}
        />
      ) : (
      <main
        className="flex-1 min-w-0 flex flex-col bg-[#0E0F12] relative"
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragOver) setDragOver(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            handleUploadFiles(e.dataTransfer.files);
          }
        }}
      >
        {/* Top Conversation Header */}
        <header className="min-h-[56px] pt-[env(safe-area-inset-top)] px-3 sm:px-4 border-b border-[#C9A44C]/22 flex items-center justify-between gap-2 sm:gap-4 shrink-0 bg-[#14161B]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open sidebar"
              className="min-w-[44px] min-h-[44px] -ml-1.5 inline-flex items-center justify-center rounded-lg text-[#E8C96D] hover:bg-[#1E2128] lg:hidden shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            {isDm && activeDmPeer ? (
              <button
                type="button"
                onClick={() => setInspectMember(activeDmPeer)}
                title="View profile & linked accounts"
                className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 transition-opacity"
              >
                <Avatar
                  src={activeDmPeer.avatar}
                  name={activeDmPeer.name}
                  size={32}
                  status={activeDmPeer.status}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-sm font-semibold text-[#F3EFE6] truncate">
                      {activeDmPeer.name}
                    </h2>
                    <LinkedProfileChips profiles={activeDmPeer.linkedProfiles} compact />
                  </div>
                  <p className="text-xs text-[#A8A399] truncate">
                    {STATUS_META[activeDmPeer.status].label}
                    {activeDmPeer.statusMessage ? ` · ${activeDmPeer.statusMessage}` : ''}
                  </p>
                </div>
              </button>
            ) : (
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-[#F3EFE6] truncate flex items-center gap-1.5">
                  <Hash className="w-4 h-4 text-[#C9A44C] shrink-0" />
                  {activeRoom?.name || activeChannelId}
                </h2>
                <p className="text-xs text-[#A8A399] truncate">
                  {activeRoom?.category || 'Room'}
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">{roomMembers.length} online</span>
                  {activeRoom?.topic ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>{activeRoom.topic}</span>
                    </>
                  ) : null}
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeYouTubeRoom?.current && (
              <button
                type="button"
                onClick={() => setActiveView('youtube')}
                title={`Now playing: ${activeYouTubeRoom.current.title}`}
                className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-rose-200 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Tv className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Playing</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleStartVideoCall(false)}
              title={isDm ? 'Start video call' : 'Open video conference'}
              className={`h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                selfInVoiceHere && (voice.videoEnabled || voice.screenSharing)
                  ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#E8C96D]'
                  : 'bg-[#1A1D24] hover:bg-[#232730] border-[#C9A44C]/30 text-[#E8C96D]'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{isDm ? 'Video' : 'Meet'}</span>
            </button>

            <button
              type="button"
              onClick={handleVoiceToggle}
              className={`h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                selfInVoiceHere
                  ? 'bg-emerald-700 hover:bg-emerald-600 border-emerald-500/40 text-white'
                  : 'bg-[#1A1D24] hover:bg-[#232730] border-[#C9A44C]/30 text-[#E8C96D]'
              }`}
            >
              {selfInVoiceHere ? <PhoneOff className="w-3.5 h-3.5" /> : <PhoneCall className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {selfInVoiceHere ? 'Leave' : isDm ? 'Voice' : 'Voice'}
              </span>
              {totalInVoiceHere > 0 && !selfInVoiceHere && (
                <span className="tabular-nums text-emerald-400 font-semibold">{totalInVoiceHere}</span>
              )}
            </button>

            <button
              type="button"
              onClick={handleBuzz}
              title="Send a Buzz! alert"
              className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#E8C96D] bg-[#D4AF37]/12 hover:bg-[#D4AF37]/22 border border-[#C9A44C]/40 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Zap className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Buzz</span>
            </button>

            {!isDm && (
              <button
                type="button"
                onClick={handleCopyInvite}
                title="Copy room invite link"
                className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#D6D0C4] hover:bg-[#1E2128] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                <span className="hidden xl:inline">{copiedInvite ? 'Copied' : 'Invite'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setRightDrawerOpen((v) => !v)}
              title="Toggle room details and shared files"
              className={`h-8 w-8 inline-flex items-center justify-center rounded-lg transition-colors shrink-0 ${
                rightDrawerOpen ? 'bg-[#1E2128] text-[#E8C96D]' : 'text-[#A8A399] hover:bg-[#1E2128]'
              }`}
            >
              <PanelRight className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Connection Banner (only when reconnecting/offline) */}
        {connectionState !== 'connected' && (
          <div className="px-4 py-1.5 bg-[#2A2210] border-b border-[#C9A44C]/35 text-xs text-[#F0D685] flex items-center justify-between">
            <span>
              {connectionState === 'connecting'
                ? 'Connecting to live messenger server...'
                : 'Disconnected. Reconnecting automatically...'}
            </span>
          </div>
        )}

        {/* Incoming DM Voice / Video Call Banner */}
        {incomingCall && (
          <div className="px-4 py-2.5 bg-[#1B1811] border-b border-[#D4AF37]/45 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar src={incomingCall.fromUserAvatar} name={incomingCall.fromUserName} size={32} />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F3EFE6] truncate">
                  {incomingCall.fromUserName} is calling you on{' '}
                  {incomingCall.callMode === 'video' ? 'video' : 'voice'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const call = incomingCall;
                  setIncomingCall(null);
                  setActiveChannelId(call.channelId);
                  sendWs({ type: 'dm:open', channelId: call.channelId });
                  if (call.callMode === 'video') {
                    setActiveView('video');
                    await voice.joinVoice(call.channelId, { video: true });
                  } else {
                    await voice.joinVoice(call.channelId, { video: false });
                  }
                }}
                className="min-h-[34px] px-3 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-xs font-semibold rounded-md whitespace-nowrap inline-flex items-center gap-1"
              >
                {incomingCall.callMode === 'video' && <Video className="w-3.5 h-3.5" />}
                Answer
              </button>
              <button
                type="button"
                onClick={() => setIncomingCall(null)}
                className="min-h-[34px] px-3 bg-[#1F222A] hover:bg-[#282C36] border border-[#3A3C45] text-[#D6D0C4] text-xs font-medium rounded-md whitespace-nowrap"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        {/* Voice Error Alert */}
        {voice.voiceError && (
          <div className="px-4 py-2 bg-rose-950/60 border-b border-rose-500/35 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span>{voice.voiceError}</span>
            <button
              type="button"
              onClick={voice.clearVoiceError}
              className="text-rose-100 font-medium hover:underline whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Voice / Video Conference Strip */}
        {(selfInVoiceHere || (activeVoiceRoom && activeVoiceRoom.participants.length > 0)) && (
          <div className="px-4 py-2.5 bg-[#121419] border-b border-[#C9A44C]/22 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
              <span className="text-xs font-semibold text-[#E8C96D] whitespace-nowrap">
                Conference · {activeVoiceRoom?.participants.length || 0} connected
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {(activeVoiceRoom?.participants || []).map((vp) => {
                  const speaking = voice.speakingUsers.has(vp.userId);
                  return (
                    <div
                      key={vp.userId}
                      className="inline-flex items-center gap-1.5 pr-2 py-0.5 pl-0.5 bg-[#1A1D24] border border-[#C9A44C]/25 rounded-md"
                    >
                      <Avatar src={vp.avatar} name={vp.name} size={22} speaking={speaking} />
                      <span className="text-xs font-medium text-[#F3EFE6] truncate max-w-[100px]">
                        {vp.name}
                      </span>
                      {vp.videoEnabled && <Video className="w-3 h-3 text-[#E8C96D]" />}
                      {vp.muted && <MicOff className="w-3 h-3 text-rose-400" />}
                    </div>
                  );
                })}
              </div>
            </div>

            {selfInVoiceHere ? (
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => setActiveView('video')}
                  className="h-7 px-2.5 inline-flex items-center gap-1 text-xs font-semibold rounded-md bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#C9A44C]/40 text-[#E8C96D] whitespace-nowrap"
                >
                  <Video className="w-3.5 h-3.5" />
                  Open Video
                </button>
                <button
                  type="button"
                  onClick={voice.toggleMute}
                  className={`h-7 px-2.5 inline-flex items-center gap-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    voice.muted
                      ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                      : 'bg-[#1A1D24] border-[#2E3038] text-[#E6E0D4] hover:bg-[#232730]'
                  }`}
                >
                  {voice.muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {voice.muted ? 'Muted' : 'Mic On'}
                </button>
                <button
                  type="button"
                  onClick={voice.toggleDeafen}
                  className={`h-7 px-2.5 inline-flex items-center gap-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    voice.deafened
                      ? 'bg-[#2A2210] border-[#D4AF37]/50 text-[#E8C96D]'
                      : 'bg-[#1A1D24] border-[#2E3038] text-[#E6E0D4] hover:bg-[#232730]'
                  }`}
                >
                  {voice.deafened ? (
                    <HeadphoneOff className="w-3.5 h-3.5" />
                  ) : (
                    <Headphones className="w-3.5 h-3.5" />
                  )}
                  {voice.deafened ? 'Deafened' : 'Audio'}
                </button>
                <button
                  type="button"
                  onClick={voice.leaveVoice}
                  className="h-7 px-2.5 bg-rose-700 hover:bg-rose-600 text-white text-xs font-medium rounded-md whitespace-nowrap"
                >
                  Leave
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleStartVideoCall(false)}
                  className="h-7 px-3 inline-flex items-center gap-1 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-xs font-semibold rounded-md whitespace-nowrap"
                >
                  <Video className="w-3.5 h-3.5" />
                  Join Video
                </button>
                <button
                  type="button"
                  onClick={handleVoiceToggle}
                  className="h-7 px-2.5 bg-[#1A1D24] hover:bg-[#232730] border border-[#C9A44C]/35 text-[#E8C96D] text-xs font-medium rounded-md whitespace-nowrap"
                >
                  Audio
                </button>
              </div>
            )}
          </div>
        )}

        {/* Drag-and-Drop Overlay */}
        {dragOver && (
          <div className="absolute inset-0 z-30 bg-[#0E0F12]/80 border-2 border-dashed border-[#D4AF37] flex items-center justify-center pointer-events-none">
            <div className="bg-[#14161B] border border-[#D4AF37]/60 rounded-xl px-6 py-4 shadow-2xl text-center">
              <Paperclip className="w-6 h-6 text-[#E0BE5D] mx-auto mb-1" />
              <div className="text-sm font-semibold text-[#F3EFE6]">Drop files to share</div>
              <div className="text-xs text-[#A8A399] mt-0.5">Images, audio, video, or documents up to 15 MB</div>
            </div>
          </div>
        )}

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto messenger-scroll px-4 sm:px-6 py-4 space-y-3">
          {activeMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <div className="w-11 h-11 rounded-xl bg-[#181B22] border border-[#C9A44C]/30 flex items-center justify-center text-[#E0BE5D] mb-3">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h3 className="font-display text-base font-semibold text-[#F3EFE6]">
                {isDm && activeDmPeer
                  ? `Start chatting with ${activeDmPeer.name}`
                  : `Welcome to ${activeRoom?.name || 'the room'}`}
              </h3>
              <p className="text-sm text-[#A8A399] mt-1 max-w-sm leading-relaxed">
                {isDm
                  ? 'Send a message, custom emoticon, file attachment, or start a live voice call.'
                  : activeRoom?.topic || 'Type a message, drop a file, or try a classic smiley like :) or :coffee:.'}
              </p>
            </div>
          ) : (
            activeMessages.map((msg) => {
              if (msg.kind === 'buzz') {
                return (
                  <div
                    key={msg.id}
                    className="py-1.5 flex items-center gap-2 text-xs font-semibold text-[#E8C96D]"
                  >
                    <span className="h-px flex-1 bg-[#C9A44C]/30" />
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    <span>{msg.text}</span>
                    <span className="font-mono-tabular font-normal text-[#A8A399]">
                      {formatTime(msg.timestamp)}
                    </span>
                    <span className="h-px flex-1 bg-[#C9A44C]/30" />
                  </div>
                );
              }

              if (msg.kind === 'location' && msg.location) {
                const isLive = glimpses.some((g) => g.userId === msg.senderId);
                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <Avatar src={msg.senderAvatar} name={msg.senderName} size={34} className="mt-0.5" />
                    <div className="min-w-0 flex-1 max-w-sm">
                      <div className="flex items-baseline gap-2 mb-1">
                        <span
                          className="text-sm font-semibold"
                          style={{ color: msg.senderColor || '#E0BE5D' }}
                        >
                          {msg.senderName}
                        </span>
                        <span className="text-[11px] font-mono-tabular text-[#7E7970]">
                          {formatTime(msg.timestamp)}
                        </span>
                      </div>
                      <div className="rounded-xl border border-[#C9A44C]/35 bg-[#14161B] p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8C96D]">
                            <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                            Live GPS Glimpse
                          </span>
                          <span
                            className={`text-[10.5px] font-medium ${
                              isLive ? 'text-emerald-400' : 'text-[#8C867A]'
                            }`}
                          >
                            {isLive ? 'Live now' : 'Ended'}
                          </span>
                        </div>
                        <p className="text-xs text-[#EDE8DC]">{msg.location.note}</p>
                        <div className="text-[11px] font-mono-tabular text-[#8C867A]">
                          {msg.location.lat.toFixed(4)}, {msg.location.lng.toFixed(4)}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setGpsFocusUserId(msg.senderId);
                            setActiveView('gps');
                          }}
                          className="w-full h-8 inline-flex items-center justify-center gap-1.5 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-xs font-semibold rounded-lg transition-colors"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          View on Live Map
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              const msgColor = msg.formatting?.color || undefined;

              return (
                <div key={msg.id} className="flex items-start gap-3 group">
                  <Avatar src={msg.senderAvatar} name={msg.senderName} size={34} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span
                        className="text-sm font-semibold"
                        style={{ color: msg.senderColor || '#E0BE5D' }}
                      >
                        {msg.senderName}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-[#7E7970]">
                        {formatTime(msg.timestamp)}
                      </span>
                    </div>

                    {msg.text && (
                      <p
                        className={`text-[14.5px] leading-relaxed break-words mt-0.5 whitespace-pre-wrap text-[#EDE8DC] ${
                          msg.formatting?.bold ? 'font-semibold' : ''
                        } ${msg.formatting?.italic ? 'italic' : ''}`}
                        style={msgColor ? { color: msgColor } : undefined}
                      >
                        {renderTextWithEmoticons(msg.text, customEmoticons)}
                      </p>
                    )}

                    {msg.text &&
                      extractYouTubeIdsFromText(msg.text).map((videoId) => (
                        <ChatYouTubeCard
                          key={videoId}
                          videoId={videoId}
                          onPlayInLounge={(meta) => {
                            sendWs({ type: 'yt:play', channelId: activeChannelId, video: meta });
                            setActiveView('youtube');
                            showToast(`Playing in Watch Together: ${meta.title}`);
                          }}
                          onQueueInLounge={(meta) => {
                            sendWs({ type: 'yt:queue', channelId: activeChannelId, video: meta });
                            showToast(`Added to YouTube queue: ${meta.title}`);
                          }}
                        />
                      ))}

                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2.5">
                        {msg.attachments.map((att) => {
                          if (att.isImage) {
                            return (
                              <button
                                key={att.id}
                                type="button"
                                onClick={() => setLightboxImage(att)}
                                className="block overflow-hidden rounded-lg border border-[#C9A44C]/30 bg-[#14161B] hover:border-[#D4AF37] transition-colors max-w-xs"
                              >
                                <img
                                  src={att.url}
                                  alt={att.originalName}
                                  referrerPolicy="no-referrer"
                                  className="max-h-56 w-auto object-cover"
                                />
                              </button>
                            );
                          }
                          if (att.isAudio) {
                            return (
                              <div
                                key={att.id}
                                className="p-2.5 rounded-lg border border-[#C9A44C]/25 bg-[#14161B] max-w-sm w-full"
                              >
                                <div className="flex items-center justify-between gap-2 mb-1.5 text-xs">
                                  <span className="font-medium text-[#F3EFE6] truncate">{att.originalName}</span>
                                  <span className="font-mono-tabular text-[#A8A399] shrink-0">
                                    {formatFileSize(att.size)}
                                  </span>
                                </div>
                                <audio controls src={att.url} className="w-full h-8" />
                              </div>
                            );
                          }
                          if (att.isVideo) {
                            return (
                              <div
                                key={att.id}
                                className="overflow-hidden rounded-lg border border-[#C9A44C]/25 bg-black max-w-sm"
                              >
                                <video controls src={att.url} className="max-h-60 w-auto" />
                              </div>
                            );
                          }
                          return (
                            <a
                              key={att.id}
                              href={`${att.url}?download=1`}
                              download={att.originalName}
                              className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-[#C9A44C]/28 bg-[#14161B] hover:bg-[#1B1E26] transition-colors max-w-xs"
                            >
                              <FileText className="w-4 h-4 text-[#E0BE5D] shrink-0" />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-medium text-[#F3EFE6] truncate">
                                  {att.originalName}
                                </div>
                                <div className="text-[11px] font-mono-tabular text-[#A8A399]">
                                  {formatFileSize(att.size)}
                                </div>
                              </div>
                              <Download className="w-3.5 h-3.5 text-[#E0BE5D] shrink-0" />
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Typing indicator line */}
        <div className="h-5 px-6 text-[11px] text-[#A8A399] flex items-center shrink-0">
          {activeTypers.length > 0 && (
            <span>
              {activeTypers.length === 1
                ? `${activeTypers[0]} is typing...`
                : `${activeTypers.slice(0, 2).join(', ')} are typing...`}
            </span>
          )}
        </div>

        {/* Composer Area */}
        <div className="px-3 sm:px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1 shrink-0 relative">
          {/* Shortcode Autocomplete */}
          {shortcodeSuggestions.length > 0 && (
            <div className="absolute bottom-full left-4 mb-1 z-30 w-64 bg-[#14161B] border border-[#C9A44C]/35 rounded-xl shadow-2xl py-1 overflow-hidden">
              {shortcodeSuggestions.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => applyAutocomplete(s.code)}
                  className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left hover:bg-[#D4AF37]/12 transition-colors"
                >
                  <span className="w-6 flex items-center justify-center shrink-0">{s.preview}</span>
                  <span className="text-xs font-medium text-[#F3EFE6] truncate">{s.label}</span>
                  <span className="ml-auto text-[11px] font-mono text-[#A8A399]">{s.code}</span>
                </button>
              ))}
            </div>
          )}

          {/* Emoticon Picker Popover */}
          {emoticonPickerOpen && (
            <div className="absolute bottom-full left-4 mb-1 z-30">
              <EmoticonPicker
                customEmoticons={customEmoticons}
                onInsert={insertEmoticon}
                onOpenStudio={() => {
                  setEmoticonPickerOpen(false);
                  setEmoticonStudioOpen(true);
                }}
              />
            </div>
          )}

          {/* Pending Uploaded Attachments Preview */}
          {(pendingAttachments.length > 0 || uploading) && (
            <div className="mb-2 flex items-center gap-2 flex-wrap">
              {pendingAttachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 pl-2 pr-1.5 py-1 bg-[#1A1D24] border border-[#C9A44C]/30 rounded-lg text-xs"
                >
                  {att.isImage ? (
                    <img
                      src={att.url}
                      alt={att.originalName}
                      className="w-5 h-5 object-cover rounded"
                    />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-[#E0BE5D]" />
                  )}
                  <span className="max-w-[140px] truncate text-[#F3EFE6]">{att.originalName}</span>
                  <span className="font-mono-tabular text-[11px] text-[#A8A399]">
                    {formatFileSize(att.size)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingAttachments((prev) => prev.filter((item) => item.id !== att.id))
                    }
                    aria-label={`Remove ${att.originalName}`}
                    className="p-0.5 rounded hover:bg-[#282C36] text-[#A8A399]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {uploading && <span className="text-xs text-[#E0BE5D]">Uploading file...</span>}
            </div>
          )}

          <div className="border border-[#C9A44C]/30 focus-within:border-[#D4AF37] rounded-xl bg-[#14161B] overflow-hidden transition-colors">
            {/* Formatting & Action Toolbar */}
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-[#C9A44C]/15 bg-[#111318]">
              <div className="flex items-center gap-0.5 relative">
                <button
                  type="button"
                  onClick={() => {
                    setEmoticonPickerOpen((v) => !v);
                    setColorPickerOpen(false);
                  }}
                  title="Emoticons"
                  className={`p-1.5 rounded-md transition-colors ${
                    emoticonPickerOpen
                      ? 'bg-[#D4AF37]/20 text-[#E8C96D]'
                      : 'text-[#A8A399] hover:bg-[#1E2128] hover:text-[#F3EFE6]'
                  }`}
                >
                  <Smile className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Share file"
                  className="p-1.5 rounded-md text-[#A8A399] hover:bg-[#1E2128] hover:text-[#F3EFE6] transition-colors"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={(e) => {
                    if (e.target.files) handleUploadFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <span className="w-px h-4 bg-[#2C2D33] mx-1" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setBold((v) => !v)}
                  title="Bold text"
                  className={`p-1.5 rounded-md transition-colors ${
                    bold ? 'bg-[#D4AF37]/20 text-[#E8C96D]' : 'text-[#A8A399] hover:bg-[#1E2128] hover:text-[#F3EFE6]'
                  }`}
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setItalic((v) => !v)}
                  title="Italic text"
                  className={`p-1.5 rounded-md transition-colors ${
                    italic ? 'bg-[#D4AF37]/20 text-[#E8C96D]' : 'text-[#A8A399] hover:bg-[#1E2128] hover:text-[#F3EFE6]'
                  }`}
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setColorPickerOpen((v) => !v);
                    setEmoticonPickerOpen(false);
                  }}
                  title="Message color"
                  className="p-1.5 rounded-md text-[#A8A399] hover:bg-[#1E2128] hover:text-[#F3EFE6] transition-colors inline-flex items-center gap-1"
                >
                  <Palette className="w-3.5 h-3.5" />
                  {textColor && (
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-[#3A3C45]"
                      style={{ backgroundColor: textColor }}
                    />
                  )}
                </button>
                {colorPickerOpen && (
                  <div className="absolute left-24 top-8 z-30 flex items-center gap-1.5 p-2 bg-[#1A1D24] border border-[#C9A44C]/35 rounded-lg shadow-2xl">
                    {MESSAGE_COLORS.map((c) => (
                      <button
                        key={c.label}
                        type="button"
                        title={c.label}
                        onClick={() => {
                          setTextColor(c.value);
                          setColorPickerOpen(false);
                        }}
                        className={`w-5 h-5 rounded-full border border-[#3A3C45] ${
                          textColor === c.value ? 'ring-2 ring-[#D4AF37] ring-offset-1 ring-offset-[#1A1D24]' : ''
                        }`}
                        style={{ backgroundColor: c.value || '#EDE8DC' }}
                      />
                    ))}
                  </div>
                )}
              </div>

              <span className="text-[11px] text-[#7E7970] hidden sm:inline">
                Type <span className="font-mono text-[#E0BE5D]">:</span> for emoticons · Drop files to share
              </span>
            </div>

            {/* Text Input + Send */}
            <div className="flex items-end gap-2 p-2">
              <textarea
                ref={composerRef}
                rows={1}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  isDm && activeDmPeer
                    ? `Message ${activeDmPeer.name}...`
                    : `Message #${activeRoom?.name || activeChannelId}...`
                }
                className={`flex-1 resize-none max-h-28 text-sm px-2 py-1.5 bg-transparent text-[#F3EFE6] focus:outline-none placeholder:text-[#6B675E] ${
                  bold ? 'font-semibold' : ''
                } ${italic ? 'italic' : ''}`}
                style={textColor ? { color: textColor } : undefined}
              />
              <button
                type="button"
                onClick={handleSend}
                disabled={!draft.trim() && pendingAttachments.length === 0}
                className="min-h-[40px] sm:min-h-0 sm:h-9 px-3.5 sm:px-4 inline-flex items-center gap-1.5 bg-[#D4AF37] hover:bg-[#E0BE5D] disabled:bg-[#22242B] disabled:text-[#6B675E] text-[#111216] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </div>
          </div>
        </div>
      </main>
      )}

      {/* Right Contextual Drawer: Room Participants & Shared Files */}
      {activeView === 'chat' && rightDrawerOpen && (
        <aside className="hidden md:flex w-[264px] shrink-0 border-l border-[#C9A44C]/22 bg-[#14161B] flex-col">
          <div className="h-14 px-3 border-b border-[#C9A44C]/22 flex items-center shrink-0">
            <div className="w-full flex items-center gap-1 p-1 bg-[#0E0F12] border border-[#25272E] rounded-lg">
              <button
                type="button"
                onClick={() => setRightTab('members')}
                className={`flex-1 h-7 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  rightTab === 'members'
                    ? 'bg-[#1F222A] text-[#E8C96D] border border-[#C9A44C]/30'
                    : 'text-[#A8A399] hover:text-[#F3EFE6]'
                }`}
              >
                In Room ({roomMembers.length})
              </button>
              <button
                type="button"
                onClick={() => setRightTab('files')}
                className={`flex-1 h-7 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  rightTab === 'files'
                    ? 'bg-[#1F222A] text-[#E8C96D] border border-[#C9A44C]/30'
                    : 'text-[#A8A399] hover:text-[#F3EFE6]'
                }`}
              >
                Files ({activeFiles.length})
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto messenger-scroll p-3">
            {rightTab === 'members' ? (
              <div className="space-y-1.5">
                {roomMembers.length === 0 ? (
                  <p className="text-xs text-[#8C867A] text-center py-8">No visible participants yet.</p>
                ) : (
                  roomMembers.map((member) => {
                    const inVoice = activeVoiceRoom?.participants.some((p) => p.userId === member.id);
                    const isSelf = member.id === self.id;
                    return (
                      <div
                        key={member.id}
                        className="flex items-center justify-between gap-2 px-2 py-2 rounded-lg hover:bg-[#1C1F26]"
                      >
                        <button
                          type="button"
                          onClick={() => setInspectMember(member)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                        >
                          <Avatar
                            src={member.avatar}
                            name={member.name}
                            size={32}
                            status={member.status}
                            speaking={voice.speakingUsers.has(member.id)}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#F3EFE6] truncate flex items-center gap-1">
                              <span>{member.name}</span>
                              {isSelf && <span className="text-[11px] font-normal text-[#7E7970]">(you)</span>}
                              {inVoice && <Mic className="w-3 h-3 text-emerald-400 shrink-0" />}
                            </div>
                            <div className="text-[11px] text-[#A8A399] truncate">
                              {member.statusMessage || STATUS_META[member.status].label}
                            </div>
                            {countLinkedProfiles(member.linkedProfiles) > 0 && (
                              <div className="mt-1">
                                <LinkedProfileChips profiles={member.linkedProfiles} compact />
                              </div>
                            )}
                          </div>
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => openDm(member)}
                            title={`Direct message ${member.name}`}
                            className="p-1.5 rounded-md text-[#8C867A] hover:text-[#E8C96D] hover:bg-[#D4AF37]/12 shrink-0"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            ) : activeFiles.length === 0 ? (
              <div className="text-center py-10 px-3">
                <FileText className="w-5 h-5 text-[#C9A44C]/70 mx-auto mb-2" />
                <p className="text-xs font-medium text-[#D6D0C4]">No shared files yet</p>
                <p className="text-xs text-[#8C867A] mt-1">
                  Click the paperclip or drag a file into the chat to share it with the room.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {activeFiles.map(({ attachment, senderName, timestamp }) => (
                  <a
                    key={attachment.id}
                    href={`${attachment.url}?download=1`}
                    download={attachment.originalName}
                    className="flex items-center gap-2.5 p-2 rounded-lg border border-[#C9A44C]/22 bg-[#0E0F12] hover:border-[#D4AF37]/50 hover:bg-[#191C23] transition-colors"
                  >
                    {attachment.isImage ? (
                      <img
                        src={attachment.url}
                        alt={attachment.originalName}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded bg-[#1B1E26] flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4 text-[#E0BE5D]" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-[#F3EFE6] truncate">
                        {attachment.originalName}
                      </div>
                      <div className="text-[11px] text-[#8C867A] truncate tabular-nums">
                        {formatFileSize(attachment.size)} · {senderName} · {formatTime(timestamp)}
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Custom Emoticons Studio Modal */}
      <EmoticonStudioModal
        open={emoticonStudioOpen}
        customEmoticons={customEmoticons}
        onClose={() => setEmoticonStudioOpen(false)}
        onCreate={(payload) => {
          sendWs({ type: 'emoticon:create', ...payload });
          showToast(`Saved :${payload.code}:`);
        }}
        onDelete={(id) => {
          sendWs({ type: 'emoticon:delete', id });
        }}
      />

      {/* Create Chat Room Modal */}
      <CreateRoomModal
        open={createRoomOpen}
        onClose={() => setCreateRoomOpen(false)}
        onCreate={(payload) => {
          sendWs({ type: 'room:create', ...payload });
        }}
      />

      {/* Shared Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="max-w-4xl max-h-[90vh] bg-[#14161B] border border-[#C9A44C]/35 rounded-xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 border-b border-[#C9A44C]/20 flex items-center justify-between gap-4">
              <div className="text-xs font-medium text-[#F3EFE6] truncate">
                {lightboxImage.originalName} · {formatFileSize(lightboxImage.size)}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`${lightboxImage.url}?download=1`}
                  download={lightboxImage.originalName}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#E8C96D] hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="p-1 rounded hover:bg-[#1E2128] text-[#A8A399]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 bg-[#0E0F12] overflow-auto flex items-center justify-center">
              <img
                src={lightboxImage.url}
                alt={lightboxImage.originalName}
                referrerPolicy="no-referrer"
                className="max-h-[76vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}

      {/* Linked Profiles Editor Modal */}
      <EditLinkedProfilesModal
        open={editLinksOpen}
        initialProfiles={self.linkedProfiles}
        onClose={() => setEditLinksOpen(false)}
        onSave={(profiles) => {
          updateProfile({ linkedProfiles: profiles });
          showToast('Linked profiles updated');
        }}
      />

      {/* Member Profile Card Modal */}
      <MemberProfileModal
        member={
          inspectMember
            ? inspectMember.id === self.id
              ? self
              : onlineUsers.find((u) => u.id === inspectMember.id) || inspectMember
            : null
        }
        isSelf={Boolean(inspectMember && inspectMember.id === self.id)}
        onClose={() => setInspectMember(null)}
        onStartDm={openDm}
        onEditSelfLinks={() => setEditLinksOpen(true)}
        showToast={showToast}
      />

      {/* Subtle Toast Feedback */}
      {toast && (
        <div
          className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 sm:right-5 z-50 bg-[#1B1E26] border border-[#D4AF37]/50 text-[#F3EFE6] text-xs font-medium px-4 py-2.5 rounded-lg shadow-2xl"
          role="status"
        >
          {toast}
        </div>
      )}
      </div>
    </div>
  );
}
