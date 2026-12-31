import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Flame,
  Link2,
  Mail,
  MessageSquare,
  ShieldCheck,
  Tv,
  X,
} from 'lucide-react';
import { STATUS_META, type LinkedProfiles, type UserProfile } from '../types';
import { Avatar } from './Avatar';

interface ServiceDef {
  key: keyof LinkedProfiles;
  label: string;
  placeholder: string;
  hint: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
  icon: 'flame' | 'mail-yahoo' | 'mail-hotmail' | 'tv-youtube';
}

export const LINKED_SERVICES: ServiceDef[] = [
  {
    key: 'grindr',
    label: 'Grindr',
    placeholder: '@yourhandle or profile URL',
    hint: 'Handle or https:// link',
    accent: '#EAB308',
    badgeBg: 'bg-amber-500/15 border-amber-400/35',
    badgeText: 'text-amber-300',
    icon: 'flame',
  },
  {
    key: 'yahoo',
    label: 'Yahoo',
    placeholder: 'yourname@yahoo.com or Yahoo ID',
    hint: 'Yahoo email or classic ID',
    accent: '#C4B5FD',
    badgeBg: 'bg-purple-400/15 border-purple-300/35',
    badgeText: 'text-purple-200',
    icon: 'mail-yahoo',
  },
  {
    key: 'hotmail',
    label: 'Hotmail',
    placeholder: 'yourname@hotmail.com',
    hint: 'Hotmail / Outlook address',
    accent: '#7DD3FC',
    badgeBg: 'bg-sky-400/15 border-sky-300/35',
    badgeText: 'text-sky-200',
    icon: 'mail-hotmail',
  },
  {
    key: 'youtube',
    label: 'YouTube',
    placeholder: '@channel or youtube.com/@channel',
    hint: 'Channel handle or URL',
    accent: '#FCA5A5',
    badgeBg: 'bg-rose-500/15 border-rose-400/35',
    badgeText: 'text-rose-200',
    icon: 'tv-youtube',
  },
];

function getSafeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      return null;
    }
  }
  return null;
}

function getSafeMailtoUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return `mailto:${encodeURIComponent(trimmed).replace(/%40/g, '@')}`;
  }
  return null;
}

export function countLinkedProfiles(profiles?: LinkedProfiles): number {
  if (!profiles) return 0;
  return [profiles.grindr, profiles.yahoo, profiles.hotmail, profiles.youtube].filter(
    (v) => typeof v === 'string' && v.trim().length > 0
  ).length;
}

const ServiceIcon: React.FC<{ icon: ServiceDef['icon']; className?: string }> = ({
  icon,
  className = 'w-3.5 h-3.5',
}) => {
  if (icon === 'flame') return <Flame className={className} />;
  if (icon === 'tv-youtube') return <Tv className={className} />;
  return <Mail className={className} />;
};

interface EditLinkedProfilesModalProps {
  open: boolean;
  initialProfiles?: LinkedProfiles;
  onClose: () => void;
  onSave: (profiles: LinkedProfiles) => void;
}

export const EditLinkedProfilesModal: React.FC<EditLinkedProfilesModalProps> = ({
  open,
  initialProfiles,
  onClose,
  onSave,
}) => {
  const [grindr, setGrindr] = useState(initialProfiles?.grindr || '');
  const [yahoo, setYahoo] = useState(initialProfiles?.yahoo || '');
  const [hotmail, setHotmail] = useState(initialProfiles?.hotmail || '');
  const [youtube, setYoutube] = useState(initialProfiles?.youtube || '');

  useEffect(() => {
    if (open) {
      setGrindr(initialProfiles?.grindr || '');
      setYahoo(initialProfiles?.yahoo || '');
      setHotmail(initialProfiles?.hotmail || '');
      setYoutube(initialProfiles?.youtube || '');
    }
  }, [
    open,
    initialProfiles?.grindr,
    initialProfiles?.yahoo,
    initialProfiles?.hotmail,
    initialProfiles?.youtube,
  ]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: LinkedProfiles = {};
    if (grindr.trim()) cleaned.grindr = grindr.trim().slice(0, 120);
    if (yahoo.trim()) cleaned.yahoo = yahoo.trim().slice(0, 120);
    if (hotmail.trim()) cleaned.hotmail = hotmail.trim().slice(0, 120);
    if (youtube.trim()) cleaned.youtube = youtube.trim().slice(0, 120);
    onSave(cleaned);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Link external profiles"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#14161B] border border-[#C9A44C]/35 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#C9A44C]/20">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#D4AF37]" />
            <h2 className="font-display text-base font-semibold text-[#E8C96D]">
              Linked Profiles
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[#A8A399] hover:bg-[#1E2128]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {LINKED_SERVICES.map((svc) => {
            const value =
              svc.key === 'grindr'
                ? grindr
                : svc.key === 'yahoo'
                  ? yahoo
                  : svc.key === 'hotmail'
                    ? hotmail
                    : youtube;
            const setter =
              svc.key === 'grindr'
                ? setGrindr
                : svc.key === 'yahoo'
                  ? setYahoo
                  : svc.key === 'hotmail'
                    ? setHotmail
                    : setYoutube;
            return (
              <div key={svc.key}>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor={`link-${svc.key}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F3EFE6]"
                  >
                    <span
                      className={`w-5 h-5 rounded-md border inline-flex items-center justify-center ${svc.badgeBg} ${svc.badgeText}`}
                    >
                      <ServiceIcon icon={svc.icon} className="w-3 h-3" />
                    </span>
                    {svc.label}
                  </label>
                  <span className="text-[10.5px] text-[#7E7970]">{svc.hint}</span>
                </div>
                <input
                  id={`link-${svc.key}`}
                  type="text"
                  maxLength={120}
                  value={value}
                  onChange={(e) => setter(e.target.value)}
                  placeholder={svc.placeholder}
                  className="w-full h-9 px-3 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            );
          })}

          <div className="flex items-start gap-2 rounded-lg bg-[#0E0F12] border border-[#C9A44C]/18 p-3 text-[11px] text-[#8C867A] leading-relaxed">
            <ShieldCheck className="w-3.5 h-3.5 text-[#C9A44C] shrink-0 mt-0.5" />
            <span>
              Optional contact &amp; profile links shown on your card so others can reach you on
              Grindr, Yahoo, Hotmail, or YouTube. Never enter a password here.
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setGrindr('');
                setYahoo('');
                setHotmail('');
                setYoutube('');
              }}
              className="h-9 px-3 text-xs text-[#8C867A] hover:text-rose-300 rounded-lg"
            >
              Clear all
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 text-xs font-medium text-[#A8A399] hover:text-[#F3EFE6] hover:bg-[#1E2128] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-4 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-xs font-semibold rounded-lg"
              >
                Save Links
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

interface MemberProfileModalProps {
  member: UserProfile | null;
  isSelf: boolean;
  onClose: () => void;
  onStartDm: (member: UserProfile) => void;
  onEditSelfLinks: () => void;
  showToast: (text: string) => void;
}

export const MemberProfileModal: React.FC<MemberProfileModalProps> = ({
  member,
  isSelf,
  onClose,
  onStartDm,
  onEditSelfLinks,
  showToast,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!member) return null;

  const profiles = member.linkedProfiles || {};
  const available = LINKED_SERVICES.filter((svc) => {
    const val = profiles[svc.key];
    return typeof val === 'string' && val.trim().length > 0;
  });

  const handleCopy = (key: string, label: string, value: string) => {
    navigator.clipboard
      ?.writeText(value)
      .then(() => {
        setCopiedKey(key);
        showToast(`Copied ${label} link`);
        window.setTimeout(() => setCopiedKey(null), 1600);
      })
      .catch(() => showToast('Copy unavailable in this browser.'));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${member.name} profile`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-[#14161B] border border-[#C9A44C]/35 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-[#C9A44C]/20 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar src={member.avatar} name={member.name} size={52} status={member.status} />
            <div className="min-w-0">
              <h2
                className="font-display text-base font-semibold truncate"
                style={{ color: member.color || '#E8C96D' }}
              >
                {member.name}
                {isSelf ? ' (you)' : ''}
              </h2>
              <div className={`text-xs font-medium mt-0.5 ${STATUS_META[member.status].textClass}`}>
                {STATUS_META[member.status].label}
              </div>
              {member.statusMessage && (
                <p className="text-xs text-[#C8C2B6] mt-1 leading-relaxed break-words">
                  {member.statusMessage}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[#A8A399] hover:bg-[#1E2128]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#A8A399]">Linked Profiles</span>
            {isSelf && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditSelfLinks();
                }}
                className="text-xs font-medium text-[#E0BE5D] hover:text-[#F0D685]"
              >
                Edit links
              </button>
            )}
          </div>

          {available.length === 0 ? (
            <div className="rounded-lg border border-[#26282F] bg-[#0E0F12] px-3.5 py-4 text-center">
              <p className="text-xs text-[#8C867A]">
                {isSelf
                  ? 'Link your Grindr, Yahoo, or Hotmail contact to show it on your profile.'
                  : 'No external profiles linked yet.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {available.map((svc) => {
                const value = String(profiles[svc.key] || '').trim();
                const youtubeHandleUrl =
                  svc.key === 'youtube' && /^@[a-zA-Z0-9._-]{2,60}$/.test(value)
                    ? `https://www.youtube.com/${value}`
                    : null;
                const externalUrl =
                  svc.key === 'grindr' || svc.key === 'youtube'
                    ? getSafeExternalUrl(value) || youtubeHandleUrl
                    : null;
                const mailtoUrl =
                  svc.key === 'yahoo' || svc.key === 'hotmail' ? getSafeMailtoUrl(value) : null;
                const href = externalUrl || mailtoUrl;

                return (
                  <div
                    key={svc.key}
                    className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-[#0E0F12] border border-[#2A2C34]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-md border flex items-center justify-center shrink-0 ${svc.badgeBg} ${svc.badgeText}`}
                      >
                        <ServiceIcon icon={svc.icon} className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[#A8A399]">{svc.label}</div>
                        <div className="text-xs font-medium text-[#F3EFE6] truncate">{value}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {href && (
                        <a
                          href={href}
                          target={externalUrl ? '_blank' : undefined}
                          rel={externalUrl ? 'noopener noreferrer' : undefined}
                          title={externalUrl ? `Open ${svc.label} link` : `Email via ${svc.label}`}
                          className="p-1.5 rounded-md text-[#E0BE5D] hover:bg-[#1E2128]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(svc.key, svc.label, value)}
                        title={`Copy ${svc.label}`}
                        className="p-1.5 rounded-md text-[#A8A399] hover:text-[#F3EFE6] hover:bg-[#1E2128]"
                      >
                        {copiedKey === svc.key ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!isSelf && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartDm(member);
              }}
              className="w-full h-9 mt-2 inline-flex items-center justify-center gap-1.5 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-xs font-semibold rounded-lg"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Direct Message
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const LinkedProfileChips: React.FC<{ profiles?: LinkedProfiles; compact?: boolean }> = ({
  profiles,
  compact = false,
}) => {
  if (!profiles) return null;
  const active = LINKED_SERVICES.filter((svc) => {
    const val = profiles[svc.key];
    return typeof val === 'string' && val.trim().length > 0;
  });
  if (active.length === 0) return null;

  return (
    <div className="flex items-center gap-1 flex-wrap">
      {active.map((svc) => (
        <span
          key={svc.key}
          title={`${svc.label}: ${profiles[svc.key]}`}
          className={`inline-flex items-center gap-1 rounded border font-medium ${svc.badgeBg} ${svc.badgeText} ${
            compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
          }`}
        >
          <ServiceIcon icon={svc.icon} className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
          {!compact && svc.label}
        </span>
      ))}
    </div>
  );
};
