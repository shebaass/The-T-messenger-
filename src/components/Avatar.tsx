import React, { useState } from 'react';
import { STATUS_META, type PresenceStatus } from '../types';

interface AvatarProps {
  src: string;
  name: string;
  size?: number;
  status?: PresenceStatus;
  speaking?: boolean;
  className?: string;
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 36,
  status,
  speaking = false,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const initials = (name || '?')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const dotSize = Math.max(9, Math.round(size * 0.27));

  return (
    <div
      className={`relative shrink-0 inline-flex items-center justify-center rounded-lg bg-[#22242B] text-[#E0BE5D] border border-[#C9A44C]/20 font-display font-semibold select-none ${
        speaking ? 'ring-2 ring-[#D4AF37] ring-offset-1 ring-offset-[#14161B]' : ''
      } ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) }}
    >
      {!failed && src ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover rounded-[7px]"
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
      {status && (
        <span
          title={STATUS_META[status].label}
          aria-label={STATUS_META[status].label}
          className="absolute -bottom-0.5 -right-0.5 rounded-full border-2 border-[#14161B]"
          style={{
            width: dotSize,
            height: dotSize,
            backgroundColor: STATUS_META[status].dotColor,
          }}
        />
      )}
    </div>
  );
};
