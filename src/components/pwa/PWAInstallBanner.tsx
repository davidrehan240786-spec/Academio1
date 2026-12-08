import React, { useState, useEffect } from 'react';
import { IconDownload as Download, IconWifiOff as WifiOff, IconX as X } from '@tabler/icons-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const PWAInstallBanner: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallBanner, setShowInstallBanner] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(!navigator.onLine);

  useEffect(() => {
    // Monitor online/offline status
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Capture PWA install prompt
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // Check if user previously dismissed prompt in this session
      const dismissed = sessionStorage.getItem('academio_pwa_dismissed');
      if (!dismissed) {
        setShowInstallBanner(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setShowInstallBanner(false);
      }
    } catch (err) {
      console.warn('[Academio PWA] Install prompt error:', err);
    } finally {
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    setShowInstallBanner(false);
    sessionStorage.setItem('academio_pwa_dismissed', 'true');
  };

  return (
    <>
      {/* Offline Alert Badge */}
      {isOffline && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 bg-slate-900 text-white text-xs font-semibold px-3.5 py-2 rounded-xl shadow-lg border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
          <WifiOff size={14} className="text-amber-400 shrink-0" />
          <span>Offline mode — viewing cached academic data</span>
        </div>
      )}

      {/* PWA Install Banner */}
      {showInstallBanner && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm w-auto bg-black text-white p-3.5 rounded-2xl shadow-xl border border-gray-800 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3">
          <div className="p-2 bg-blue-600 rounded-xl shrink-0 text-white">
            <Download size={16} />
          </div>
          <div className="min-w-0 pr-1">
            <p className="text-xs font-bold text-white">Install Academio App</p>
            <p className="text-[11px] text-gray-400 truncate">Fast access & offline attendance forecasting</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleInstallClick}
              className="px-2.5 py-1 bg-white text-black hover:bg-gray-100 rounded-lg text-xs font-bold transition-colors"
            >
              Install
            </button>
            <button
              onClick={handleDismiss}
              className="p-1 text-gray-400 hover:text-white rounded-lg transition-colors"
              title="Dismiss"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
