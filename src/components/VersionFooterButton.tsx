import React, { useEffect, useRef, useState } from 'react';
import { APP_RELEASE_DATE, APP_VERSION } from '../version';

export const VersionFooterButton: React.FC = () => {
  const [glowKey, setGlowKey] = useState(0);
  const [glowing, setGlowing] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const triggerGlow = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    setGlowing(true);
    setGlowKey((k) => k + 1);
    timerRef.current = window.setTimeout(() => {
      setGlowing(false);
    }, 1200);
  };

  return (
    <footer className="w-full flex justify-center pt-3 pb-2">
      <button
        id="btn-app-version"
        key={glowing ? `ver-glow-${glowKey}` : 'ver-idle'}
        type="button"
        onClick={triggerGlow}
        aria-label="Uygulama versiyon bilgisi"
        className={`relative overflow-hidden px-3.5 py-1.5 rounded-xl border text-center transition-colors cursor-pointer select-none ${
          glowing
            ? 'animate-version-glow border-[#D4A853] dark:border-[#D4A853] bg-white dark:bg-[#151E30]'
            : 'border-slate-200/90 dark:border-[#222F47] bg-white/85 dark:bg-[#121824]/90 hover:border-[#B88926]/60 dark:hover:border-[#D4A853]/60'
        }`}
      >
        {/* Sweeping luminous sheen triggered on press */}
        {glowing && (
          <span
            aria-hidden="true"
            className="animate-version-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#D4A853]/45 dark:via-sky-300/40 to-transparent"
          />
        )}

        <span className="relative z-10 flex flex-col items-center leading-snug">
          <span
            className={`text-[11px] font-bold tracking-[0.13em] uppercase transition-colors ${
              glowing
                ? 'text-[#9E741D] dark:text-[#FDE68A]'
                : 'text-slate-700 dark:text-[#CBD5E1]'
            }`}
          >
            CODED BY GEMINI
          </span>
          <span className="text-[11.5px] font-num font-medium text-slate-500 dark:text-[#94A3B8]">
            Yayın Tarihi: {APP_RELEASE_DATE} · {APP_VERSION}
          </span>
          <span className="text-[11px] font-semibold tracking-widest text-[#9E741D] dark:text-[#D4A853]">
            -ard-
          </span>
        </span>
      </button>
    </footer>
  );
};
