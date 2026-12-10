import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpDown, ChevronDown, Pencil, Trash2, X } from 'lucide-react';
import { AppSelect } from './AppSelect';
import { ALL_BASE_UNIT_IDS, BASE_UNITS } from '../data/assetCatalog';
import { FALLBACK_RATES_USD, sanitizeRates } from '../services/marketData';
import {
  computeCumulativeInflationFactor,
  convertUsdToBaseUnit,
  getSafeRatePerUsd,
} from '../services/valuation';
import {
  AppSettings,
  AssetValuation,
  BaseUnitId,
  InflationCurrency,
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
  formatSignedCurrencyAmount,
  formatUnitPriceInBase,
  getPerformanceCardTint,
} from '../utils/formatters';

const METAL_BASE_UNITS = new Set<BaseUnitId>(['XAU', 'XAU-GR', 'XAG', 'XAG-GR']);

function cleanZero(value: number): number {
  if (!Number.isFinite(value) || Math.abs(value) < 1e-8) return 0;
  return value;
}

interface LotDetailModalProps {
  valuation: AssetValuation | null;
  baseUnit: BaseUnitId;
  marketRates: Record<string, number>;
  marketEffectiveDate: string;
  inflationRates?: Record<InflationCurrency, Record<number, number>>;
  settings: AppSettings;
  showInflation: boolean;
  ownerName?: string;
  onClose: () => void;
  onEditLot: (asset: PortfolioAssetRecord, lot: LotRecord) => void;
  onDeleteLot: (lotId: string, assetId: string) => void;
}

export const LotDetailModal: React.FC<LotDetailModalProps> = ({
  valuation,
  baseUnit,
  marketRates,
  marketEffectiveDate,
  inflationRates,
  settings,
  showInflation,
  ownerName,
  onClose,
  onEditLot,
  onDeleteLot,
}) => {
  const [confirmDeleteLotId, setConfirmDeleteLotId] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [expandedLotIds, setExpandedLotIds] = useState<Record<string, boolean>>({});
  const [grandTotalOpen, setGrandTotalOpen] = useState(false);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const grandTotalRef = useRef<HTMLDivElement>(null);

  const defaultGrandTotalUnit = useMemo<BaseUnitId>(() => {
    if (!valuation) return baseUnit;
    const nativeUpper = (valuation.asset.nativeCurrency || '').toUpperCase() as BaseUnitId;
    if (METAL_BASE_UNITS.has(baseUnit) && ALL_BASE_UNIT_IDS.includes(nativeUpper)) {
      return nativeUpper;
    }
    return baseUnit;
  }, [valuation, baseUnit]);

  const [grandTotalUnit, setGrandTotalUnit] = useState<BaseUnitId>(defaultGrandTotalUnit);

  useEffect(() => {
    setGrandTotalUnit(defaultGrandTotalUnit);
  }, [defaultGrandTotalUnit, valuation?.asset.id]);

  // Reset all lot detail panels to collapsed whenever opening a different asset
  useEffect(() => {
    setExpandedLotIds({});
    setConfirmDeleteLotId(null);
  }, [valuation?.asset.id]);

  const toggleLotExpanded = (lotId: string) => {
    setExpandedLotIds((prev) => ({
      ...prev,
      [lotId]: !prev[lotId],
    }));
  };

  useEffect(() => {
    if (!grandTotalOpen) return;
    let frame2 = 0;
    const frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        const container = scrollBodyRef.current;
        if (container) {
          container.scrollTo({
            top: container.scrollHeight,
            behavior: 'smooth',
          });
        } else {
          grandTotalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }
      });
    });
    return () => {
      cancelAnimationFrame(frame1);
      if (frame2) cancelAnimationFrame(frame2);
    };
  }, [grandTotalOpen]);

  const orderedLots = useMemo(() => {
    if (!valuation) return [];
    return sortOrder === 'asc' ? valuation.lots : [...valuation.lots].reverse();
  }, [valuation, sortOrder]);

  const grandTotalMetrics = useMemo(() => {
    if (!valuation) {
      return {
        totalCurrentInUnit: 0,
        totalCostInUnit: 0,
        totalProfitLossInUnit: 0,
        totalRealValueInUnit: 0,
        totalInflationLossInUnit: 0,
        totalRealProfitLossInUnit: 0,
        effectiveInflationPct: 0,
      };
    }

    const currentRates = sanitizeRates(marketRates, FALLBACK_RATES_USD);
    const nowMs = Date.now();
    const configuredInflCur: InflationCurrency =
      settings.inflationCurrency === 'USD' ||
      settings.inflationCurrency === 'TRY' ||
      settings.inflationCurrency === 'EUR'
        ? settings.inflationCurrency
        : 'EUR';

    let totalCurrentInUnit = 0;
    let totalCostInUnit = 0;
    let totalRealValueInUnit = 0;

    for (const lv of valuation.lots) {
      const buyRates = sanitizeRates(lv.lot.purchaseRatesSnapshot, currentRates);
      const buyCurrency = (lv.lot.purchaseCurrency || 'USD').toUpperCase();

      const lotCurrentInUnit = convertUsdToBaseUnit(
        lv.currentValueUsd,
        grandTotalUnit,
        currentRates
      );
      const lotCostInUnit = convertUsdToBaseUnit(lv.costUsd, grandTotalUnit, buyRates);

      const lotInflCurrency: InflationCurrency =
        settings.inflationMode === 'source'
          ? grandTotalUnit === 'EUR' || grandTotalUnit === 'USD' || grandTotalUnit === 'TRY'
            ? grandTotalUnit
            : buyCurrency === 'EUR' || buyCurrency === 'USD' || buyCurrency === 'TRY'
            ? buyCurrency
            : configuredInflCur
          : configuredInflCur;

      const { factor } = computeCumulativeInflationFactor({
        purchaseDate: lv.lot.purchaseDate,
        nowMs,
        currency: lotInflCurrency,
        mode: settings.inflationMode,
        annualRatePct: settings.annualInflationRate,
        periodicRatePct: settings.periodicInflationRate,
        annualCpiTable: inflationRates,
      });

      const safeFactor = factor > 0 ? factor : 1;
      const lotRealValueInUnit = lotCurrentInUnit / safeFactor;

      totalCurrentInUnit += lotCurrentInUnit;
      totalCostInUnit += lotCostInUnit;
      totalRealValueInUnit += lotRealValueInUnit;
    }

    const totalProfitLossInUnit = cleanZero(totalCurrentInUnit - totalCostInUnit);
    const totalInflationLossInUnit = cleanZero(totalRealValueInUnit - totalCurrentInUnit);
    const totalRealProfitLossInUnit = cleanZero(totalRealValueInUnit - totalCostInUnit);
    const effectiveInflationPct =
      totalRealValueInUnit > 0
        ? Math.max(0, (totalCurrentInUnit / totalRealValueInUnit - 1) * 100)
        : 0;

    return {
      totalCurrentInUnit: cleanZero(totalCurrentInUnit),
      totalCostInUnit: cleanZero(totalCostInUnit),
      totalProfitLossInUnit,
      totalRealValueInUnit: cleanZero(totalRealValueInUnit),
      totalInflationLossInUnit,
      totalRealProfitLossInUnit,
      effectiveInflationPct,
    };
  }, [valuation, marketRates, grandTotalUnit, settings, inflationRates]);

  if (!valuation) return null;

  const { asset } = valuation;
  const isGrandTotalPLPositive = grandTotalMetrics.totalProfitLossInUnit >= 0;
  const isGrandTotalRealPositive = grandTotalMetrics.totalRealProfitLossInUnit >= 0;
  const formattedGrandTotalInflPct = grandTotalMetrics.effectiveInflationPct.toLocaleString(
    'tr-TR',
    { minimumFractionDigits: 1, maximumFractionDigits: 1 }
  );

  return (
    <div
      id="modal-lot-details"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#243046] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Top Header (shrink-0 prevents any overlap with scrollable rows) */}
        <div className="shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-[#1E293D] bg-white dark:bg-[#121824]">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-1.5 self-stretch min-h-[42px] rounded-full shrink-0"
              style={{ backgroundColor: asset.color }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2 className="text-[17px] sm:text-lg font-bold text-slate-900 dark:text-[#F8FAFC] leading-snug">
                {asset.name}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-600 dark:text-[#94A3B8] font-num">
                <span>{asset.symbol}</span>
                {ownerName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans font-semibold text-[#9E741D] dark:text-[#D4A853]">
                      {ownerName}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Pay {formatSharePercent(valuation.sharePct)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Güncel: {formatUnitPriceInBase(valuation.currentUnitPriceInBase, baseUnit)}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C2538] shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Fixed Toolbar Strip */}
        <div className="shrink-0 px-5 py-3 bg-slate-50 dark:bg-[#0E131D] border-b border-slate-200/80 dark:border-[#1E293D] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
            <span className="text-slate-600 dark:text-[#94A3B8]">
              Kaynak: {valuation.priceSource}
            </span>
          </div>

          {orderedLots.length > 0 && (
            <div className="flex items-center gap-2">
              {orderedLots.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const allExpanded = orderedLots.every((lv) => Boolean(expandedLotIds[lv.lot.id]));
                    if (allExpanded) {
                      setExpandedLotIds({});
                    } else {
                      const next: Record<string, boolean> = {};
                      for (const lv of orderedLots) next[lv.lot.id] = true;
                      setExpandedLotIds(next);
                    }
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#243046] bg-white dark:bg-[#141B29] text-[13px] font-medium text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-100 dark:hover:bg-[#1D273B] whitespace-nowrap cursor-pointer"
                >
                  <span>
                    {orderedLots.every((lv) => Boolean(expandedLotIds[lv.lot.id]))
                      ? 'Tümünü Kapat'
                      : 'Tümünü Aç'}
                  </span>
                </button>
              )}

              {orderedLots.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#243046] bg-white dark:bg-[#141B29] text-[13px] font-medium text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-100 dark:hover:bg-[#1D273B] whitespace-nowrap cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>{sortOrder === 'asc' ? 'Eskiden Yeniye' : 'Yeniden Eskiye'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Lot List Body (flex-1 min-h-0 ensures clean scroll with zero header overlap) */}
        <div
          ref={scrollBodyRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-3"
        >
          <div className="text-[13.5px] font-medium text-slate-600 dark:text-[#94A3B8]">
            Parçalı Alım Geçmişi ({orderedLots.length} kayıt · detaylar için dokunun)
          </div>

          {orderedLots.map((lv) => {
            const { lot } = lv;
            const isConfirming = confirmDeleteLotId === lot.id;
            const isExpanded = Boolean(expandedLotIds[lot.id]);

            const buyCurrency = (lot.purchaseCurrency || 'USD').toUpperCase();
            const isSameCurCash =
              asset.category === 'currency' && buyCurrency === asset.symbol.toUpperCase();
            const effectivePrice = isSameCurCash ? 1 : lot.purchasePrice;
            const originalTotalSpend =
              lot.quantity * effectivePrice + (lot.commission || 0);

            const usePurchaseCurrency = METAL_BASE_UNITS.has(baseUnit);
            const buyCurPerUsdNow = getSafeRatePerUsd(buyCurrency, marketRates);
            const currentValueInBuyCur = lv.currentValueUsd * buyCurPerUsdNow;
            const profitLossInBuyCur = currentValueInBuyCur - originalTotalSpend;

            const inflFactor =
              lv.cumulativeInflationFactor > 0 ? lv.cumulativeInflationFactor : 1;
            const realValueInBuyCur = currentValueInBuyCur / inflFactor;
            const inflationLossInBuyCur = realValueInBuyCur - currentValueInBuyCur;
            const realProfitLossInBuyCur = realValueInBuyCur - originalTotalSpend;

            const displayBuyCostText = usePurchaseCurrency
              ? formatCurrencyAmount(originalTotalSpend, buyCurrency)
              : formatBaseAmount(lv.costInBase, baseUnit);

            const displayCurrentCostText = usePurchaseCurrency
              ? formatCurrencyAmount(currentValueInBuyCur, buyCurrency)
              : formatBaseAmount(lv.currentValueInBase, baseUnit);

            const displayProfitLossValue = usePurchaseCurrency
              ? profitLossInBuyCur
              : lv.profitLossInBase;

            const displayProfitLossText = usePurchaseCurrency
              ? formatSignedCurrencyAmount(profitLossInBuyCur, buyCurrency)
              : formatSignedBaseAmount(lv.profitLossInBase, baseUnit);

            const displayInflationLossValue = usePurchaseCurrency
              ? inflationLossInBuyCur
              : lv.inflationLossInBase;

            const displayInflationLossText = usePurchaseCurrency
              ? formatSignedCurrencyAmount(inflationLossInBuyCur, buyCurrency)
              : formatSignedBaseAmount(lv.inflationLossInBase, baseUnit);

            const displayRealValueText = usePurchaseCurrency
              ? formatCurrencyAmount(realValueInBuyCur, buyCurrency)
              : formatBaseAmount(lv.realValueInBase, baseUnit);

            const displayRealPLValue = usePurchaseCurrency
              ? realProfitLossInBuyCur
              : lv.realProfitLossInBase;

            const displayRealPLText = usePurchaseCurrency
              ? formatSignedCurrencyAmount(realProfitLossInBuyCur, buyCurrency)
              : formatSignedBaseAmount(lv.realProfitLossInBase, baseUnit);

            const showOriginalInParens =
              !usePurchaseCurrency &&
              buyCurrency !== baseUnit.toUpperCase() &&
              Number.isFinite(originalTotalSpend) &&
              originalTotalSpend > 0;

            const isDisplayPLPositive = displayProfitLossValue >= 0;
            const isDisplayRealPLPositive = displayRealPLValue >= 0;
            const formattedCumInflPct = lv.cumulativeInflationPct.toLocaleString('tr-TR', {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            });

            return (
              <div
                key={lot.id}
                id={`lot-row-${lot.id}`}
                className={`rounded-xl border bg-white dark:bg-[#141C2B] overflow-hidden transition-colors ${getPerformanceCardTint(
                  lv.profitLossInBase
                )}`}
              >
                {/* Collapsible Lot Header — Starts Collapsed, Click to Expand Details */}
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={isExpanded}
                  aria-controls={`lot-details-panel-${lot.id}`}
                  onClick={() => toggleLotExpanded(lot.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleLotExpanded(lot.id);
                    }
                  }}
                  className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:bg-slate-50/70 dark:hover:bg-[#192336]/70 transition-colors cursor-pointer select-none"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-num text-[15.5px] font-bold text-slate-900 dark:text-[#F8FAFC]">
                        {formatDateTR(lot.purchaseDate)}
                      </span>
                      <span className="text-[13px] text-slate-500 dark:text-[#94A3B8]">
                        ({lv.holdingDays} gün)
                      </span>
                      {lv.costAnomalyWarning && (
                        <AlertTriangle
                          className="w-4 h-4 text-amber-500 inline shrink-0"
                          aria-label="Alış fiyatı uyarısı"
                        />
                      )}
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[13.5px] text-slate-700 dark:text-[#CBD5E1] font-num">
                      <span className="font-bold text-[#9E741D] dark:text-[#D4A853] whitespace-nowrap">
                        {formatQuantity(lot.quantity, asset.unitLabel)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-[#334155]">
                        ·
                      </span>
                      <span className="whitespace-nowrap">
                        Alış: {formatCurrencyAmount(lot.purchasePrice, lot.purchaseCurrency)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-[#334155]">
                        ·
                      </span>
                      <span
                        className={`font-bold whitespace-nowrap ${
                          isDisplayPLPositive
                            ? 'text-[#0D9466] dark:text-[#10B981]'
                            : 'text-[#DC2626] dark:text-[#EF4444]'
                        }`}
                      >
                        {displayProfitLossText}
                      </span>
                    </div>
                  </div>

                  {/* Edit / Delete + Expand Chevron */}
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onEditLot(asset, lot)}
                      aria-label="Alım kaydını düzenle"
                      className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#233047] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    {!isConfirming ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteLotId(lot.id)}
                        aria-label="Alım kaydını sil"
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#DC2626] dark:hover:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteLotId(null);
                          onDeleteLot(lot.id, asset.id);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-semibold cursor-pointer"
                      >
                        Sil
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleLotExpanded(lot.id)}
                      aria-label={isExpanded ? 'Detayları gizle' : 'Detayları aç'}
                      className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 dark:text-[#8494AB] cursor-pointer"
                    >
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-150 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Expandable Lot Details Panel */}
                {isExpanded && (
                  <div
                    id={`lot-details-panel-${lot.id}`}
                    className="px-3.5 sm:px-4 pb-4 pt-3 border-t border-slate-200/70 dark:border-[#243046] space-y-2 text-[13.5px] sm:text-sm"
                  >
                    {(lot.commission > 0 || lot.note) && (
                      <div className="pb-2 mb-1 border-b border-slate-200/50 dark:border-[#1F2A3E] space-y-1 text-[13px] text-slate-600 dark:text-[#94A3B8]">
                        {lot.commission > 0 && (
                          <div className="font-num">
                            Komisyon: {formatCurrencyAmount(lot.commission, lot.purchaseCurrency)}
                          </div>
                        )}
                        {lot.note && <div>Not: {lot.note}</div>}
                      </div>
                    )}

                    {lv.costAnomalyWarning && (
                      <div className="mb-2 flex items-start justify-between gap-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-[12.5px] text-amber-800 dark:text-amber-300">
                        <span className="inline-flex items-start gap-1.5">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{lv.costAnomalyWarning}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onEditLot(asset, lot)}
                          className="shrink-0 font-semibold underline cursor-pointer"
                        >
                          Düzenle
                        </button>
                      </div>
                    )}

                    {/* Row 1: Alım Maliyeti (alış tarihiyle) */}
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span className="text-slate-600 dark:text-[#94A3B8]">
                        Alım Maliyeti{' '}
                        <span className="font-num text-[12.5px] text-slate-500 dark:text-[#8494AB]">
                          ({formatDateTR(lot.purchaseDate)})
                        </span>
                      </span>
                      <span className="font-num font-semibold text-slate-900 dark:text-[#E2E8F0] flex flex-wrap items-baseline justify-end gap-x-1.5">
                        <span className="whitespace-nowrap">{displayBuyCostText}</span>
                        {showOriginalInParens && (
                          <span className="text-[12.5px] text-slate-500 dark:text-[#8494AB] whitespace-nowrap">
                            ({formatCurrencyAmount(originalTotalSpend, buyCurrency)})
                          </span>
                        )}
                      </span>
                    </div>

                    {/* Row 2: Güncel Maliyet (güncel tarihle) */}
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span className="text-slate-600 dark:text-[#94A3B8]">
                        Güncel Maliyet{' '}
                        <span className="font-num text-[12.5px] text-slate-500 dark:text-[#8494AB]">
                          ({formatDateTR(marketEffectiveDate)})
                        </span>
                      </span>
                      <span className="font-num font-bold text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                        {displayCurrentCostText}
                      </span>
                    </div>

                    {/* Row 3: Kâr / Zarar */}
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 pt-1.5 border-t border-slate-200/50 dark:border-[#1F2A3E]">
                      <span className="text-slate-700 dark:text-[#CBD5E1] font-medium">
                        Kâr / Zarar
                      </span>
                      <span
                        className={`font-num text-[14.5px] font-bold whitespace-nowrap ${
                          isDisplayPLPositive
                            ? 'text-[#0D9466] dark:text-[#10B981]'
                            : 'text-[#DC2626] dark:text-[#EF4444]'
                        }`}
                      >
                        {displayProfitLossText}
                      </span>
                    </div>

                    {/* Rows 4-6: Enflasyon & Gerçek Alım Gücü */}
                    {showInflation && (
                      <div className="pt-1.5 mt-1 border-t border-slate-200/50 dark:border-[#1F2A3E] space-y-1.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <span className="text-slate-600 dark:text-[#94A3B8]">
                            Enflasyon:{' '}
                            <span className="font-num text-[12.5px] text-slate-500 dark:text-[#8494AB]">
                              (%{formattedCumInflPct})
                            </span>
                          </span>
                          <span
                            className={`font-num font-semibold whitespace-nowrap ${
                              displayInflationLossValue < 0
                                ? 'text-[#DC2626] dark:text-[#EF4444]'
                                : 'text-slate-700 dark:text-[#CBD5E1]'
                            }`}
                          >
                            {displayInflationLossText}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <span className="text-slate-700 dark:text-[#CBD5E1] font-medium">
                            Gerçek Değer (Alım Gücü)
                          </span>
                          <span className="font-num font-bold text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                            {displayRealValueText}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <span className="text-slate-600 dark:text-[#94A3B8]">
                            Reel Kâr / Zarar
                          </span>
                          <span
                            className={`font-num text-[14.5px] font-bold whitespace-nowrap ${
                              isDisplayRealPLPositive
                                ? 'text-[#0D9466] dark:text-[#10B981]'
                                : 'text-[#DC2626] dark:text-[#EF4444]'
                            }`}
                          >
                            {displayRealPLText}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {/* Scrollable Bottom Collapsible Tab: Genel Toplam Hesabı */}
          <div id="lot-details-grand-total" ref={grandTotalRef} className="pt-1">
            <div className="rounded-xl border border-slate-200/90 dark:border-[#243046] bg-slate-50 dark:bg-[#0E131D] overflow-hidden">
              <button
                id="btn-toggle-lot-grand-total"
                type="button"
                onClick={() => setGrandTotalOpen((prev) => !prev)}
                aria-expanded={grandTotalOpen}
                aria-controls="lot-grand-total-panel"
                className="w-full min-h-[48px] px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#151D2D] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-[14.5px] sm:text-[15px] font-semibold text-slate-800 dark:text-[#F1F5F9]">
                    Genel Toplam Hesabı
                  </div>
                  <div className="mt-0.5 text-[13.5px] font-num text-slate-600 dark:text-[#CBD5E1] flex flex-wrap items-baseline gap-x-1.5">
                    <span className="font-sans text-[12.5px] text-slate-500 dark:text-[#94A3B8]">
                      {orderedLots.length} alımın birleşimi :
                    </span>
                    <strong className="font-bold text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                      {formatBaseAmount(grandTotalMetrics.totalCurrentInUnit, grandTotalUnit)}
                    </strong>
                  </div>
                </div>

                <ChevronDown
                  className={`w-4 h-4 text-slate-500 dark:text-[#94A3B8] shrink-0 transition-transform duration-150 ${
                    grandTotalOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {grandTotalOpen && (
                <div
                  id="lot-grand-total-panel"
                  className="px-3.5 sm:px-4 pb-4 pt-3 border-t border-slate-200/80 dark:border-[#1E293D] space-y-3 text-[13.5px] sm:text-sm"
                >
                  {/* Row 1: Toplam Varlık + Karşılaştırma / Varlık Cinsi Seçici */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                        <span className="text-slate-600 dark:text-[#94A3B8] font-medium">
                          Toplam Varlık :
                        </span>
                        <strong className="font-num text-base font-bold text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                          {formatBaseAmount(grandTotalMetrics.totalCurrentInUnit, grandTotalUnit)}
                        </strong>
                      </div>
                      <div className="mt-0.5 text-[12.5px] font-num text-slate-500 dark:text-[#94A3B8] whitespace-nowrap">
                        {formatQuantity(valuation.totalQuantity, asset.unitLabel)} · Maliyet:{' '}
                        {formatBaseAmount(grandTotalMetrics.totalCostInUnit, grandTotalUnit)}
                      </div>
                    </div>

                    <AppSelect
                      id="select-lot-grand-total-unit"
                      value={grandTotalUnit}
                      ariaLabel="Karşılaştırma varlık cinsi"
                      menuTitle="Varlık Cinsi"
                      fontNum
                      minMenuWidth={230}
                      options={ALL_BASE_UNIT_IDS.map((unitId) => ({
                        value: unitId,
                        label: `${BASE_UNITS[unitId].code} · ${BASE_UNITS[unitId].shortLabel}`,
                        sublabel: BASE_UNITS[unitId].label,
                      }))}
                      onChange={(val) => setGrandTotalUnit(val as BaseUnitId)}
                      buttonClassName="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#161E2E] border border-slate-200 dark:border-[#263248] text-[13.5px] font-semibold text-slate-800 dark:text-[#F1F5F9] shrink-0"
                    />
                  </div>

                  {/* Rows 2-5: Kâr / Zarar, Enflasyon, Gerçek Değer (Alım Gücü), Reel Kâr / Zarar */}
                  <div className="pt-2.5 border-t border-slate-200/80 dark:border-[#1F2A3E] space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">
                        Kâr / Zarar
                      </span>
                      <span
                        className={`font-num text-[14.5px] font-bold whitespace-nowrap ${
                          isGrandTotalPLPositive
                            ? 'text-[#0D9466] dark:text-[#10B981]'
                            : 'text-[#DC2626] dark:text-[#EF4444]'
                        }`}
                      >
                        {formatSignedBaseAmount(
                          grandTotalMetrics.totalProfitLossInUnit,
                          grandTotalUnit
                        )}
                      </span>
                    </div>

                    {showInflation &&
                      (METAL_BASE_UNITS.has(grandTotalUnit) ? (
                        <p className="pt-1 text-[12.5px] text-slate-500 dark:text-[#94A3B8]">
                          Enflasyon: Altın ve gümüş fiziki ölçü birimidir; alım gücü düşüşü için
                          yukarıdan EUR, USD veya TRY seçin.
                        </p>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <span className="text-slate-600 dark:text-[#94A3B8]">
                              Enflasyon:{' '}
                              <span className="font-num text-[12.5px] text-slate-500 dark:text-[#8494AB]">
                                (%{formattedGrandTotalInflPct})
                              </span>
                            </span>
                            <span
                              className={`font-num text-[14.5px] font-semibold whitespace-nowrap ${
                                grandTotalMetrics.totalInflationLossInUnit < 0
                                  ? 'text-[#DC2626] dark:text-[#EF4444]'
                                  : 'text-slate-700 dark:text-[#CBD5E1]'
                              }`}
                            >
                              {formatSignedBaseAmount(
                                grandTotalMetrics.totalInflationLossInUnit,
                                grandTotalUnit
                              )}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">
                              Gerçek Değer (Alım Gücü)
                            </span>
                            <span className="font-num text-[14.5px] font-bold text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                              {formatBaseAmount(
                                grandTotalMetrics.totalRealValueInUnit,
                                grandTotalUnit
                              )}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 pt-1.5 border-t border-slate-200/60 dark:border-[#1F2A3E]">
                            <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">
                              Reel Kâr / Zarar
                            </span>
                            <span
                              className={`font-num text-[15px] font-bold whitespace-nowrap ${
                                isGrandTotalRealPositive
                                  ? 'text-[#0D9466] dark:text-[#10B981]'
                                  : 'text-[#DC2626] dark:text-[#EF4444]'
                              }`}
                            >
                              {formatSignedBaseAmount(
                                grandTotalMetrics.totalRealProfitLossInUnit,
                                grandTotalUnit
                              )}
                            </span>
                          </div>
                        </>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
