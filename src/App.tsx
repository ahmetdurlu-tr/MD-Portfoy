import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ActiveSourcesFooterCard } from './components/ActiveSourcesFooterCard';
import { AddInvestmentModal } from './components/AddInvestmentModal';
import { AppSelect } from './components/AppSelect';
import { AssetListRow } from './components/AssetListRow';
import { BaseUnitSelector } from './components/BaseUnitSelector';
import { HalfDonutChart } from './components/HalfDonutChart';
import { LotDetailModal } from './components/LotDetailModal';
import { MarketPricesView } from './components/MarketPricesView';
import { Mini2048Card, load2048BestScore } from './components/Mini2048Card';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ALL_PEOPLE_ID, PersonSwitcherBar } from './components/PersonSwitcherBar';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsModal, SettingsTabId } from './components/SettingsModal';
import { VersionFooterButton } from './components/VersionFooterButton';
import {
  ASSET_CATALOG,
  BASE_UNITS,
  BENCHMARK_OPTIONS,
  DEFAULT_PERSON_ID,
  DEFAULT_PORTFOLIO_PERSON,
  DEFAULT_SETTINGS,
  SLICE_PALETTE,
  TROY_OZ_TO_GRAM,
  findCatalogAsset,
  getBenchmarkDiffLabel,
  getBenchmarkShortName,
} from './data/assetCatalog';
import {
  clearAllPortfolioData,
  deleteAssetWithLots,
  deleteLot,
  deleteMultipleAssetsWithLots,
  exportPortfolioBackup,
  getAllAssets,
  getAllLots,
  getAppSettings,
  getStorageDiagnostics,
  hydrateAndMigratePortfolioStorage,
  importPortfolioBackup,
  putAsset,
  putLot,
  saveAppSettings,
} from './db/indexedDb';
import {
  StorageDiagnosticsReport,
  detectLegacyPrivacyFromLocalStorage,
} from './db/legacyMigration';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePointerReorder } from './hooks/usePointerReorder';
import {
  AssetRangeReturns,
  FALLBACK_ANNUAL_CPI,
  FALLBACK_RATES_USD,
  HistoryRangeId,
  fetchAssetRangeReturns,
  fetchStockLiveQuotesBatch,
  getHistoricalMetalReferenceUsd,
  getTodayISO,
  isPollutedHistoricalMetalRate,
  isPollutedMetalLotPurchasePrice,
  loadCachedMarketSnapshot,
  refreshLiveMarketData,
  syncBenchmarkStockHistory,
  syncHistoricalMetalBenchmarks,
} from './services/marketData';
import {
  BackupSaveResult,
  downloadBackupFile,
  saveBackupFileAs,
} from './services/backupFile';
import { calculatePortfolioMetrics, isMetalBaseUnit } from './services/valuation';
import {
  AppSettings,
  AssetCategory,
  BaseUnitId,
  BenchmarkType,
  CatalogAsset,
  LotRecord,
  MarketRatesSnapshot,
  PersonIconId,
  PortfolioAssetRecord,
  PortfolioPerson,
  PortfolioPrivacyMode,
} from './types/portfolio';
import {
  formatBaseAmount,
  formatCurrencyAmount,
  formatDateTR,
  formatDateTimeTR,
  formatSignedBaseAmount,
  formatSignedCurrencyAmount,
  formatSignedPercent,
  getPerformanceCardTint,
} from './utils/formatters';

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

const INITIAL_MARKET: MarketRatesSnapshot = {
  rates: { ...FALLBACK_RATES_USD },
  changes24h: {},
  stockQuotes: {},
  benchmarkHistory: {},
  inflationRates: FALLBACK_ANNUAL_CPI,
  inflationSource: 'Dünya Bankası TÜFE',
  effectiveDate: getTodayISO(),
  source: 'Yükleniyor…',
  fetchedAt: new Date().toISOString(),
  isCachedFallback: true,
};

export default function App() {
  const [assets, setAssets] = useState<PortfolioAssetRecord[]>([]);
  const [lots, setLots] = useState<LotRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const savedMode = window.localStorage.getItem('md_portfoy_privacy_mode');
      const savedPin = window.localStorage.getItem('md_portfoy_privacy_pin') || undefined;
      if (savedMode === 'pin' && savedPin && savedPin.length === 6) {
        return {
          ...DEFAULT_SETTINGS,
          portfolioPrivacyMode: 'pin',
          portfolioPrivacyPin: savedPin,
        };
      }
      if (savedMode === 'none') {
        return {
          ...DEFAULT_SETTINGS,
          portfolioPrivacyMode: 'none',
          portfolioPrivacyPin: undefined,
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SETTINGS;
  });
  const [market, setMarket] = useState<MarketRatesSnapshot>(INITIAL_MARKET);

  const [dbReady, setDbReady] = useState(false);
  const [refreshingMarket, setRefreshingMarket] = useState(false);
  const [refreshLedCount, setRefreshLedCount] = useState(0);
  const [statusFeedback, setStatusFeedback] = useState<'success' | 'error' | null>(null);
  const [statusBlinking, setStatusBlinking] = useState(false);
  const [statusBlinkKey, setStatusBlinkKey] = useState(0);
  const [showSourceSwitchPrompt, setShowSourceSwitchPrompt] = useState(false);
  const blinkTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const [hoveredAssetId, setHoveredAssetId] = useState<string | null>(null);
  const [summaryDetailsOpen, setSummaryDetailsOpen] = useState(false);
  const [activeView, setActiveView] = useState<'markets' | 'watchlist' | 'portfolio'>(() => {
    try {
      const saved = window.localStorage.getItem('md_portfoy_active_view');
      if (saved === 'markets' || saved === 'watchlist' || saved === 'portfolio') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'markets';
  });
  const [marketCategoryTab, setMarketCategoryTab] = useState<AssetCategory>(() => {
    try {
      const saved = window.localStorage.getItem('md_portfoy_market_tab');
      if (saved === 'metal' || saved === 'currency' || saved === 'stock') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'metal';
  });
  const [watchlistCategoryTab, setWatchlistCategoryTab] = useState<AssetCategory>(() => {
    try {
      const saved = window.localStorage.getItem('md_portfoy_watchlist_tab');
      if (saved === 'metal' || saved === 'currency' || saved === 'stock') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'metal';
  });
  const [selectedPersonId, setSelectedPersonId] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('md_portfoy_active_person_id');
      if (saved && saved.trim()) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PERSON_ID;
  });
  const [isPortfolioHidden, setIsPortfolioHidden] = useState<boolean>(true);
  const [best2048Score, setBest2048Score] = useState<number>(() => load2048BestScore());
  const [loadingMarketStocks, setLoadingMarketStocks] = useState(false);
  const inFlightStockSymbolsRef = useRef<Set<string>>(new Set());
  const isBrowserOnline = useOnlineStatus();

  useEffect(() => {
    try {
      window.localStorage.setItem('md_portfoy_active_view', activeView);
    } catch {
      // ignore storage errors
    }
  }, [activeView]);

  useEffect(() => {
    try {
      window.localStorage.setItem('md_portfoy_market_tab', marketCategoryTab);
    } catch {
      // ignore storage errors
    }
  }, [marketCategoryTab]);

  useEffect(() => {
    try {
      window.localStorage.setItem('md_portfoy_watchlist_tab', watchlistCategoryTab);
    } catch {
      // ignore storage errors
    }
  }, [watchlistCategoryTab]);

  useEffect(() => {
    try {
      window.localStorage.setItem('md_portfoy_active_person_id', selectedPersonId);
    } catch {
      // ignore storage errors
    }
  }, [selectedPersonId]);

  useEffect(() => {
    return () => {
      if (blinkTimerRef.current !== null) {
        window.clearTimeout(blinkTimerRef.current);
      }
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Modal states
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [preselectedAsset, setPreselectedAsset] = useState<PortfolioAssetRecord | null>(null);
  const [editingLotTarget, setEditingLotTarget] = useState<{
    asset: PortfolioAssetRecord;
    lot: LotRecord;
  } | null>(null);
  const [selectedDetailAssetId, setSelectedDetailAssetId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId | null>(null);

  const openSettingsModal = useCallback((tab: SettingsTabId | null = null) => {
    setSettingsInitialTab(tab);
    setSettingsOpen(true);
  }, []);

  // Subtle toast notification
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Sync dark/light class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', '#0B0F17');
    } else {
      root.classList.remove('dark');
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', '#F4F6FA');
    }
  }, [settings.theme]);

  // Initial local-first hydration from IndexedDB + non-destructive legacy migration
  useEffect(() => {
    let active = true;

    async function hydrate() {
      try {
        const [hydrated, cachedMarket] = await Promise.all([
          hydrateAndMigratePortfolioStorage(),
          loadCachedMarketSnapshot(),
        ]);

        if (!active) return;

        const storedAssets = hydrated.assets;
        const storedLots = hydrated.lots;
        const storedSettings = hydrated.settings;
        const lsPrivacy = detectLegacyPrivacyFromLocalStorage();

        let resolvedPrivacyMode: PortfolioPrivacyMode =
          storedSettings.portfolioPrivacyMode === 'pin' &&
          storedSettings.portfolioPrivacyPin?.length === 6
            ? 'pin'
            : storedSettings.portfolioPrivacyMode === 'none'
            ? 'none'
            : 'unset';
        let resolvedPrivacyPin =
          resolvedPrivacyMode === 'pin' ? storedSettings.portfolioPrivacyPin : undefined;

        if (resolvedPrivacyMode === 'unset') {
          if (lsPrivacy.mode === 'pin' && lsPrivacy.pin?.length === 6) {
            resolvedPrivacyMode = 'pin';
            resolvedPrivacyPin = lsPrivacy.pin;
          } else if (lsPrivacy.mode === 'none') {
            resolvedPrivacyMode = 'none';
          }
        }

        const hasExistingPortfolioRecords =
          storedAssets.length > 0 ||
          storedLots.length > 0 ||
          (storedSettings.portfolioPeople && storedSettings.portfolioPeople.length > 1);

        let upgradedPrePrivacyProfile = false;
        // Existing users upgrading from an older version (before privacy lock existed)
        // must NOT be treated as first-time 'unset' users or have their records hidden.
        if (resolvedPrivacyMode === 'unset' && hasExistingPortfolioRecords) {
          resolvedPrivacyMode = 'none';
          resolvedPrivacyPin = undefined;
          upgradedPrePrivacyProfile = true;
        }

        try {
          window.localStorage.setItem('md_portfoy_privacy_mode', resolvedPrivacyMode);
          if (resolvedPrivacyMode === 'pin' && resolvedPrivacyPin) {
            window.localStorage.setItem('md_portfoy_privacy_pin', resolvedPrivacyPin);
          } else {
            window.localStorage.removeItem('md_portfoy_privacy_pin');
          }
          if (upgradedPrePrivacyProfile) {
            window.localStorage.setItem('md_portfoy_privacy_hidden', '0');
          }
        } catch {
          // ignore storage errors
        }

        const hydratedSettings: AppSettings = {
          ...storedSettings,
          activeBaseUnit: storedSettings.defaultBaseUnit || DEFAULT_SETTINGS.defaultBaseUnit,
          portfolioPrivacyMode: resolvedPrivacyMode,
          portfolioPrivacyPin: resolvedPrivacyPin,
        };

        if (
          upgradedPrePrivacyProfile ||
          hydratedSettings.portfolioPrivacyMode !== storedSettings.portfolioPrivacyMode
        ) {
          await saveAppSettings(hydratedSettings).catch(() => {});
        }

        // Determine initial visibility without hiding upgraded/recovered user records
        const initialHidden =
          resolvedPrivacyMode === 'pin'
            ? true
            : resolvedPrivacyMode === 'unset'
            ? true
            : upgradedPrePrivacyProfile || hydrated.migratedAssetsCount > 0
            ? false
            : hasExistingPortfolioRecords && lsPrivacy.hiddenFlag !== '1'
            ? false
            : true;

        // Ensure selected person tab does not hide existing/migrated records behind an empty/stale ID
        const peopleList =
          hydratedSettings.portfolioPeople && hydratedSettings.portfolioPeople.length > 0
            ? hydratedSettings.portfolioPeople
            : [DEFAULT_PORTFOLIO_PERSON];
        if (storedAssets.length > 0) {
          const savedPid = (() => {
            try {
              return window.localStorage.getItem('md_portfoy_active_person_id') || DEFAULT_PERSON_ID;
            } catch {
              return DEFAULT_PERSON_ID;
            }
          })();
          const validIds = new Set(peopleList.map((p) => p.id));
          const hasMatchingForSaved =
            savedPid === ALL_PEOPLE_ID
              ? peopleList.length > 1
              : validIds.has(savedPid) &&
                storedAssets.some((a) => {
                  const pid = a.personId || DEFAULT_PERSON_ID;
                  if (pid === savedPid) return true;
                  const isPrimary = savedPid === (peopleList[0]?.id || DEFAULT_PERSON_ID);
                  return isPrimary && !validIds.has(pid);
                });

          if (!hasMatchingForSaved) {
            const ownerIds = Array.from(
              new Set(storedAssets.map((a) => a.personId || DEFAULT_PERSON_ID))
            );
            const firstMatchingPerson = peopleList.find((p) => ownerIds.includes(p.id));
            if (ownerIds.length > 1 && peopleList.length > 1) {
              setSelectedPersonId(ALL_PEOPLE_ID);
            } else if (firstMatchingPerson) {
              setSelectedPersonId(firstMatchingPerson.id);
            } else {
              setSelectedPersonId(peopleList[0]?.id || DEFAULT_PERSON_ID);
            }
          }
        }

        setAssets(storedAssets);
        setLots(storedLots);
        setSettings(hydratedSettings);
        setMarket(cachedMarket);
        setIsPortfolioHidden(initialHidden);
        setDbReady(true);

        if (hydrated.migratedAssetsCount > 0 || hydrated.migratedLotsCount > 0) {
          showToast(
            `Önceki sürümden ${hydrated.migratedAssetsCount} varlık ve ${hydrated.migratedLotsCount} alım kaydı güvenle aktarıldı.`
          );
        }

        // Silent background market & CPI refresh (no spinner, no toast, no page reload)
        const extraSymbols =
          hydratedSettings.benchmarkType === 'stock_etf' &&
          hydratedSettings.benchmarkStockMode === 'symbol' &&
          hydratedSettings.benchmarkStockSymbol
            ? [hydratedSettings.benchmarkStockSymbol]
            : [];

        let liveMarket = await refreshLiveMarketData(storedAssets, extraSymbols, {
          fxSource: hydratedSettings.fxDataSource,
          metalSource: hydratedSettings.metalDataSource,
          stockSource: hydratedSettings.stockDataSource,
        });
        if (
          hydratedSettings.benchmarkType === 'stock_etf' &&
          hydratedSettings.benchmarkStockMode === 'symbol' &&
          hydratedSettings.benchmarkStockSymbol &&
          storedLots.length > 0
        ) {
          liveMarket = await syncBenchmarkStockHistory(
            hydratedSettings.benchmarkStockSymbol,
            storedLots.map((l) => l.purchaseDate),
            liveMarket
          );
        }

        if (active) {
          setMarket(liveMarket);
        }
      } catch {
        if (active) {
          setDbReady(true);
        }
      }
    }

    hydrate();
    return () => {
      active = false;
    };
  }, [showToast]);

  // Silent background rate refresh every 5 minutes & when returning to tab (zero page reload / zero toast)
  useEffect(() => {
    if (!dbReady) return;
    let active = true;
    let inFlight = false;

    const silentSync = async () => {
      if (inFlight || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      inFlight = true;
      try {
        const extraSymbols =
          settings.benchmarkType === 'stock_etf' &&
          settings.benchmarkStockMode === 'symbol' &&
          settings.benchmarkStockSymbol
            ? [settings.benchmarkStockSymbol]
            : [];
        let updated = await refreshLiveMarketData(assets, extraSymbols, {
          fxSource: settings.fxDataSource,
          metalSource: settings.metalDataSource,
          stockSource: settings.stockDataSource,
        });
        if (extraSymbols.length > 0 && lots.length > 0) {
          updated = await syncBenchmarkStockHistory(
            extraSymbols[0],
            lots.map((l) => l.purchaseDate),
            updated
          );
        }
        if (active) {
          if (!updated.isCachedFallback) {
            setMarket(updated);
            setShowSourceSwitchPrompt(false);
            setStatusFeedback((prev) => (prev === 'error' ? null : prev));
          } else {
            setMarket((prev) => (prev.isCachedFallback ? prev : { ...prev, isCachedFallback: true }));
          }
        }
      } catch {
        if (active) {
          setMarket((prev) => (prev.isCachedFallback ? prev : { ...prev, isCachedFallback: true }));
        }
      } finally {
        inFlight = false;
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void silentSync();
      }
    }, 5 * 60 * 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const lastFetchedMs = Date.parse(market.fetchedAt || '');
        if (!Number.isFinite(lastFetchedMs) || Date.now() - lastFetchedMs > 2 * 60 * 1000) {
          void silentSync();
        }
      }
    };

    const handleOnline = () => {
      void silentSync();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dbReady,
    assets,
    lots.length,
    settings.benchmarkType,
    settings.benchmarkStockMode,
    settings.benchmarkStockSymbol,
    market.fetchedAt,
  ]);

  // Automatically sync benchmark stock historical prices when user switches to stock/ETF benchmark or adds lots
  useEffect(() => {
    if (
      !dbReady ||
      settings.benchmarkType !== 'stock_etf' ||
      settings.benchmarkStockMode !== 'symbol' ||
      !settings.benchmarkStockSymbol.trim() ||
      lots.length === 0
    ) {
      return;
    }

    let cancelled = false;
    const sym = settings.benchmarkStockSymbol.trim().toUpperCase();
    const dates = lots.map((l) => l.purchaseDate);

    syncBenchmarkStockHistory(sym, dates, market)
      .then((updated) => {
        if (!cancelled && updated !== market) {
          setMarket(updated);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dbReady,
    settings.benchmarkType,
    settings.benchmarkStockMode,
    settings.benchmarkStockSymbol,
    lots.length,
  ]);

  // Silently sync live historical Gold/Silver spot prices when gold/silver benchmark or metal base unit is active,
  // and auto-repair any older lots whose purchaseRatesSnapshot.XAU/XAG was polluted with today's rate
  useEffect(() => {
    if (!dbReady || lots.length === 0) return;

    const needsGold =
      settings.benchmarkType === 'gold' ||
      settings.activeBaseUnit === 'XAU' ||
      settings.activeBaseUnit === 'XAU-GR';
    const needsSilver =
      settings.benchmarkType === 'silver' ||
      settings.activeBaseUnit === 'XAG' ||
      settings.activeBaseUnit === 'XAG-GR';

    let cancelled = false;
    const dates = lots.map((l) => l.purchaseDate);
    const todayIso = getTodayISO();

    (async () => {
      let nextMarket = market;
      if (needsGold) {
        nextMarket = await syncHistoricalMetalBenchmarks('XAU', dates, nextMarket);
      }
      if (needsSilver) {
        nextMarket = await syncHistoricalMetalBenchmarks('XAG', dates, nextMarket);
      }

      if (!cancelled && nextMarket !== market) {
        setMarket(nextMarket);
      }

      // Silently repair any existing lots in IndexedDB with polluted historical XAU/XAG snapshots
      // AND metal lots whose auto-fetched purchasePrice was poisoned by the old pre-2024 today-spot fallback
      const assetById = new Map(assets.map((a) => [a.id, a]));
      const repairedLots: LotRecord[] = [];
      for (const lot of lots) {
        if (!lot.purchaseDate || lot.purchaseDate >= todayIso) continue;
        const snap = { ...(lot.purchaseRatesSnapshot || {}) };
        let nextPurchasePrice = lot.purchasePrice;
        let dirty = false;

        for (const metal of ['XAU', 'XAG'] as const) {
          if (
            isPollutedHistoricalMetalRate(
              metal,
              snap[metal],
              nextMarket.rates[metal],
              lot.purchaseDate,
              todayIso
            )
          ) {
            const liveHist = nextMarket.benchmarkHistory?.[`${metal}:${lot.purchaseDate}`];
            const refUsd =
              liveHist && liveHist.price > 0
                ? liveHist.price
                : getHistoricalMetalReferenceUsd(metal, lot.purchaseDate);
            if (refUsd && refUsd > 0) {
              snap[metal] = 1 / refUsd;
              dirty = true;
            }
          }
        }

        const lotAsset = assetById.get(lot.assetId);
        if (lotAsset && lotAsset.category === 'metal') {
          const metalKey: 'XAU' | 'XAG' = lotAsset.metalType === 'XAG' ? 'XAG' : 'XAU';
          const pureGrams = lotAsset.pureGramsPerUnit ?? 1;
          if (
            isPollutedMetalLotPurchasePrice({
              metal: metalKey,
              purchasePrice: lot.purchasePrice,
              purchaseCurrency: lot.purchaseCurrency,
              pureGramsPerUnit: pureGrams,
              purchaseDate: lot.purchaseDate,
              todayIso,
              buyRates: snap,
              currentRates: nextMarket.rates,
            })
          ) {
            const liveHist = nextMarket.benchmarkHistory?.[`${metalKey}:${lot.purchaseDate}`];
            const histUsdPerOz =
              liveHist && liveHist.price > 0
                ? liveHist.price
                : getHistoricalMetalReferenceUsd(metalKey, lot.purchaseDate);
            if (histUsdPerOz && histUsdPerOz > 0) {
              const cur = (lot.purchaseCurrency || 'USD').toUpperCase();
              const buyCurPerUsd =
                snap[cur] || nextMarket.rates[cur] || FALLBACK_RATES_USD[cur] || 1;
              const unitUsd = (histUsdPerOz / TROY_OZ_TO_GRAM) * pureGrams;
              const repairedUnit = unitUsd * buyCurPerUsd;
              if (Number.isFinite(repairedUnit) && repairedUnit > 0) {
                nextPurchasePrice = Number(repairedUnit.toFixed(repairedUnit < 1 ? 4 : 2));
                snap[metalKey] = 1 / histUsdPerOz;
                dirty = true;
              }
            }
          }
        }

        if (dirty) {
          const updatedLot: LotRecord = {
            ...lot,
            purchasePrice: nextPurchasePrice,
            purchaseRatesSnapshot: snap,
          };
          repairedLots.push(updatedLot);
        }
      }

      if (!cancelled && repairedLots.length > 0) {
        await Promise.all(repairedLots.map((l) => putLot(l).catch(() => {})));
        if (!cancelled) {
          const repairedMap = new Map(repairedLots.map((l) => [l.id, l]));
          setLots((prev) => prev.map((l) => repairedMap.get(l.id) || l));
        }
      }
    })().catch(() => {});

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dbReady,
    settings.benchmarkType,
    isMetalBaseUnit(settings.activeBaseUnit),
    lots.length,
    assets.length,
    market.isCachedFallback,
  ]);

  const triggerStatusFeedback = useCallback((succeeded: boolean, browserOnlineNow: boolean) => {
    if (blinkTimerRef.current !== null) {
      window.clearTimeout(blinkTimerRef.current);
      blinkTimerRef.current = null;
    }
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }

    setStatusFeedback(succeeded ? 'success' : 'error');
    setStatusBlinking(true);
    setStatusBlinkKey((k) => k + 1);

    blinkTimerRef.current = window.setTimeout(() => {
      setStatusBlinking(false);
      blinkTimerRef.current = null;
    }, 1150);

    if (succeeded) {
      setShowSourceSwitchPrompt(false);
      feedbackTimerRef.current = window.setTimeout(() => {
        setStatusFeedback(null);
        feedbackTimerRef.current = null;
      }, 5000);
    } else {
      setShowSourceSwitchPrompt(browserOnlineNow);
    }
  }, []);

  const handleManualRefresh = useCallback(async () => {
    if (refreshingMarket) return;
    setRefreshingMarket(true);
    setStatusFeedback(null);
    setStatusBlinking(false);
    if (blinkTimerRef.current !== null) {
      window.clearTimeout(blinkTimerRef.current);
      blinkTimerRef.current = null;
    }
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }

    // Light all 4 elongated LEDs bright orange immediately
    setRefreshLedCount(4);

    const waitMs = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    // Step LEDs down sequentially at medium speed (4 -> 3 -> 2 -> 1)
    const ledCountdownPromise = (async () => {
      await waitMs(300);
      setRefreshLedCount(3);
      await waitMs(300);
      setRefreshLedCount(2);
      await waitMs(300);
      setRefreshLedCount(1);
    })();

    const fetchPromise = (async (): Promise<{
      snapshot: MarketRatesSnapshot | null;
      failed: boolean;
    }> => {
      try {
        const watchedStockSymbols = (settings.watchedAssetIds || [])
          .map((id) => {
            const found =
              ASSET_CATALOG.find((a) => a.id === id) ||
              (settings.customWatchedStocks || []).find((a) => a.id === id);
            return found?.category === 'stock'
              ? (found.yahooSymbol || found.symbol).toUpperCase()
              : null;
          })
          .filter((s): s is string => Boolean(s));

        const catalogStockSymbols =
          activeView === 'markets' && marketCategoryTab === 'stock'
            ? [
                ...ASSET_CATALOG.filter((a) => a.category === 'stock').map((a) =>
                  (a.yahooSymbol || a.symbol).toUpperCase()
                ),
                ...(settings.customWatchedStocks || []).map((a) =>
                  (a.yahooSymbol || a.symbol).toUpperCase()
                ),
              ]
            : [];

        const benchmarkSymbols =
          settings.benchmarkType === 'stock_etf' &&
          settings.benchmarkStockMode === 'symbol' &&
          settings.benchmarkStockSymbol
            ? [settings.benchmarkStockSymbol]
            : [];

        const extraSymbols = Array.from(
          new Set([...benchmarkSymbols, ...watchedStockSymbols, ...catalogStockSymbols])
        );

        let updated = await refreshLiveMarketData(assets, extraSymbols, {
          fxSource: settings.fxDataSource,
          metalSource: settings.metalDataSource,
          stockSource: settings.stockDataSource,
        });
        if (benchmarkSymbols.length > 0 && lots.length > 0) {
          updated = await syncBenchmarkStockHistory(
            benchmarkSymbols[0],
            lots.map((l) => l.purchaseDate),
            updated
          );
        }
        return { snapshot: updated, failed: false };
      } catch {
        return { snapshot: null, failed: true };
      }
    })();

    try {
      const [, fetchResult] = await Promise.all([ledCountdownPromise, fetchPromise]);
      await waitMs(260);
      setRefreshLedCount(0);

      if (fetchResult.snapshot) {
        setMarket(fetchResult.snapshot);
      }

      const browserOnlineNow = typeof navigator === 'undefined' ? true : navigator.onLine;
      const succeeded =
        browserOnlineNow &&
        !fetchResult.failed &&
        Boolean(fetchResult.snapshot && !fetchResult.snapshot.isCachedFallback);

      triggerStatusFeedback(succeeded, browserOnlineNow);
    } finally {
      setRefreshLedCount(0);
      setRefreshingMarket(false);
    }
  }, [activeView, assets, lots, marketCategoryTab, refreshingMarket, settings, triggerStatusFeedback]);

  const handleRequestStockQuotes = useCallback(
    async (symbols: string[]) => {
      const toFetch = Array.from(
        new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
      ).filter((sym) => !inFlightStockSymbolsRef.current.has(sym));

      if (toFetch.length === 0) return;
      toFetch.forEach((sym) => inFlightStockSymbolsRef.current.add(sym));
      setLoadingMarketStocks(true);

      try {
        const updates = await fetchStockLiveQuotesBatch(
          toFetch,
          settings.stockDataSource || 'auto'
        );
        if (Object.keys(updates).length > 0) {
          setMarket((prev) => ({
            ...prev,
            stockQuotes: {
              ...prev.stockQuotes,
              ...updates,
            },
          }));
        }
      } finally {
        toFetch.forEach((sym) => inFlightStockSymbolsRef.current.delete(sym));
        if (inFlightStockSymbolsRef.current.size === 0) {
          setLoadingMarketStocks(false);
        }
      }
    },
    [settings.stockDataSource]
  );

  const handleToggleWatch = useCallback(
    async (asset: CatalogAsset) => {
      const currentWatched = settings.watchedAssetIds || [];
      const exists = currentWatched.includes(asset.id);
      const nextWatched = exists
        ? currentWatched.filter((id) => id !== asset.id)
        : [...currentWatched, asset.id];

      const next: AppSettings = {
        ...settings,
        watchedAssetIds: nextWatched,
      };
      setSettings(next);
      await saveAppSettings(next);
      showToast(
        exists
          ? `${asset.name} takip listesinden çıkarıldı.`
          : `${asset.name} takip listesine eklendi.`
      );
    },
    [settings, showToast]
  );

  const handleUnwatch = useCallback(
    async (assetId: string) => {
      const currentWatched = settings.watchedAssetIds || [];
      if (!currentWatched.includes(assetId)) return;
      const next: AppSettings = {
        ...settings,
        watchedAssetIds: currentWatched.filter((id) => id !== assetId),
      };
      setSettings(next);
      await saveAppSettings(next);
    },
    [settings]
  );

  const handleReorderWatched = useCallback(
    async (orderedCategoryIds: string[]) => {
      if (orderedCategoryIds.length < 2) return;
      const currentWatched = settingsRef.current.watchedAssetIds || [];
      const catSet = new Set(orderedCategoryIds);
      let cursor = 0;
      const nextWatched = currentWatched.map((id) =>
        catSet.has(id) ? orderedCategoryIds[cursor++] : id
      );
      // Append any remaining IDs if somehow not present yet
      while (cursor < orderedCategoryIds.length) {
        nextWatched.push(orderedCategoryIds[cursor++]);
      }
      const next: AppSettings = {
        ...settingsRef.current,
        watchedAssetIds: nextWatched,
      };
      settingsRef.current = next;
      setSettings(next);
      await saveAppSettings(next);
    },
    []
  );

  const handleAddCustomStockAndWatch = useCallback(
    async (rawSymbol: string) => {
      const cleanSym = rawSymbol.trim().toUpperCase();
      if (!cleanSym) return;
      const isBist = cleanSym.endsWith('.IS');
      const isXetra = cleanSym.endsWith('.DE') || cleanSym.endsWith('.F');
      const customAsset: CatalogAsset = {
        id: `stock-${cleanSym}`,
        symbol: cleanSym,
        name: cleanSym,
        shortName: cleanSym,
        category: 'stock',
        unitLabel: 'adet',
        nativeCurrency: isBist ? 'TRY' : isXetra ? 'EUR' : 'USD',
        exchange: isBist ? 'BIST' : isXetra ? 'XETRA' : 'ABD / Global',
        yahooSymbol: cleanSym,
      };

      const existingCustom = settings.customWatchedStocks || [];
      const nextCustom = existingCustom.some((c) => c.id === customAsset.id)
        ? existingCustom
        : [...existingCustom, customAsset];
      const currentWatched = settings.watchedAssetIds || [];
      const nextWatched = currentWatched.includes(customAsset.id)
        ? currentWatched
        : [...currentWatched, customAsset.id];

      const next: AppSettings = {
        ...settings,
        customWatchedStocks: nextCustom,
        watchedAssetIds: nextWatched,
      };
      setSettings(next);
      await saveAppSettings(next);
      showToast(`${cleanSym} eklendi ve takip listesine alındı.`);
      void handleRequestStockQuotes([cleanSym]);
    },
    [handleRequestStockQuotes, settings, showToast]
  );

  const handleUpdateSettings = useCallback(
    async (next: AppSettings) => {
      const stockSourceChanged =
        (next.stockDataSource || 'auto') !== (settings.stockDataSource || 'auto');
      const sourceChanged =
        (next.fxDataSource || 'auto') !== (settings.fxDataSource || 'auto') ||
        (next.metalDataSource || 'auto') !== (settings.metalDataSource || 'auto') ||
        stockSourceChanged;

      setSettings(next);
      await saveAppSettings(next);

      if (sourceChanged) {
        const benchmarkSymbols =
          next.benchmarkType === 'stock_etf' &&
          next.benchmarkStockMode === 'symbol' &&
          next.benchmarkStockSymbol
            ? [next.benchmarkStockSymbol]
            : [];
        const catalogStocks = stockSourceChanged
          ? [
              ...ASSET_CATALOG.filter((a) => a.category === 'stock').map((a) =>
                (a.yahooSymbol || a.symbol).toUpperCase()
              ),
              ...(next.customWatchedStocks || []).map((a) =>
                (a.yahooSymbol || a.symbol).toUpperCase()
              ),
            ]
          : [];
        const extraSymbols = Array.from(new Set([...benchmarkSymbols, ...catalogStocks]));

        refreshLiveMarketData(assets, extraSymbols, {
          fxSource: next.fxDataSource,
          metalSource: next.metalDataSource,
          stockSource: next.stockDataSource,
        })
          .then((updated) => {
            const onlineNow = typeof navigator === 'undefined' ? true : navigator.onLine;
            if (!updated.isCachedFallback) {
              setMarket(updated);
              triggerStatusFeedback(true, onlineNow);
            } else {
              triggerStatusFeedback(false, onlineNow);
            }
          })
          .catch(() => {
            const onlineNow = typeof navigator === 'undefined' ? true : navigator.onLine;
            triggerStatusFeedback(false, onlineNow);
          });
      }
    },
    [
      assets,
      settings.fxDataSource,
      settings.metalDataSource,
      settings.stockDataSource,
      triggerStatusFeedback,
    ]
  );

  const handleSelectBaseUnit = useCallback(
    async (unit: BaseUnitId) => {
      const next: AppSettings = { ...settings, activeBaseUnit: unit };
      setSettings(next);
      await saveAppSettings(next);
    },
    [settings]
  );

  const handleSetDefaultBaseUnit = useCallback(
    async (unit: BaseUnitId) => {
      const next: AppSettings = {
        ...settings,
        defaultBaseUnit: unit,
        activeBaseUnit: unit,
      };
      setSettings(next);
      await saveAppSettings(next);
      showToast(`Varsayılan varlık cinsi ${unit} olarak ayarlandı.`);
    },
    [settings, showToast]
  );

  const handleQuickBenchmarkChange = useCallback(
    async (benchmarkType: BenchmarkType) => {
      const next: AppSettings = { ...settings, benchmarkType };
      setSettings(next);
      await saveAppSettings(next);
    },
    [settings]
  );

  const portfolioPeople = useMemo<PortfolioPerson[]>(
    () =>
      settings.portfolioPeople && settings.portfolioPeople.length > 0
        ? settings.portfolioPeople
        : [DEFAULT_PORTFOLIO_PERSON],
    [settings.portfolioPeople]
  );

  const effectiveSelectedPersonId = useMemo(() => {
    if (selectedPersonId === ALL_PEOPLE_ID && portfolioPeople.length > 1) {
      return ALL_PEOPLE_ID;
    }
    if (portfolioPeople.some((p) => p.id === selectedPersonId)) {
      return selectedPersonId;
    }
    return portfolioPeople[0]?.id || DEFAULT_PERSON_ID;
  }, [selectedPersonId, portfolioPeople]);

  const personNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of portfolioPeople) {
      map.set(p.id, p.name);
    }
    if (!map.has(DEFAULT_PERSON_ID) && portfolioPeople[0]) {
      map.set(DEFAULT_PERSON_ID, portfolioPeople[0].name);
    }
    return map;
  }, [portfolioPeople]);

  const activePersonObj = useMemo(
    () => portfolioPeople.find((p) => p.id === effectiveSelectedPersonId) || null,
    [portfolioPeople, effectiveSelectedPersonId]
  );

  const handleAddPerson = useCallback(
    async (rawName: string, icon: PersonIconId) => {
      const name = rawName.trim();
      if (!name) return;
      const newPerson: PortfolioPerson = {
        id: generateId('person'),
        name,
        icon,
        createdAt: new Date().toISOString(),
      };
      const next: AppSettings = {
        ...settings,
        portfolioPeople: [...portfolioPeople, newPerson],
      };
      setSettings(next);
      await saveAppSettings(next);
      setSelectedPersonId(newPerson.id);
      setSelectedDetailAssetId(null);
      showToast(`${name} portföyü eklendi.`);
    },
    [portfolioPeople, settings, showToast]
  );

  const handleUpdatePerson = useCallback(
    async (personId: string, rawName: string, icon: PersonIconId) => {
      const name = rawName.trim();
      if (!name) return;
      const nextPeople = portfolioPeople.map((p) =>
        p.id === personId ? { ...p, name, icon } : p
      );
      const next: AppSettings = {
        ...settings,
        portfolioPeople: nextPeople,
      };
      setSettings(next);
      await saveAppSettings(next);
      showToast(`"${name}" güncellendi.`);
    },
    [portfolioPeople, settings, showToast]
  );

  const privacyMode: PortfolioPrivacyMode = useMemo(() => {
    if (
      settings.portfolioPrivacyMode === 'pin' &&
      settings.portfolioPrivacyPin &&
      settings.portfolioPrivacyPin.length === 6
    ) {
      return 'pin';
    }
    if (settings.portfolioPrivacyMode === 'none') {
      return 'none';
    }
    return 'unset';
  }, [settings.portfolioPrivacyMode, settings.portfolioPrivacyPin]);

  const handleSetPortfolioHidden = useCallback((hidden: boolean) => {
    setIsPortfolioHidden(hidden);
    if (hidden) {
      setSelectedDetailAssetId(null);
      setHoveredAssetId(null);
    }
    try {
      window.localStorage.setItem('md_portfoy_privacy_hidden', hidden ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, []);

  const settingsRef = useRef<AppSettings>(settings);
  settingsRef.current = settings;

  const handleSetPrivacyPin = useCallback(
    async (pin: string, shouldHide: boolean) => {
      const cleanPin = pin.replace(/\D/g, '').slice(0, 6);
      if (cleanPin.length !== 6) return;
      const next: AppSettings = {
        ...settingsRef.current,
        portfolioPrivacyMode: 'pin',
        portfolioPrivacyPin: cleanPin,
      };
      settingsRef.current = next;
      setSettings(next);
      try {
        window.localStorage.setItem('md_portfoy_privacy_mode', 'pin');
        window.localStorage.setItem('md_portfoy_privacy_pin', cleanPin);
      } catch {
        // ignore storage errors
      }
      await saveAppSettings(next);
      if (shouldHide) {
        handleSetPortfolioHidden(true);
        showToast('6 haneli şifre kaydedildi · Açmak için göz ikonuna dokunun.');
      } else {
        showToast('6 haneli şifre güncellendi.');
      }
    },
    [handleSetPortfolioHidden, showToast]
  );

  const handleSetPrivacyPasswordless = useCallback(
    async (shouldHide: boolean) => {
      const next: AppSettings = {
        ...settingsRef.current,
        portfolioPrivacyMode: 'none',
        portfolioPrivacyPin: undefined,
      };
      settingsRef.current = next;
      setSettings(next);
      try {
        window.localStorage.setItem('md_portfoy_privacy_mode', 'none');
        window.localStorage.removeItem('md_portfoy_privacy_pin');
      } catch {
        // ignore storage errors
      }
      await saveAppSettings(next);
      handleSetPortfolioHidden(shouldHide);
      showToast(
        shouldHide
          ? 'Şifresiz gizlilik modu aktif.'
          : 'Şifre kaldırıldı · Şifresiz mod aktif.'
      );
    },
    [handleSetPortfolioHidden, showToast]
  );

  const handleDeletePerson = useCallback(
    async (personId: string) => {
      if (portfolioPeople.length <= 1) return;
      const targetPerson = portfolioPeople.find((p) => p.id === personId);
      const nextPeople = portfolioPeople.filter((p) => p.id !== personId);
      const assetsToRemove = assets
        .filter((a) => (a.personId || DEFAULT_PERSON_ID) === personId)
        .map((a) => a.id);
      const removeSet = new Set(assetsToRemove);

      if (assetsToRemove.length > 0) {
        await deleteMultipleAssetsWithLots(assetsToRemove);
        setAssets((prev) => prev.filter((a) => !removeSet.has(a.id)));
        setLots((prev) => prev.filter((l) => !removeSet.has(l.assetId)));
        if (selectedDetailAssetId && removeSet.has(selectedDetailAssetId)) {
          setSelectedDetailAssetId(null);
        }
      }

      const next: AppSettings = {
        ...settings,
        portfolioPeople: nextPeople,
      };
      setSettings(next);
      await saveAppSettings(next);

      if (
        selectedPersonId === personId ||
        (selectedPersonId === ALL_PEOPLE_ID && nextPeople.length <= 1)
      ) {
        setSelectedPersonId(nextPeople[0]?.id || DEFAULT_PERSON_ID);
      }

      if (targetPerson) {
        showToast(`${targetPerson.name} portföyü silindi.`);
      }
    },
    [assets, portfolioPeople, selectedDetailAssetId, selectedPersonId, settings, showToast]
  );

  const handleReorderPeople = useCallback(async (orderedPersonIds: string[]) => {
    if (orderedPersonIds.length < 2) return;
    const currentPeople = settingsRef.current.portfolioPeople || [DEFAULT_PORTFOLIO_PERSON];
    const byId = new Map(currentPeople.map((p) => [p.id, p]));
    const nextPeople: PortfolioPerson[] = [];
    for (const id of orderedPersonIds) {
      const found = byId.get(id);
      if (found) {
        nextPeople.push(found);
        byId.delete(id);
      }
    }
    for (const leftover of byId.values()) {
      nextPeople.push(leftover);
    }
    const next: AppSettings = {
      ...settingsRef.current,
      portfolioPeople: nextPeople,
    };
    settingsRef.current = next;
    setSettings(next);
    await saveAppSettings(next);
  }, []);

  const handleReorderPortfolioAssets = useCallback(
    async (orderedVisibleIds: string[]) => {
      if (orderedVisibleIds.length < 2) return;
      const allAssetIds = assets.map((a) => a.id);
      const savedOrder = (settingsRef.current.portfolioAssetOrder || []).filter((id) =>
        allAssetIds.includes(id)
      );
      const fullCurrent = [
        ...savedOrder,
        ...allAssetIds.filter((id) => !savedOrder.includes(id)),
      ];
      const visibleSet = new Set(orderedVisibleIds);
      let cursor = 0;
      const nextOrder = fullCurrent.map((id) =>
        visibleSet.has(id) ? orderedVisibleIds[cursor++] : id
      );
      while (cursor < orderedVisibleIds.length) {
        nextOrder.push(orderedVisibleIds[cursor++]);
      }
      const next: AppSettings = {
        ...settingsRef.current,
        portfolioAssetOrder: nextOrder,
      };
      settingsRef.current = next;
      setSettings(next);
      await saveAppSettings(next);
    },
    [assets]
  );

  // Add or edit lot (persisted atomically in IndexedDB)
  const handleSaveLot = useCallback(
    async (payload: {
      catalogAsset: CatalogAsset;
      existingAssetId?: string;
      editingLotId?: string;
      personId?: string;
      quantity: number;
      purchaseDate: string;
      purchasePrice: number;
      purchaseCurrency: string;
      commission: number;
      purchaseRatesSnapshot: Record<string, number>;
      note?: string;
      manualPriceNative?: number | null;
    }) => {
      const now = new Date().toISOString();
      const targetPersonId =
        payload.personId ||
        (effectiveSelectedPersonId !== ALL_PEOPLE_ID
          ? effectiveSelectedPersonId
          : portfolioPeople[0]?.id || DEFAULT_PERSON_ID);

      let targetAsset =
        (payload.existingAssetId && assets.find((a) => a.id === payload.existingAssetId)) ||
        assets.find(
          (a) =>
            (a.personId || DEFAULT_PERSON_ID) === targetPersonId &&
            (a.catalogId === payload.catalogAsset.id ||
              (a.symbol.toUpperCase() === payload.catalogAsset.symbol.toUpperCase() &&
                a.category === payload.catalogAsset.category))
        );

      let nextAssets = assets;
      let isNewAsset = false;

      if (!targetAsset) {
        const personAssets = assets.filter(
          (a) => (a.personId || DEFAULT_PERSON_ID) === targetPersonId
        );
        const usedColors = new Set(personAssets.map((a) => a.color));
        const nextColor =
          SLICE_PALETTE.find((c) => !usedColors.has(c)) ||
          SLICE_PALETTE[personAssets.length % SLICE_PALETTE.length];

        targetAsset = {
          id: generateId('asset'),
          personId: targetPersonId,
          catalogId: payload.catalogAsset.id,
          symbol: payload.catalogAsset.symbol,
          name: payload.catalogAsset.name,
          category: payload.catalogAsset.category,
          unitLabel: payload.catalogAsset.unitLabel,
          nativeCurrency: payload.catalogAsset.nativeCurrency,
          color: nextColor,
          pureGramsPerUnit: payload.catalogAsset.pureGramsPerUnit,
          metalType: payload.catalogAsset.metalType,
          yahooSymbol: payload.catalogAsset.yahooSymbol,
          ...(payload.manualPriceNative !== undefined
            ? { manualPriceNative: payload.manualPriceNative }
            : {}),
          createdAt: now,
          updatedAt: now,
        };
        await putAsset(targetAsset);
        nextAssets = [...assets, targetAsset];
        setAssets(nextAssets);
        isNewAsset = true;
      } else if (payload.manualPriceNative !== undefined) {
        const updatedAsset: PortfolioAssetRecord = {
          ...targetAsset,
          manualPriceNative: payload.manualPriceNative,
          updatedAt: now,
        };
        await putAsset(updatedAsset);
        targetAsset = updatedAsset;
        nextAssets = assets.map((a) => (a.id === updatedAsset.id ? updatedAsset : a));
        setAssets(nextAssets);
      }

      const existingLotObj = payload.editingLotId
        ? lots.find((l) => l.id === payload.editingLotId)
        : undefined;

      const lotRecord: LotRecord = {
        id: existingLotObj ? existingLotObj.id : generateId('lot'),
        assetId: targetAsset.id,
        quantity: payload.quantity,
        purchaseDate: payload.purchaseDate,
        purchasePrice: payload.purchasePrice,
        purchaseCurrency: payload.purchaseCurrency,
        commission: payload.commission,
        purchaseRatesSnapshot: payload.purchaseRatesSnapshot,
        note: payload.note,
        createdAt: existingLotObj ? existingLotObj.createdAt : now,
        updatedAt: now,
      };

      await putLot(lotRecord);

      setLots((prev) =>
        existingLotObj
          ? prev.map((l) => (l.id === lotRecord.id ? lotRecord : l))
          : [...prev, lotRecord]
      );

      showToast(
        existingLotObj
          ? `${targetAsset.name} alım kaydı güncellendi.`
          : `${targetAsset.name} parçalı alım eklendi.`
      );

      if (isNewAsset && targetAsset.category === 'stock') {
        refreshLiveMarketData(nextAssets, [], {
          fxSource: settings.fxDataSource,
          metalSource: settings.metalDataSource,
          stockSource: settings.stockDataSource,
        })
          .then(setMarket)
          .catch(() => {});
      }
    },
    [
      assets,
      effectiveSelectedPersonId,
      lots,
      portfolioPeople,
      settings.fxDataSource,
      settings.metalDataSource,
      settings.stockDataSource,
      showToast,
    ]
  );

  const handleRemoveAsset = useCallback(
    async (assetId: string) => {
      const target = assets.find((a) => a.id === assetId);
      await deleteAssetWithLots(assetId);
      setAssets((prev) => prev.filter((a) => a.id !== assetId));
      setLots((prev) => prev.filter((l) => l.assetId !== assetId));
      if (selectedDetailAssetId === assetId) {
        setSelectedDetailAssetId(null);
      }
      if (target) {
        showToast(`${target.name} portföyden kaldırıldı.`);
      }
    },
    [assets, selectedDetailAssetId, showToast]
  );

  const handleDeleteLot = useCallback(
    async (lotId: string, assetId: string) => {
      await deleteLot(lotId);
      const remainingForAsset = lots.filter((l) => l.assetId === assetId && l.id !== lotId);

      if (remainingForAsset.length === 0) {
        await deleteAssetWithLots(assetId);
        setAssets((prev) => prev.filter((a) => a.id !== assetId));
        setLots((prev) => prev.filter((l) => l.id !== lotId));
        setSelectedDetailAssetId(null);
        showToast('Son alım kaydı silindiği için varlık listeden kaldırıldı.');
      } else {
        setLots((prev) => prev.filter((l) => l.id !== lotId));
        showToast('Parçalı alım kaydı silindi.');
      }
    },
    [lots, showToast]
  );

  const handleSaveManualPrice = useCallback(
    async (assetId: string, manualPriceNative: number | null) => {
      const target = assets.find((a) => a.id === assetId);
      if (!target) return;
      const updated: PortfolioAssetRecord = {
        ...target,
        manualPriceNative,
        updatedAt: new Date().toISOString(),
      };
      await putAsset(updated);
      setAssets((prev) => prev.map((a) => (a.id === assetId ? updated : a)));
      showToast(
        manualPriceNative
          ? `${target.name} için manuel fiyat uygulandı.`
          : `${target.name} otomatik piyasa fiyatına döndürüldü.`
      );
    },
    [assets, showToast]
  );

  const handleExportJson = useCallback(
    async (
      includeLegacySources = false,
      mode: 'download' | 'saveAs' = 'download'
    ): Promise<BackupSaveResult> => {
      const payload = await exportPortfolioBackup(includeLegacySources);
      const jsonText = JSON.stringify(payload, null, 2);
      const fileName = includeLegacySources
        ? `varliklarim-tam-yedek-${getTodayISO()}.json`
        : `varliklarim-yedek-${getTodayISO()}.json`;

      if (mode === 'saveAs') {
        return saveBackupFileAs(fileName, jsonText);
      }
      return downloadBackupFile(fileName, jsonText);
    },
    []
  );

  const handleImportJson = useCallback(
    async (fileOrText: File | string) => {
      const text = typeof fileOrText === 'string' ? fileOrText : await fileOrText.text();
      const parsed = JSON.parse(text);
      const result = await importPortfolioBackup(parsed);

      const [freshAssets, freshLots, freshSettings, freshCache] = await Promise.all([
        getAllAssets(),
        getAllLots(),
        getAppSettings(),
        loadCachedMarketSnapshot(),
      ]);

      const nextSettings: AppSettings =
        result.assetsCount > 0 &&
        freshSettings.portfolioPrivacyMode !== 'pin' &&
        freshSettings.portfolioPrivacyMode !== 'none'
          ? { ...freshSettings, portfolioPrivacyMode: 'none' }
          : freshSettings;

      if (nextSettings !== freshSettings) {
        await saveAppSettings(nextSettings).catch(() => {});
        try {
          window.localStorage.setItem('md_portfoy_privacy_mode', 'none');
          window.localStorage.setItem('md_portfoy_privacy_hidden', '0');
        } catch {
          // ignore
        }
      }

      setAssets(freshAssets);
      setLots(freshLots);
      setSettings(nextSettings);
      setMarket(freshCache);
      if (result.assetsCount > 0 && nextSettings.portfolioPrivacyMode !== 'pin') {
        setIsPortfolioHidden(false);
      }

      refreshLiveMarketData(freshAssets, [], {
        fxSource: nextSettings.fxDataSource,
        metalSource: nextSettings.metalDataSource,
        stockSource: nextSettings.stockDataSource,
      })
        .then(setMarket)
        .catch(() => {});
      return result;
    },
    []
  );

  const handleScanStorageDiagnostics = useCallback(async (): Promise<StorageDiagnosticsReport> => {
    return getStorageDiagnostics();
  }, []);

  const handleRecoverLegacyStorage = useCallback(async () => {
    const hydrated = await hydrateAndMigratePortfolioStorage();
    let nextSettings = hydrated.settings;
    if (
      (hydrated.assets.length > 0 || hydrated.lots.length > 0) &&
      nextSettings.portfolioPrivacyMode !== 'pin' &&
      nextSettings.portfolioPrivacyMode !== 'none'
    ) {
      nextSettings = { ...nextSettings, portfolioPrivacyMode: 'none' };
      await saveAppSettings(nextSettings).catch(() => {});
    }

    setAssets(hydrated.assets);
    setLots(hydrated.lots);
    setSettings(nextSettings);
    if (hydrated.assets.length > 0 && nextSettings.portfolioPrivacyMode !== 'pin') {
      setIsPortfolioHidden(false);
    }

    if (hydrated.migratedAssetsCount > 0 || hydrated.migratedLotsCount > 0) {
      showToast(
        `${hydrated.migratedAssetsCount} varlık ve ${hydrated.migratedLotsCount} alım kaydı güvenle birleştirildi.`
      );
    }
    return {
      migratedAssetsCount: hydrated.migratedAssetsCount,
      migratedLotsCount: hydrated.migratedLotsCount,
      totalAssetsCount: hydrated.assets.length,
      totalLotsCount: hydrated.lots.length,
      diagnostics: hydrated.diagnostics,
    };
  }, [showToast]);

  const handleClearAll = useCallback(async () => {
    await clearAllPortfolioData();
    setAssets([]);
    setLots([]);
    setSelectedDetailAssetId(null);
  }, []);

  const assetCountByPerson = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of portfolioPeople) {
      counts[p.id] = 0;
    }
    const fallbackPersonId = portfolioPeople[0]?.id || DEFAULT_PERSON_ID;
    for (const a of assets) {
      const pid = a.personId || DEFAULT_PERSON_ID;
      const key = counts[pid] !== undefined ? pid : fallbackPersonId;
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }, [assets, portfolioPeople]);

  const filteredAssets = useMemo(() => {
    if (effectiveSelectedPersonId === ALL_PEOPLE_ID) return assets;
    const isPrimary = effectiveSelectedPersonId === (portfolioPeople[0]?.id || DEFAULT_PERSON_ID);
    const validIds = new Set(portfolioPeople.map((p) => p.id));
    return assets.filter((a) => {
      const pid = a.personId || DEFAULT_PERSON_ID;
      if (pid === effectiveSelectedPersonId) return true;
      // Map orphaned/legacy personIds to the primary person so no asset ever disappears
      if (isPrimary && !validIds.has(pid)) return true;
      return false;
    });
  }, [assets, effectiveSelectedPersonId, portfolioPeople]);

  const filteredLots = useMemo(() => {
    if (effectiveSelectedPersonId === ALL_PEOPLE_ID) return lots;
    const allowedAssetIds = new Set(filteredAssets.map((a) => a.id));
    return lots.filter((l) => allowedAssetIds.has(l.assetId));
  }, [effectiveSelectedPersonId, filteredAssets, lots]);

  // Centralized USD-normalized portfolio metrics with automatic self-check
  const summary = useMemo(
    () => calculatePortfolioMetrics(filteredAssets, filteredLots, market, settings),
    [filteredAssets, filteredLots, market, settings]
  );

  // Portfolio profit-ranking sort mode ('custom' | 'overall' | '5y' | '3y' | '1y' | '6m')
  const [portfolioSortMode, setPortfolioSortMode] = useState<
    'custom' | 'overall' | HistoryRangeId
  >('custom');
  const [portfolioRangeReturns, setPortfolioRangeReturns] = useState<
    Record<string, AssetRangeReturns>
  >({});
  const [loadingPortfolioReturns, setLoadingPortfolioReturns] = useState(false);

  const isHistorySortMode =
    portfolioSortMode === '5y' ||
    portfolioSortMode === '3y' ||
    portfolioSortMode === '1y' ||
    portfolioSortMode === '6m';

  const summaryAssetSignature = useMemo(
    () =>
      summary.assets
        .map((v) => `${v.asset.id}:${v.asset.symbol}:${v.asset.category}`)
        .sort()
        .join('|'),
    [summary.assets]
  );

  useEffect(() => {
    if (!isHistorySortMode || summary.assets.length === 0) return;
    let cancelled = false;
    setLoadingPortfolioReturns(true);

    const targets = summary.assets.map((v) => {
      const cat = findCatalogAsset(v.asset.catalogId || v.asset.symbol);
      const catalogAsset: CatalogAsset = cat || {
        id: v.asset.catalogId || v.asset.id,
        symbol: v.asset.symbol,
        name: v.asset.name,
        shortName: v.asset.symbol,
        category: v.asset.category,
        unitLabel: v.asset.unitLabel,
        nativeCurrency: v.asset.nativeCurrency,
        pureGramsPerUnit: v.asset.pureGramsPerUnit,
        metalType: v.asset.metalType,
        yahooSymbol: v.asset.yahooSymbol || v.asset.symbol,
      };
      return { assetId: v.asset.id, catalogAsset };
    });

    Promise.all(
      targets.map(async ({ assetId, catalogAsset }) => {
        try {
          const returns = await fetchAssetRangeReturns(
            catalogAsset,
            settings.activeBaseUnit,
            market
          );
          return [assetId, returns] as const;
        } catch {
          return [assetId, { '6m': null, '1y': null, '3y': null, '5y': null }] as const;
        }
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, AssetRangeReturns> = {};
        for (const [id, ret] of entries) {
          map[id] = ret;
        }
        setPortfolioRangeReturns(map);
      })
      .finally(() => {
        if (!cancelled) setLoadingPortfolioReturns(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isHistorySortMode, summaryAssetSignature, settings.activeBaseUnit, market.fetchedAt]);

  const orderedSummaryAssets = useMemo(() => {
    if (portfolioSortMode === 'overall') {
      return [...summary.assets].sort((a, b) => b.profitLossPct - a.profitLossPct);
    }

    if (
      portfolioSortMode === '5y' ||
      portfolioSortMode === '3y' ||
      portfolioSortMode === '1y' ||
      portfolioSortMode === '6m'
    ) {
      return [...summary.assets].sort((a, b) => {
        const va = portfolioRangeReturns[a.asset.id]?.[portfolioSortMode];
        const vb = portfolioRangeReturns[b.asset.id]?.[portfolioSortMode];
        const na = typeof va === 'number' && Number.isFinite(va) ? va : -Infinity;
        const nb = typeof vb === 'number' && Number.isFinite(vb) ? vb : -Infinity;
        if (nb !== na) return nb - na;
        return b.profitLossPct - a.profitLossPct;
      });
    }

    const customOrder = settings.portfolioAssetOrder;
    if (!customOrder || customOrder.length === 0) return summary.assets;
    const rank = new Map(customOrder.map((id, idx) => [id, idx]));
    return [...summary.assets].sort((a, b) => {
      const ra = rank.get(a.asset.id);
      const rb = rank.get(b.asset.id);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return 0;
    });
  }, [summary.assets, settings.portfolioAssetOrder, portfolioSortMode, portfolioRangeReturns]);

  const portfolioAssetIds = useMemo(
    () => orderedSummaryAssets.map((v) => v.asset.id),
    [orderedSummaryAssets]
  );

  const canDragPortfolio = portfolioSortMode === 'custom' && orderedSummaryAssets.length > 1;

  const {
    orderedIds: dragOrderedPortfolioIds,
    draggingId: draggingPortfolioAssetId,
    wasRecentlyDragged: wasPortfolioRecentlyDragged,
    registerItemRef: registerPortfolioItemRef,
    getHandleProps: getPortfolioHandleProps,
  } = usePointerReorder({
    itemIds: portfolioAssetIds,
    disabled: !canDragPortfolio,
    onReorder: handleReorderPortfolioAssets,
  });

  const renderedPortfolioAssets = useMemo(() => {
    if (!canDragPortfolio) return orderedSummaryAssets;
    const byId = new Map(orderedSummaryAssets.map((v) => [v.asset.id, v]));
    const result = dragOrderedPortfolioIds
      .map((id) => byId.get(id))
      .filter((v): v is NonNullable<typeof v> => Boolean(v));
    return result.length === orderedSummaryAssets.length ? result : orderedSummaryAssets;
  }, [canDragPortfolio, dragOrderedPortfolioIds, orderedSummaryAssets]);

  const selectedDetailValuation = useMemo(
    () =>
      selectedDetailAssetId
        ? summary.assets.find((a) => a.asset.id === selectedDetailAssetId) || null
        : null,
    [selectedDetailAssetId, summary.assets]
  );

  const showBenchmark = settings.benchmarkType !== 'none';
  const benchmarkDiffLabel = getBenchmarkDiffLabel(settings);
  const benchmarkShortName = getBenchmarkShortName(settings);
  const plainBenchmark = useMemo(() => {
    switch (settings.benchmarkType) {
      case 'gold':
        return {
          short: 'Altın',
          ifAllLabel: 'Hepsini Altın alsaydım',
          verbPhrase: 'Altın alsaydınız',
        };
      case 'silver':
        return {
          short: 'Gümüş',
          ifAllLabel: 'Hepsini Gümüş alsaydım',
          verbPhrase: 'Gümüş alsaydınız',
        };
      case 'eur':
        return {
          short: 'Euro',
          ifAllLabel: 'Hepsini Euro tutsaydım',
          verbPhrase: 'Euro tutsaydınız',
        };
      case 'usd':
        return {
          short: 'Dolar',
          ifAllLabel: 'Hepsini Dolar tutsaydım',
          verbPhrase: 'Dolar tutsaydınız',
        };
      case 'try':
        return {
          short: 'TL',
          ifAllLabel: 'Hepsini TL tutsaydım',
          verbPhrase: 'TL tutsaydınız',
        };
      case 'gov_bond':
        return {
          short: 'Tahvil',
          ifAllLabel: 'Hepsini Tahvil yapsaydım',
          verbPhrase: 'Tahvil yapsaydınız',
        };
      case 'stock_etf': {
        const sym =
          settings.benchmarkStockMode === 'symbol' && settings.benchmarkStockSymbol.trim()
            ? settings.benchmarkStockSymbol.trim().toUpperCase()
            : 'Hisse / ETF';
        return {
          short: sym,
          ifAllLabel: `Hepsini ${sym} alsaydım`,
          verbPhrase: `${sym} alsaydınız`,
        };
      }
      default:
        return null;
    }
  }, [settings.benchmarkType, settings.benchmarkStockMode, settings.benchmarkStockSymbol]);

  const isTotalPositive = summary.totalProfitLossInBase >= 0;
  const isTotalRealPositive = summary.totalRealProfitLossInBase >= 0;
  const isTotalBenchPositive = summary.totalBenchmarkDiffInBase >= 0;
  const isBenchEqual = Math.abs(summary.totalBenchmarkDiffInBase) < 0.01;

  const firstAnomalyTarget = useMemo(() => {
    for (const av of summary.assets) {
      const badLot = av.lots.find((lv) => Boolean(lv.costAnomalyWarning));
      if (badLot) {
        return { asset: av.asset, lot: badLot.lot };
      }
    }
    return null;
  }, [summary.assets]);

  const purchaseDateRangeLabel = useMemo(() => {
    const dates = filteredLots
      .map((l) => l.purchaseDate)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
    if (dates.length === 0) return '';
    const first = dates[0];
    const last = dates[dates.length - 1];
    return first === last
      ? formatDateTR(first)
      : `${formatDateTR(first)} – ${formatDateTR(last)}`;
  }, [filteredLots]);

  return (
    <div
      id="app-shell"
      className={`bg-[#F4F6FA] dark:bg-[#0B0F17] text-slate-900 dark:text-[#F1F5F9] transition-colors duration-150 ${
        activeView === 'portfolio'
          ? 'min-h-dvh'
          : 'h-dvh flex flex-col overflow-hidden'
      }`}
    >
      {/* Top Bar */}
      <header
        id="app-header"
        className="sticky top-0 shrink-0 z-30 bg-[#F4F6FA]/90 dark:bg-[#0B0F17]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-[#1B2435]"
      >
        {/* App Brand Title Row: MD Portföy Logo + Finans Takip Sistemi */}
        <div className="border-b border-slate-200/60 dark:border-[#1B2435]/80">
          <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2 flex items-center gap-2.5 sm:gap-3.5">
            <button
              id="btn-brand-home"
              type="button"
              onClick={() => setActiveView('markets')}
              aria-label="MD Portföy — Finans Takip Sistemi"
              className="inline-flex items-center gap-2.5 sm:gap-3.5 min-w-0 text-left group cursor-pointer"
            >
              <img
                src={`${import.meta.env.BASE_URL}assets/aistudio/MD_Portf_y_d3f33faf.png`}
                alt="MD Portföy"
                className="h-9 sm:h-10 w-auto rounded-lg object-contain shrink-0 shadow-xs transition-transform duration-150 group-hover:scale-[1.01]"
              />
              <span className="text-base sm:text-xl font-bold tracking-tight text-slate-800 dark:text-[#F1F5F9] truncate">
                Finans Takip Sistemi
              </span>
            </button>
          </div>
        </div>

        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          {/* 3 Custom Image Navigation Buttons */}
          <nav
            aria-label="Ana Sayfalar"
            className="flex items-center gap-1.5 sm:gap-2 shrink-0"
          >
            {/* 1. Piyasalar (Altın · Döviz · Hisse & ETF) */}
            <button
              id="btn-nav-markets"
              type="button"
              onClick={() => setActiveView('markets')}
              aria-label="Piyasalar (Altın, Döviz, Hisse ve ETF)"
              aria-current={activeView === 'markets' ? 'page' : undefined}
              title="Piyasalar (Altın · Döviz · Hisse & ETF)"
              className={`relative w-10 h-10 rounded-xl overflow-hidden transition-all shrink-0 cursor-pointer ${
                activeView === 'markets'
                  ? 'ring-2 ring-[#B88926] dark:ring-[#D4A853] shadow-md shadow-[#B88926]/25 scale-[1.03]'
                  : 'opacity-75 hover:opacity-100 ring-1 ring-slate-200/80 dark:ring-[#243046]'
              }`}
            >
              <img
                src={`${import.meta.env.BASE_URL}assets/aistudio/001_1aed7228.png`}
                alt="Piyasalar"
                className="w-full h-full object-cover"
              />
            </button>

            {/* 2. Takip Listem */}
            <button
              id="btn-nav-watchlist"
              type="button"
              onClick={() => setActiveView('watchlist')}
              aria-label="Takip Listem"
              aria-current={activeView === 'watchlist' ? 'page' : undefined}
              title="Takip Listem"
              className={`relative w-10 h-10 rounded-xl transition-all shrink-0 cursor-pointer ${
                activeView === 'watchlist'
                  ? 'ring-2 ring-[#B88926] dark:ring-[#D4A853] shadow-md shadow-[#B88926]/25 scale-[1.03]'
                  : 'opacity-80 hover:opacity-100 ring-1 ring-slate-200/80 dark:ring-[#243046]'
              }`}
            >
              <span className="block w-full h-full rounded-xl overflow-hidden">
                <img
                  src={`${import.meta.env.BASE_URL}assets/aistudio/002_c3be6588.png`}
                  alt="Takip Listem"
                  className="w-full h-full object-cover"
                />
              </span>
              {(settings.watchedAssetIds?.length ?? 0) > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-white/95 dark:bg-[#0B0F17]/95 border-[1.5px] border-emerald-500 dark:border-emerald-400 text-[10px] font-num font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-center leading-none shadow-sm shadow-emerald-500/30">
                  {settings.watchedAssetIds?.length}
                </span>
              )}
            </button>

            {/* 3. Varlıklarım (Portföyüm) */}
            <button
              id="btn-nav-portfolio"
              type="button"
              onClick={() => setActiveView('portfolio')}
              aria-label="Varlıklarım"
              aria-current={activeView === 'portfolio' ? 'page' : undefined}
              title="Varlıklarım"
              className={`relative w-10 h-10 rounded-xl overflow-hidden transition-all shrink-0 cursor-pointer ${
                activeView === 'portfolio'
                  ? 'ring-2 ring-[#B88926] dark:ring-[#D4A853] shadow-md shadow-[#B88926]/25 scale-[1.03]'
                  : 'opacity-75 hover:opacity-100 ring-1 ring-slate-200/80 dark:ring-[#243046]'
              }`}
            >
              <img
                src={`${import.meta.env.BASE_URL}assets/aistudio/003_8ac3c628.png`}
                alt="Varlıklarım"
                className="w-full h-full object-cover"
              />
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton compact />

            {/* Online / Offline Live Connection Indicator */}
            <button
              id="connection-status-badge"
              type="button"
              role="status"
              onClick={() => {
                if (isBrowserOnline && (statusFeedback === 'error' || market.isCachedFallback)) {
                  openSettingsModal('sources');
                }
              }}
              title={
                statusFeedback === 'success'
                  ? `Güncelleme başarılı · ${formatDateTimeTR(market.fetchedAt)}`
                  : statusFeedback === 'error'
                  ? isBrowserOnline
                    ? 'Online ancak seçili veri kaynağından güncelleme alınamadı — kaynak değiştirmek için tıklayın'
                    : 'Offline — İnternet bağlantısı yok'
                  : isBrowserOnline
                  ? `Online · Son güncelleme: ${formatDateTimeTR(market.fetchedAt)}`
                  : `Offline · Önbellek verisi gösteriliyor (${formatDateTimeTR(market.fetchedAt)})`
              }
              className={`min-h-[40px] min-w-[78px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 select-none transition-colors ${
                statusFeedback === 'error'
                  ? 'border-red-200/90 dark:border-red-800/60 bg-red-50/90 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                  : isBrowserOnline
                  ? 'border-emerald-200/90 dark:border-emerald-800/60 bg-emerald-50/90 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-200/90 dark:border-red-800/60 bg-red-50/90 dark:bg-red-950/30 text-red-700 dark:text-red-300'
              } ${
                isBrowserOnline && (statusFeedback === 'error' || market.isCachedFallback)
                  ? 'cursor-pointer hover:opacity-90'
                  : 'cursor-default'
              }`}
            >
              <span
                key={statusBlinking ? `blink-${statusBlinkKey}` : 'steady'}
                className={`relative flex h-2.5 w-2.5 shrink-0 ${
                  statusBlinking ? 'animate-led-fast-blink' : ''
                }`}
                aria-hidden="true"
              >
                {isBrowserOnline && !statusBlinking && statusFeedback !== 'error' && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    isBrowserOnline
                      ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.85)]'
                      : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.85)]'
                  }`}
                />
              </span>

              {statusFeedback === 'success' ? (
                <Check
                  key={`check-${statusBlinkKey}`}
                  aria-label="Güncelleme başarılı"
                  className={`w-4 h-4 stroke-[2.75] text-emerald-600 dark:text-emerald-400 ${
                    statusBlinking ? 'animate-led-fast-blink' : ''
                  }`}
                />
              ) : statusFeedback === 'error' ? (
                <X
                  key={`err-${statusBlinkKey}`}
                  aria-label="Güncelleme yapılamadı"
                  className={`w-4 h-4 stroke-[2.75] text-red-600 dark:text-red-400 ${
                    statusBlinking ? 'animate-led-fast-blink' : ''
                  }`}
                />
              ) : (
                <span>{isBrowserOnline ? 'Online' : 'Offline'}</span>
              )}
            </button>

            <button
              id="btn-refresh-rates"
              type="button"
              onClick={handleManualRefresh}
              disabled={refreshingMarket}
              title="Piyasa verilerini yenile"
              aria-label="Piyasa verilerini yenile"
              className="min-h-[40px] w-[78px] sm:w-[84px] inline-flex flex-col items-stretch justify-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#243046] bg-white dark:bg-[#121824] hover:bg-slate-50 dark:hover:bg-[#1A2232] text-xs font-medium text-slate-700 dark:text-[#CBD5E1] transition-colors whitespace-nowrap shrink-0 disabled:opacity-90 cursor-pointer"
            >
              <span className="inline-flex items-center justify-center gap-1.5 leading-none">
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 ${
                    refreshingMarket ? 'animate-spin text-orange-500' : ''
                  }`}
                />
                <span>Yenile</span>
              </span>

              {/* 4 thin elongated LED bars underneath Yenile text */}
              <span aria-hidden="true" className="flex items-center gap-1 w-full">
                {[0, 1, 2, 3].map((idx) => {
                  const isLit = idx < refreshLedCount;
                  return (
                    <span
                      key={idx}
                      className={`h-[3px] flex-1 rounded-full transition-all duration-200 ${
                        isLit
                          ? 'bg-orange-500 shadow-[0_0_6px_rgba(249,115,22,0.9)]'
                          : 'bg-slate-200 dark:bg-[#243046]'
                      }`}
                    />
                  );
                })}
              </span>
            </button>

            <button
              id="btn-open-settings"
              type="button"
              onClick={() => openSettingsModal(null)}
              aria-label="Ayarlar ve Yedekleme"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 dark:border-[#243046] bg-white dark:bg-[#121824] hover:bg-slate-50 dark:hover:bg-[#1A2232] text-xs font-medium text-slate-700 dark:text-[#CBD5E1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ayarlar & Yedek</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        className={
          activeView === 'portfolio'
            ? 'max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-28 space-y-5'
            : 'w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-2 flex-1 min-h-0 flex flex-col gap-3 overflow-hidden'
        }
      >
        {/* Online but market data source failed: offer quick source switch */}
        {isBrowserOnline && showSourceSwitchPrompt && (
          <div
            id="source-switch-alert"
            role="alert"
            className="shrink-0 rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p className="text-amber-900 dark:text-amber-200 leading-relaxed">
                İnternet bağlantınız açık (<strong>Online</strong>), ancak seçili piyasa veri
                kaynağından güncelleme alınamadı. Başka bir ücretsiz kaynağa geçebilirsiniz.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                id="btn-switch-data-source"
                type="button"
                onClick={() => openSettingsModal('sources')}
                className="min-h-[34px] px-3 py-1.5 rounded-xl bg-[#B88926] dark:bg-[#D4A853] text-white dark:text-[#0B0F17] font-semibold hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer"
              >
                Veri Kaynağını Değiştir
              </button>
              <button
                type="button"
                onClick={() => setShowSourceSwitchPrompt(false)}
                aria-label="Uyarıyı kapat"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-200/50 dark:hover:bg-amber-900/40 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {activeView === 'markets' ? (
          <MarketPricesView
            mode="markets"
            market={market}
            activeBaseUnit={settings.activeBaseUnit}
            fxDataSource={settings.fxDataSource}
            metalDataSource={settings.metalDataSource}
            stockDataSource={settings.stockDataSource}
            watchedAssetIds={settings.watchedAssetIds || []}
            customWatchedStocks={settings.customWatchedStocks || []}
            activeTab={marketCategoryTab}
            loadingStocks={loadingMarketStocks}
            onChangeTab={setMarketCategoryTab}
            onToggleWatch={handleToggleWatch}
            onUnwatch={handleUnwatch}
            onAddCustomStockAndWatch={handleAddCustomStockAndWatch}
            onRequestStockQuotes={handleRequestStockQuotes}
            onOpenSources={() => openSettingsModal('sources')}
          />
        ) : activeView === 'watchlist' ? (
          <MarketPricesView
            mode="watchlist"
            market={market}
            activeBaseUnit={settings.activeBaseUnit}
            fxDataSource={settings.fxDataSource}
            metalDataSource={settings.metalDataSource}
            stockDataSource={settings.stockDataSource}
            watchedAssetIds={settings.watchedAssetIds || []}
            customWatchedStocks={settings.customWatchedStocks || []}
            activeTab={watchlistCategoryTab}
            loadingStocks={loadingMarketStocks}
            onChangeTab={setWatchlistCategoryTab}
            onToggleWatch={handleToggleWatch}
            onUnwatch={handleUnwatch}
            onReorderWatched={handleReorderWatched}
            onAddCustomStockAndWatch={handleAddCustomStockAndWatch}
            onRequestStockQuotes={handleRequestStockQuotes}
            onGoToMarkets={(tab) => {
              setMarketCategoryTab(tab);
              setActiveView('markets');
            }}
            onOpenSources={() => openSettingsModal('sources')}
          />
        ) : (
          <>
            {/* Multi-Person Portfolio Switcher & Privacy Lock */}
            <PersonSwitcherBar
              people={portfolioPeople}
              selectedPersonId={effectiveSelectedPersonId}
              assetCountByPerson={assetCountByPerson}
              totalAssetCount={assets.length}
              privacyMode={privacyMode}
              privacyPin={settings.portfolioPrivacyPin}
              isPortfolioHidden={isPortfolioHidden}
              best2048Score={best2048Score}
              onSelectPerson={(pid) => {
                setSelectedPersonId(pid);
                setSelectedDetailAssetId(null);
                setHoveredAssetId(null);
              }}
              onAddPerson={handleAddPerson}
              onUpdatePerson={handleUpdatePerson}
              onDeletePerson={handleDeletePerson}
              onReorderPeople={handleReorderPeople}
              onSetPrivacyPin={handleSetPrivacyPin}
              onSetPrivacyPasswordless={handleSetPrivacyPasswordless}
              onSetPortfolioHidden={handleSetPortfolioHidden}
            />

            {isPortfolioHidden ? (
              <Mini2048Card onBestScoreChange={setBest2048Score} />
            ) : (
              <>
            {/* TOP PANEL: Varlık Cinsi Selector + Half-Donut Chart + Collapsible Summary */}
            <section
              id="portfolio-summary"
              className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-[#1F293B] p-4 sm:p-6"
            >
          {/* Half-Donut Chart */}
          <div className="pt-1 pb-2">
            <HalfDonutChart
              assets={renderedPortfolioAssets}
              baseUnit={settings.activeBaseUnit}
              totalValueInBase={summary.totalValueInBase}
              totalProfitLossInBase={summary.totalProfitLossInBase}
              totalProfitLossPct={summary.totalProfitLossPct}
              totalRealProfitLossInBase={summary.totalRealProfitLossInBase}
              showRealProfitLoss={settings.showInflation && !summary.isMetalBase}
              hoveredAssetId={hoveredAssetId}
              onHoverAsset={setHoveredAssetId}
              onSelectAsset={(assetId) => setSelectedDetailAssetId(assetId)}
            />
          </div>

          {/* Collapsible Dropdown Tab for Summary Details + Base Unit Selector */}
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-[#1B2435]">
            <div className="flex items-stretch gap-2">
              <button
                id="btn-toggle-summary-details"
                type="button"
                onClick={() => setSummaryDetailsOpen((prev) => !prev)}
                aria-expanded={summaryDetailsOpen}
                aria-controls="summary-details-panel"
                className="flex-1 min-w-0 min-h-[52px] px-3.5 py-2 rounded-xl flex items-center justify-between gap-2 bg-slate-50/80 hover:bg-slate-100/90 dark:bg-[#0E141F] dark:hover:bg-[#161F30] border border-slate-200/70 dark:border-[#1E293D] transition-colors cursor-pointer"
              >
                <div className="flex flex-col text-left min-w-0">
                  <span className="text-[14.5px] sm:text-[15px] font-semibold text-slate-800 dark:text-[#F1F5F9] inline-flex items-center gap-1.5">
                    <span>Portföy Özeti</span>
                    {firstAnomalyTarget && (
                      <span
                        title="Olağandışı alış birim fiyatı tespit edildi"
                        className="inline-flex items-center text-amber-600 dark:text-amber-400"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      </span>
                    )}
                  </span>
                  <span className="text-[12.5px] font-normal text-slate-500 dark:text-[#94A3B8] truncate">
                    (Kâr / Zarar, Kıyas & Enflasyon)
                  </span>
                </div>

                <span className="inline-flex items-center gap-1 text-[13px] font-medium text-slate-500 dark:text-[#94A3B8] shrink-0">
                  <span className="hidden sm:inline">
                    {summaryDetailsOpen ? 'Gizle' : 'Aç'}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-150 ${
                      summaryDetailsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              <BaseUnitSelector
                compact
                activeUnit={settings.activeBaseUnit}
                defaultUnit={settings.defaultBaseUnit}
                enabledUnits={settings.enabledBaseUnits}
                onSelectUnit={handleSelectBaseUnit}
                onSetDefaultUnit={handleSetDefaultBaseUnit}
              />
            </div>

            {summaryDetailsOpen && (
              <div
                id="summary-details-panel"
                className="mt-4 space-y-3.5 text-[14px] sm:text-[15px]"
              >
                {firstAnomalyTarget && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
                    <span className="inline-flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <strong>{firstAnomalyTarget.asset.name}</strong> için girilen alış birim
                        fiyatı olağandışı yüksek görünüyor (toplam tutar girilmiş olabilir).
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPreselectedAsset(null);
                        setEditingLotTarget(firstAnomalyTarget);
                        setAddModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 font-semibold underline cursor-pointer whitespace-nowrap"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Kaydı Düzelt</span>
                    </button>
                  </div>
                )}

                {summary.assets.length > 0 && (
                  <div className="space-y-3">
                    {/* 0. Toplam Varlık Karşılığı */}
                    <div className="space-y-1">
                      <div className="text-[13.5px] font-medium text-slate-500 dark:text-[#94A3B8]">
                        Toplam Varlık Karşılığı{' '}
                        <span className="text-[12.5px] font-num text-slate-500 dark:text-[#94A3B8]">
                          ({summary.assets.length} varlık ·{' '}
                          {BASE_UNITS[settings.activeBaseUnit].shortLabel})
                        </span>
                      </div>
                      <div
                        id="total-portfolio-value"
                        className="font-num text-[22px] sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]"
                      >
                        {formatBaseAmount(summary.totalValueInBase, settings.activeBaseUnit)}
                      </div>
                    </div>

                    {/* 1. Toplam Kâr / Zarar: Alım Maliyeti, Güncel Değer, Nominal K/Z & Varlık Kırılımı */}
                    <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-[#1A2334]">
                      <div className="text-[14.5px] font-semibold text-slate-800 dark:text-[#F1F5F9]">
                        Toplam Kâr / Zarar
                      </div>

                      <div className="space-y-2">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                          <span className="text-slate-600 dark:text-[#94A3B8]">
                            Alım Maliyeti{' '}
                            {purchaseDateRangeLabel && (
                              <span className="text-[12.5px] font-num text-slate-500 dark:text-[#8494AB]">
                                ({purchaseDateRangeLabel})
                              </span>
                            )}
                          </span>
                          <span className="font-num font-semibold text-[15px] text-slate-900 dark:text-[#F1F5F9] whitespace-nowrap">
                            {formatBaseAmount(summary.totalCostInBase, settings.activeBaseUnit)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                          <span className="text-slate-600 dark:text-[#94A3B8]">
                            Güncel Değer{' '}
                            <span className="text-[12.5px] font-num text-slate-500 dark:text-[#8494AB]">
                              ({formatDateTR(market.effectiveDate || getTodayISO())})
                            </span>
                          </span>
                          <span className="font-num font-semibold text-[15px] text-slate-900 dark:text-[#F1F5F9] whitespace-nowrap">
                            {formatBaseAmount(summary.totalValueInBase, settings.activeBaseUnit)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 pt-1.5 border-t border-slate-100/80 dark:border-[#1A2334]/80">
                          <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">
                            Kâr / Zarar{' '}
                            <span className="text-[12.5px] font-normal text-slate-500 dark:text-[#94A3B8]">
                              (Enflasyon öncesi)
                            </span>
                          </span>
                          <span
                            className={`font-num text-[15px] font-bold flex flex-wrap items-baseline gap-x-1.5 ${
                              isTotalPositive
                                ? 'text-[#0D9466] dark:text-[#10B981]'
                                : 'text-[#DC2626] dark:text-[#EF4444]'
                            }`}
                          >
                            <span className="whitespace-nowrap">
                              {formatSignedBaseAmount(
                                summary.totalProfitLossInBase,
                                settings.activeBaseUnit
                              )}
                            </span>
                            <span className="whitespace-nowrap">
                              ({formatSignedPercent(summary.totalProfitLossPct)})
                            </span>
                          </span>
                        </div>

                        {settings.showInflation && !summary.isMetalBase && (
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                            <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">
                              Kâr / Zarar{' '}
                              <span className="text-[12.5px] font-normal text-slate-500 dark:text-[#94A3B8]">
                                (Enflasyon sonrası)
                              </span>
                            </span>
                            <span
                              className={`font-num text-[15px] font-bold flex flex-wrap items-baseline gap-x-1.5 ${
                                isTotalRealPositive
                                  ? 'text-[#0D9466] dark:text-[#10B981]'
                                  : 'text-[#DC2626] dark:text-[#EF4444]'
                              }`}
                            >
                              <span className="whitespace-nowrap">
                                {formatSignedBaseAmount(
                                  summary.totalRealProfitLossInBase,
                                  settings.activeBaseUnit
                                )}
                              </span>
                              <span className="whitespace-nowrap">
                                ({formatSignedPercent(summary.totalRealProfitLossPct)})
                              </span>
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Varlık Kırılımı: her varlığın Alım Maliyeti -> Güncel Değer ve Kâr / Zararı */}
                      <div
                        id="summary-asset-breakdown"
                        className="rounded-xl bg-slate-50/80 dark:bg-[#0E141F] border border-slate-200/60 dark:border-[#1B2435] px-3 py-2.5 space-y-2"
                      >
                        <div className="text-[13px] font-semibold text-slate-500 dark:text-[#94A3B8]">
                          Varlık Bazlı Durum
                        </div>
                        {renderedPortfolioAssets.map((av) => {
                          const isAssetPos = av.profitLossInBase >= 0;
                          return (
                            <button
                              key={av.asset.id}
                              type="button"
                              onClick={() => setSelectedDetailAssetId(av.asset.id)}
                              className={`w-full text-left space-y-1 rounded-xl bg-white dark:bg-[#121824] border px-3 py-2.5 hover:brightness-[0.985] dark:hover:brightness-105 transition-all cursor-pointer ${getPerformanceCardTint(
                                av.profitLossInBase
                              )}`}
                            >
                              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[14px]">
                                <span className="inline-flex items-center gap-2 text-slate-800 dark:text-[#F1F5F9] min-w-0">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: av.asset.color }}
                                    aria-hidden="true"
                                  />
                                  <span className="font-semibold break-words">{av.asset.name}</span>
                                </span>
                                <span
                                  className={`font-num font-bold whitespace-nowrap ${
                                    av.profitLossInBase === 0
                                      ? 'text-slate-500 dark:text-[#94A3B8]'
                                      : isAssetPos
                                      ? 'text-[#0D9466] dark:text-[#10B981]'
                                      : 'text-[#DC2626] dark:text-[#EF4444]'
                                  }`}
                                >
                                  {formatSignedBaseAmount(
                                    av.profitLossInBase,
                                    settings.activeBaseUnit
                                  )}{' '}
                                  <span className="text-[13px] opacity-90">
                                    ({formatSignedPercent(av.profitLossPct)})
                                  </span>
                                </span>
                              </div>
                              <div className="pl-4.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-num text-slate-500 dark:text-[#94A3B8]">
                                <span>
                                  Alım:{' '}
                                  {formatBaseAmount(av.totalCostInBase, settings.activeBaseUnit)}
                                </span>
                                <span aria-hidden="true">→</span>
                                <span>
                                  Güncel:{' '}
                                  {formatBaseAmount(
                                    av.currentValueInBase,
                                    settings.activeBaseUnit
                                  )}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 2. Plain-Turkish "Bunun Yerine Ne Alsaydım?" Comparison */}
                    <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-[#1A2334]">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                        <span className="text-[14.5px] font-semibold text-slate-800 dark:text-[#F1F5F9]">
                          Bunun Yerine Ne Alsaydım?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <AppSelect
                            id="quick-benchmark-select"
                            value={settings.benchmarkType}
                            ariaLabel="Kıyaslama ölçüsü seçin"
                            menuTitle="Bunun Yerine Ne Alsaydım?"
                            minMenuWidth={220}
                            options={BENCHMARK_OPTIONS.map((opt) => ({
                              value: opt.id,
                              label: opt.label,
                            }))}
                            onChange={(val) => handleQuickBenchmarkChange(val as BenchmarkType)}
                            buttonClassName="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-[13.5px] font-semibold text-slate-800 dark:text-[#F1F5F9]"
                          />
                          <button
                            type="button"
                            onClick={() => setSettingsOpen(true)}
                            title="Kıyaslama ve enflasyon ayarlarını düzenle"
                            aria-label="Kıyaslama ve enflasyon ayarlarını düzenle"
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-[#9E741D] dark:text-[#D4A853] hover:bg-slate-100 dark:hover:bg-[#1E293D] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {showBenchmark && plainBenchmark && (
                        <div className="rounded-xl bg-slate-50/80 dark:bg-[#0E141F] border border-slate-200/60 dark:border-[#1B2435] px-3 py-2.5 space-y-1.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <span
                              className={
                                !isBenchEqual && !isTotalBenchPositive
                                  ? 'font-semibold text-[#8A5A00] dark:text-[#F5C542]'
                                  : 'text-slate-500 dark:text-[#8494AB]'
                              }
                            >
                              {plainBenchmark.ifAllLabel}:
                            </span>
                            <span
                              className={`font-num font-semibold whitespace-nowrap ${
                                !isBenchEqual && !isTotalBenchPositive
                                  ? 'text-[#8A5A00] dark:text-[#F5C542]'
                                  : 'text-slate-800 dark:text-[#E2E8F0]'
                              }`}
                            >
                              {formatBaseAmount(
                                summary.totalBenchmarkValueInBase,
                                settings.activeBaseUnit
                              )}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <span
                              className={
                                !isBenchEqual && isTotalBenchPositive
                                  ? 'font-semibold text-[#8A5A00] dark:text-[#F5C542]'
                                  : 'text-slate-500 dark:text-[#8494AB]'
                              }
                            >
                              Bugünkü mevcut portföyünüz:
                            </span>
                            <span
                              className={`font-num font-semibold whitespace-nowrap ${
                                !isBenchEqual && isTotalBenchPositive
                                  ? 'text-[#8A5A00] dark:text-[#F5C542]'
                                  : 'text-slate-800 dark:text-[#E2E8F0]'
                              }`}
                            >
                              {formatBaseAmount(summary.totalValueInBase, settings.activeBaseUnit)}
                            </span>
                          </div>

                          <div className="pt-1.5 border-t border-slate-200/60 dark:border-[#1B2435] space-y-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                              <span
                                className={`font-semibold ${
                                  isBenchEqual
                                    ? 'text-slate-600 dark:text-[#CBD5E1]'
                                    : 'text-[#8A5A00] dark:text-[#F5C542]'
                                }`}
                              >
                                {isBenchEqual
                                  ? 'Fark yok — aynı sonuç'
                                  : isTotalBenchPositive
                                  ? 'Mevcut portföyünüz daha avantajlı'
                                  : `${plainBenchmark.short} daha avantajlı olurdu`}
                              </span>
                              <span
                                className={`font-num font-bold whitespace-nowrap ${
                                  isBenchEqual
                                    ? 'text-slate-500 dark:text-[#8494AB]'
                                    : isTotalBenchPositive
                                    ? 'text-[#0D9466] dark:text-[#10B981]'
                                    : 'text-[#DC2626] dark:text-[#EF4444]'
                                }`}
                              >
                                {formatSignedBaseAmount(
                                  summary.totalBenchmarkDiffInBase,
                                  settings.activeBaseUnit
                                )}{' '}
                                ({formatSignedPercent(summary.totalBenchmarkDiffPct)})
                              </span>
                            </div>

                            {!isBenchEqual && (
                              <p className="text-[13px] leading-relaxed text-slate-600 dark:text-[#94A3B8]">
                                {isTotalBenchPositive
                                  ? `İyi ki mevcut yatırımlarınızı seçmişsiniz; tüm paranızla sadece ${plainBenchmark.verbPhrase} bugün ${formatBaseAmount(
                                      Math.abs(summary.totalBenchmarkDiffInBase),
                                      settings.activeBaseUnit
                                    )} daha az paranız olacaktı.`
                                  : `Tüm paranızla sadece ${plainBenchmark.verbPhrase} bugün ${formatBaseAmount(
                                      Math.abs(summary.totalBenchmarkDiffInBase),
                                      settings.activeBaseUnit
                                    )} daha fazla paranız olacaktı.`}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {showBenchmark && summary.hasBenchmarkWarning && summary.benchmarkWarningText && (
                      <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-3 py-2.5 flex items-start gap-2 text-[13px] text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{summary.benchmarkWarningText}</span>
                      </div>
                    )}

                    {showBenchmark && !summary.hasBenchmarkWarning && summary.benchmarkUsesReferenceData && (
                      <p className="text-[12.5px] text-slate-500 dark:text-[#94A3B8]">
                        Geçmiş tarihli altın/gümüş kıyaslamasında tarihsel referans ons fiyatları
                        kullanıldı.
                      </p>
                    )}

                    {/* 3. Plain-Turkish Inflation & Real Purchasing Power (Existing Portfolio) */}
                    {settings.showInflation ? (
                      <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-[#1A2334]">
                        <div className="text-[14.5px] font-semibold text-slate-800 dark:text-[#F1F5F9]">
                          Enflasyon Sonrası Gerçek Durum
                        </div>

                        {summary.isMetalBase ? (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                              <span className="inline-flex flex-wrap items-center gap-1.5 text-slate-600 dark:text-[#94A3B8]">
                                <span>
                                  Enflasyon:{' '}
                                  <span className="text-[12.5px] font-num text-slate-500 dark:text-[#8494AB]">
                                    (
                                    {settings.inflationMode === 'source'
                                      ? `${summary.effectiveInflationCurrency} · %${summary.effectiveInflationPct.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
                                      : settings.inflationMode === 'annual'
                                      ? `${settings.inflationCurrency} · Yıllık %${settings.annualInflationRate.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`
                                      : `${settings.inflationCurrency} · Dönemsel %${settings.periodicInflationRate.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`}
                                    )
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSettingsOpen(true)}
                                  aria-label="Enflasyon ayarını düzenle"
                                  title="Enflasyon kaynağını veya oranını düzenle"
                                  className="p-0.5 rounded text-[#9E741D] dark:text-[#D4A853] hover:opacity-80 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </span>
                              <span
                                className={`font-num text-[15px] font-semibold whitespace-nowrap ${
                                  summary.referenceInflationLossInInflCur < 0
                                    ? 'text-[#DC2626] dark:text-[#EF4444]'
                                    : 'text-slate-700 dark:text-[#CBD5E1]'
                                }`}
                              >
                                {formatSignedCurrencyAmount(
                                  summary.referenceInflationLossInInflCur,
                                  summary.effectiveInflationCurrency
                                )}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                              <span className="text-slate-700 dark:text-[#CBD5E1]">
                                Bugünkü Paranızın Gerçek Alım Gücü ({summary.effectiveInflationCurrency})
                              </span>
                              <span className="font-num text-[15px] font-bold text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                                {formatCurrencyAmount(
                                  summary.referenceRealValueInInflCur,
                                  summary.effectiveInflationCurrency
                                )}
                              </span>
                            </div>

                            <p className="text-[13px] leading-relaxed text-slate-500 dark:text-[#94A3B8]">
                              Altın ve gümüş gram/ons olarak erimez; bu yüzden alım gücü referans
                              para birimi ({summary.effectiveInflationCurrency}) üzerinden
                              gösterilir.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                              <span className="inline-flex flex-wrap items-center gap-1.5 text-slate-600 dark:text-[#94A3B8]">
                                <span>
                                  Enflasyon:{' '}
                                  <span className="text-[12.5px] font-num text-slate-500 dark:text-[#8494AB]">
                                    (
                                    {settings.inflationMode === 'source'
                                      ? `${summary.effectiveInflationCurrency} · %${summary.effectiveInflationPct.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
                                      : settings.inflationMode === 'annual'
                                      ? `${settings.inflationCurrency} · Yıllık %${settings.annualInflationRate.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`
                                      : `${settings.inflationCurrency} · Dönemsel %${settings.periodicInflationRate.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`}
                                    )
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSettingsOpen(true)}
                                  aria-label="Enflasyon ayarını düzenle"
                                  title="Enflasyon kaynağını veya oranını düzenle"
                                  className="p-0.5 rounded text-[#9E741D] dark:text-[#D4A853] hover:opacity-80 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </span>
                              <span
                                className={`font-num text-[15px] font-semibold whitespace-nowrap ${
                                  summary.totalInflationLossInBase < 0
                                    ? 'text-[#DC2626] dark:text-[#EF4444]'
                                    : 'text-slate-700 dark:text-[#CBD5E1]'
                                }`}
                              >
                                {formatSignedBaseAmount(
                                  summary.totalInflationLossInBase,
                                  settings.activeBaseUnit
                                )}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                              <span className="text-slate-700 dark:text-[#CBD5E1]">
                                Bugünkü Paranızın Gerçek Alım Gücü
                              </span>
                              <span className="font-num text-[15px] font-bold text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                                {formatBaseAmount(
                                  summary.totalRealValueInBase,
                                  settings.activeBaseUnit
                                )}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pt-1.5 border-t border-slate-100/80 dark:border-[#1A2334]/80">
                              <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">
                                Enflasyon Düştükten Sonra Net Kâr / Zarar
                              </span>
                              <span
                                className={`font-num text-[15px] font-bold flex flex-wrap items-baseline gap-x-1.5 ${
                                  isTotalRealPositive
                                    ? 'text-[#0D9466] dark:text-[#10B981]'
                                    : 'text-[#DC2626] dark:text-[#EF4444]'
                                }`}
                              >
                                <span className="whitespace-nowrap">
                                  {formatSignedBaseAmount(
                                    summary.totalRealProfitLossInBase,
                                    settings.activeBaseUnit
                                  )}
                                </span>
                                <span className="whitespace-nowrap">
                                  ({formatSignedPercent(summary.totalRealProfitLossPct)})
                                </span>
                              </span>
                            </div>

                            <p className="text-[13px] leading-relaxed text-slate-600 dark:text-[#94A3B8]">
                              {isTotalRealPositive
                                ? `Enflasyona yenilmediniz: fiyat artışları düşüldükten sonra gerçek alım gücünüz ${formatBaseAmount(
                                    summary.totalRealProfitLossInBase,
                                    settings.activeBaseUnit
                                  )} artmış.`
                                : `Enflasyon nedeniyle gerçek alım gücünüz yatırdığınız paraya göre ${formatBaseAmount(
                                    Math.abs(summary.totalRealProfitLossInBase),
                                    settings.activeBaseUnit
                                  )} azalmış.`}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-[13.5px] text-slate-500 dark:text-[#94A3B8]">
                        <span>Enflasyon hesabı kapalı</span>
                        <button
                          type="button"
                          onClick={() => setSettingsOpen(true)}
                          className="inline-flex items-center gap-1 text-[#9E741D] dark:text-[#D4A853] font-semibold hover:underline cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Enflasyon Ayarla</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Quiet Market Data Freshness Line */}
                <div className="pt-3 border-t border-slate-100 dark:border-[#1A2334] flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-slate-500 dark:text-[#94A3B8]">
                  <span>
                    Kaynak: {market.source}
                    {market.isCachedFallback ? ' (Önbellek)' : ''}
                  </span>
                  <span className="font-num">
                    Son güncelleme: {formatDateTimeTR(market.fetchedAt)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ASSET LIST SECTION (Screenshot 2 Clean Main Screen Layout) */}
        <section id="asset-list" aria-label="Varlık listesi">
          {!dbReady ? (
            <div className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-[#1F293B] divide-y divide-slate-100 dark:divide-[#1B2435]">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-20 px-5 py-4 animate-pulse" />
              ))}
            </div>
          ) : summary.assets.length === 0 ? (
            <div
              id="empty-portfolio-state"
              className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-[#1F293B] px-6 py-12 text-center"
            >
              <p className="text-base font-medium text-slate-700 dark:text-[#CBD5E1]">
                {portfolioPeople.length > 1 && activePersonObj
                  ? `${activePersonObj.name} için henüz kayıtlı varlık bulunmuyor.`
                  : 'Portföyünüzde henüz kayıtlı varlık bulunmuyor.'}
              </p>
              <p className="mt-2 text-sm text-slate-500 dark:text-[#94A3B8] max-w-md mx-auto">
                Döviz, altın, gümüş veya hisse/ETF eklemek için sağ alttaki{' '}
                <strong className="text-[#9E741D] dark:text-[#D4A853]">+</strong> butonuna dokunun.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-[#1F293B]">
              {/* Column Header Row + Compact Profitability Sort Selector */}
              <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-slate-200/80 dark:border-[#1E293D] bg-slate-50/70 dark:bg-[#0E131D]/60 rounded-t-2xl text-[13.5px] sm:text-sm font-semibold text-slate-600 dark:text-[#94A3B8]">
                <span className="truncate">Varlık Adı / Kur</span>

                <div className="flex items-center gap-2 shrink-0">
                  {summary.assets.length > 1 && (
                    <div className="inline-flex items-center gap-1.5">
                      {loadingPortfolioReturns && isHistorySortMode && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B88926] dark:text-[#D4A853] shrink-0" />
                      )}
                      <AppSelect
                        id="select-portfolio-profit-sort"
                        ariaLabel="En çok kâr ettiren yatırım sıralaması"
                        value={portfolioSortMode}
                        onChange={(val) =>
                          setPortfolioSortMode(val as 'custom' | 'overall' | HistoryRangeId)
                        }
                        options={[
                          { value: 'custom', label: 'Özel Sıra', sublabel: 'Sürükle-bırak dizilimi' },
                          {
                            value: 'overall',
                            label: 'En Kârlı · Genel',
                            sublabel: 'Alım maliyetine göre % kâr',
                          },
                          { value: '5y', label: 'En Kârlı · 5 Yıl', sublabel: 'Son 5 yıllık getiri' },
                          { value: '3y', label: 'En Kârlı · 3 Yıl', sublabel: 'Son 3 yıllık getiri' },
                          { value: '1y', label: 'En Kârlı · 1 Yıl', sublabel: 'Son 1 yıllık getiri' },
                          { value: '6m', label: 'En Kârlı · 6 Ay', sublabel: 'Son 6 aylık getiri' },
                        ]}
                        buttonClassName="min-h-[32px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#161F30] border border-slate-200/90 dark:border-[#263248] text-[12px] sm:text-[12.5px] font-semibold text-slate-700 dark:text-[#E2E8F0] hover:border-[#B88926]/60 dark:hover:border-[#D4A853]/60"
                      />
                    </div>
                  )}
                  <span className="hidden sm:inline">Miktar / Adet</span>
                </div>
              </div>

              {/* Asset Rows */}
              <div className="divide-y divide-slate-100 dark:divide-[#1B2435]">
                {renderedPortfolioAssets.map((valuation) => {
                  const rankBadge =
                    portfolioSortMode === 'custom'
                      ? undefined
                      : portfolioSortMode === 'overall'
                      ? { label: 'Genel', pct: valuation.profitLossPct }
                      : {
                          label:
                            portfolioSortMode === '5y'
                              ? '5Y'
                              : portfolioSortMode === '3y'
                              ? '3Y'
                              : portfolioSortMode === '1y'
                              ? '1Y'
                              : '6A',
                          pct: portfolioRangeReturns[valuation.asset.id]?.[portfolioSortMode] ?? null,
                          loading: loadingPortfolioReturns,
                        };
                  return (
                  <AssetListRow
                    key={valuation.asset.id}
                    valuation={valuation}
                    baseUnit={settings.activeBaseUnit}
                    showInflation={settings.showInflation}
                    showBenchmark={showBenchmark}
                    benchmarkDiffLabel={benchmarkDiffLabel}
                    benchmarkShortName={benchmarkShortName}
                    isHighlighted={hoveredAssetId === valuation.asset.id}
                    ownerName={
                      effectiveSelectedPersonId === ALL_PEOPLE_ID && portfolioPeople.length > 1
                        ? personNameById.get(valuation.asset.personId || DEFAULT_PERSON_ID)
                        : undefined
                    }
                    rowRef={canDragPortfolio ? registerPortfolioItemRef(valuation.asset.id) : undefined}
                    isDragging={draggingPortfolioAssetId === valuation.asset.id}
                    suppressClick={wasPortfolioRecentlyDragged}
                    dragHandleProps={
                      canDragPortfolio
                        ? getPortfolioHandleProps(valuation.asset.id)
                        : undefined
                    }
                    rankBadge={rankBadge}
                    onHover={setHoveredAssetId}
                    onOpenDetails={(assetId) => setSelectedDetailAssetId(assetId)}
                    onUpdateAsset={(assetId) => {
                      const target = assets.find((a) => a.id === assetId) || null;
                      setEditingLotTarget(null);
                      setPreselectedAsset(target);
                      setAddModalOpen(true);
                    }}
                    onEditLot={(asset, lot) => {
                      setPreselectedAsset(null);
                      setEditingLotTarget({ asset, lot });
                      setAddModalOpen(true);
                    }}
                    onOpenSettings={() => setSettingsOpen(true)}
                    onRemoveAsset={handleRemoveAsset}
                  />
                  );
                })}
              </div>
            </div>
          )}
        </section>
              </>
            )}

        <ActiveSourcesFooterCard
          fxDataSource={settings.fxDataSource}
          metalDataSource={settings.metalDataSource}
          stockDataSource={settings.stockDataSource}
          liveSourceSummary={market.source}
          onOpenSources={() => openSettingsModal('sources')}
        />

        <VersionFooterButton />
          </>
        )}
      </main>

      {/* Fixed Bottom-Right "+" FAB Button (shown on Varlıklarım portfolio page when visible) */}
      {activeView === 'portfolio' && !isPortfolioHidden && (
        <button
          id="btn-add-asset"
          type="button"
          onClick={() => {
            setPreselectedAsset(null);
            setEditingLotTarget(null);
            setAddModalOpen(true);
          }}
          aria-label="Yeni yatırım ekle"
          className="fixed right-5 bottom-6 sm:right-8 sm:bottom-8 z-30 w-14 h-14 rounded-2xl bg-[#B88926] dark:bg-[#D4A853] hover:bg-[#9E741D] dark:hover:bg-[#E0B866] text-white dark:text-[#0B0F17] shadow-lg shadow-[#B88926]/30 dark:shadow-black/50 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>
      )}

      {/* Modals — AddInvestmentModal rendered AFTER LotDetailModal with z-[60] so edit/add always appears on top */}
      <LotDetailModal
        valuation={selectedDetailValuation}
        baseUnit={settings.activeBaseUnit}
        marketRates={market.rates}
        marketEffectiveDate={market.effectiveDate}
        inflationRates={market.inflationRates}
        settings={settings}
        showInflation={settings.showInflation}
        ownerName={
          selectedDetailValuation && portfolioPeople.length > 1
            ? personNameById.get(selectedDetailValuation.asset.personId || DEFAULT_PERSON_ID)
            : undefined
        }
        onClose={() => setSelectedDetailAssetId(null)}
        onEditLot={(asset, lot) => {
          setPreselectedAsset(null);
          setEditingLotTarget({ asset, lot });
          setAddModalOpen(true);
        }}
        onDeleteLot={handleDeleteLot}
      />

      <AddInvestmentModal
        isOpen={addModalOpen}
        onClose={() => {
          setAddModalOpen(false);
          setPreselectedAsset(null);
          setEditingLotTarget(null);
        }}
        market={market}
        preselectedAsset={preselectedAsset}
        editingLot={editingLotTarget}
        people={portfolioPeople}
        defaultPersonId={
          effectiveSelectedPersonId === ALL_PEOPLE_ID
            ? portfolioPeople[0]?.id || DEFAULT_PERSON_ID
            : effectiveSelectedPersonId
        }
        onSaveLot={handleSaveLot}
        onSaveManualPrice={handleSaveManualPrice}
      />

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
          setSettingsInitialTab(null);
        }}
        settings={settings}
        inflationRates={market.inflationRates}
        inflationSource={market.inflationSource}
        initialOpenTab={settingsInitialTab}
        onUpdateSettings={handleUpdateSettings}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onScanStorageDiagnostics={handleScanStorageDiagnostics}
        onRecoverLegacyStorage={handleRecoverLegacyStorage}
        onClearAll={handleClearAll}
      />

      {/* Offline Indicator */}
      <OfflineIndicator lastUpdatedAt={market.fetchedAt} />

      {/* Subtle Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 sm:bottom-8 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-[#1E293D] border border-slate-700/60 dark:border-[#334461] text-xs font-medium text-white shadow-xl whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
