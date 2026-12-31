import React from 'react';
import type { CustomEmoticon } from './types';

export interface BuiltInEmoticon {
  code: string; // e.g. ":)" or ":coffee:"
  label: string;
  render: (size?: number) => React.ReactNode;
}

const FaceBase: React.FC<{ size?: number; bg?: string; stroke?: string; children: React.ReactNode }> = ({
  size = 20,
  bg = '#FDE047',
  stroke = '#B45309',
  children,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="inline-block align-[-4px] shrink-0 select-none"
    aria-hidden="true"
  >
    <circle cx="14" cy="14" r="12" fill={bg} stroke={stroke} strokeWidth="1.6" />
    {children}
  </svg>
);

export const BUILT_IN_EMOTICONS: BuiltInEmoticon[] = [
  {
    code: ':)',
    label: 'Happy',
    render: (s) => (
      <FaceBase size={s}>
        <circle cx="9.8" cy="11.2" r="1.5" fill="#451A03" />
        <circle cx="18.2" cy="11.2" r="1.5" fill="#451A03" />
        <path d="M8.8 16.5C10.2 19.3 17.8 19.3 19.2 16.5" stroke="#451A03" strokeWidth="1.8" strokeLinecap="round" />
      </FaceBase>
    ),
  },
  {
    code: ':D',
    label: 'Big Grin',
    render: (s) => (
      <FaceBase size={s}>
        <path d="M8 11.8C8.6 10.2 10.8 10.2 11.4 11.8" stroke="#451A03" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M16.6 11.8C17.2 10.2 19.4 10.2 20 11.8" stroke="#451A03" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M8.2 15.8H19.8C19.2 19.8 16.8 21.6 14 21.6C11.2 21.6 8.8 19.8 8.2 15.8Z" fill="#7C2D12" />
        <path d="M9.6 16.6H18.4V18.1H9.6V16.6Z" fill="#FFFFFF" />
      </FaceBase>
    ),
  },
  {
    code: ';)',
    label: 'Wink',
    render: (s) => (
      <FaceBase size={s}>
        <circle cx="9.8" cy="11.5" r="1.5" fill="#451A03" />
        <path d="M16 11.5L19.4 11.5" stroke="#451A03" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M9.2 16.6C11 19.2 17.2 19.2 19 16.4" stroke="#451A03" strokeWidth="1.8" strokeLinecap="round" />
      </FaceBase>
    ),
  },
  {
    code: ':P',
    label: 'Cheeky',
    render: (s) => (
      <FaceBase size={s}>
        <circle cx="9.8" cy="11.2" r="1.5" fill="#451A03" />
        <circle cx="18.2" cy="11.2" r="1.5" fill="#451A03" />
        <path d="M8.8 16H19.2" stroke="#451A03" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M12.2 16.2V19.6C12.2 20.9 13.1 21.8 14.3 21.8C15.5 21.8 16.4 20.9 16.4 19.6V16.2" fill="#F43F5E" stroke="#9F1239" strokeWidth="1.2" />
      </FaceBase>
    ),
  },
  {
    code: ':(',
    label: 'Sad',
    render: (s) => (
      <FaceBase size={s} bg="#FDE68A" stroke="#B45309">
        <circle cx="9.8" cy="11.5" r="1.5" fill="#451A03" />
        <circle cx="18.2" cy="11.5" r="1.5" fill="#451A03" />
        <path d="M9.5 19.4C11.2 16.8 16.8 16.8 18.5 19.4" stroke="#451A03" strokeWidth="1.8" strokeLinecap="round" />
      </FaceBase>
    ),
  },
  {
    code: 'B-)',
    label: 'Cool',
    render: (s) => (
      <FaceBase size={s}>
        <rect x="6" y="9" width="7.2" height="5" rx="1.5" fill="#18181B" />
        <rect x="14.8" y="9" width="7.2" height="5" rx="1.5" fill="#18181B" />
        <path d="M13.2 11.2H14.8" stroke="#18181B" strokeWidth="1.8" />
        <path d="M9.8 18.2C11.6 19.8 16.4 19.8 18.4 17.6" stroke="#451A03" strokeWidth="1.8" strokeLinecap="round" />
      </FaceBase>
    ),
  },
  {
    code: ':o',
    label: 'Surprised',
    render: (s) => (
      <FaceBase size={s}>
        <circle cx="9.8" cy="10.8" r="1.6" fill="#451A03" />
        <circle cx="18.2" cy="10.8" r="1.6" fill="#451A03" />
        <ellipse cx="14" cy="17.8" rx="3" ry="3.6" fill="#7C2D12" />
      </FaceBase>
    ),
  },
  {
    code: ":'(",
    label: 'Crying',
    render: (s) => (
      <FaceBase size={s} bg="#BAE6FD" stroke="#0369A1">
        <circle cx="9.8" cy="11.2" r="1.5" fill="#0C4A6E" />
        <circle cx="18.2" cy="11.2" r="1.5" fill="#0C4A6E" />
        <path d="M9.8 13.5V16.8" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M18.2 13.5V16.8" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M10.2 19.6C11.8 17.4 16.2 17.4 17.8 19.6" stroke="#0C4A6E" strokeWidth="1.7" strokeLinecap="round" />
      </FaceBase>
    ),
  },
  {
    code: '>:)',
    label: 'Mischief',
    render: (s) => (
      <FaceBase size={s} bg="#FED7AA" stroke="#C2410C">
        <path d="M7.6 9.8L11.8 11.4" stroke="#7C2D12" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M20.4 9.8L16.2 11.4" stroke="#7C2D12" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="10.2" cy="12.6" r="1.3" fill="#451A03" />
        <circle cx="17.8" cy="12.6" r="1.3" fill="#451A03" />
        <path d="M9.2 16.8C11.2 19.6 17.6 19.4 19 16.4" stroke="#451A03" strokeWidth="1.8" strokeLinecap="round" />
      </FaceBase>
    ),
  },
  {
    code: 'O:)',
    label: 'Angel',
    render: (s = 20) => (
      <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
        <ellipse cx="14" cy="4.4" rx="7.5" ry="2.2" stroke="#38BDF8" strokeWidth="1.8" />
        <circle cx="14" cy="15.2" r="10.8" fill="#FDE047" stroke="#B45309" strokeWidth="1.5" />
        <circle cx="10.2" cy="12.8" r="1.4" fill="#451A03" />
        <circle cx="17.8" cy="12.8" r="1.4" fill="#451A03" />
        <path d="M9.8 17.8C11.4 20 16.6 20 18.2 17.8" stroke="#451A03" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    code: ':/',
    label: 'Unsure',
    render: (s) => (
      <FaceBase size={s}>
        <circle cx="9.8" cy="11.4" r="1.5" fill="#451A03" />
        <circle cx="18.2" cy="11.4" r="1.5" fill="#451A03" />
        <path d="M9.5 18.2L18.5 16.4" stroke="#451A03" strokeWidth="1.8" strokeLinecap="round" />
      </FaceBase>
    ),
  },
  {
    code: '<3',
    label: 'Heart',
    render: (s = 20) => (
      <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
        <path
          d="M14 23.4C14 23.4 4.2 17.4 4.2 10.6C4.2 7.2 6.8 4.8 9.8 4.8C11.8 4.8 13.3 5.9 14 7.4C14.7 5.9 16.2 4.8 18.2 4.8C21.2 4.8 23.8 7.2 23.8 10.6C23.8 17.4 14 23.4 14 23.4Z"
          fill="#E11D48"
          stroke="#9F1239"
          strokeWidth="1.5"
        />
      </svg>
    ),
  },
  {
    code: ':star:',
    label: 'Star',
    render: (s = 20) => (
      <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
        <path
          d="M14 3.5L17.2 10.1L24.4 11.1L19.2 16.2L20.4 23.4L14 20L7.6 23.4L8.8 16.2L3.6 11.1L10.8 10.1L14 3.5Z"
          fill="#FBBF24"
          stroke="#B45309"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    code: ':coffee:',
    label: 'Coffee',
    render: (s = 20) => (
      <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
        <path d="M9.5 7.5C9.5 6 10.8 5.5 10.8 4" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M14.5 7.5C14.5 6 15.8 5.5 15.8 4" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M5.5 10.5H19V17.5C19 20.6 16.4 23 12.25 23C8.1 23 5.5 20.6 5.5 17.5V10.5Z" fill="#78350F" stroke="#451A03" strokeWidth="1.5" />
        <path d="M19 12.5H21.2C22.8 12.5 23.8 13.5 23.8 15C23.8 16.5 22.8 17.5 21.2 17.5H19" stroke="#451A03" strokeWidth="1.6" />
      </svg>
    ),
  },
  {
    code: ':music:',
    label: 'Music',
    render: (s = 20) => (
      <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
        <path d="M11 20.5V7.5L22 5.5V18.5" stroke="#5B21B6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="8.5" cy="20.5" r="3.2" fill="#7C3AED" />
        <circle cx="19.5" cy="18.5" r="3.2" fill="#7C3AED" />
      </svg>
    ),
  },
  {
    code: ':wave:',
    label: 'Wave',
    render: (s) => (
      <span className="em-anim-sway">
        <FaceBase size={s} bg="#FDE047" stroke="#B45309">
          <circle cx="10" cy="11.2" r="1.4" fill="#451A03" />
          <circle cx="17.8" cy="11.2" r="1.4" fill="#451A03" />
          <path d="M9.6 16.6C11.2 18.8 16.6 18.8 18.2 16.6" stroke="#451A03" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M22.5 8L25.2 6.5M23 11.2L26 11.2" stroke="#D97706" strokeWidth="1.5" strokeLinecap="round" />
        </FaceBase>
      </span>
    ),
  },
  {
    code: ':martini:',
    label: 'Cocktail',
    render: (s = 20) => (
      <span className="em-anim-sway">
        <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
          <path d="M5.5 6.5H22.5L14 15.5L5.5 6.5Z" fill="#E0BE5D" fillOpacity="0.85" stroke="#D4AF37" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M14 15.5V23M9.5 23H18.5" stroke="#D4AF37" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="17.5" y1="9" x2="21.5" y2="4" stroke="#93C5FD" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="16.5" cy="9.5" r="1.8" fill="#86EFAC" stroke="#166534" strokeWidth="0.9" />
        </svg>
      </span>
    ),
  },
  {
    code: ':champagne:',
    label: 'Champagne',
    render: (s = 20) => (
      <span className="em-anim-float">
        <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
          <path d="M9.5 5H15L14.2 13.5C14 15 12.9 15.8 11.8 15.8C10.7 15.8 9.8 14.9 9.7 13.5L9.5 5Z" fill="#FDE68A" stroke="#D4AF37" strokeWidth="1.4" />
          <path d="M11.8 15.8V22.5M9 22.5H14.5" stroke="#D4AF37" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="19" cy="6" r="1.6" fill="#FDE047" />
          <circle cx="21.5" cy="9.5" r="1.1" fill="#E8C96D" />
          <circle cx="17.8" cy="10.8" r="0.9" fill="#FFFBEB" />
        </svg>
      </span>
    ),
  },
  {
    code: ':kiss:',
    label: 'Blow Kiss',
    render: (s = 20) => (
      <span className="em-anim-pulse">
        <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
          <path d="M4 14.2C6.8 9.8 11 9.8 14 12.4C17 9.8 21.2 9.8 24 14.2C20.5 19.6 16.5 21.2 14 21.2C11.5 21.2 7.5 19.6 4 14.2Z" fill="#E11D48" stroke="#9F1239" strokeWidth="1.4" />
          <path d="M6.5 14.4C9.5 15.6 18.5 15.6 21.5 14.4" stroke="#881337" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      </span>
    ),
  },
  {
    code: ':flame:',
    label: 'Hot',
    render: (s = 20) => (
      <span className="em-anim-pulse">
        <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
          <path d="M14 3.5C14 3.5 21.5 9.2 21.5 16C21.5 20.5 18.2 24 14 24C9.8 24 6.5 20.5 6.5 16C6.5 12.8 8.3 10.1 9.6 8.8C9.8 11 11.1 11.9 11.1 11.9C11 9.5 12.5 5.9 14 3.5Z" fill="#F97316" stroke="#C2410C" strokeWidth="1.3" />
          <path d="M14 12.2C14 12.2 17.5 15 17.5 18C17.5 20.2 16 21.8 14 21.8C12 21.8 10.5 20.2 10.5 18C10.5 15.8 12.2 13.8 14 12.2Z" fill="#FDE047" />
        </svg>
      </span>
    ),
  },
  {
    code: ':wine:',
    label: 'Wine',
    render: (s = 20) => (
      <span className="em-anim-sway">
        <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
          <path d="M9 4.5H19L18.4 11.5C18.1 14.7 16.3 16.5 14 16.5C11.7 16.5 9.9 14.7 9.6 11.5L9 4.5Z" fill="#9F1239" stroke="#FDA4AF" strokeWidth="1.2" />
          <path d="M14 16.5V23M9.5 23H18.5" stroke="#E0BE5D" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M10.4 7.5H17.6" stroke="#FECDD3" strokeWidth="1" strokeLinecap="round" />
        </svg>
      </span>
    ),
  },
  {
    code: ':rose:',
    label: 'Rose',
    render: (s = 20) => (
      <span className="em-anim-float">
        <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
          <path d="M14 13.5V24" stroke="#34D399" strokeWidth="2" strokeLinecap="round" />
          <path d="M14 18.5C11 18.2 9.4 16.8 9 15.2C11.6 15.2 13.4 16.4 14 18.5Z" fill="#34D399" />
          <path d="M14 5C17.4 5 19.6 7.4 19.6 10.2C19.6 13.1 17 15.2 14 15.2C11 15.2 8.4 13.1 8.4 10.2C8.4 7.4 10.6 5 14 5Z" fill="#E11D48" stroke="#9F1239" strokeWidth="1.3" />
          <path d="M12.2 8.8C13.5 7.5 15.8 7.8 16.2 9.5C16.5 11.1 14.4 12.1 13.2 11.3" stroke="#FDA4AF" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      </span>
    ),
  },
  {
    code: ':sparkle:',
    label: 'VIP Glow',
    render: (s = 20) => (
      <span className="em-anim-shimmer">
        <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
          <path d="M14 2.5L16.6 11.4L25.5 14L16.6 16.6L14 25.5L11.4 16.6L2.5 14L11.4 11.4L14 2.5Z" fill="#D4AF37" stroke="#FDE68A" strokeWidth="1" strokeLinejoin="round" />
        </svg>
      </span>
    ),
  },
  {
    code: ':nightcap:',
    label: 'Late Night',
    render: (s = 20) => (
      <span className="em-anim-float">
        <svg width={s} height={s} viewBox="0 0 28 28" fill="none" className="inline-block align-[-4px] shrink-0" aria-hidden="true">
          <path d="M19.8 17.8A7.6 7.6 0 1 1 10.2 6.2A6.2 6.2 0 1 0 19.8 17.8Z" fill="#E8C96D" stroke="#D4AF37" strokeWidth="1.4" />
          <circle cx="19" cy="8" r="1.4" fill="#FDE68A" />
          <circle cx="22.5" cy="11.5" r="1" fill="#FDE68A" />
        </svg>
      </span>
    ),
  },
];

// Safely render message text with inline built-in & custom emoticons (no dangerouslySetInnerHTML)
export function renderTextWithEmoticons(
  text: string,
  customEmoticons: CustomEmoticon[],
  size = 22
): React.ReactNode[] {
  if (!text) return [];

  const tokenMap = new Map<string, () => React.ReactNode>();

  for (const em of BUILT_IN_EMOTICONS) {
    tokenMap.set(em.code, () => (
      <span title={`${em.label} (${em.code})`} className="inline-flex items-center mx-0.5 align-middle">
        {em.render(size)}
      </span>
    ));
  }

  for (const ce of customEmoticons) {
    const token = `:${ce.code}:`;
    tokenMap.set(token, () => (
      <img
        src={ce.dataUrl}
        alt={`:${ce.code}:`}
        title={`${ce.label} (:${ce.code}:)`}
        width={size + 2}
        height={size + 2}
        referrerPolicy="no-referrer"
        className="inline-block object-contain align-[-5px] mx-0.5 rounded-sm select-none"
        style={{ width: size + 2, height: size + 2 }}
      />
    ));
  }

  // Sort tokens longest first so >:) matches before :)
  const tokens = Array.from(tokenMap.keys()).sort((a, b) => b.length - a.length);
  if (tokens.length === 0) return [text];

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'g');

  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const renderer = tokenMap.get(part);
    if (renderer) {
      return <React.Fragment key={`${idx}-${part}`}>{renderer()}</React.Fragment>;
    }
    // Turn plain http(s) URLs into safe clickable links
    const urlParts = part.split(/(https?:\/\/[^\s]+)/g);
    return (
      <React.Fragment key={idx}>
        {urlParts.map((seg, sIdx) =>
          /^https?:\/\//.test(seg) ? (
            <a
              key={sIdx}
              href={seg}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-[#C9A44C]/60 underline-offset-2 text-[#E0BE5D] hover:text-[#F0D685] break-all"
            >
              {seg}
            </a>
          ) : (
            <React.Fragment key={sIdx}>{seg}</React.Fragment>
          )
        )}
      </React.Fragment>
    );
  });
}
