import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Star } from 'lucide-react';
import { BASE_UNITS } from '../data/assetCatalog';
import { BaseUnitId } from '../types/portfolio';

interface BaseUnitSelectorProps {
  activeUnit: BaseUnitId;
  defaultUnit: BaseUnitId;
  enabledUnits: BaseUnitId[];
  onSelectUnit: (unit: BaseUnitId) => void;
  onSetDefaultUnit: (unit: BaseUnitId) => void;
  compact?: boolean;
}

export const BaseUnitSelector: React.FC<BaseUnitSelectorProps> = ({
  activeUnit,
  defaultUnit,
  enabledUnits,
  onSelectUnit,
  onSetDefaultUnit,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleResize = () => {
      if (!open || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      setAlignLeft(rect.right < 268);
    };
    if (open) {
      document.addEventListener('mousedown', handleOutside);
      window.addEventListener('resize', handleResize);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleResize);
    };
  }, [open]);

  const handleToggle = () => {
    if (!open && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      // If anchoring to right-0 would overflow past the left edge of the viewport, anchor left-0 instead
      setAlignLeft(rect.right < 268);
    }
    setOpen((prev) => !prev);
  };

  const activeMeta = BASE_UNITS[activeUnit];

  return (
    <div id="base-unit-selector" ref={containerRef} className="relative flex flex-col items-end shrink-0">
      {!compact && (
        <span className="text-[13px] font-medium text-slate-500 dark:text-[#94A3B8] mb-1">
          Varlık Cinsi
        </span>
      )}

      <button
        id="btn-base-unit-toggle"
        type="button"
        onClick={handleToggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={
          compact
            ? 'min-h-[52px] h-full inline-flex items-center gap-2 rounded-xl px-3.5 py-2 bg-slate-50/80 hover:bg-slate-100/90 dark:bg-[#0E141F] dark:hover:bg-[#161F30] border border-slate-200/70 dark:border-[#1E293D] text-slate-900 dark:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'min-h-[46px] inline-flex items-center gap-2 rounded-xl px-3.5 py-2 bg-slate-100 hover:bg-slate-200/80 dark:bg-[#1A2232] dark:hover:bg-[#222D42] border border-slate-200 dark:border-[#2A374F] text-slate-900 dark:text-[#F1F5F9] text-[15px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        {compact ? (
          <span className="flex flex-col items-start leading-tight">
            <span className="text-[11.5px] font-medium text-slate-500 dark:text-[#94A3B8]">
              Varlık Cinsi
            </span>
            <span className="inline-flex items-center gap-1.5 text-[14px] sm:text-[15px] font-bold">
              <span className="font-num text-[#B88926] dark:text-[#D4A853]">{activeMeta.code}</span>
              <span className="hidden sm:inline text-slate-600 dark:text-[#CBD5E1] font-medium">
                {activeMeta.shortLabel}
              </span>
            </span>
          </span>
        ) : (
          <>
            <span className="font-num text-[#B88926] dark:text-[#D4A853]">{activeMeta.code}</span>
            <span className="hidden sm:inline text-slate-600 dark:text-[#CBD5E1] font-medium">
              {activeMeta.shortLabel}
            </span>
          </>
        )}
        <ChevronDown
          className={`w-4 h-4 text-slate-500 dark:text-[#94A3B8] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Varlık cinsi seçimi"
          className={`absolute ${
            alignLeft ? 'left-0' : 'right-0'
          } top-full mt-2 z-40 w-64 max-w-[calc(100vw-2rem)] max-h-[min(22rem,calc(100dvh-14rem))] overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-[#141B29] border border-slate-200 dark:border-[#263248] shadow-xl shadow-black/15 dark:shadow-black/50 p-1.5`}
        >
          <div className="px-2.5 py-2 text-xs font-semibold text-slate-500 dark:text-[#94A3B8] border-b border-slate-100 dark:border-[#1E293D] mb-1">
            Gösterim Birimi (Tek Tıkla Geçiş)
          </div>
          {enabledUnits.map((unitId) => {
            const meta = BASE_UNITS[unitId];
            if (!meta) return null;
            const isSelected = unitId === activeUnit;
            const isDefault = unitId === defaultUnit;

            return (
              <div
                key={unitId}
                className={`flex items-center justify-between rounded-xl px-2.5 py-2 transition-colors ${
                  isSelected
                    ? 'bg-[#B88926]/10 dark:bg-[#D4A853]/15'
                    : 'hover:bg-slate-100 dark:hover:bg-[#1C2538]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectUnit(unitId);
                    setOpen(false);
                  }}
                  className="flex-1 flex items-center gap-2.5 text-left min-h-[36px] cursor-pointer"
                >
                  <span
                    className={`font-num text-[13.5px] font-bold w-14 shrink-0 ${
                      isSelected
                        ? 'text-[#B88926] dark:text-[#D4A853]'
                        : 'text-slate-700 dark:text-[#CBD5E1]'
                    }`}
                  >
                    {meta.code}
                  </span>
                  <span className="text-[14.5px] text-slate-800 dark:text-[#F1F5F9] truncate">
                    {meta.shortLabel}
                  </span>
                  {isSelected && (
                    <Check className="w-4 h-4 text-[#B88926] dark:text-[#D4A853] ml-auto shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  title={isDefault ? 'Varsayılan birim' : 'Varsayılan birim yap'}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetDefaultUnit(unitId);
                  }}
                  className={`ml-1.5 p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isDefault
                      ? 'text-[#B88926] dark:text-[#D4A853]'
                      : 'text-slate-300 hover:text-slate-500 dark:text-[#475569] dark:hover:text-[#94A3B8]'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${isDefault ? 'fill-current' : ''}`} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
