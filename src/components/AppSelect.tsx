import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface AppSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
}

interface AppSelectProps {
  id?: string;
  value: string;
  options: AppSelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  menuTitle?: string;
  placeholder?: string;
  buttonClassName?: string;
  fontNum?: boolean;
  minMenuWidth?: number;
  disabled?: boolean;
}

interface MenuPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

export const AppSelect: React.FC<AppSelectProps> = ({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  menuTitle,
  placeholder = 'Seçin',
  buttonClassName = '',
  fontNum = false,
  minMenuWidth = 180,
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value) || null;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 6;

    const desiredWidth = Math.min(vw - margin * 2, Math.max(rect.width, minMenuWidth));
    let left = rect.left;
    if (left + desiredWidth > vw - margin) {
      left = Math.max(margin, rect.right - desiredWidth);
    }
    if (left < margin) {
      left = margin;
    }

    const spaceBelow = vh - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

    if (openUpward) {
      setMenuPos({
        bottom: vh - rect.top + gap,
        left,
        width: desiredWidth,
        maxHeight: Math.max(120, Math.min(320, spaceAbove)),
      });
    } else {
      setMenuPos({
        top: rect.bottom + gap,
        left,
        width: desiredWidth,
        maxHeight: Math.max(120, Math.min(320, spaceBelow)),
      });
    }
  }, [minMenuWidth]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleViewportChange = (e: Event) => {
      if (e.type === 'scroll' && menuRef.current && e.target instanceof Node) {
        if (menuRef.current.contains(e.target)) return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('touchstart', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('touchstart', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, updatePosition]);

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
        }}
        className={`inline-flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${buttonClassName} ${
          open ? 'border-[#B88926] dark:border-[#D4A853]' : ''
        }`}
      >
        <span className={`truncate ${fontNum ? 'font-num' : ''}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-slate-500 dark:text-[#94A3B8] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#9E741D] dark:text-[#D4A853]' : ''
          }`}
        />
      </button>

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel || menuTitle || 'Seçenek listesi'}
            style={{
              position: 'fixed',
              top: menuPos.top !== undefined ? `${menuPos.top}px` : undefined,
              bottom: menuPos.bottom !== undefined ? `${menuPos.bottom}px` : undefined,
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
              maxHeight: `${menuPos.maxHeight}px`,
            }}
            onClick={(e) => e.stopPropagation()}
            className="z-[95] overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-[#141B29] border border-slate-200 dark:border-[#263248] shadow-2xl shadow-black/20 dark:shadow-black/65 p-1.5"
          >
            {menuTitle && (
              <div className="px-3 py-1.5 mb-1 text-xs font-semibold text-slate-500 dark:text-[#94A3B8] border-b border-slate-100 dark:border-[#1E293D]">
                {menuTitle}
              </div>
            )}

            <div className="space-y-0.5">
              {options.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full min-h-[42px] flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#B88926]/14 dark:bg-[#D4A853]/18 text-[#8A5A00] dark:text-[#F5C542]'
                        : 'text-slate-800 dark:text-[#F1F5F9] hover:bg-slate-100 dark:hover:bg-[#1C2538]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        {opt.badge && (
                          <span
                            className={`font-num text-xs font-bold shrink-0 ${
                              isSelected
                                ? 'text-[#9E741D] dark:text-[#F5C542]'
                                : 'text-slate-600 dark:text-[#CBD5E1]'
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                        <span
                          className={`text-[14px] sm:text-[15px] leading-snug truncate ${
                            isSelected ? 'font-semibold' : 'font-medium'
                          } ${fontNum ? 'font-num' : ''}`}
                        >
                          {opt.label}
                        </span>
                      </div>
                      {opt.sublabel && (
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-[#94A3B8] leading-snug">
                          {opt.sublabel}
                        </div>
                      )}
                    </div>
                    {isSelected && (
                      <Check className="w-4 h-4 text-[#B88926] dark:text-[#D4A853] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
