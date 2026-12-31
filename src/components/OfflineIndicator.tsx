import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="px-4 py-2 bg-[#231D0F] border-b border-[#D4AF37]/45 text-[#F0D685] text-xs flex items-center justify-center gap-2 shrink-0"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-[#E8C96D]" />
      <span className="truncate">
        Offline mode — showing saved recent messages until you reconnect.
      </span>
    </div>
  );
};
