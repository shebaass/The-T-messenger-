import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Grid,
  HeadphoneOff,
  Headphones,
  Link2,
  Maximize2,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import type { UserProfile, VoiceParticipant } from '../types';
import { Avatar } from './Avatar';

interface VideoTileProps {
  participant: VoiceParticipant;
  stream: MediaStream | null;
  isSelf: boolean;
  speaking: boolean;
  isPinned: boolean;
  onTogglePin: () => void;
  compact?: boolean;
}

const VideoTile: React.FC<VideoTileProps> = ({
  participant,
  stream,
  isSelf,
  speaking,
  isPinned,
  onTogglePin,
  compact = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasLiveVideo = Boolean(
    stream &&
      stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled) &&
      (participant.videoEnabled || participant.screenSharing)
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (hasLiveVideo && stream) {
      el.srcObject = stream;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [hasLiveVideo, stream]);

  return (
    <button
      type="button"
      onClick={onTogglePin}
      title={isPinned ? 'Return to grid view' : `Spotlight ${participant.name}`}
      className={`group relative overflow-hidden rounded-2xl bg-[#14161B] border transition-all text-left w-full h-full ${
        compact ? 'min-h-[92px]' : 'min-h-[180px]'
      } ${
        speaking
          ? 'border-[#E8C96D] ring-2 ring-[#D4AF37]/50'
          : isPinned
          ? 'border-[#C9A44C]/60'
          : 'border-[#C9A44C]/22 hover:border-[#C9A44C]/45'
      }`}
    >
      {hasLiveVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full ${
            participant.screenSharing ? 'object-contain bg-black' : 'object-cover'
          } ${isSelf && !participant.screenSharing ? 'scale-x-[-1]' : ''}`}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 bg-gradient-to-b from-[#171A21] to-[#101216] p-4">
          <Avatar
            src={participant.avatar}
            name={participant.name}
            size={compact ? 42 : 76}
            speaking={speaking}
          />
          {!compact && (
            <span className="text-xs text-[#8C867A]">Camera off</span>
          )}
        </div>
      )}

      {/* Top status badges */}
      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
        {participant.screenSharing && (
          <span className="px-2 py-0.5 rounded-md bg-emerald-600/90 text-white text-[10px] font-semibold inline-flex items-center gap-1">
            <Monitor className="w-3 h-3" />
            Sharing
          </span>
        )}
        {!compact && (
          <span className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md bg-black/55 text-[#E8C96D]">
            {isPinned ? <Grid className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </span>
        )}
      </div>

      {/* Bottom nameplate */}
      <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-semibold text-[#F3EFE6] truncate">
            {participant.name}
            {isSelf ? ' (You)' : ''}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {participant.muted ? (
            <span className="w-5 h-5 rounded-full bg-rose-600/90 text-white inline-flex items-center justify-center">
              <MicOff className="w-3 h-3" />
            </span>
          ) : (
            <span
              className={`w-5 h-5 rounded-full inline-flex items-center justify-center ${
                speaking ? 'bg-[#D4AF37] text-[#111216]' : 'bg-black/55 text-[#E6E0D4]'
              }`}
            >
              <Mic className="w-3 h-3" />
            </span>
          )}
        </div>
      </div>
    </button>
  );
};

interface VideoConferenceViewProps {
  self: UserProfile;
  channelLabel: string;
  isDm: boolean;
  participants: VoiceParticipant[];
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  speakingUsers: Set<string>;
  muted: boolean;
  deafened: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
  inThisCall: boolean;
  voiceError: string | null;
  onClearError: () => void;
  onOpenMenu: () => void;
  onBackToChat: () => void;
  onJoinVideo: () => void;
  onJoinAudio: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare: () => void;
  onLeave: () => void;
  onCopyInvite: () => void;
}

export const VideoConferenceView: React.FC<VideoConferenceViewProps> = ({
  self,
  channelLabel,
  isDm,
  participants,
  localStream,
  remoteStreams,
  speakingUsers,
  muted,
  deafened,
  videoEnabled,
  screenSharing,
  inThisCall,
  voiceError,
  onClearError,
  onOpenMenu,
  onBackToChat,
  onJoinVideo,
  onJoinAudio,
  onToggleMute,
  onToggleDeafen,
  onToggleVideo,
  onToggleScreenShare,
  onLeave,
  onCopyInvite,
}) => {
  const [pinnedUserId, setPinnedUserId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Merge self into the participant list if active locally before presence sync arrives
  const displayedParticipants: VoiceParticipant[] = inThisCall
    ? participants.some((p) => p.userId === self.id)
      ? participants.map((p) =>
          p.userId === self.id
            ? {
                ...p,
                muted,
                deafened,
                videoEnabled,
                screenSharing,
              }
            : p
        )
      : [
          {
            userId: self.id,
            name: self.name,
            avatar: self.avatar,
            muted,
            deafened,
            videoEnabled,
            screenSharing,
          },
          ...participants,
        ]
    : participants;

  // Auto-clear pinned participant if they left
  useEffect(() => {
    if (pinnedUserId && !displayedParticipants.some((p) => p.userId === pinnedUserId)) {
      setPinnedUserId(null);
    }
  }, [displayedParticipants, pinnedUserId]);

  const pinnedParticipant = pinnedUserId
    ? displayedParticipants.find((p) => p.userId === pinnedUserId) || null
    : null;
  const sideParticipants = pinnedParticipant
    ? displayedParticipants.filter((p) => p.userId !== pinnedParticipant.userId)
    : [];

  const gridClass =
    displayedParticipants.length <= 1
      ? 'grid-cols-1 max-w-3xl mx-auto'
      : displayedParticipants.length === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : displayedParticipants.length <= 4
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  const handleInvite = () => {
    onCopyInvite();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-[#0E0F12] overflow-hidden">
      {/* Header */}
      <header className="min-h-[56px] pt-[env(safe-area-inset-top)] px-3 sm:px-4 border-b border-[#C9A44C]/22 bg-[#14161B] flex items-center justify-between gap-2 sm:gap-4 shrink-0">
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
              <Video className="w-4 h-4 text-[#D4AF37] shrink-0" />
              {isDm ? `Video Call · ${channelLabel}` : `Conference · ${channelLabel}`}
            </h2>
            <p className="text-xs text-[#A8A399] truncate flex items-center gap-1.5">
              <Users className="w-3 h-3 shrink-0" />
              <span className="tabular-nums">{displayedParticipants.length}</span> in conference
              {pinnedParticipant ? ' · Spotlight view' : ' · Tap any tile to spotlight'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isDm && (
            <button
              type="button"
              onClick={handleInvite}
              className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#D6D0C4] bg-[#1A1D24] hover:bg-[#232730] border border-[#2C2D33] rounded-lg transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Copied' : 'Invite'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBackToChat}
            className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#E8C96D] bg-[#D4AF37]/12 hover:bg-[#D4AF37]/20 border border-[#C9A44C]/35 rounded-lg transition-colors whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back to Chat</span>
          </button>
        </div>
      </header>

      {/* Error banner */}
      {voiceError && (
        <div className="px-4 py-2 bg-rose-950/60 border-b border-rose-500/35 text-xs text-rose-200 flex items-center justify-between gap-2 shrink-0">
          <span>{voiceError}</span>
          <button
            type="button"
            onClick={onClearError}
            className="font-medium text-rose-100 hover:underline whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Stage */}
      <div className="flex-1 min-h-0 overflow-y-auto messenger-scroll p-3 sm:p-5">
        {!inThisCall ? (
          <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center max-w-md mx-auto px-4 space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-[#16181F] border border-[#C9A44C]/35 flex items-center justify-center text-[#E8C96D]">
              <Video className="w-8 h-8" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#F3EFE6]">
                {displayedParticipants.length > 0
                  ? `${displayedParticipants.length} ${
                      displayedParticipants.length === 1 ? 'person is' : 'people are'
                    } in ${channelLabel}`
                  : `Start a video conference in ${channelLabel}`}
              </h3>
              <p className="text-sm text-[#A8A399] mt-1.5 leading-relaxed">
                Face-to-face HD video calls, group conferences, and live screen sharing right inside The T Messenger.
              </p>
            </div>

            {displayedParticipants.length > 0 && (
              <div className="flex items-center justify-center gap-2 flex-wrap">
                {displayedParticipants.map((p) => (
                  <div
                    key={p.userId}
                    className="inline-flex items-center gap-2 pr-3 pl-1 py-1 rounded-full bg-[#14161B] border border-[#C9A44C]/28"
                  >
                    <Avatar src={p.avatar} name={p.name} size={26} />
                    <span className="text-xs font-medium text-[#F3EFE6]">{p.name}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={onJoinVideo}
                className="w-full sm:w-auto min-h-[46px] px-6 inline-flex items-center justify-center gap-2 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                <Video className="w-4 h-4" />
                {displayedParticipants.length > 0 ? 'Join with Video' : 'Start Video Call'}
              </button>
              <button
                type="button"
                onClick={onJoinAudio}
                className="w-full sm:w-auto min-h-[46px] px-5 inline-flex items-center justify-center gap-2 bg-[#1A1D24] hover:bg-[#232730] border border-[#C9A44C]/35 text-[#E8C96D] text-sm font-medium rounded-xl transition-colors whitespace-nowrap"
              >
                <Mic className="w-4 h-4" />
                Audio Only
              </button>
            </div>
          </div>
        ) : pinnedParticipant ? (
          <div className="h-full flex flex-col lg:flex-row gap-3 min-h-[360px]">
            <div className="flex-1 min-h-[260px]">
              <VideoTile
                participant={pinnedParticipant}
                stream={
                  pinnedParticipant.userId === self.id
                    ? localStream
                    : remoteStreams[pinnedParticipant.userId] || null
                }
                isSelf={pinnedParticipant.userId === self.id}
                speaking={speakingUsers.has(pinnedParticipant.userId)}
                isPinned
                onTogglePin={() => setPinnedUserId(null)}
              />
            </div>
            {sideParticipants.length > 0 && (
              <div className="flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-y-auto lg:w-[220px] shrink-0">
                {sideParticipants.map((p) => (
                  <div key={p.userId} className="w-[156px] lg:w-full h-[108px] lg:h-[132px] shrink-0">
                    <VideoTile
                      participant={p}
                      stream={p.userId === self.id ? localStream : remoteStreams[p.userId] || null}
                      isSelf={p.userId === self.id}
                      speaking={speakingUsers.has(p.userId)}
                      isPinned={false}
                      compact
                      onTogglePin={() => setPinnedUserId(p.userId)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className={`h-full min-h-[320px] grid gap-3 auto-rows-fr ${gridClass}`}>
            {displayedParticipants.map((p) => (
              <VideoTile
                key={p.userId}
                participant={p}
                stream={p.userId === self.id ? localStream : remoteStreams[p.userId] || null}
                isSelf={p.userId === self.id}
                speaking={speakingUsers.has(p.userId)}
                isPinned={false}
                onTogglePin={() => setPinnedUserId(p.userId)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Bottom Call Controls Dock */}
      {inThisCall && (
        <div className="px-3 sm:px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[#C9A44C]/22 bg-[#14161B] flex items-center justify-center gap-2 sm:gap-3 flex-wrap shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            className={`min-h-[44px] px-3.5 sm:px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-xl border transition-colors ${
              muted
                ? 'bg-rose-950/70 border-rose-500/50 text-rose-200'
                : 'bg-[#1A1D24] border-[#C9A44C]/30 text-[#F3EFE6] hover:bg-[#232730]'
            }`}
          >
            {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{muted ? 'Unmute' : 'Mute'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleVideo}
            className={`min-h-[44px] px-3.5 sm:px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-xl border transition-colors ${
              videoEnabled
                ? 'bg-[#D4AF37]/18 border-[#D4AF37]/50 text-[#E8C96D]'
                : 'bg-[#1A1D24] border-[#2E3038] text-[#A8A399] hover:text-[#F3EFE6] hover:bg-[#232730]'
            }`}
          >
            {videoEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
            <span>{videoEnabled ? 'Stop Video' : 'Start Video'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleScreenShare}
            className={`min-h-[44px] px-3.5 sm:px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-xl border transition-colors ${
              screenSharing
                ? 'bg-emerald-700/80 border-emerald-500/60 text-white'
                : 'bg-[#1A1D24] border-[#2E3038] text-[#D6D0C4] hover:bg-[#232730]'
            }`}
          >
            {screenSharing ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
            <span className="hidden sm:inline">{screenSharing ? 'Stop Share' : 'Share Screen'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDeafen}
            title={deafened ? 'Undeafen audio' : 'Deafen audio'}
            className={`min-h-[44px] min-w-[44px] px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-xl border transition-colors ${
              deafened
                ? 'bg-[#2A2210] border-[#D4AF37]/50 text-[#E8C96D]'
                : 'bg-[#1A1D24] border-[#2E3038] text-[#D6D0C4] hover:bg-[#232730]'
            }`}
          >
            {deafened ? <HeadphoneOff className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
            <span className="hidden md:inline">{deafened ? 'Deafened' : 'Audio'}</span>
          </button>

          <button
            type="button"
            onClick={onLeave}
            className="min-h-[44px] px-4 sm:px-5 inline-flex items-center justify-center gap-1.5 bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold rounded-xl transition-colors"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Leave</span>
          </button>
        </div>
      )}
    </div>
  );
};
