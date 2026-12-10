import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  GripVertical,
  Loader2,
  Plus,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  ASSET_CATALOG,
  StockRegionFilter,
  TROY_OZ_TO_GRAM,
  getStockRegion,
} from '../data/assetCatalog';
import { usePointerReorder } from '../hooks/usePointerReorder';
import {
  AssetRangeReturns,
  FALLBACK_RATES_USD,
  HistoryRangeId,
  fetchAssetRangeReturns,
  sanitizeRates,
} from '../services/marketData';
import { getSafeRatePerUsd } from '../services/valuation';
import {
  AssetCategory,
  BaseUnitId,
  CatalogAsset,
  FxDataSource,
  MarketRatesSnapshot,
  MetalDataSource,
  StockDataSource,
} from '../types/portfolio';
import {
  formatCurrencyAmount,
  formatDateTimeTR,
  formatSignedPercent,
  getPerformanceCardTint,
} from '../utils/formatters';
import { ActiveSourcesFooterCard } from './ActiveSourcesFooterCard';
import { AppSelect } from './AppSelect';
import { AssetHistoryChartModal } from './AssetHistoryChartModal';
import { VersionFooterButton } from './VersionFooterButton';

export type MarketQuoteUnit =
  | 'USD'
  | 'EUR'
  | 'TRY'
  | 'GBP'
  | 'CHF'
  | 'JPY'
  | 'CNY'
  | 'RUB'
  | 'CAD'
  | 'AUD'
  | 'XAU-GR'
  | 'XAU'
  | 'XAG-GR'
  | 'XAG';

export type MarketQuoteCurrency = MarketQuoteUnit;

export interface MarketQuoteUnitOption {
  id: MarketQuoteUnit;
  code: string;
  label: string;
  shortLabel: string;
  group: 'primary' | 'other';
  isMetal?: boolean;
}

export const MARKET_QUOTE_UNIT_OPTIONS: MarketQuoteUnitOption[] = [
  // Top 3 in requested order: USD, EUR, TRY
  { id: 'USD', code: 'USD', label: 'ABD Doları', shortLabel: 'USD', group: 'primary' },
  { id: 'EUR', code: 'EUR', label: 'Euro', shortLabel: 'EUR', group: 'primary' },
  { id: 'TRY', code: 'TRY', label: 'Türk Lirası', shortLabel: 'TRY', group: 'primary' },
  // Other valuation instruments
  { id: 'GBP', code: 'GBP', label: 'İngiliz Sterlini', shortLabel: 'GBP', group: 'other' },
  { id: 'CHF', code: 'CHF', label: 'İsviçre Frangı', shortLabel: 'CHF', group: 'other' },
  { id: 'JPY', code: 'JPY', label: 'Japon Yeni', shortLabel: 'JPY', group: 'other' },
  { id: 'CNY', code: 'CNY', label: 'Çin Yuanı', shortLabel: 'CNY', group: 'other' },
  { id: 'RUB', code: 'RUB', label: 'Rus Rublesi', shortLabel: 'RUB', group: 'other' },
  { id: 'CAD', code: 'CAD', label: 'Kanada Doları', shortLabel: 'CAD', group: 'other' },
  { id: 'AUD', code: 'AUD', label: 'Avustralya Doları', shortLabel: 'AUD', group: 'other' },
  {
    id: 'XAU-GR',
    code: 'XAU-GR',
    label: 'Gram Altın',
    shortLabel: 'Gr Altın',
    group: 'other',
    isMetal: true,
  },
  {
    id: 'XAU',
    code: 'XAU',
    label: 'Ons Altın',
    shortLabel: 'Ons Altın',
    group: 'other',
    isMetal: true,
  },
  {
    id: 'XAG-GR',
    code: 'XAG-GR',
    label: 'Gram Gümüş',
    shortLabel: 'Gr Gümüş',
    group: 'other',
    isMetal: true,
  },
  {
    id: 'XAG',
    code: 'XAG',
    label: 'Ons Gümüş',
    shortLabel: 'Ons Gümüş',
    group: 'other',
    isMetal: true,
  },
];

export function getMarketUnitRatePerUsd(
  unit: MarketQuoteUnit,
  safeRates: Record<string, number>
): number {
  if (unit === 'XAU-GR') return getSafeRatePerUsd('XAU', safeRates) * TROY_OZ_TO_GRAM;
  if (unit === 'XAG-GR') return getSafeRatePerUsd('XAG', safeRates) * TROY_OZ_TO_GRAM;
  return getSafeRatePerUsd(unit, safeRates);
}

export function formatMarketUnitPrice(
  value: number,
  unit: string,
  preferFineDecimals = false
): string {
  if (!Number.isFinite(value)) return '—';
  const u = unit.toUpperCase();
  if (u === 'XAU') {
    const d = value < 0.01 ? 5 : 4;
    return `${value.toLocaleString('tr-TR', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    })} oz Au`;
  }
  if (u === 'XAU-GR') {
    const d = value < 0.1 ? 4 : 3;
    return `${value.toLocaleString('tr-TR', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    })} gr Au`;
  }
  if (u === 'XAG') {
    const d = value < 0.1 ? 4 : 3;
    return `${value.toLocaleString('tr-TR', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    })} oz Ag`;
  }
  if (u === 'XAG-GR') {
    const d = value < 1 ? 3 : 2;
    return `${value.toLocaleString('tr-TR', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    })} gr Ag`;
  }
  if (preferFineDecimals) {
    const digits = value < 1 ? 4 : value < 10 ? 3 : 2;
    return `${value.toLocaleString('tr-TR', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })} ${u}`;
  }
  return formatCurrencyAmount(value, u);
}

interface MarketPricesViewProps {
  mode: 'markets' | 'watchlist';
  market: MarketRatesSnapshot;
  activeBaseUnit: BaseUnitId;
  fxDataSource?: FxDataSource;
  metalDataSource?: MetalDataSource;
  stockDataSource?: StockDataSource;
  watchedAssetIds: string[];
  customWatchedStocks: CatalogAsset[];
  activeTab: AssetCategory;
  loadingStocks?: boolean;
  onChangeTab: (tab: AssetCategory) => void;
  onToggleWatch: (asset: CatalogAsset) => void;
  onUnwatch: (assetId: string) => void;
  onReorderWatched?: (orderedCategoryIds: string[]) => void;
  onAddCustomStockAndWatch: (symbol: string) => void;
  onRequestStockQuotes: (symbols: string[]) => void;
  onGoToMarkets?: (tab: AssetCategory) => void;
  onOpenSources?: () => void;
}

const HORIZONTAL_TABS: Array<{ id: AssetCategory; label: string }> = [
  { id: 'metal', label: 'Altın' },
  { id: 'currency', label: 'Döviz' },
  { id: 'stock', label: 'Hisse & ETF' },
];

function normalizeTurkishSearch(value: string): string {
  return value
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .toLocaleLowerCase('tr-TR');
}

function resolveDefaultQuoteUnit(baseUnit: BaseUnitId): MarketQuoteUnit {
  const valid = MARKET_QUOTE_UNIT_OPTIONS.find((o) => o.id === baseUnit);
  return valid ? valid.id : 'USD';
}

export const MarketPricesView: React.FC<MarketPricesViewProps> = ({
  mode,
  market,
  activeBaseUnit,
  fxDataSource = 'auto',
  metalDataSource = 'auto',
  stockDataSource = 'auto',
  watchedAssetIds,
  customWatchedStocks,
  activeTab,
  loadingStocks = false,
  onChangeTab,
  onToggleWatch,
  onUnwatch,
  onReorderWatched,
  onAddCustomStockAndWatch,
  onRequestStockQuotes,
  onGoToMarkets,
  onOpenSources,
}) => {
  const [quoteUnit, setQuoteUnit] = useState<MarketQuoteUnit>(() => {
    try {
      const saved = window.localStorage.getItem(`md_portfoy_quote_unit_${mode}`);
      if (saved && MARKET_QUOTE_UNIT_OPTIONS.some((o) => o.id === saved)) {
        return saved as MarketQuoteUnit;
      }
    } catch {
      // ignore storage errors
    }
    return resolveDefaultQuoteUnit(activeBaseUnit);
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(`md_portfoy_quote_unit_${mode}`, quoteUnit);
    } catch {
      // ignore storage errors
    }
  }, [mode, quoteUnit]);
  const [unitMenuOpen, setUnitMenuOpen] = useState(false);
  const [unitMenuAlignLeft, setUnitMenuAlignLeft] = useState(false);
  const unitMenuRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [stockRegion, setStockRegion] = useState<StockRegionFilter>('all');
  const [watchlistSortMode, setWatchlistSortMode] = useState<'custom' | HistoryRangeId>('custom');
  const [watchRangeReturns, setWatchRangeReturns] = useState<Record<string, AssetRangeReturns>>({});
  const [loadingWatchReturns, setLoadingWatchReturns] = useState(false);
  const [historyAsset, setHistoryAsset] = useState<CatalogAsset | null>(null);
  const attemptedStockKeysRef = useRef<Set<string>>(new Set());

  const updateUnitMenuAlignment = () => {
    if (!unitMenuRef.current) return;
    const rect = unitMenuRef.current.getBoundingClientRect();
    // Anchor left-0 only if right-0 would overflow past the left edge of the viewport
    setUnitMenuAlignLeft(rect.right < 256);
  };

  // Close unit dropdown on outside click/tap or Escape, and keep alignment inside viewport on resize
  useEffect(() => {
    if (!unitMenuOpen) return;
    updateUnitMenuAlignment();
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (unitMenuRef.current && !unitMenuRef.current.contains(e.target as Node)) {
        setUnitMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUnitMenuOpen(false);
    };
    const handleResize = () => {
      updateUnitMenuAlignment();
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, [unitMenuOpen]);

  // Reset attempted stock symbols when user switches free stock data source
  useEffect(() => {
    attemptedStockKeysRef.current.clear();
  }, [stockDataSource]);

  const watchedSet = useMemo(() => new Set(watchedAssetIds), [watchedAssetIds]);

  // Combine built-in catalog + any custom user stocks (deduped by id)
  const allCatalogAssets = useMemo(() => {
    const map = new Map<string, CatalogAsset>();
    for (const item of ASSET_CATALOG) {
      map.set(item.id, item);
    }
    for (const custom of customWatchedStocks) {
      if (!map.has(custom.id)) {
        map.set(custom.id, custom);
      }
    }
    return Array.from(map.values());
  }, [customWatchedStocks]);

  // Count watched items per horizontal tab
  const watchedCounts = useMemo(() => {
    const counts: Record<AssetCategory, number> = { metal: 0, currency: 0, stock: 0 };
    for (const item of allCatalogAssets) {
      if (watchedSet.has(item.id)) {
        counts[item.category] += 1;
      }
    }
    return counts;
  }, [allCatalogAssets, watchedSet]);

  // Items displayed in current mode & tab:
  // - Markets: Döviz & Hisse & ETF sorted A -> Z
  // - Watchlist: ordered strictly by user's custom watchedAssetIds order (drag-and-drop reorderable)
  const visibleItems = useMemo(() => {
    const q = normalizeTurkishSearch(searchQuery.trim());
    const filtered = allCatalogAssets.filter((item) => {
      if (item.category !== activeTab) return false;
      if (mode === 'watchlist' && !watchedSet.has(item.id)) return false;
      if (
        mode === 'markets' &&
        activeTab === 'stock' &&
        stockRegion !== 'all' &&
        getStockRegion(item) !== stockRegion
      ) {
        return false;
      }
      if (!q) return true;
      return (
        normalizeTurkishSearch(item.name).includes(q) ||
        normalizeTurkishSearch(item.symbol).includes(q) ||
        (item.exchange && normalizeTurkishSearch(item.exchange).includes(q))
      );
    });

    if (mode === 'watchlist') {
      if (watchlistSortMode !== 'custom') {
        return [...filtered].sort((a, b) => {
          const va = watchRangeReturns[a.id]?.[watchlistSortMode];
          const vb = watchRangeReturns[b.id]?.[watchlistSortMode];
          const na = typeof va === 'number' && Number.isFinite(va) ? va : -Infinity;
          const nb = typeof vb === 'number' && Number.isFinite(vb) ? vb : -Infinity;
          if (nb !== na) return nb - na;
          return a.name.localeCompare(b.name, 'tr-TR', { sensitivity: 'base' });
        });
      }
      const orderIndex = new Map<string, number>();
      watchedAssetIds.forEach((id, idx) => orderIndex.set(id, idx));
      return [...filtered].sort(
        (a, b) => (orderIndex.get(a.id) ?? 9999) - (orderIndex.get(b.id) ?? 9999)
      );
    }

    return [...filtered].sort((a, b) =>
      a.name.localeCompare(b.name, 'tr-TR', { sensitivity: 'base' })
    );
  }, [
    allCatalogAssets,
    activeTab,
    mode,
    watchedSet,
    watchedAssetIds,
    searchQuery,
    stockRegion,
    watchlistSortMode,
    watchRangeReturns,
  ]);

  const watchTabItemsSignature = useMemo(
    () =>
      allCatalogAssets
        .filter((item) => item.category === activeTab && watchedSet.has(item.id))
        .map((i) => i.id)
        .sort()
        .join('|'),
    [allCatalogAssets, activeTab, watchedSet]
  );

  useEffect(() => {
    if (mode !== 'watchlist' || watchlistSortMode === 'custom') return;
    const targets = allCatalogAssets.filter(
      (item) => item.category === activeTab && watchedSet.has(item.id)
    );
    if (targets.length === 0) return;

    let cancelled = false;
    setLoadingWatchReturns(true);

    Promise.all(
      targets.map(async (item) => {
        try {
          const ret = await fetchAssetRangeReturns(item, quoteUnit, market);
          return [item.id, ret] as const;
        } catch {
          return [item.id, { '6m': null, '1y': null, '3y': null, '5y': null }] as const;
        }
      })
    )
      .then((entries) => {
        if (cancelled) return;
        setWatchRangeReturns((prev) => {
          const next = { ...prev };
          for (const [id, ret] of entries) {
            next[id] = ret;
          }
          return next;
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingWatchReturns(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, watchlistSortMode, watchTabItemsSignature, quoteUnit, market.fetchedAt]);

  const canReorderWatchlist =
    mode === 'watchlist' &&
    watchlistSortMode === 'custom' &&
    Boolean(onReorderWatched) &&
    searchQuery.trim().length === 0 &&
    visibleItems.length > 1;

  const visibleItemIds = useMemo(() => visibleItems.map((i) => i.id), [visibleItems]);

  const {
    orderedIds: reorderedWatchIds,
    draggingId: draggingWatchId,
    wasRecentlyDragged,
    registerItemRef: registerWatchRowRef,
    getHandleProps: getWatchHandleProps,
  } = usePointerReorder({
    itemIds: visibleItemIds,
    onReorder: (nextIds) => {
      onReorderWatched?.(nextIds);
    },
    disabled: !canReorderWatchlist,
  });

  const renderedItems = useMemo(() => {
    if (!canReorderWatchlist) return visibleItems;
    const byId = new Map(visibleItems.map((item) => [item.id, item]));
    return reorderedWatchIds
      .map((id) => byId.get(id))
      .filter((item): item is CatalogAsset => Boolean(item));
  }, [canReorderWatchlist, visibleItems, reorderedWatchIds]);

  // Auto-fetch missing stock quotes whenever the Hisse & ETF tab is visible
  useEffect(() => {
    if (activeTab !== 'stock') return;
    const missingSymbols = visibleItems
      .map((item) => (item.yahooSymbol || item.symbol).toUpperCase())
      .filter((sym) => {
        if (market.stockQuotes[sym]) return false;
        const attemptKey = `${stockDataSource}:${sym}`;
        return !attemptedStockKeysRef.current.has(attemptKey);
      });
    if (missingSymbols.length > 0) {
      missingSymbols.forEach((sym) =>
        attemptedStockKeysRef.current.add(`${stockDataSource}:${sym}`)
      );
      onRequestStockQuotes(missingSymbols);
    }
  }, [activeTab, visibleItems, market.stockQuotes, stockDataSource, onRequestStockQuotes]);

  const safeRates = useMemo(
    () => sanitizeRates(market.rates, FALLBACK_RATES_USD),
    [market.rates]
  );

  const activeUnitOption = useMemo(
    () =>
      MARKET_QUOTE_UNIT_OPTIONS.find((o) => o.id === quoteUnit) || MARKET_QUOTE_UNIT_OPTIONS[0],
    [quoteUnit]
  );

  const primaryUnitOptions = useMemo(
    () => MARKET_QUOTE_UNIT_OPTIONS.filter((o) => o.group === 'primary'),
    []
  );
  const otherUnitOptions = useMemo(
    () => MARKET_QUOTE_UNIT_OPTIONS.filter((o) => o.group === 'other'),
    []
  );

  const computeLivePrice = (
    item: CatalogAsset
  ): {
    priceText: string;
    secondaryText?: string;
    changePct?: number;
    isPending?: boolean;
  } => {
    if (item.category === 'metal') {
      const metalKey = item.metalType || 'XAU';
      const directQuote = market.metalQuotes?.[item.symbol.toUpperCase()];
      const tryPerUsd = getSafeRatePerUsd('TRY', safeRates);
      let unitUsd: number;

      if (directQuote?.priceUsd && directQuote.priceUsd > 0) {
        unitUsd = directQuote.priceUsd;
      } else if (directQuote?.priceTry && directQuote.priceTry > 0 && tryPerUsd > 0) {
        unitUsd = directQuote.priceTry / tryPerUsd;
      } else {
        const perUsd = getSafeRatePerUsd(metalKey, safeRates);
        const ozPriceUsd = perUsd > 0 ? 1 / perUsd : 0;
        const pureGrams = item.pureGramsPerUnit ?? 1;
        unitUsd = (ozPriceUsd / TROY_OZ_TO_GRAM) * pureGrams;
      }

      const displayUnit: MarketQuoteUnit =
        item.symbol.toUpperCase() === quoteUnit ? 'USD' : quoteUnit;
      const fx = getMarketUnitRatePerUsd(displayUnit, safeRates);
      const priceInDisplay =
        displayUnit === 'TRY' && directQuote?.priceTry && directQuote.priceTry > 0
          ? directQuote.priceTry
          : displayUnit === 'USD' && directQuote?.priceUsd && directQuote.priceUsd > 0
          ? directQuote.priceUsd
          : unitUsd * fx;

      const change =
        typeof directQuote?.changePct24h === 'number' && Number.isFinite(directQuote.changePct24h)
          ? directQuote.changePct24h
          : market.changes24h[metalKey];

      let secondaryText: string | undefined;
      if (displayUnit === 'TRY' && directQuote?.buyTry && directQuote.buyTry > 0) {
        secondaryText = `Alış: ${formatCurrencyAmount(directQuote.buyTry, 'TRY')}`;
      } else if (displayUnit !== 'USD' && (item.symbol === 'XAU' || item.symbol === 'XAG')) {
        secondaryText = formatCurrencyAmount(unitUsd, 'USD');
      } else if (displayUnit === 'USD' && quoteUnit !== 'USD') {
        const altFx = getMarketUnitRatePerUsd(quoteUnit, safeRates);
        secondaryText = formatMarketUnitPrice(unitUsd * altFx, quoteUnit);
      }

      return {
        priceText: formatMarketUnitPrice(priceInDisplay, displayUnit),
        secondaryText,
        changePct: typeof change === 'number' && Number.isFinite(change) ? change : undefined,
      };
    }

    if (item.category === 'currency') {
      const targetUnit: MarketQuoteUnit =
        item.symbol.toUpperCase() === quoteUnit
          ? quoteUnit === 'TRY'
            ? 'USD'
            : 'TRY'
          : quoteUnit;

      const assetPerUsd = getSafeRatePerUsd(item.symbol, safeRates);
      const targetPerUsd = getMarketUnitRatePerUsd(targetUnit, safeRates);
      const rate = assetPerUsd > 0 ? targetPerUsd / assetPerUsd : 0;
      const change = market.changes24h[item.symbol];

      return {
        priceText: formatMarketUnitPrice(rate, targetUnit, true),
        secondaryText: `1 ${item.symbol} karşılığı`,
        changePct: typeof change === 'number' && Number.isFinite(change) ? change : undefined,
      };
    }

    // Stock / ETF
    const sym = (item.yahooSymbol || item.symbol).toUpperCase();
    const quote = market.stockQuotes[sym];
    if (quote && Number.isFinite(quote.price) && quote.price > 0) {
      const nativeCur = (quote.currency || item.nativeCurrency || 'USD').toUpperCase();
      let secondaryText: string | undefined;
      if (nativeCur !== quoteUnit) {
        const nativePerUsd = getSafeRatePerUsd(nativeCur, safeRates);
        const targetPerUsd = getMarketUnitRatePerUsd(quoteUnit, safeRates);
        if (nativePerUsd > 0) {
          const converted = (quote.price / nativePerUsd) * targetPerUsd;
          secondaryText = formatMarketUnitPrice(converted, quoteUnit);
        }
      }
      return {
        priceText: formatCurrencyAmount(quote.price, nativeCur),
        secondaryText,
        changePct: Number.isFinite(quote.changePct24h) ? quote.changePct24h : undefined,
      };
    }

    return {
      priceText: loadingStocks ? 'Yükleniyor…' : 'Veri alınamadı',
      isPending: true,
    };
  };

  const canAddCustomSymbol =
    mode === 'markets' &&
    activeTab === 'stock' &&
    searchQuery.trim().length >= 1 &&
    !visibleItems.some(
      (i) =>
        normalizeTurkishSearch(i.symbol) === normalizeTurkishSearch(searchQuery.trim())
    );

  const normalizedCustomSymbol = searchQuery
    .trim()
    .replace(/ı/g, 'I')
    .replace(/İ/g, 'I')
    .replace(/i/g, 'I')
    .toUpperCase();

  return (
    <section
      id={mode === 'markets' ? 'view-markets' : 'view-watchlist'}
      className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden"
    >
      {/* Fixed Header & Horizontal Tabs Card */}
      <div className="relative z-20 shrink-0 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-[#1F293B] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-[#F1F5F9]">
              {mode === 'markets' ? 'Piyasalar' : 'Takip Listem'}
            </h2>
            <p className="text-[11px] font-num text-slate-500 dark:text-[#8494AB] mt-0.5 leading-snug">
              {mode === 'markets'
                ? `Güncel piyasa fiyatları · ${formatDateTimeTR(market.fetchedAt)}`
                : `${watchedAssetIds.length} takip edilen varlık · ${formatDateTimeTR(
                    market.fetchedAt
                  )}`}
            </p>
          </div>

          {/* Valuation Unit Dropdown (USD · EUR · TRY + Other Valuation Assets) */}
          <div ref={unitMenuRef} className="relative shrink-0">
            <button
              id={`btn-market-quote-unit-${mode}`}
              type="button"
              onClick={() => {
                if (!unitMenuOpen) {
                  updateUnitMenuAlignment();
                }
                setUnitMenuOpen((prev) => !prev);
              }}
              aria-haspopup="listbox"
              aria-expanded={unitMenuOpen}
              aria-label="Fiyat gösterim birimi seç"
              className="min-h-[38px] inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-[#192132] dark:hover:bg-[#222D42] border border-slate-200/80 dark:border-[#243046] text-xs sm:text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] transition-colors whitespace-nowrap cursor-pointer"
            >
              <span className="font-num text-[#9E741D] dark:text-[#D4A853]">
                {activeUnitOption.code}
              </span>
              <span className="hidden sm:inline text-xs font-medium text-slate-600 dark:text-[#CBD5E1]">
                {activeUnitOption.label}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 dark:text-[#8494AB] transition-transform duration-150 ${
                  unitMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {unitMenuOpen && (
              <div
                id={`listbox-market-quote-unit-${mode}`}
                role="listbox"
                aria-label="Gösterim para birimi ve değer araçları"
                className={`absolute ${
                  unitMenuAlignLeft ? 'left-0' : 'right-0'
                } top-full mt-2 z-50 w-60 max-w-[calc(100vw-2rem)] max-h-[min(18rem,calc(100dvh-14rem))] overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-[#141B29] border border-slate-200 dark:border-[#263248] shadow-xl shadow-black/15 dark:shadow-black/50 p-1.5`}
              >
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-[#64748B]">
                  Ana Para Birimleri
                </div>
                {primaryUnitOptions.map((opt) => {
                  const selected = quoteUnit === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setQuoteUnit(opt.id);
                        setUnitMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#B88926]/12 dark:bg-[#D4A853]/15'
                          : 'hover:bg-slate-100 dark:hover:bg-[#1C2538]'
                      }`}
                    >
                      <span
                        className={`font-num text-xs font-bold w-14 shrink-0 ${
                          selected
                            ? 'text-[#9E741D] dark:text-[#D4A853]'
                            : 'text-slate-700 dark:text-[#CBD5E1]'
                        }`}
                      >
                        {opt.code}
                      </span>
                      <span className="text-xs sm:text-sm text-slate-800 dark:text-[#F1F5F9] truncate flex-1">
                        {opt.label}
                      </span>
                      {selected && (
                        <Check className="w-3.5 h-3.5 text-[#9E741D] dark:text-[#D4A853] shrink-0" />
                      )}
                    </button>
                  );
                })}

                <div className="my-1.5 border-t border-slate-100 dark:border-[#1E293D]" />
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-[#64748B]">
                  Diğer Değer Araçları
                </div>
                {otherUnitOptions.map((opt) => {
                  const selected = quoteUnit === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setQuoteUnit(opt.id);
                        setUnitMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#B88926]/12 dark:bg-[#D4A853]/15'
                          : 'hover:bg-slate-100 dark:hover:bg-[#1C2538]'
                      }`}
                    >
                      <span
                        className={`font-num text-xs font-bold w-14 shrink-0 ${
                          selected
                            ? 'text-[#9E741D] dark:text-[#D4A853]'
                            : 'text-slate-700 dark:text-[#CBD5E1]'
                        }`}
                      >
                        {opt.code}
                      </span>
                      <span className="text-xs sm:text-sm text-slate-800 dark:text-[#F1F5F9] truncate flex-1">
                        {opt.label}
                      </span>
                      {selected && (
                        <Check className="w-3.5 h-3.5 text-[#9E741D] dark:text-[#D4A853] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 3 Horizontal Category Tabs: Altın | Döviz | Hisse & ETF */}
        <div
          role="tablist"
          aria-label="Piyasa kategorileri"
          className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0E141F] border border-slate-200/70 dark:border-[#1E293D]"
        >
          {HORIZONTAL_TABS.map((tab) => {
            const active = activeTab === tab.id;
            const count = watchedCounts[tab.id];
            return (
              <button
                key={tab.id}
                id={`market-tab-${mode}-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onChangeTab(tab.id);
                  setSearchQuery('');
                }}
                className={`min-h-[42px] px-2.5 py-2 rounded-lg text-[13.5px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#1E293D] text-[#9E741D] dark:text-[#D4A853] shadow-xs'
                    : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                {mode === 'watchlist' && (
                  <span
                    className={`font-num text-xs font-semibold px-1.5 py-0.5 rounded-md border leading-none ${
                      count > 0
                        ? 'border-emerald-500/80 dark:border-emerald-400/80 bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-emerald-500/40 dark:border-emerald-400/40 bg-emerald-500/[0.05] dark:bg-emerald-500/[0.06] text-emerald-600/80 dark:text-emerald-400/75'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search bar (in Markets mode, or Watchlist when >= 4 items) */}
        {(mode === 'markets' || watchedCounts[activeTab] >= 4) && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'metal'
                  ? 'Altın veya gümüş ara (Gram, Ata, Çeyrek, Ons)…'
                  : activeTab === 'currency'
                  ? 'Döviz ara (USD, EUR, TRY, CNY, RUB)…'
                  : 'Hisse veya ETF ara (AAPL, NVDA, VWCE.DE, ASML.AS, THYAO.IS)…'
              }
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-[#0E141F] border border-slate-200/80 dark:border-[#243046] text-[14px] sm:text-[15px] text-slate-900 dark:text-[#F1F5F9] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#B88926] dark:focus:border-[#D4A853]"
            />
          </div>
        )}

        {/* Region Filter Bar for Stocks & ETFs (Tümü / ABD / Avrupa / BIST) */}
        {mode === 'markets' && activeTab === 'stock' && (
          <div
            role="tablist"
            aria-label="Borsa bölgesi filtresi"
            className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-[#0E141F] border border-slate-200/70 dark:border-[#1E293D]"
          >
            {(
              [
                { id: 'all', label: 'Tümü' },
                { id: 'us', label: 'ABD' },
                { id: 'eu', label: 'Avrupa' },
                { id: 'tr', label: 'BIST' },
              ] as const
            ).map((reg) => {
              const active = stockRegion === reg.id;
              return (
                <button
                  key={reg.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStockRegion(reg.id)}
                  className={`min-h-[36px] px-2 py-1.5 rounded-lg text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#1E293D] text-[#9E741D] dark:text-[#D4A853] shadow-xs'
                      : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {reg.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Compact Profitability Ranking Selector for Watchlist (5Y / 3Y / 1Y / 6M) */}
        {mode === 'watchlist' && watchedCounts[activeTab] > 1 && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[12.5px] font-medium text-slate-500 dark:text-[#94A3B8]">
              Kârlılık Sıralaması
            </span>
            <div className="inline-flex items-center gap-1.5">
              {loadingWatchReturns && watchlistSortMode !== 'custom' && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B88926] dark:text-[#D4A853] shrink-0" />
              )}
              <AppSelect
                id="select-watchlist-profit-sort"
                ariaLabel="Takip listesi kârlılık sıralaması"
                value={watchlistSortMode}
                onChange={(val) => setWatchlistSortMode(val as 'custom' | HistoryRangeId)}
                options={[
                  { value: 'custom', label: 'Özel Sıra', sublabel: 'Sürükle-bırak dizilimi' },
                  { value: '5y', label: 'En Kârlı · 5 Yıl', sublabel: 'Son 5 yıllık getiri' },
                  { value: '3y', label: 'En Kârlı · 3 Yıl', sublabel: 'Son 3 yıllık getiri' },
                  { value: '1y', label: 'En Kârlı · 1 Yıl', sublabel: 'Son 1 yıllık getiri' },
                  { value: '6m', label: 'En Kârlı · 6 Ay', sublabel: 'Son 6 aylık getiri' },
                ]}
                buttonClassName="min-h-[34px] px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-[#0E141F] border border-slate-200/80 dark:border-[#243046] text-[12.5px] font-semibold text-slate-700 dark:text-[#E2E8F0] hover:border-[#B88926]/60 dark:hover:border-[#D4A853]/60"
              />
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Price List */}
      <div
        id={mode === 'markets' ? 'markets-scroll-list' : 'watchlist-scroll-list'}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-2 pb-4 pr-0.5"
      >
        {renderedItems.length > 0 ? (
          renderedItems.map((item) => {
            const isWatched = watchedSet.has(item.id);
            const live = computeLivePrice(item);
            const hasChange = typeof live.changePct === 'number' && Math.abs(live.changePct) >= 0.005;
            const isUp = (live.changePct ?? 0) >= 0;
            const isWatchlistRow = mode === 'watchlist';
            const isRowDragging = draggingWatchId === item.id;

            const cardTint = getPerformanceCardTint(live.changePct);

            return (
              <div
                key={item.id}
                ref={canReorderWatchlist ? registerWatchRowRef(item.id) : undefined}
                id={`market-row-${mode}-${item.id}`}
                role={isWatchlistRow ? 'button' : undefined}
                tabIndex={isWatchlistRow ? 0 : undefined}
                onClick={
                  isWatchlistRow
                    ? () => {
                        if (wasRecentlyDragged()) return;
                        setHistoryAsset(item);
                      }
                    : undefined
                }
                onKeyDown={
                  isWatchlistRow
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setHistoryAsset(item);
                        }
                      }
                    : undefined
                }
                title={isWatchlistRow ? '5 yıllık, 3 yıllık, 1 yıllık ve 6 aylık grafiği aç' : undefined}
                className={`rounded-2xl bg-white dark:bg-[#121824] border px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2.5 sm:gap-3 transition-colors ${cardTint} ${
                  isWatchlistRow
                    ? 'cursor-pointer hover:border-[#B88926]/65 dark:hover:border-[#D4A853]/65 focus:outline-none focus:ring-2 focus:ring-[#B88926]/50 dark:focus:ring-[#D4A853]/50'
                    : ''
                } ${
                  isRowDragging
                    ? 'relative z-30 ring-2 ring-[#B88926] dark:ring-[#D4A853] shadow-2xl shadow-black/25 select-none'
                    : ''
                }`}
              >
                {/* Drag Handle (Watchlist reorder) */}
                {canReorderWatchlist && (
                  <button
                    type="button"
                    aria-label={`${item.name} sırasını sürükleyerek değiştir`}
                    title="Sıralamak için basılı tutup sürükleyin"
                    {...getWatchHandleProps(item.id)}
                    className="min-w-[30px] min-h-[40px] -ml-1.5 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#9E741D] dark:text-[#64748B] dark:hover:text-[#D4A853] touch-none select-none cursor-grab active:cursor-grabbing shrink-0"
                  >
                    <GripVertical className="w-4 h-4" />
                  </button>
                )}

                {/* Left: Name & Symbol */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[15.5px] sm:text-base font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                      {item.name}
                    </span>
                    {isWatchlistRow && (
                      <TrendingUp
                        aria-hidden="true"
                        className="w-4 h-4 text-[#B88926] dark:text-[#D4A853] shrink-0 opacity-85"
                      />
                    )}
                  </div>
                  <div className="text-[13px] font-num text-slate-600 dark:text-[#94A3B8] flex flex-wrap items-center gap-x-1.5 mt-0.5">
                    <span>{item.symbol}</span>
                    {item.exchange && <span>· {item.exchange}</span>}
                    {item.category === 'metal' && item.pureGramsPerUnit && (
                      <span>· {item.pureGramsPerUnit.toFixed(2)} gr saf</span>
                    )}
                    {isWatchlistRow && watchlistSortMode !== 'custom' ? (
                      (() => {
                        const pct = watchRangeReturns[item.id]?.[watchlistSortMode] ?? null;
                        const label =
                          watchlistSortMode === '5y'
                            ? '5Y'
                            : watchlistSortMode === '3y'
                            ? '3Y'
                            : watchlistSortMode === '1y'
                            ? '1Y'
                            : '6A';
                        return (
                          <span
                            className={`text-[12.5px] font-num font-bold whitespace-nowrap ${
                              pct === null
                                ? 'text-slate-400 dark:text-[#64748B]'
                                : pct >= 0
                                ? 'text-[#0D9466] dark:text-[#10B981]'
                                : 'text-[#DC2626] dark:text-[#EF4444]'
                            }`}
                          >
                            · {label}:{' '}
                            {loadingWatchReturns && pct === null
                              ? '…'
                              : pct === null
                              ? '—'
                              : formatSignedPercent(pct)}
                          </span>
                        );
                      })()
                    ) : isWatchlistRow ? (
                      <span className="text-[12.5px] text-[#9E741D] dark:text-[#D4A853] font-sans font-medium">
                        · Grafik için dokun
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Right: Live Price + Follow/Unfollow Action */}
                <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                  <div className="text-right">
                    <div
                      className={`font-num text-[15.5px] sm:text-base font-bold whitespace-nowrap ${
                        live.isPending
                          ? 'text-slate-500 dark:text-[#8494AB] text-[13px] font-medium inline-flex items-center gap-1'
                          : 'text-slate-900 dark:text-[#F8FAFC]'
                      }`}
                    >
                      {live.isPending && loadingStocks && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>{live.priceText}</span>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 mt-0.5">
                      {live.secondaryText && (
                        <span className="text-[12.5px] font-num text-slate-500 dark:text-[#94A3B8] whitespace-nowrap">
                          {live.secondaryText}
                        </span>
                      )}
                      {hasChange && (
                        <span
                          className={`text-[12.5px] font-num font-bold whitespace-nowrap ${
                            isUp
                              ? 'text-[#0D9466] dark:text-[#10B981]'
                              : 'text-[#DC2626] dark:text-[#EF4444]'
                          }`}
                        >
                          {formatSignedPercent(live.changePct ?? 0)}
                        </span>
                      )}
                    </div>
                  </div>

                  {mode === 'markets' ? (
                    <button
                      id={`btn-watch-${item.id}`}
                      type="button"
                      onClick={() => onToggleWatch(item)}
                      aria-pressed={isWatched}
                      title={isWatched ? 'Takipten çıkar' : 'Takip listesine ekle'}
                      className={`min-h-[36px] min-w-[36px] sm:px-2.5 inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        isWatched
                          ? 'border-emerald-500/50 dark:border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-[#263248] bg-slate-50 dark:bg-[#192132] text-slate-600 dark:text-[#CBD5E1] hover:border-[#B88926] dark:hover:border-[#D4A853] hover:text-[#9E741D] dark:hover:text-[#D4A853]'
                      }`}
                    >
                      {isWatched ? (
                        <>
                          <Check className="w-4 h-4 stroke-[2.5] shrink-0" />
                          <span className="hidden sm:inline">Takipte</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4 shrink-0" />
                          <span className="hidden sm:inline">Takip Et</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      id={`btn-unwatch-${item.id}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUnwatch(item.id);
                      }}
                      aria-label={`${item.name} takipten çık`}
                      title="Takipten çık"
                      className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl border border-red-200/80 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/25 text-[#DC2626] dark:text-[#EF4444] hover:bg-red-100/80 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="rounded-2xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-[#243046] p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-[#CBD5E1]">
              {mode === 'watchlist'
                ? 'Bu kategoride takip ettiğiniz bir varlık henüz yok.'
                : 'Aramanızla eşleşen bir sonuç bulunamadı.'}
            </p>
            {mode === 'watchlist' && onGoToMarkets && (
              <button
                type="button"
                onClick={() => onGoToMarkets(activeTab)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B88926] dark:bg-[#D4A853] text-white dark:text-[#0B0F17] text-xs sm:text-sm font-semibold hover:opacity-95 transition-opacity cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Piyasalardan Takip Et</span>
              </button>
            )}
          </div>
        )}

        {/* Allow adding & following any custom stock/ETF ticker directly from Markets */}
        {canAddCustomSymbol && (
          <button
            type="button"
            onClick={() => {
              onAddCustomStockAndWatch(normalizedCustomSymbol);
              setSearchQuery('');
            }}
            className="w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-dashed border-[#B88926]/60 dark:border-[#D4A853]/60 bg-[#B88926]/5 dark:bg-[#D4A853]/10 text-left hover:bg-[#B88926]/10 dark:hover:bg-[#D4A853]/15 transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#9E741D] dark:text-[#D4A853] truncate">
                Özel Sembol Ekle ve Takip Et: {normalizedCustomSymbol}
              </div>
              <div className="text-xs text-slate-500 dark:text-[#8494AB]">
                BIST (.IS), XETRA (.DE) veya ABD hisse/ETF sembolü
              </div>
            </div>
            <Plus className="w-4 h-4 text-[#B88926] dark:text-[#D4A853] shrink-0" />
          </button>
        )}

        {onOpenSources && (
          <div className="pt-1">
            <ActiveSourcesFooterCard
              fxDataSource={fxDataSource}
              metalDataSource={metalDataSource}
              stockDataSource={stockDataSource}
              liveSourceSummary={market.source}
              onOpenSources={onOpenSources}
            />
          </div>
        )}

        <VersionFooterButton />
      </div>

      {/* Interactive 6M / 1Y / 3Y / 5Y Historical Change Chart Modal */}
      <AssetHistoryChartModal
        asset={historyAsset}
        quoteCurrency={quoteUnit}
        market={market}
        onClose={() => setHistoryAsset(null)}
      />
    </section>
  );
};
