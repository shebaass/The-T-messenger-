import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Link2,
  Loader2,
  LogOut,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  AVATAR_PRESETS,
  NAME_COLORS,
  STATUS_META,
  STATUS_PRESETS,
  type LinkedProfiles,
  type PresenceStatus,
  type UserProfile,
} from '../types';
import {
  createGoogleUserProfile,
  getRememberMePreference,
  saveRememberMePreference,
  signInWithGoogleRemember,
  signOutGoogle,
} from '../firebase';
import { Avatar } from './Avatar';
import { PWAInstallButton } from './PWAInstallButton';

interface SignInModalProps {
  initialRoomName?: string;
  pendingGoogleUser?: User | null;
  authChecking?: boolean;
  onGoogleProfileReady: (profile: Omit<UserProfile, 'activeRoomId'>, rememberMe: boolean) => void;
  onSignInGuest: (profile: Omit<UserProfile, 'activeRoomId'>) => void;
  onClearPendingGoogle?: () => void;
}

function getOrCreateGuestUserId(): string {
  const existing = sessionStorage.getItem('yodel_uid');
  if (existing) return existing;
  const generated = `u_${crypto.randomUUID().slice(0, 12)}`;
  sessionStorage.setItem('yodel_uid', generated);
  return generated;
}

const GoogleGlyph = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

export const SignInModal: React.FC<SignInModalProps> = ({
  initialRoomName,
  pendingGoogleUser,
  authChecking = false,
  onGoogleProfileReady,
  onSignInGuest,
  onClearPendingGoogle,
}) => {
  const [rememberMe, setRememberMe] = useState<boolean>(() => getRememberMePreference());
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showGuestForm, setShowGuestForm] = useState(false);

  // Profile fields (shared between new Google profile setup and guest mode)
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Pre-fill screen name & avatar when a brand-new Google user completes sign-up
  useEffect(() => {
    if (!pendingGoogleUser) return;
    if (pendingGoogleUser.displayName) {
      setName(pendingGoogleUser.displayName.slice(0, 32));
    }
    if (pendingGoogleUser.photoURL) {
      setAvatar(pendingGoogleUser.photoURL);
    }
  }, [pendingGoogleUser]);

  const handleToggleRemember = (next: boolean) => {
    setRememberMe(next);
    saveRememberMePreference(next);
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogleRemember(rememberMe);
      // App.tsx's onAuthStateChanged listener loads saved profile or sets pendingGoogleUser
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Google sign-in was cancelled. Tap the button to try again.');
      } else if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the sign-in popup. Please allow popups and try again.');
      } else {
        setError('Could not sign in with Google right now. Please try again.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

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

  const buildLinkedProfiles = (): LinkedProfiles | undefined => {
    const linkedProfiles: LinkedProfiles = {};
    if (grindr.trim()) linkedProfiles.grindr = grindr.trim().slice(0, 120);
    if (yahoo.trim()) linkedProfiles.yahoo = yahoo.trim().slice(0, 120);
    if (hotmail.trim()) linkedProfiles.hotmail = hotmail.trim().slice(0, 120);
    if (youtube.trim()) linkedProfiles.youtube = youtube.trim().slice(0, 120);
    return Object.keys(linkedProfiles).length > 0 ? linkedProfiles : undefined;
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) {
      setError('Enter a screen name of at least 2 characters.');
      return;
    }
    const linkedProfiles = buildLinkedProfiles();

    if (pendingGoogleUser) {
      setSaving(true);
      setError(null);
      try {
        const saved = await createGoogleUserProfile({
          user: pendingGoogleUser,
          rememberMe,
          profile: {
            name: cleaned.slice(0, 32),
            avatar,
            status,
            statusMessage: statusMessage.trim().slice(0, 120),
            color,
            linkedProfiles,
          },
        });
        onGoogleProfileReady(saved, rememberMe);
      } catch {
        setError('Could not save your Google profile. Please try again.');
      } finally {
        setSaving(false);
      }
      return;
    }

    onSignInGuest({
      id: getOrCreateGuestUserId(),
      name: cleaned.slice(0, 32),
      avatar,
      status,
      statusMessage: statusMessage.trim().slice(0, 120),
      color,
      linkedProfiles,
    });
  };

  const handleSwitchGoogleAccount = async () => {
    await signOutGoogle().catch(() => {});
    onClearPendingGoogle?.();
    setError(null);
  };

  const avatarChoices =
    pendingGoogleUser?.photoURL
      ? [
          {
            id: 'google-photo',
            label: 'Google',
            url: pendingGoogleUser.photoURL,
          },
          ...AVATAR_PRESETS,
        ]
      : AVATAR_PRESETS;

  const showProfileForm = Boolean(pendingGoogleUser) || showGuestForm;

  return (
    <div className="min-h-[100dvh] w-full bg-[#0E0F12] flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 overflow-y-auto">
      <div className="w-full max-w-md bg-[#14161B] border border-[#C9A44C]/35 rounded-xl p-5 sm:p-8 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 pb-5 mb-5 border-b border-[#C9A44C]/20">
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
              {pendingGoogleUser
                ? 'Set up your messenger profile'
                : initialRoomName
                ? `Sign in to join ${initialRoomName}`
                : 'Chat rooms, video conferences, live GPS & YouTube lounge.'}
            </p>
          </div>
          <Avatar src={avatar} name={name || 'T'} size={48} status={status} />
        </div>

        {/* Checking existing Remember Me session */}
        {authChecking && !pendingGoogleUser ? (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-6 h-6 text-[#D4AF37] animate-spin" />
            <p className="text-xs text-[#A8A399]">Checking your saved Google session…</p>
          </div>
        ) : (
          <>
            {/* Google Sign-Up / Sign-In Card */}
            {!pendingGoogleUser ? (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading}
                  className="w-full min-h-[48px] px-4 inline-flex items-center justify-center gap-2.5 bg-[#F3EFE6] hover:bg-white disabled:opacity-70 text-[#111216] text-sm font-semibold rounded-xl transition-colors shadow-lg"
                >
                  {googleLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#111216]" />
                  ) : (
                    <GoogleGlyph />
                  )}
                  {googleLoading ? 'Connecting to Google…' : 'Continue with Google'}
                </button>

                {/* Remember Me Option */}
                <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#0E0F12] border border-[#2C2D33] cursor-pointer hover:border-[#C9A44C]/40 transition-colors">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                        rememberMe
                          ? 'bg-[#D4AF37] border-[#D4AF37] text-[#111216]'
                          : 'bg-[#14161B] border-[#3A3C45] text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => handleToggleRemember(e.target.checked)}
                      className="sr-only"
                    />
                    <div>
                      <div className="text-xs font-semibold text-[#F3EFE6]">Remember me</div>
                      <div className="text-[11px] text-[#8C867A]">
                        {rememberMe
                          ? 'Stay signed in across reloads & restarts'
                          : 'Sign out automatically when you close this tab'}
                      </div>
                    </div>
                  </div>
                </label>

                <div className="flex items-center gap-3 pt-1">
                  <span className="h-px flex-1 bg-[#25272E]" />
                  <button
                    type="button"
                    onClick={() => setShowGuestForm((v) => !v)}
                    className="text-[11px] font-medium text-[#A8A399] hover:text-[#E8C96D] inline-flex items-center gap-1"
                  >
                    Or continue as guest
                    {showGuestForm ? (
                      <ChevronUp className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                  </button>
                  <span className="h-px flex-1 bg-[#25272E]" />
                </div>
              </div>
            ) : (
              <div className="mb-4 p-3 rounded-lg bg-[#0E0F12] border border-[#C9A44C]/35 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <GoogleGlyph />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F3EFE6] truncate">
                      {pendingGoogleUser.displayName || 'Google Account'}
                    </div>
                    <div className="text-[11px] text-[#8C867A] truncate">
                      {pendingGoogleUser.email}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSwitchGoogleAccount}
                  title="Use a different Google account"
                  className="text-[11px] font-medium text-[#A8A399] hover:text-rose-400 inline-flex items-center gap-1 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Switch
                </button>
              </div>
            )}

            {/* Profile Setup Form (new Google profile OR guest option) */}
            {showProfileForm && (
              <form onSubmit={handleProfileSubmit} className={`space-y-4 ${pendingGoogleUser ? '' : 'mt-4'}`}>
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
                  <div
                    className={`grid gap-2 ${
                      avatarChoices.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
                    }`}
                  >
                    {avatarChoices.map((preset) => {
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
                            className={`text-[10px] font-semibold tracking-wide truncate max-w-full ${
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
                            color === swatch
                              ? 'ring-2 ring-offset-1 ring-offset-[#0E0F12] ring-[#D4AF37] scale-110'
                              : 'hover:scale-105'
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

                {pendingGoogleUser && (
                  <label className="flex items-center gap-2.5 text-xs text-[#D6D0C4] cursor-pointer">
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${
                        rememberMe
                          ? 'bg-[#D4AF37] border-[#D4AF37] text-[#111216]'
                          : 'bg-[#0E0F12] border-[#3A3C45] text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => handleToggleRemember(e.target.checked)}
                      className="sr-only"
                    />
                    Remember me on this device
                  </label>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[#D4AF37] hover:bg-[#E0BE5D] disabled:opacity-60 text-[#111216] text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving profile…
                    </>
                  ) : (
                    <>
                      {pendingGoogleUser ? 'Save Profile & Enter' : 'Enter as Guest'}
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            {error && (
              <p className="mt-3 text-xs text-rose-400 font-medium" role="alert">
                {error}
              </p>
            )}
          </>
        )}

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
