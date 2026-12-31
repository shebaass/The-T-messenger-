import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  ListPlus,
  Menu,
  Pause,
  Play,
  RefreshCw,
  Send,
  SkipForward,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import {
  formatTime,
  type ChatMessage,
  type CustomEmoticon,
  type UserProfile,
  type YouTubeRoomState,
} from '../types';
import {
  extractYouTubeId,
  fetchYouTubeMeta,
  getYouTubeWatchUrl,
  type YouTubeMeta,
} from '../youtube';
import { renderTextWithEmoticons } from '../emoticons';
import { Avatar } from './Avatar';

interface YouTubePlayerInstance {
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  cueVideoById: (videoId: string, startSeconds?: number) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      height: string;
      width: string;
      videoId?: string;
      host?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
      };
    }
  ) => YouTubePlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const win = window as unknown as {
      YT?: YTNamespace;
      onYouTubeIframeAPIReady?: () => void;
    };
    if (win.YT?.Player) {
      resolve(win.YT);
      return;
    }
    const prev = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      if (win.YT) resolve(win.YT);
    };
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

interface YouTubeViewProps {
  self: UserProfile;
  channelId: string;
  channelLabel: string;
  ytState: YouTubeRoomState | undefined;
  messages: ChatMessage[];
  customEmoticons: CustomEmoticon[];
  onOpenMenu: () => void;
  onSendChat: (text: string) => void;
  sendWs: (payload: Record<string, unknown>) => void;
  showToast: (text: string) => void;
}

export const YouTubeView: React.FC<YouTubeViewProps> = ({
  self,
  channelId,
  channelLabel,
  ytState,
  messages,
  customEmoticons,
  onOpenMenu,
  onSendChat,
  sendWs,
  showToast,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [playerReady, setPlayerReady] = useState(false);

  const playerHostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const ytStateRef = useRef<YouTubeRoomState | undefined>(ytState);
  ytStateRef.current = ytState;

  const current = ytState?.current || null;
  const queue = ytState?.queue || [];

  // Initialize official YouTube IFrame Player API once a video is loaded
  useEffect(() => {
    if (!current || !playerHostRef.current) return;
    let cancelled = false;

    const mount = async () => {
      const YT = await loadYouTubeIframeApi();
      if (cancelled || !playerHostRef.current) return;

      if (!playerRef.current) {
        const container = document.createElement('div');
        playerHostRef.current.innerHTML = '';
        playerHostRef.current.appendChild(container);

        const initialOffset = ytStateRef.current?.playing
          ? Math.max(
              0,
              ytStateRef.current.positionSec +
                (Date.now() - ytStateRef.current.updatedAt) / 1000
            )
          : ytStateRef.current?.positionSec || 0;

        loadedVideoIdRef.current = current.videoId;
        playerRef.current = new YT.Player(container, {
          height: '100%',
          width: '100%',
          host: 'https://www.youtube-nocookie.com',
          videoId: current.videoId,
          playerVars: {
            autoplay: ytStateRef.current?.playing ? 1 : 0,
            start: Math.floor(initialOffset),
            rel: 0,
            modestbranding: 1,
          },
          events: {
            onReady: () => {
              if (!cancelled) setPlayerReady(true);
            },
            onStateChange: (event) => {
              // Auto-advance when video ends (state === 0)
              if (event.data === 0) {
                const st = ytStateRef.current;
                if (st && st.queue.length > 0 && st.current?.addedBy === self.id) {
                  sendWs({ type: 'yt:next', channelId });
                }
              }
            },
          },
        });
      }
    };

    mount();

    return () => {
      cancelled = true;
    };
  }, [current?.videoId, channelId, self.id, sendWs]);

  // Destroy player when cleared
  useEffect(() => {
    if (!current && playerRef.current) {
      try {
        playerRef.current.destroy();
      } catch {
        // Ignore teardown issues
      }
      playerRef.current = null;
      loadedVideoIdRef.current = null;
      setPlayerReady(false);
    }
  }, [current]);

  // Cleanup player on unmount
  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // Ignore teardown issues
        }
        playerRef.current = null;
      }
    };
  }, []);

  // Apply synchronized server playback state to the player
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !playerReady || !ytState?.current) return;

    const targetVideoId = ytState.current.videoId;
    const expectedTime = ytState.playing
      ? Math.max(0, ytState.positionSec + (Date.now() - ytState.updatedAt) / 1000)
      : Math.max(0, ytState.positionSec);

    if (loadedVideoIdRef.current !== targetVideoId) {
      loadedVideoIdRef.current = targetVideoId;
      if (ytState.playing) {
        player.loadVideoById(targetVideoId, expectedTime);
      } else {
        player.cueVideoById(targetVideoId, expectedTime);
      }
      return;
    }

    try {
      const actualTime = player.getCurrentTime();
      if (Number.isFinite(actualTime) && Math.abs(actualTime - expectedTime) > 3.5) {
        player.seekTo(expectedTime, true);
      }
      const pState = player.getPlayerState();
      if (ytState.playing && pState !== 1 && pState !== 3) {
        player.playVideo();
      } else if (!ytState.playing && pState === 1) {
        player.pauseVideo();
      }
    } catch {
      // Player might not be ready yet
    }
  }, [
    playerReady,
    ytState?.current?.id,
    ytState?.current?.videoId,
    ytState?.playing,
    ytState?.positionSec,
    ytState?.updatedAt,
  ]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, channelId]);

  const submitVideo = async (mode: 'play' | 'queue') => {
    const videoId = extractYouTubeId(urlInput);
    if (!videoId) {
      setInputError('Paste a valid YouTube link (watch, youtu.be, shorts) or 11-char video ID.');
      return;
    }
    setInputError(null);
    setBusy(true);
    try {
      const meta: YouTubeMeta = await fetchYouTubeMeta(videoId);
      sendWs({
        type: mode === 'play' ? 'yt:play' : 'yt:queue',
        channelId,
        video: meta,
      });
      setUrlInput('');
      showToast(mode === 'play' ? `Now playing: ${meta.title}` : `Queued: ${meta.title}`);
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePlayPause = () => {
    if (!current) return;
    let positionSec = ytState?.positionSec || 0;
    try {
      const t = playerRef.current?.getCurrentTime();
      if (typeof t === 'number' && Number.isFinite(t)) positionSec = t;
    } catch {
      // Keep server time
    }
    sendWs({
      type: 'yt:control',
      channelId,
      playing: !ytState?.playing,
      positionSec,
    });
  };

  const handleResync = () => {
    if (!ytState?.current || !playerRef.current) return;
    const expectedTime = ytState.playing
      ? Math.max(0, ytState.positionSec + (Date.now() - ytState.updatedAt) / 1000)
      : Math.max(0, ytState.positionSec);
    try {
      playerRef.current.seekTo(expectedTime, true);
      if (ytState.playing) playerRef.current.playVideo();
      else playerRef.current.pauseVideo();
      showToast('Synced with room playback');
    } catch {
      // Ignore
    }
  };

  const handleCompanionSend = () => {
    const text = chatDraft.trim();
    if (!text) return;
    onSendChat(text);
    setChatDraft('');
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-[#0E0F12] overflow-hidden">
      {/* Top Bar */}
      <header className="min-h-[56px] pt-[env(safe-area-inset-top)] px-3 sm:px-4 border-b border-[#C9A44C]/22 bg-[#14161B] flex items-center justify-between gap-3 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open sidebar"
            className="min-w-[44px] min-h-[44px] -ml-1.5 inline-flex items-center justify-center rounded-lg text-[#E8C96D] hover:bg-[#1E2128] lg:hidden shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-[#E8C96D] truncate flex items-center gap-2">
              <Tv className="w-4 h-4 text-[#D4AF37] shrink-0" />
              YouTube Watch Together
            </h2>
            <p className="text-xs text-[#A8A399] truncate">
              Synced room player for {channelLabel}
              {queue.length > 0 ? ` · ${queue.length} in queue` : ''}
            </p>
          </div>
        </div>

        {current && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleTogglePlayPause}
              className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-semibold bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] rounded-lg whitespace-nowrap"
            >
              {ytState?.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {ytState?.playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => sendWs({ type: 'yt:next', channelId })}
              disabled={queue.length === 0}
              title="Play next video in queue"
              className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-medium bg-[#1A1D24] hover:bg-[#232730] disabled:opacity-40 border border-[#C9A44C]/30 text-[#E8C96D] rounded-lg whitespace-nowrap"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Next</span>
            </button>
            <button
              type="button"
              onClick={handleResync}
              title="Sync my playback to room"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-[#1A1D24] hover:bg-[#232730] border border-[#2C2D33] text-[#D6D0C4]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => sendWs({ type: 'yt:clear', channelId })}
              title="Clear player"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#8C867A] hover:text-rose-400 hover:bg-rose-500/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      {/* Main Split: Player & Queue + Companion Chat */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Video & Queue Column */}
        <div className="flex-1 min-w-0 flex flex-col overflow-y-auto messenger-scroll p-4 gap-4">
          {/* Add YouTube URL Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitVideo(current ? 'queue' : 'play');
            }}
            className="flex flex-col gap-1.5"
          >
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="Paste any YouTube URL (youtube.com/watch?v=..., youtu.be/..., shorts)..."
                className="flex-1 min-w-[200px] h-9 px-3 text-xs bg-[#14161B] border border-[#C9A44C]/30 rounded-lg text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
              />
              <button
                type="button"
                disabled={busy || !urlInput.trim()}
                onClick={() => submitVideo('play')}
                className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-semibold bg-[#D4AF37] hover:bg-[#E0BE5D] disabled:bg-[#22242B] disabled:text-[#6B675E] text-[#111216] rounded-lg whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                Play Now
              </button>
              <button
                type="button"
                disabled={busy || !urlInput.trim()}
                onClick={() => submitVideo('queue')}
                className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium bg-[#1A1D24] hover:bg-[#232730] disabled:opacity-40 border border-[#C9A44C]/35 text-[#E8C96D] rounded-lg whitespace-nowrap"
              >
                <ListPlus className="w-3.5 h-3.5" />
                Queue
              </button>
            </div>
            {inputError && <p className="text-xs text-rose-400">{inputError}</p>}
          </form>

          {/* Synchronized Player Stage */}
          <div className="rounded-xl border border-[#C9A44C]/30 bg-[#090A0D] overflow-hidden shadow-2xl">
            <div className="aspect-video w-full relative">
              {current ? (
                <div ref={playerHostRef} className="w-full h-full" />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center">
                  <div className="w-12 h-12 rounded-xl bg-[#181B22] border border-[#C9A44C]/30 flex items-center justify-center text-[#E0BE5D] mb-3">
                    <Tv className="w-6 h-6" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#F3EFE6]">
                    Nothing playing in {channelLabel}
                  </h3>
                  <p className="text-xs text-[#A8A399] mt-1 max-w-sm leading-relaxed">
                    Paste any YouTube link above—or click Watch Together on a link shared in chat—to
                    watch in sync with everyone in the room.
                  </p>
                </div>
              )}
            </div>

            {current && (
              <div className="px-4 py-3 bg-[#14161B] border-t border-[#C9A44C]/20 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#F3EFE6] truncate">
                    {current.title}
                  </div>
                  <div className="text-xs text-[#A8A399] truncate mt-0.5">
                    {current.author} · Queued by {current.addedByName}
                  </div>
                </div>
                <a
                  href={getYouTubeWatchUrl(current.videoId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#E0BE5D] hover:underline shrink-0"
                >
                  Open
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>

          {/* Up Next Queue */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#A8A399]">
              Up Next Queue ({queue.length})
            </div>
            {queue.length === 0 ? (
              <div className="rounded-lg border border-[#25272E] bg-[#14161B] px-4 py-5 text-center text-xs text-[#8C867A]">
                Queue is empty. Paste a link above and click Queue to line up the next video.
              </div>
            ) : (
              <div className="space-y-1.5">
                {queue.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 p-2 rounded-lg border border-[#C9A44C]/18 bg-[#14161B] hover:border-[#C9A44C]/40 transition-colors"
                  >
                    <span className="w-5 text-center text-[11px] font-mono-tabular text-[#8C867A] shrink-0">
                      {idx + 1}
                    </span>
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-16 h-9 object-cover rounded shrink-0 bg-[#090A0D]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#F3EFE6] truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[#8C867A] truncate">
                        {item.author} · Added by {item.addedByName}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        sendWs({
                          type: 'yt:play',
                          channelId,
                          video: {
                            videoId: item.videoId,
                            title: item.title,
                            author: item.author,
                            thumbnail: item.thumbnail,
                          },
                          removeQueueId: item.id,
                        })
                      }
                      title="Play now"
                      className="p-1.5 rounded-md text-[#E0BE5D] hover:bg-[#1E2128]"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        sendWs({ type: 'yt:queue:remove', channelId, itemId: item.id })
                      }
                      title="Remove from queue"
                      className="p-1.5 rounded-md text-[#8C867A] hover:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Companion Live Chat Sidebar */}
        <aside className="w-full lg:w-[300px] shrink-0 bg-[#14161B] border-t lg:border-t-0 lg:border-l border-[#C9A44C]/22 flex flex-col max-h-[38vh] lg:max-h-none">
          <div className="px-3.5 py-2.5 border-b border-[#C9A44C]/18 text-xs font-semibold text-[#E8C96D] shrink-0">
            Lounge Chat · {channelLabel}
          </div>

          <div className="flex-1 overflow-y-auto messenger-scroll p-3 space-y-2.5">
            {messages.length === 0 ? (
              <p className="text-xs text-[#8C867A] text-center py-6">
                Send a message while you watch together.
              </p>
            ) : (
              messages.slice(-40).map((msg) => (
                <div key={msg.id} className="flex items-start gap-2">
                  <Avatar src={msg.senderAvatar} name={msg.senderName} size={24} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className="text-xs font-semibold truncate"
                        style={{ color: msg.senderColor || '#E0BE5D' }}
                      >
                        {msg.senderName}
                      </span>
                      <span className="text-[10px] font-mono-tabular text-[#7E7970] shrink-0">
                        {formatTime(msg.timestamp)}
                      </span>
                    </div>
                    {msg.text && (
                      <p className="text-xs text-[#EDE8DC] break-words whitespace-pre-wrap leading-relaxed">
                        {renderTextWithEmoticons(msg.text, customEmoticons)}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="p-2.5 border-t border-[#C9A44C]/18 bg-[#111318] flex items-center gap-1.5 shrink-0">
            <input
              type="text"
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCompanionSend();
                }
              }}
              placeholder="React or chat..."
              className="flex-1 h-8 px-2.5 text-xs bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCompanionSend}
              disabled={!chatDraft.trim()}
              aria-label="Send message"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-[#D4AF37] hover:bg-[#E0BE5D] disabled:bg-[#22242B] disabled:text-[#6B675E] text-[#111216] shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
