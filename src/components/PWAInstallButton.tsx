import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        id="btn-pwa-install"
        type="button"
        onClick={install}
        className={
          compact
            ? 'min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold bg-[#B88926]/12 dark:bg-[#D4A853]/15 text-[#9E741D] dark:text-[#D4A853] hover:bg-[#B88926]/20 dark:hover:bg-[#D4A853]/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold bg-[#B88926] dark:bg-[#D4A853] text-white dark:text-[#0B0F17] hover:opacity-95 transition-opacity cursor-pointer'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Uygulamayı Yükle</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          id="btn-pwa-install-ios"
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#263248] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-100 dark:hover:bg-[#1A2232] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
              : 'w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium border border-slate-200 dark:border-[#263248] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-100 dark:hover:bg-[#1A2232] transition-colors cursor-pointer'
          }
        >
          <Share className="w-4 h-4 shrink-0" />
          <span>Ana Ekrana Ekle</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#141B29] border border-slate-200 dark:border-[#263248] p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  iOS Ana Ekrana Ekle
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Kapat"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-slate-600 dark:text-[#CBD5E1] list-decimal list-inside">
                <li>
                  Safari alt çubuğundaki <strong>Paylaş</strong> simgesine dokunun.
                </li>
                <li>
                  Aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> seçeneğine dokunun.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-[#D4A853] text-white dark:text-[#0B0F17] text-sm font-semibold cursor-pointer"
              >
                Tamam
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
