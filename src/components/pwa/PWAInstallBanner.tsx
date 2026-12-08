import React, { useState, useEffect } from 'react';
import { IconWifiOff as WifiOff } from '@tabler/icons-react';

export const PWAInstallBanner: React.FC = () => {
  const [isOffline, setIsOffline] = useState<boolean>(!navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 bg-slate-900 text-white text-xs font-semibold px-3.5 py-2 rounded-xl shadow-lg border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
      <WifiOff size={14} className="text-amber-400 shrink-0" />
      <span>Offline mode — viewing cached academic data</span>
    </div>
  );
};
