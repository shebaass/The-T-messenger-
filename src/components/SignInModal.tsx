import React, { useRef, useState } from 'react';
import { Upload, ArrowRight, ChevronDown, ChevronUp, Link2 } from 'lucide-react';
import {
  AVATAR_PRESETS,
  NAME_COLORS,
  STATUS_META,
  STATUS_PRESETS,
  type LinkedProfiles,
  type PresenceStatus,
  type UserProfile,
} from '../types';
import { Avatar } from './Avatar';
import { PWAInstallButton } from './PWAInstallButton';

interface SignInModalProps {
  initialRoomName?: string;
  onSignIn: (profile: Omit<UserProfile, 'activeRoomId'>) => void;
}

function getOrCreateUserId(): string {
  const existing = sessionStorage.getItem('yodel_uid');
  if (existing) return existing;
  const generated = `u_${crypto.randomUUID().slice(0, 12)}`;
  sessionStorage.setItem('yodel_uid', generated);
  return generated;
}

export const SignInModal: React.FC<SignInModalProps> = ({ initialRoomName, onSignIn }) => {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATAR_PRESETS[0].url);
  const [status, setStatus] = useState<PresenceStatus>('available');
  const [statusMessage, setStatusMessage] = useState('');
  const [color, setColor] = useState(NAME_COLORS[0]);
  const [showLinks, setShowLinks] = useState(false);
  const [grindr, setGrindr] = useState('');
  const [yahoo, setYahoo] = useState('');
  const [hotmail, setHotmail] = useState('');
  const [youtube, setYoutube] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      setError('Please pick a PNG, JPG, GIF, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = 128;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        setAvatar(canvas.toDataURL('image/jpeg', 0.88));
        setError(null);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) {
      setError('Enter a screen name of at least 2 characters.');
      return;
    }
    const linkedProfiles: LinkedProfiles = {};
    if (grindr.trim()) linkedProfiles.grindr = grindr.trim().slice(0, 120);
    if (yahoo.trim()) linkedProfiles.yahoo = yahoo.trim().slice(0, 120);
    if (hotmail.trim()) linkedProfiles.hotmail = hotmail.trim().slice(0, 120);
    if (youtube.trim()) linkedProfiles.youtube = youtube.trim().slice(0, 120);

    onSignIn({
      id: getOrCreateUserId(),
      name: cleaned.slice(0, 32),
      avatar,
      status,
      statusMessage: statusMessage.trim().slice(0, 120),
      color,
      linkedProfiles: Object.keys(linkedProfiles).length > 0 ? linkedProfiles : undefined,
    });
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#0E0F12] flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 overflow-y-auto">
      <div className="w-full max-w-md bg-[#14161B] border border-[#C9A44C]/35 rounded-xl p-5 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-5 mb-6 border-b border-[#C9A44C]/20">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#E8C96D]">
                The T Messenger
              </h1>
              <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 border border-[#C9A44C]/40 text-[10px] font-bold text-[#E8C96D]">
                18+
              </span>
            </div>
            <p className="text-sm text-[#A8A399] mt-1">
              {initialRoomName
                ? `Sign in to join ${initialRoomName}`
                : 'Real-time chat rooms, voice, custom emoticons, and file sharing.'}
            </p>
          </div>
          <Avatar src={avatar} name={name || 'T'} size={48} status={status} />
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="screen-name" className="block text-xs font-medium text-[#D6D0C4] mb-1.5">
              Screen name
            </label>
            <input
              id="screen-name"
              type="text"
              autoFocus
              maxLength={32}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Alex, Maya, night_owl"
              className="w-full h-10 px-3 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none transition-colors"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-[#D6D0C4]">Buddy icon</span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E0BE5D] hover:text-[#F0D685] whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload photo
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {AVATAR_PRESETS.map((preset) => {
                const selected = avatar === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setAvatar(preset.url)}
                    title={preset.label}
                    className={`group p-1 rounded-lg border transition-colors flex flex-col items-center gap-1 ${
                      selected
                        ? 'border-[#D4AF37] bg-[#D4AF37]/12'
                        : 'border-[#2C2D33] hover:border-[#C9A44C]/50 bg-[#0E0F12]'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-square object-cover rounded-md"
                    />
                    <span
                      className={`text-[10px] font-semibold tracking-wide ${
                        selected ? 'text-[#E8C96D]' : 'text-[#A8A399]'
                      }`}
                    >
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="initial-status" className="block text-xs font-medium text-[#D6D0C4] mb-1.5">
                Presence
              </label>
              <select
                id="initial-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as PresenceStatus)}
                className="w-full h-10 px-2.5 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] focus:border-[#D4AF37] focus:outline-none"
              >
                {(Object.keys(STATUS_META) as PresenceStatus[]).map((key) => (
                  <option key={key} value={key} className="bg-[#14161B] text-[#F3EFE6]">
                    {STATUS_META[key].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="block text-xs font-medium text-[#D6D0C4] mb-1.5">Name color</span>
              <div className="h-10 flex items-center gap-1.5 px-2 border border-[#2C2D33] rounded-lg bg-[#0E0F12]">
                {NAME_COLORS.slice(0, 6).map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    aria-label={`Select color ${swatch}`}
                    className={`w-5 h-5 rounded-full transition-transform ${
                      color === swatch ? 'ring-2 ring-offset-1 ring-offset-[#0E0F12] ring-[#D4AF37] scale-110' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="status-message" className="block text-xs font-medium text-[#D6D0C4] mb-1.5">
              Status message (optional)
            </label>
            <input
              id="status-message"
              type="text"
              maxLength={120}
              value={statusMessage}
              onChange={(e) => setStatusMessage(e.target.value)}
              placeholder={STATUS_PRESETS[0]}
              className="w-full h-10 px-3 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <div className="border border-[#2C2D33] rounded-lg bg-[#0E0F12] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowLinks((v) => !v)}
              className="w-full h-9 px-3 flex items-center justify-between text-xs font-medium text-[#D6D0C4] hover:text-[#E8C96D]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#C9A44C]" />
                Link Grindr, Yahoo, Hotmail, or YouTube (optional)
              </span>
              {showLinks ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showLinks && (
              <div className="p-3 pt-1 space-y-2.5 border-t border-[#22242B]">
                <input
                  type="text"
                  maxLength={120}
                  value={grindr}
                  onChange={(e) => setGrindr(e.target.value)}
                  placeholder="Grindr handle or profile URL"
                  className="w-full h-8 px-2.5 text-xs bg-[#14161B] border border-[#2C2D33] rounded-md text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={120}
                  value={yahoo}
                  onChange={(e) => setYahoo(e.target.value)}
                  placeholder="Yahoo ID or email (e.g. name@yahoo.com)"
                  className="w-full h-8 px-2.5 text-xs bg-[#14161B] border border-[#2C2D33] rounded-md text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={120}
                  value={hotmail}
                  onChange={(e) => setHotmail(e.target.value)}
                  placeholder="Hotmail / Outlook email"
                  className="w-full h-8 px-2.5 text-xs bg-[#14161B] border border-[#2C2D33] rounded-md text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={120}
                  value={youtube}
                  onChange={(e) => setYoutube(e.target.value)}
                  placeholder="YouTube @channel or URL"
                  className="w-full h-8 px-2.5 text-xs bg-[#14161B] border border-[#2C2D33] rounded-md text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            )}
          </div>

          {error && (
            <p className="text-xs text-rose-400 font-medium" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full h-10 inline-flex items-center justify-center gap-2 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            Sign In
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#C9A44C]/15 flex items-center justify-between gap-3">
          <p className="text-xs text-[#8C867A] leading-relaxed">
            Install <strong className="text-[#E8C96D]">The T</strong> for full-screen mobile chat &amp; offline history.
          </p>
          <PWAInstallButton variant="compact" className="shrink-0" />
        </div>
      </div>
    </div>
  );
};
