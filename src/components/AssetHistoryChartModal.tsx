import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RefreshCw, TrendingDown, TrendingUp, X } from 'lucide-react';
import {
  AssetHistoryPoint,
  AssetHistorySeries,
  fetchAssetHistory5Y,
  HistoryRangeId,
} from '../services/marketData';
import { CatalogAsset, MarketRatesSnapshot } from '../types/portfolio';
import { formatDateTR, formatSignedPercent, getPerformanceCardTint } from '../utils/formatters';
import { formatMarketUnitPrice, type MarketQuoteUnit } from './MarketPricesView';

interface AssetHistoryChartModalProps {
  asset: CatalogAsset | null;
  quoteCurrency: MarketQuoteUnit;
  market: MarketRatesSnapshot;
  onClose: () => void;
}

const RANGES: Array<{ id: HistoryRangeId; label: string; shortLabel: string; days: number }> = [
  { id: '6m', label: '6 Aylık', shortLabel: '6 Ay', days: 183 },
  { id: '1y', label: '1 Yıllık', shortLabel: '1 Yıl', days: 365 },
  { id: '3y', label: '3 Yıllık', shortLabel: '3 Yıl', days: 365 * 3 },
  { id: '5y', label: '5 Yıllık', shortLabel: '5 Yıl', days: 365 * 5 },
];

interface RangeSliceStats {
  points: AssetHistoryPoint[];
  startPrice: number;
  endPrice: number;
  diff: number;
  diffPct: number;
  minPrice: number;
  maxPrice: number;
}

function sliceByDays(points: AssetHistoryPoint[], days: number): RangeSliceStats | null {
  if (points.length < 2) return null;
  const last = points[points.length - 1];
  const lastMs = Date.parse(`${last.date}T00:00:00Z`);
  if (!Number.isFinite(lastMs)) return null;

  const cutoffMs = lastMs - days * 86400 * 1000;
  let startIdx = 0;
  for (let i = 0; i < points.length; i++) {
    const ms = Date.parse(`${points[i].date}T00:00:00Z`);
    if (ms >= cutoffMs) {
      startIdx = i > 0 ? i - 1 : 0;
      break;
    }
  }

  const sliced = points.slice(startIdx);
  if (sliced.length < 2) return null;

  const startPrice = sliced[0].price;
  const endPrice = sliced[sliced.length - 1].price;
  const diff = endPrice - startPrice;
  const diffPct = startPrice > 0 ? (diff / startPrice) * 100 : 0;

  let minPrice = sliced[0].price;
  let maxPrice = sliced[0].price;
  for (const p of sliced) {
    if (p.price < minPrice) minPrice = p.price;
    if (p.price > maxPrice) maxPrice = p.price;
  }

  return {
    points: sliced,
    startPrice,
    endPrice,
    diff,
    diffPct,
    minPrice,
    maxPrice,
  };
}

function formatPriceByCategory(
  value: number,
  currency: string,
  isCurrencyAsset: boolean
): string {
  return formatMarketUnitPrice(value, currency, isCurrencyAsset);
}

function formatAxisMonthYear(iso: string): string {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('tr-TR', { month: 'short', year: '2-digit' });
}

export const AssetHistoryChartModal: React.FC<AssetHistoryChartModalProps> = ({
  asset,
  quoteCurrency,
  market,
  onClose,
}) => {
  const [selectedRange, setSelectedRange] = useState<HistoryRangeId>('5y');
  const [series, setSeries] = useState<AssetHistorySeries | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Close on Escape
  useEffect(() => {
    if (!asset) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [asset, onClose]);

  // Fetch 5-year historical data when modal opens
  useEffect(() => {
    if (!asset) {
      setSeries(null);
      setHoverIdx(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setHoverIdx(null);

    fetchAssetHistory5Y(asset, quoteCurrency, market)
      .then((res) => {
        if (cancelled) return;
        setSeries(res);
        if (res.points.length < 2) {
          setErrorMsg('Bu varlık için geçmiş grafik verisi alınamadı.');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg('Geçmiş fiyat verisi yüklenirken bir sorun oluştu.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [asset, quoteCurrency, market, retryToken]);

  // Precompute stats for all 4 periods (6M, 1Y, 3Y, 5Y)
  const statsByRange = useMemo(() => {
    const out: Record<HistoryRangeId, RangeSliceStats | null> = {
      '6m': null,
      '1y': null,
      '3y': null,
      '5y': null,
    };
    if (!series || series.points.length < 2) return out;
    for (const r of RANGES) {
      out[r.id] = sliceByDays(series.points, r.days);
    }
    return out;
  }, [series]);

  const activeStats = statsByRange[selectedRange];
  const isCurrencyAsset = asset?.category === 'currency';
  const displayCurrency = series?.currency || quoteCurrency;

  // Chart geometry
  const W = 560;
  const H = 228;
  const PAD_LEFT = 10;
  const PAD_RIGHT = 10;
  const PAD_TOP = 16;
  const PAD_BOTTOM = 28;
  const plotW = W - PAD_LEFT - PAD_RIGHT;
  const plotH = H - PAD_TOP - PAD_BOTTOM;

  const chartGeometry = useMemo(() => {
    if (!activeStats || activeStats.points.length < 2) return null;
    const pts = activeStats.points;
    const min = activeStats.minPrice;
    const max = activeStats.maxPrice;
    const span = max - min;
    const yMin = span > 0 ? min - span * 0.06 : min * 0.95;
    const yMax = span > 0 ? max + span * 0.06 : max * 1.05;
    const ySpan = yMax - yMin || 1;

    const coords = pts.map((pt, idx) => {
      const x = PAD_LEFT + (idx / (pts.length - 1)) * plotW;
      const y = PAD_TOP + (1 - (pt.price - yMin) / ySpan) * plotH;
      return { x, y, pt };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(2)} ${c.y.toFixed(2)}`)
      .join(' ');

    const baselineY = PAD_TOP + plotH;
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${baselineY.toFixed(
      2
    )} L ${coords[0].x.toFixed(2)} ${baselineY.toFixed(2)} Z`;

    const midIdx = Math.floor((pts.length - 1) / 2);

    return {
      coords,
      linePath,
      areaPath,
      yMin,
      yMax,
      yMid: (yMin + yMax) / 2,
      startLabel: formatAxisMonthYear(pts[0].date),
      midLabel: formatAxisMonthYear(pts[midIdx].date),
      endLabel: formatAxisMonthYear(pts[pts.length - 1].date),
    };
  }, [activeStats, plotH, plotW]);

  const handlePointerInteract = useCallback(
    (clientX: number) => {
      if (!svgRef.current || !chartGeometry) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const relX = ((clientX - rect.left) / rect.width) * W;
      const clamped = Math.max(PAD_LEFT, Math.min(W - PAD_RIGHT, relX));
      const ratio = (clamped - PAD_LEFT) / plotW;
      const idx = Math.round(ratio * (chartGeometry.coords.length - 1));
      setHoverIdx(Math.max(0, Math.min(chartGeometry.coords.length - 1, idx)));
    },
    [chartGeometry, plotW]
  );

  if (!asset) return null;

  const isPositive = (activeStats?.diffPct ?? 0) >= 0;
  const strokeColor = isPositive ? '#10B981' : '#EF4444';
  const hoveredCoord =
    hoverIdx !== null && chartGeometry ? chartGeometry.coords[hoverIdx] : null;
  const activePoint = hoveredCoord?.pt ?? activeStats?.points[activeStats.points.length - 1] ?? null;

  const activePointDiffPct =
    activeStats && activePoint && activeStats.startPrice > 0
      ? ((activePoint.price - activeStats.startPrice) / activeStats.startPrice) * 100
      : activeStats?.diffPct ?? 0;

  const activeRangeMeta = RANGES.find((r) => r.id === selectedRange) || RANGES[3];
  const gradientId = `hist-area-${asset.id.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <div
      id="asset-history-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-history-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        id="asset-history-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-[#1F293B] shadow-2xl p-4 sm:p-6 space-y-4"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3
              id="asset-history-modal-title"
              className="text-base sm:text-lg font-bold text-slate-900 dark:text-[#F1F5F9] truncate"
            >
              {asset.name}
            </h3>
            <p className="text-xs font-num text-slate-500 dark:text-[#8494AB] mt-0.5 flex flex-wrap items-center gap-x-1.5">
              <span>{asset.symbol}</span>
              {asset.exchange && <span>· {asset.exchange}</span>}
              <span>· Geçmiş Fiyat Değişimi ({displayCurrency})</span>
            </p>
          </div>
          <button
            id="btn-close-history-modal"
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-xl inline-flex items-center justify-center bg-slate-100 dark:bg-[#1A2334] text-slate-600 dark:text-[#CBD5E1] hover:bg-slate-200 dark:hover:bg-[#243046] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Interactive Period Summary Cards: 6 Ay · 1 Yıl · 3 Yıl · 5 Yıl */}
        <div
          role="tablist"
          aria-label="Dönem seçimi"
          className="grid grid-cols-4 gap-2"
        >
          {RANGES.map((r) => {
            const active = selectedRange === r.id;
            const st = statsByRange[r.id];
            const up = (st?.diffPct ?? 0) >= 0;
            return (
              <button
                key={r.id}
                id={`btn-history-range-${r.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedRange(r.id);
                  setHoverIdx(null);
                }}
                className={`rounded-2xl p-2.5 text-left border transition-all cursor-pointer bg-white dark:bg-[#0E141F] ${getPerformanceCardTint(
                  st?.diffPct
                )} ${
                  active
                    ? 'ring-2 ring-[#B88926]/70 dark:ring-[#D4A853]/75 shadow-xs'
                    : 'hover:border-slate-300 dark:hover:border-[#2C3A54]'
                }`}
              >
                <div
                  className={`text-[11px] font-semibold ${
                    active
                      ? 'text-[#9E741D] dark:text-[#D4A853]'
                      : 'text-slate-500 dark:text-[#8494AB]'
                  }`}
                >
                  {r.shortLabel}
                </div>
                <div
                  className={`font-num text-xs sm:text-sm font-bold mt-0.5 truncate ${
                    loading && !st
                      ? 'text-slate-400 dark:text-[#64748B]'
                      : st
                      ? up
                        ? 'text-[#0D9466] dark:text-[#10B981]'
                        : 'text-[#DC2626] dark:text-[#EF4444]'
                      : 'text-slate-400 dark:text-[#64748B]'
                  }`}
                >
                  {st ? formatSignedPercent(st.diffPct) : loading ? '…' : '—'}
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Price & Change Readout */}
        <div className="rounded-2xl bg-slate-50/80 dark:bg-[#0E141F] border border-slate-200/70 dark:border-[#1E293D] p-3.5 sm:p-4 space-y-3">
          {loading ? (
            <div className="h-[260px] flex flex-col items-center justify-center gap-2.5 text-slate-500 dark:text-[#8494AB]">
              <Loader2 className="w-6 h-6 animate-spin text-[#B88926] dark:text-[#D4A853]" />
              <span className="text-xs font-medium">
                5 yıllık geçmiş fiyat grafiği hazırlanıyor…
              </span>
            </div>
          ) : errorMsg || !activeStats || !chartGeometry ? (
            <div className="h-[240px] flex flex-col items-center justify-center gap-3 text-center px-4">
              <p className="text-sm text-slate-600 dark:text-[#CBD5E1]">
                {errorMsg || 'Bu varlık için geçmiş grafik verisi bulunamadı.'}
              </p>
              <button
                type="button"
                onClick={() => setRetryToken((t) => t + 1)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#B88926] dark:bg-[#D4A853] text-white dark:text-[#0B0F17] text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tekrar Dene</span>
              </button>
            </div>
          ) : (
            <>
              {/* Live / Hovered Point Headline */}
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-[#8494AB]">
                    {hoveredCoord
                      ? formatDateTR(hoveredCoord.pt.date)
                      : `${activeRangeMeta.label} Değişim (${formatDateTR(
                          activeStats.points[0].date
                        )} – ${formatDateTR(activeStats.points[activeStats.points.length - 1].date)})`}
                  </div>
                  <div className="font-num text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F8FAFC] mt-0.5">
                    {activePoint
                      ? formatPriceByCategory(activePoint.price, displayCurrency, isCurrencyAsset)
                      : '—'}
                  </div>
                </div>

                <div
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-num text-xs sm:text-sm font-bold ${
                    activePointDiffPct >= 0
                      ? 'bg-emerald-500/12 text-[#0D9466] dark:text-[#10B981]'
                      : 'bg-red-500/12 text-[#DC2626] dark:text-[#EF4444]'
                  }`}
                >
                  {activePointDiffPct >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  <span>{formatSignedPercent(activePointDiffPct)}</span>
                </div>
              </div>

              {/* Interactive SVG Area + Line Chart */}
              <div className="relative select-none touch-none">
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-[215px] sm:h-[235px] overflow-visible"
                  role="img"
                  aria-label={`${asset.name} ${activeRangeMeta.label} fiyat grafiği`}
                  onPointerMove={(e) => handlePointerInteract(e.clientX)}
                  onPointerDown={(e) => handlePointerInteract(e.clientX)}
                  onPointerLeave={() => setHoverIdx(null)}
                >
                  <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
                      <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Grid Lines (Top, Mid, Bottom) */}
                  {[0, 0.5, 1].map((frac, idx) => {
                    const y = PAD_TOP + frac * plotH;
                    const val =
                      idx === 0
                        ? chartGeometry.yMax
                        : idx === 1
                        ? chartGeometry.yMid
                        : chartGeometry.yMin;
                    return (
                      <g key={idx}>
                        <line
                          x1={PAD_LEFT}
                          x2={W - PAD_RIGHT}
                          y1={y}
                          y2={y}
                          stroke="currentColor"
                          strokeDasharray="3 4"
                          className="text-slate-200 dark:text-[#233047]"
                          strokeWidth="1"
                        />
                        <text
                          x={W - PAD_RIGHT}
                          y={y - 4}
                          textAnchor="end"
                          className="fill-slate-400 dark:fill-[#64748B] font-num text-[10px]"
                        >
                          {formatPriceByCategory(val, displayCurrency, isCurrencyAsset)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Gradient Fill Area */}
                  <path d={chartGeometry.areaPath} fill={`url(#${gradientId})`} />

                  {/* Price Curve */}
                  <path
                    d={chartGeometry.linePath}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />

                  {/* Hovered Crosshair & Dot */}
                  {hoveredCoord && (
                    <g>
                      <line
                        x1={hoveredCoord.x}
                        x2={hoveredCoord.x}
                        y1={PAD_TOP}
                        y2={PAD_TOP + plotH}
                        stroke={strokeColor}
                        strokeWidth="1.25"
                        strokeDasharray="3 3"
                        opacity="0.7"
                      />
                      <circle
                        cx={hoveredCoord.x}
                        cy={hoveredCoord.y}
                        r="6"
                        fill={strokeColor}
                        opacity="0.22"
                      />
                      <circle
                        cx={hoveredCoord.x}
                        cy={hoveredCoord.y}
                        r="3.5"
                        fill={strokeColor}
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                      />
                    </g>
                  )}

                  {/* End Point Dot when not hovering */}
                  {!hoveredCoord && (
                    <circle
                      cx={chartGeometry.coords[chartGeometry.coords.length - 1].x}
                      cy={chartGeometry.coords[chartGeometry.coords.length - 1].y}
                      r="3.5"
                      fill={strokeColor}
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  )}

                  {/* X-Axis Labels */}
                  <text
                    x={PAD_LEFT}
                    y={H - 6}
                    textAnchor="start"
                    className="fill-slate-400 dark:fill-[#64748B] font-num text-[10px]"
                  >
                    {chartGeometry.startLabel}
                  </text>
                  <text
                    x={PAD_LEFT + plotW / 2}
                    y={H - 6}
                    textAnchor="middle"
                    className="fill-slate-400 dark:fill-[#64748B] font-num text-[10px]"
                  >
                    {chartGeometry.midLabel}
                  </text>
                  <text
                    x={W - PAD_RIGHT}
                    y={H - 6}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-[#64748B] font-num text-[10px]"
                  >
                    {chartGeometry.endLabel}
                  </text>
                </svg>
              </div>
            </>
          )}
        </div>

        {/* Period Detail Stats Grid */}
        {activeStats && !loading && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-xl bg-slate-50 dark:bg-[#0E141F] border border-slate-200/70 dark:border-[#1E293D] p-2.5">
              <div className="text-[11px] text-slate-500 dark:text-[#8494AB]">
                Dönem Başı
              </div>
              <div className="font-num font-semibold text-slate-900 dark:text-[#F1F5F9] mt-0.5 truncate">
                {formatPriceByCategory(activeStats.startPrice, displayCurrency, isCurrencyAsset)}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#0E141F] border border-slate-200/70 dark:border-[#1E293D] p-2.5">
              <div className="text-[11px] text-slate-500 dark:text-[#8494AB]">
                Güncel Değer
              </div>
              <div className="font-num font-semibold text-slate-900 dark:text-[#F1F5F9] mt-0.5 truncate">
                {formatPriceByCategory(activeStats.endPrice, displayCurrency, isCurrencyAsset)}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#0E141F] border border-slate-200/70 dark:border-[#1E293D] p-2.5">
              <div className="text-[11px] text-slate-500 dark:text-[#8494AB]">
                En Düşük
              </div>
              <div className="font-num font-semibold text-slate-900 dark:text-[#F1F5F9] mt-0.5 truncate">
                {formatPriceByCategory(activeStats.minPrice, displayCurrency, isCurrencyAsset)}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#0E141F] border border-slate-200/70 dark:border-[#1E293D] p-2.5">
              <div className="text-[11px] text-slate-500 dark:text-[#8494AB]">
                En Yüksek
              </div>
              <div className="font-num font-semibold text-slate-900 dark:text-[#F1F5F9] mt-0.5 truncate">
                {formatPriceByCategory(activeStats.maxPrice, displayCurrency, isCurrencyAsset)}
              </div>
            </div>
          </div>
        )}

        {/* Source Footer */}
        {series && !loading && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-[#64748B] pt-0.5">
            <span>Grafik üzerinde gezinerek tarih bazlı fiyatı görebilirsiniz.</span>
            <span className="font-num shrink-0">{series.source}</span>
          </div>
        )}
      </div>
    </div>
  );
};
