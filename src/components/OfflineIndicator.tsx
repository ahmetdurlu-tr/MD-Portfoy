import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { formatDateTimeTR } from '../utils/formatters';

interface OfflineIndicatorProps {
  lastUpdatedAt: string;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lastUpdatedAt }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      id="offline-indicator"
      role="status"
      className="fixed bottom-4 left-4 z-40 max-w-[calc(100vw-6rem)] flex items-center gap-2 rounded-xl bg-amber-600 dark:bg-amber-500/95 px-3.5 py-2 text-xs font-medium text-white dark:text-[#0B0F17] shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate">
        Çevrimdışı mod — Son önbellek: {formatDateTimeTR(lastUpdatedAt)}
      </span>
    </div>
  );
};
