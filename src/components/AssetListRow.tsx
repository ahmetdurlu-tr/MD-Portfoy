import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  GripVertical,
  MoreVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
import { isMetalBaseUnit } from '../services/valuation';
import {
  AssetValuation,
  BaseUnitId,
  LotRecord,
  PortfolioAssetRecord,
} from '../types/portfolio';
import {
  formatBaseAmount,
  formatCurrencyAmount,
  formatDateTR,
  formatQuantity,
  formatSharePercent,
  formatSignedBaseAmount,
  formatSignedPercent,
  formatUnitPriceInBase,
  getPerformanceCardTint,
  getPerformanceRowTint,
} from '../utils/formatters';

interface AssetListRowProps {
  valuation: AssetValuation;
  baseUnit: BaseUnitId;
  showInflation: boolean;
  showBenchmark: boolean;
  benchmarkDiffLabel: string;
  benchmarkShortName: string;
  isHighlighted: boolean;
  onHover: (assetId: string | null) => void;
  onOpenDetails: (assetId: string) => void;
  onUpdateAsset: (assetId: string) => void;
  onEditLot: (asset: PortfolioAssetRecord, lot: LotRecord) => void;
  onOpenSettings: () => void;
  onRemoveAsset: (assetId: string) => void;
  ownerName?: string;
  dragHandleProps?: {
    onPointerDown: (e: React.PointerEvent) => void;
    onClick: (e: React.MouseEvent) => void;
  };
  isDragging?: boolean;
  rowRef?: (el: HTMLElement | null) => void;
  suppressClick?: () => boolean;
  rankBadge?: {
    label: string;
    pct: number | null;
    loading?: boolean;
  };
}

export const AssetListRow: React.FC<AssetListRowProps> = ({
  valuation,
  baseUnit,
  showInflation,
  showBenchmark,
  benchmarkDiffLabel,
  benchmarkShortName,
  isHighlighted,
  onHover,
  onOpenDetails,
  onUpdateAsset,
  onEditLot,
  onOpenSettings,
  onRemoveAsset,
  ownerName,
  dragHandleProps,
  isDragging = false,
  rowRef,
  suppressClick,
  rankBadge,
}) => {
  const { asset } = valuation;
  const [expanded, setExpanded] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const SWIPE_OPEN_WIDTH = 148;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setConfirmRemove(false);
      }
    };
    if (menuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = e.touches[0].clientX - touchStartX.current;
    const dy = e.touches[0].clientY - touchStartY.current;
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) {
      touchStartX.current = null;
      return;
    }
    if (dx < 0) {
      setSwipeX(Math.max(-SWIPE_OPEN_WIDTH, dx));
    } else if (swipeX < 0) {
      setSwipeX(Math.min(0, -SWIPE_OPEN_WIDTH + dx));
    }
  };

  const handleTouchEnd = () => {
    if (swipeX < -52) {
      setSwipeX(-SWIPE_OPEN_WIDTH);
    } else {
      setSwipeX(0);
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  const isPLPositive = valuation.profitLossInBase >= 0;
  const isChangePositive = valuation.changePct24h >= 0;
  const isRealPositive = valuation.realProfitLossInBase >= 0;
  const isBenchPositive = valuation.benchmarkDiffInBase >= 0;

  return (
    <div
      ref={rowRef}
      id={`asset-row-${asset.id}`}
      className={`relative transition-shadow ${
        isDragging
          ? 'z-30 ring-2 ring-[#B88926] dark:ring-[#D4A853] shadow-2xl shadow-black/25 rounded-xl select-none'
          : menuOpen
          ? 'z-20'
          : 'z-0'
      }`}
      onMouseEnter={() => onHover(asset.id)}
      onMouseLeave={() => onHover(null)}
    >
      {/* Swipe Container wrapping only the main single-line header row */}
      <div className={`relative ${menuOpen ? 'overflow-visible' : 'overflow-hidden'}`}>
        {/* Revealed Swipe Actions */}
        <div
          className="absolute inset-y-0 right-0 flex items-stretch z-0"
          style={{ width: `${SWIPE_OPEN_WIDTH}px` }}
          aria-hidden={swipeX === 0}
        >
          <button
            type="button"
            onClick={() => {
              setSwipeX(0);
              onUpdateAsset(asset.id);
            }}
            className="flex-1 flex flex-col items-center justify-center gap-1 bg-slate-700 dark:bg-[#23314A] text-white text-xs font-medium hover:bg-slate-600 transition-colors cursor-pointer"
          >
            <Pencil className="w-4 h-4" />
            <span>Güncelle</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!confirmRemove) {
                setConfirmRemove(true);
              } else {
                setSwipeX(0);
                onRemoveAsset(asset.id);
              }
            }}
            className="flex-1 flex flex-col items-center justify-center gap-1 bg-[#DC2626] dark:bg-[#B91C1C] text-white text-xs font-medium hover:bg-red-700 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>{confirmRemove ? 'Onayla' : 'Kaldır'}</span>
          </button>
        </div>

        {/* Main Compact Row Surface (Screenshot 2 Layout) */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onClick={() => {
            if (suppressClick?.()) return;
            if (swipeX !== 0) {
              setSwipeX(0);
              setConfirmRemove(false);
              return;
            }
            onOpenDetails(asset.id);
          }}
          style={{
            transform: `translateX(${swipeX}px)`,
          }}
          className={`relative z-10 flex items-center justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-5 py-4 bg-white dark:bg-[#121824] ${getPerformanceRowTint(
            valuation.profitLossInBase
          )} transition-all duration-150 ease-out cursor-pointer ${
            isHighlighted
              ? 'brightness-[0.98] dark:brightness-110'
              : 'hover:brightness-[0.985] dark:hover:brightness-105'
          }`}
        >
          {/* Left: Optional Drag Handle + Vertical Slice Color Bar + Accordion Chevron + Name */}
          <div className="flex items-stretch gap-2.5 sm:gap-3 min-w-0 flex-1">
            {dragHandleProps && (
              <button
                type="button"
                aria-label={`${asset.name} sırasını sürükleyerek değiştir`}
                title="Sıralamak için basılı tutup sürükleyin"
                {...dragHandleProps}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                className="min-w-[28px] -ml-1.5 self-center min-h-[42px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#9E741D] dark:text-[#64748B] dark:hover:text-[#D4A853] touch-none select-none cursor-grab active:cursor-grabbing shrink-0"
              >
                <GripVertical className="w-4 h-4" />
              </button>
            )}

            <span
              className="w-1.5 self-stretch min-h-[42px] rounded-full shrink-0"
              style={{ backgroundColor: asset.color }}
              aria-hidden="true"
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded((prev) => !prev);
                  }}
                  aria-expanded={expanded}
                  aria-label={
                    expanded
                      ? `${asset.name} akordiyon detaylarını gizle`
                      : `${asset.name} akordiyon detaylarını aç`
                  }
                  className="min-w-[28px] min-h-[28px] -ml-1.5 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:text-[#7C8DA6] dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#1F2B40] transition-colors shrink-0 cursor-pointer"
                >
                  {expanded ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>

                <span className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-[#F8FAFC] leading-snug break-words">
                  {asset.name}
                </span>

                {ownerName && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1A2334] border border-slate-200/80 dark:border-[#263248] text-[11.5px] font-semibold text-slate-600 dark:text-[#94A3B8] shrink-0 max-w-[115px] truncate">
                    {ownerName}
                  </span>
                )}

                {valuation.hasCostAnomaly && (
                  <span
                    title="Alış birim fiyatında olağandışı değer tespit edildi — detaylardan kontrol edin"
                    className="inline-flex items-center text-amber-600 dark:text-amber-400 shrink-0"
                  >
                    <AlertTriangle className="w-4 h-4" />
                  </span>
                )}
              </div>

              <div className="mt-1 pl-6 text-[13.5px] sm:text-sm font-num text-slate-600 dark:text-[#94A3B8] flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                <span className="whitespace-nowrap">
                  Güncel Kur: {formatUnitPriceInBase(valuation.currentUnitPriceInBase, baseUnit)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  YP:{formatSharePercent(valuation.sharePct)}
                </span>
                {rankBadge && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`whitespace-nowrap font-bold ${
                        rankBadge.pct === null
                          ? 'text-slate-400 dark:text-[#64748B]'
                          : rankBadge.pct >= 0
                          ? 'text-[#0D9466] dark:text-[#10B981]'
                          : 'text-[#DC2626] dark:text-[#EF4444]'
                      }`}
                    >
                      {rankBadge.label}:{' '}
                      {rankBadge.loading && rankBadge.pct === null
                        ? '…'
                        : rankBadge.pct === null
                        ? '—'
                        : formatSignedPercent(rankBadge.pct)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Bold Quantity + Quiet Symbol + Subtle ⋮ Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="text-right font-num">
              <div className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                {formatQuantity(valuation.totalQuantity, asset.unitLabel)}
              </div>
              <div className="mt-0.5 text-[13px] font-medium text-slate-500 dark:text-[#94A3B8] whitespace-nowrap">
                {asset.symbol}
              </div>
            </div>

            <div
              ref={menuRef}
              className="relative flex items-center"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label={`${asset.name} işlemleri`}
                onClick={() => {
                  setMenuOpen((prev) => !prev);
                  setConfirmRemove(false);
                }}
                className="min-w-[32px] min-h-[40px] -mr-1.5 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:text-[#64748B] dark:hover:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-[#1E293D] transition-colors cursor-pointer"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-11 z-40 w-44 rounded-xl bg-white dark:bg-[#151D2C] border border-slate-200 dark:border-[#263248] shadow-xl shadow-black/15 dark:shadow-black/50 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onUpdateAsset(asset.id);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-700 dark:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-[#1E293D] rounded-lg transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#B88926] dark:text-[#D4A853]" />
                    <span>Güncelle</span>
                  </button>

                  {!confirmRemove ? (
                    <button
                      type="button"
                      onClick={() => setConfirmRemove(true)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-[#DC2626] dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Kaldır</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmRemove(false);
                        onRemoveAsset(asset.id);
                      }}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Silmeyi Onayla</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Expandable Inline Accordion Details (Valuation Summary + Chronological Fractional Lots) */}
      {expanded && (
        <div
          id={`asset-accordion-${asset.id}`}
          className="border-t border-slate-100 dark:border-[#1B2435] bg-slate-50/75 dark:bg-[#0E141F] px-4 sm:px-5 py-4 space-y-3.5 text-[13.5px] sm:text-sm"
        >
          {/* Asset Metrics Summary inside Accordion */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="text-slate-600 dark:text-[#94A3B8]">
                Güncel Değer:{' '}
                <strong className="font-num text-[14.5px] text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                  {formatBaseAmount(valuation.currentValueInBase, baseUnit)}
                </strong>
              </span>
              <span className="font-num text-slate-600 dark:text-[#94A3B8] whitespace-nowrap">
                Birim: {formatUnitPriceInBase(valuation.currentUnitPriceInBase, baseUnit)}{' '}
                <span
                  className={
                    valuation.changePct24h === 0
                      ? 'text-slate-500 dark:text-[#8494AB]'
                      : isChangePositive
                      ? 'text-[#0D9466] dark:text-[#10B981]'
                      : 'text-[#DC2626] dark:text-[#EF4444]'
                  }
                >
                  (24s {formatSignedPercent(valuation.changePct24h)})
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="text-slate-600 dark:text-[#94A3B8]">
                Maliyet:{' '}
                <span className="font-num text-slate-800 dark:text-[#E2E8F0] whitespace-nowrap">
                  {formatBaseAmount(valuation.totalCostInBase, baseUnit)}
                </span>{' '}
                <span className="font-num text-[12.5px] text-slate-500 dark:text-[#8494AB] whitespace-nowrap">
                  (Ort: {formatUnitPriceInBase(valuation.avgUnitCostInBase, baseUnit)})
                </span>
              </span>

              <span
                className={`font-num text-[14.5px] font-bold flex flex-wrap items-baseline gap-x-1.5 ${
                  isPLPositive
                    ? 'text-[#0D9466] dark:text-[#10B981]'
                    : 'text-[#DC2626] dark:text-[#EF4444]'
                }`}
              >
                <span className="font-sans text-[12.5px] font-medium text-slate-500 dark:text-[#94A3B8]">
                  Kâr/Zarar:
                </span>
                <span className="whitespace-nowrap">
                  {formatSignedBaseAmount(valuation.profitLossInBase, baseUnit)}
                </span>
                <span className="whitespace-nowrap">
                  ({formatSignedPercent(valuation.profitLossPct)})
                </span>
              </span>
            </div>

            {showBenchmark && benchmarkDiffLabel && (
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-[#94A3B8]">
                  <span>{benchmarkDiffLabel}</span>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    aria-label="Kıyaslama ayarını düzenle"
                    title="Kıyaslama ölçüsünü düzenle"
                    className="p-0.5 rounded text-[#9E741D] dark:text-[#D4A853] hover:opacity-80 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-num text-[12.5px] text-slate-500 dark:text-[#8494AB] whitespace-nowrap">
                    ({benchmarkShortName}: {formatBaseAmount(valuation.benchmarkValueInBase, baseUnit)})
                  </span>
                </span>
                <span
                  className={`font-num text-[14.5px] font-bold flex flex-wrap items-baseline gap-x-1.5 ${
                    isBenchPositive
                      ? 'text-[#0D9466] dark:text-[#10B981]'
                      : 'text-[#DC2626] dark:text-[#EF4444]'
                  }`}
                >
                  <span className="whitespace-nowrap">
                    {formatSignedBaseAmount(valuation.benchmarkDiffInBase, baseUnit)}
                  </span>
                  <span className="whitespace-nowrap">
                    ({formatSignedPercent(valuation.benchmarkDiffPct)})
                  </span>
                </span>
              </div>
            )}

            {showInflation && (
              <div className="space-y-1.5 pt-1.5 border-t border-slate-200/60 dark:border-[#1E293D]">
                {isMetalBaseUnit(baseUnit) ? (
                  <p className="text-[12.5px] text-slate-500 dark:text-[#94A3B8]">
                    Enflasyon: Altın/gümüş fiziki ölçü birimidir; alım gücü hesabı EUR, USD veya TRY
                    görünümünde yapılır.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-[#94A3B8]">
                        <span>
                          Enflasyon:{' '}
                          <span
                            className={`font-num font-semibold whitespace-nowrap ${
                              valuation.inflationLossInBase < 0
                                ? 'text-[#DC2626] dark:text-[#EF4444]'
                                : 'text-slate-700 dark:text-[#CBD5E1]'
                            }`}
                          >
                            {formatSignedBaseAmount(valuation.inflationLossInBase, baseUnit)}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={onOpenSettings}
                          aria-label="Enflasyon ayarını düzenle"
                          title="Enflasyon oranını düzenle"
                          className="p-0.5 rounded text-[#9E741D] dark:text-[#D4A853] hover:opacity-80 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </span>
                      <span className="font-num text-slate-700 dark:text-[#CBD5E1] whitespace-nowrap">
                        <span className="font-sans text-[12.5px] text-slate-500 dark:text-[#94A3B8]">
                          Gerçek Değer:{' '}
                        </span>
                        <strong className="text-slate-900 dark:text-[#F8FAFC]">
                          {formatBaseAmount(valuation.realValueInBase, baseUnit)}
                        </strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                      <span className="text-[13px] text-slate-600 dark:text-[#94A3B8]">
                        Reel Kâr / Zarar
                      </span>
                      <span
                        className={`font-num text-[14.5px] font-semibold flex flex-wrap items-baseline gap-x-1.5 ${
                          isRealPositive
                            ? 'text-[#0D9466] dark:text-[#10B981]'
                            : 'text-[#DC2626] dark:text-[#EF4444]'
                        }`}
                      >
                        <span className="whitespace-nowrap">
                          {formatSignedBaseAmount(valuation.realProfitLossInBase, baseUnit)}
                        </span>
                        <span className="whitespace-nowrap">
                          ({formatSignedPercent(valuation.realProfitLossPct)})
                        </span>
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Inline Chronological Lots List */}
          <div className="pt-2.5 border-t border-slate-200/70 dark:border-[#1E293D] space-y-2">
            {valuation.lots.map((lv) => {
              const isLotPLPos = lv.profitLossInBase >= 0;
              return (
                <div
                  key={lv.lot.id}
                  id={`accordion-lot-${lv.lot.id}`}
                  className={`rounded-xl bg-white dark:bg-[#121824] border px-3.5 py-3 space-y-1.5 ${getPerformanceCardTint(
                    lv.profitLossInBase
                  )}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-num text-[14.5px] font-semibold text-slate-900 dark:text-[#F1F5F9]">
                        {formatDateTR(lv.lot.purchaseDate)}
                      </span>
                      <span className="text-[12.5px] text-slate-500 dark:text-[#94A3B8]">
                        ({lv.holdingDays} gün)
                      </span>
                      <button
                        type="button"
                        onClick={() => onEditLot(asset, lv.lot)}
                        aria-label="Bu alım parçasını düzenle"
                        className="p-1 rounded text-slate-400 hover:text-[#B88926] dark:hover:text-[#D4A853] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="font-num text-[14.5px] font-bold text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                      {formatQuantity(lv.lot.quantity, asset.unitLabel)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 font-num text-[13px]">
                    <span className="text-slate-600 dark:text-[#94A3B8] whitespace-nowrap">
                      Alış: {formatCurrencyAmount(lv.lot.purchasePrice, lv.lot.purchaseCurrency)} ·
                      Değer: {formatBaseAmount(lv.currentValueInBase, baseUnit)}
                    </span>
                    <span
                      className={`font-bold whitespace-nowrap ${
                        isLotPLPos
                          ? 'text-[#0D9466] dark:text-[#10B981]'
                          : 'text-[#DC2626] dark:text-[#EF4444]'
                      }`}
                    >
                      {formatSignedBaseAmount(lv.profitLossInBase, baseUnit)} (
                      {formatSignedPercent(lv.profitLossPct)})
                    </span>
                  </div>

                  {lv.costAnomalyWarning && (
                    <div className="pt-1 flex items-center justify-between gap-2 text-[12.5px] text-amber-700 dark:text-amber-300">
                      <span className="inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{lv.costAnomalyWarning}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onEditLot(asset, lv.lot)}
                        className="font-semibold underline shrink-0 cursor-pointer"
                      >
                        Düzenle
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => onOpenDetails(asset.id)}
                className="text-[13.5px] font-semibold text-[#9E741D] dark:text-[#D4A853] hover:underline cursor-pointer"
              >
                Tüm Detayları Aç →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
