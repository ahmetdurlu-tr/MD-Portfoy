import {
  ASSET_CATALOG,
  DEFAULT_PERSON_ID,
  DEFAULT_PORTFOLIO_PERSON,
  DEFAULT_SETTINGS,
  SLICE_PALETTE,
} from '../data/assetCatalog';
import {
  AppSettings,
  AssetCategory,
  BaseUnitId,
  CatalogAsset,
  LotRecord,
  PersonIconId,
  PortfolioAssetRecord,
  PortfolioPerson,
  PortfolioPrivacyMode,
  PriceCacheRecord,
} from '../types/portfolio';

export const PRIMARY_DB_NAME = 'varliklarim_portfolio_db';
export const PRIMARY_DB_VERSION = 1;

export const PRIMARY_STORES = {
  ASSETS: 'assets',
  LOTS: 'lots',
  PRICE_CACHE: 'priceCache',
  SETTINGS: 'settings',
} as const;

export const CURRENT_LOCAL_STORAGE_KEYS = [
  'md_portfoy_active_view',
  'md_portfoy_market_tab',
  'md_portfoy_watchlist_tab',
  'md_portfoy_active_person_id',
  'md_portfoy_privacy_mode',
  'md_portfoy_privacy_pin',
  'md_portfoy_privacy_hidden',
  'md_portfoy_pin_fails_v1',
  'md_portfoy_pin_lock_until_v1',
  'md_portfoy_2048_state_v1',
  'md_portfoy_2048_best_v1',
  'md_portfoy_quote_unit_markets',
  'md_portfoy_quote_unit_watchlist',
] as const;

const ASSET_STORE_NAMES = new Set([
  'assets',
  'investments',
  'holdings',
  'portfolio',
  'portfolioassets',
  'varliklar',
  'records',
]);

const LOT_STORE_NAMES = new Set([
  'lots',
  'transactions',
  'purchases',
  'entries',
  'alimler',
  'alimlar',
  'buys',
  'trades',
]);

const SETTINGS_STORE_NAMES = new Set(['settings', 'config', 'preferences', 'meta', 'app_settings']);
const PEOPLE_STORE_NAMES = new Set(['people', 'persons', 'profiles', 'owners', 'users', 'kisiler']);
const PRICE_CACHE_STORE_NAMES = new Set(['pricecache', 'prices', 'rates', 'cache']);

const VALID_BASE_UNITS = new Set<BaseUnitId>([
  'XAU',
  'XAU-GR',
  'XAG-GR',
  'EUR',
  'USD',
  'TRY',
  'GBP',
  'CHF',
  'CNY',
  'RUB',
  'XAG',
]);

const VALID_PERSON_ICONS = new Set<PersonIconId>([
  'wallet',
  'user',
  'heart',
  'baby',
  'home',
  'briefcase',
  'graduation',
  'star',
]);

export interface StorageStoreDiagnostic {
  name: string;
  count: number;
}

export interface IndexedDbDiagnostic {
  name: string;
  version: number;
  isPrimary: boolean;
  stores: StorageStoreDiagnostic[];
  detectedAssetsCount: number;
  detectedLotsCount: number;
  detectedPeopleCount: number;
  error?: string;
}

export interface LocalStorageKeyDiagnostic {
  key: string;
  sizeBytes: number;
  hasPortfolioData: boolean;
  detectedAssetsCount: number;
  detectedLotsCount: number;
  isKnownKey: boolean;
}

export interface DiscoveredLegacySource {
  sourceType: 'indexeddb' | 'localstorage';
  sourceLabel: string;
  assets: PortfolioAssetRecord[];
  lots: LotRecord[];
  people: PortfolioPerson[];
  settingsPartial?: Partial<AppSettings>;
  priceCache: PriceCacheRecord[];
}

export interface StorageDiagnosticsReport {
  scannedAt: string;
  primaryDbName: string;
  primaryDbVersion: number;
  databases: IndexedDbDiagnostic[];
  localStorageKeys: LocalStorageKeyDiagnostic[];
  legacySources: DiscoveredLegacySource[];
  totalRecoverableAssets: number;
  totalRecoverableLots: number;
}

export function getTodayIsoSafe(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseSafeNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim().replace(/\s+/g, '');
    if (!trimmed) return fallback;
    // Handle Turkish/European decimal format like "1.250,50" or "34,50"
    let normalized = trimmed;
    if (trimmed.includes(',') && trimmed.includes('.')) {
      if (trimmed.lastIndexOf(',') > trimmed.lastIndexOf('.')) {
        normalized = trimmed.replace(/\./g, '').replace(',', '.');
      } else {
        normalized = trimmed.replace(/,/g, '');
      }
    } else if (trimmed.includes(',')) {
      normalized = trimmed.replace(',', '.');
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function normalizeIsoDate(value: unknown, fallback?: string): string {
  const defaultDate = fallback || getTodayIsoSafe();
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return defaultDate;
    const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoMatch) {
      return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
    }
    const trMatch = trimmed.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);
    if (trMatch) {
      return `${trMatch[3]}-${trMatch[2].padStart(2, '0')}-${trMatch[1].padStart(2, '0')}`;
    }
    const parsedMs = Date.parse(trimmed);
    if (Number.isFinite(parsedMs)) {
      return new Date(parsedMs).toISOString().slice(0, 10);
    }
  } else if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const ms = value > 1e11 ? value : value * 1000;
    const d = new Date(ms);
    if (Number.isFinite(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  } else if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return defaultDate;
}

export function normalizeIsoTimestamp(value: unknown, fallback?: string): string {
  const defaultTs = fallback || new Date().toISOString();
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  } else if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const ms = value > 1e11 ? value : value * 1000;
    const d = new Date(ms);
    if (Number.isFinite(d.getTime())) return d.toISOString();
  } else if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString();
  }
  return defaultTs;
}

function findCatalogMatch(
  catalogId?: string,
  symbol?: string,
  yahooSymbol?: string
): CatalogAsset | undefined {
  const cid = (catalogId || '').trim().toLowerCase();
  const sym = (symbol || '').trim().toUpperCase();
  const ySym = (yahooSymbol || '').trim().toUpperCase();

  if (cid) {
    const exactId = ASSET_CATALOG.find((c) => c.id.toLowerCase() === cid);
    if (exactId) return exactId;
  }
  if (sym) {
    const exactSym = ASSET_CATALOG.find((c) => c.symbol.toUpperCase() === sym);
    if (exactSym) return exactSym;
  }
  if (ySym) {
    const exactYahoo = ASSET_CATALOG.find(
      (c) => (c.yahooSymbol || '').toUpperCase() === ySym || c.symbol.toUpperCase() === ySym
    );
    if (exactYahoo) return exactYahoo;
  }
  return undefined;
}

function normalizeCategory(rawCategory: unknown, symbol: string, catalogMatch?: CatalogAsset): AssetCategory {
  if (rawCategory === 'currency' || rawCategory === 'metal' || rawCategory === 'stock') {
    return rawCategory;
  }
  if (typeof rawCategory === 'string') {
    const lower = rawCategory.trim().toLowerCase();
    if (/(fx|currency|doviz|döviz|fiat|nakit|cash|para)/.test(lower)) return 'currency';
    if (/(metal|gold|silver|altin|altın|gumus|gümüş|ziynet|emtia|commodity)/.test(lower)) {
      return 'metal';
    }
    if (/(stock|etf|hisse|equity|fund|fon|borsa|bist|nasdaq|share)/.test(lower)) return 'stock';
  }
  if (catalogMatch) return catalogMatch.category;
  const upper = symbol.toUpperCase();
  if (upper.startsWith('XAU') || upper.startsWith('XAG')) return 'metal';
  if (
    ['TRY', 'USD', 'EUR', 'GBP', 'CHF', 'JPY', 'CNY', 'RUB', 'CAD', 'AUD', 'SAR', 'AED'].includes(
      upper
    )
  ) {
    return 'currency';
  }
  return 'stock';
}

export function normalizePersonRecord(raw: unknown, index = 0): PortfolioPerson | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const idRaw = obj.id ?? obj.personId ?? obj.key ?? obj.uid;
  const nameRaw = obj.name ?? obj.label ?? obj.title ?? obj.fullName;
  const name = typeof nameRaw === 'string' && nameRaw.trim() ? nameRaw.trim() : '';
  const id =
    typeof idRaw === 'string' && idRaw.trim()
      ? idRaw.trim()
      : name
      ? index === 0
        ? DEFAULT_PERSON_ID
        : `person_legacy_${index}`
      : '';

  if (!id || !name) return null;

  const iconRaw = typeof obj.icon === 'string' ? (obj.icon as PersonIconId) : undefined;
  return {
    id,
    name,
    icon: iconRaw && VALID_PERSON_ICONS.has(iconRaw) ? iconRaw : undefined,
    createdAt: normalizeIsoTimestamp(obj.createdAt, DEFAULT_PORTFOLIO_PERSON.createdAt),
  };
}

export function normalizeLotRecord(
  raw: unknown,
  index = 0,
  fallbackAssetId?: string
): LotRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const assetIdRaw =
    obj.assetId ?? obj.asset_id ?? obj.investmentId ?? obj.holdingId ?? obj.parentId ?? fallbackAssetId;
  const assetId = typeof assetIdRaw === 'string' && assetIdRaw.trim() ? assetIdRaw.trim() : '';
  if (!assetId) return null;

  const idRaw = obj.id ?? obj.lotId ?? obj.uuid ?? obj._id;
  const quantity = Math.max(
    0,
    parseSafeNumber(
      obj.quantity ?? obj.qty ?? obj.amount ?? obj.count ?? obj.units ?? obj.grams ?? obj.shares,
      0
    )
  );

  let purchasePrice = Math.max(
    0,
    parseSafeNumber(
      obj.purchasePrice ?? obj.unitPrice ?? obj.buyPrice ?? obj.price ?? obj.avgPrice ?? obj.costPerUnit,
      0
    )
  );

  if (purchasePrice === 0 && quantity > 0) {
    const totalCost = parseSafeNumber(obj.totalCost ?? obj.totalAmount ?? obj.cost ?? obj.spent, 0);
    if (totalCost > 0) {
      purchasePrice = totalCost / quantity;
    }
  }

  const purchaseCurrencyRaw =
    obj.purchaseCurrency ?? obj.currency ?? obj.buyCurrency ?? obj.priceCurrency ?? 'TRY';
  const purchaseCurrency =
    typeof purchaseCurrencyRaw === 'string' && purchaseCurrencyRaw.trim()
      ? purchaseCurrencyRaw.trim().toUpperCase()
      : 'TRY';

  const commission = Math.max(0, parseSafeNumber(obj.commission ?? obj.fee ?? obj.fees, 0));

  const purchaseDate = normalizeIsoDate(
    obj.purchaseDate ?? obj.date ?? obj.buyDate ?? obj.boughtAt ?? obj.acquiredAt ?? obj.createdAt
  );
  const createdAt = normalizeIsoTimestamp(obj.createdAt, `${purchaseDate}T00:00:00.000Z`);
  const updatedAt = normalizeIsoTimestamp(obj.updatedAt, createdAt);

  const rawRates = obj.purchaseRatesSnapshot ?? obj.ratesSnapshot ?? obj.rates;
  const purchaseRatesSnapshot: Record<string, number> = {};
  if (rawRates && typeof rawRates === 'object' && !Array.isArray(rawRates)) {
    for (const [k, v] of Object.entries(rawRates as Record<string, unknown>)) {
      const n = parseSafeNumber(v, NaN);
      if (Number.isFinite(n) && n > 0) {
        purchaseRatesSnapshot[k.toUpperCase()] = n;
      }
    }
  }

  const noteRaw = obj.note ?? obj.notes ?? obj.description;
  const id =
    typeof idRaw === 'string' && idRaw.trim()
      ? idRaw.trim()
      : `lot_legacy_${assetId}_${purchaseDate}_${index}`;

  return {
    id,
    assetId,
    quantity,
    purchaseDate,
    purchasePrice,
    purchaseCurrency,
    commission,
    purchaseRatesSnapshot,
    ...(typeof noteRaw === 'string' && noteRaw.trim() ? { note: noteRaw.trim() } : {}),
    createdAt,
    updatedAt,
  };
}

interface NormalizedAssetCandidate {
  asset: PortfolioAssetRecord;
  embeddedLots: LotRecord[];
  flatQuantity: number;
  flatPurchasePrice: number;
  flatPurchaseCurrency: string;
  flatPurchaseDate: string;
  flatCommission: number;
  flatNote?: string;
}

export function normalizeAssetCandidate(
  raw: unknown,
  index = 0,
  fallbackPersonId = DEFAULT_PERSON_ID
): NormalizedAssetCandidate | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const catalogIdRaw = typeof obj.catalogId === 'string' ? obj.catalogId.trim() : '';
  const yahooSymbolRaw = typeof obj.yahooSymbol === 'string' ? obj.yahooSymbol.trim() : '';
  const symbolRaw =
    obj.symbol ?? obj.code ?? obj.ticker ?? obj.assetSymbol ?? obj.currency ?? catalogIdRaw;
  const symbolStr = typeof symbolRaw === 'string' ? symbolRaw.trim() : '';

  const catalogMatch = findCatalogMatch(catalogIdRaw, symbolStr, yahooSymbolRaw);
  const symbol = symbolStr || catalogMatch?.symbol || '';
  const nameRaw = obj.name ?? obj.title ?? obj.label;
  const name =
    typeof nameRaw === 'string' && nameRaw.trim()
      ? nameRaw.trim()
      : catalogMatch?.name || symbol;

  if (!symbol && !name) return null;

  const resolvedSymbol = symbol || name.toUpperCase().slice(0, 12);
  const category = normalizeCategory(obj.category ?? obj.type ?? obj.assetType, resolvedSymbol, catalogMatch);

  const idRaw = obj.id ?? obj.assetId ?? obj.uuid ?? obj._id;
  const id =
    typeof idRaw === 'string' && idRaw.trim()
      ? idRaw.trim()
      : `asset_legacy_${resolvedSymbol.toLowerCase().replace(/[^a-z0-9_-]/g, '')}_${index}`;

  const personIdRaw =
    obj.personId ?? obj.ownerId ?? obj.profileId ?? obj.userId ?? obj.portfolioId ?? obj.person;
  const personId =
    typeof personIdRaw === 'string' && personIdRaw.trim()
      ? personIdRaw.trim()
      : fallbackPersonId;

  const unitLabelRaw = obj.unitLabel ?? obj.unit;
  const unitLabel =
    typeof unitLabelRaw === 'string' && unitLabelRaw.trim()
      ? unitLabelRaw.trim()
      : catalogMatch?.unitLabel || (category === 'metal' ? 'Gram' : category === 'stock' ? 'Adet' : resolvedSymbol);

  const nativeCurrencyRaw = obj.nativeCurrency ?? obj.quoteCurrency ?? obj.currency;
  const nativeCurrency =
    typeof nativeCurrencyRaw === 'string' && nativeCurrencyRaw.trim()
      ? nativeCurrencyRaw.trim().toUpperCase()
      : catalogMatch?.nativeCurrency || (category === 'currency' ? resolvedSymbol.toUpperCase() : 'TRY');

  const colorRaw = obj.color;
  const color =
    typeof colorRaw === 'string' && colorRaw.trim()
      ? colorRaw.trim()
      : SLICE_PALETTE[index % SLICE_PALETTE.length];

  const pureGramsRaw = parseSafeNumber(obj.pureGramsPerUnit, NaN);
  const pureGramsPerUnit =
    Number.isFinite(pureGramsRaw) && pureGramsRaw > 0
      ? pureGramsRaw
      : catalogMatch?.pureGramsPerUnit;

  const metalTypeRaw = obj.metalType;
  const metalType: 'XAU' | 'XAG' | undefined =
    metalTypeRaw === 'XAU' || metalTypeRaw === 'XAG'
      ? metalTypeRaw
      : catalogMatch?.metalType ||
        (category === 'metal'
          ? resolvedSymbol.toUpperCase().includes('XAG') || name.toLowerCase().includes('gümüş')
            ? 'XAG'
            : 'XAU'
          : undefined);

  const manualPriceRaw = obj.manualPriceNative ?? obj.manualPrice ?? obj.customPrice;
  const parsedManual =
    manualPriceRaw === null
      ? null
      : manualPriceRaw !== undefined
      ? parseSafeNumber(manualPriceRaw, NaN)
      : undefined;

  const createdAt = normalizeIsoTimestamp(obj.createdAt);
  const updatedAt = normalizeIsoTimestamp(obj.updatedAt, createdAt);

  const asset: PortfolioAssetRecord = {
    id,
    personId,
    catalogId: catalogIdRaw || catalogMatch?.id || `custom-${category}-${resolvedSymbol.toLowerCase()}`,
    symbol: resolvedSymbol,
    name,
    category,
    unitLabel,
    nativeCurrency,
    color,
    ...(pureGramsPerUnit !== undefined ? { pureGramsPerUnit } : {}),
    ...(metalType !== undefined ? { metalType } : {}),
    ...(yahooSymbolRaw || catalogMatch?.yahooSymbol
      ? { yahooSymbol: yahooSymbolRaw || catalogMatch?.yahooSymbol }
      : {}),
    ...(parsedManual === null || (typeof parsedManual === 'number' && Number.isFinite(parsedManual) && parsedManual > 0)
      ? { manualPriceNative: parsedManual }
      : {}),
    createdAt,
    updatedAt,
  };

  // Check for embedded lots inside legacy asset objects (e.g., asset.lots / asset.purchases / asset.transactions)
  const embeddedRaw = Array.isArray(obj.lots)
    ? obj.lots
    : Array.isArray(obj.purchases)
    ? obj.purchases
    : Array.isArray(obj.transactions)
    ? obj.transactions
    : [];
  const embeddedLots: LotRecord[] = [];
  embeddedRaw.forEach((rawLot, lIdx) => {
    const norm = normalizeLotRecord(rawLot, lIdx, asset.id);
    if (norm) embeddedLots.push(norm);
  });

  const flatQuantity = Math.max(
    0,
    parseSafeNumber(obj.quantity ?? obj.qty ?? obj.amount ?? obj.totalQuantity ?? obj.balance, 0)
  );
  const flatPurchasePrice = Math.max(
    0,
    parseSafeNumber(obj.purchasePrice ?? obj.avgPrice ?? obj.buyPrice ?? obj.unitPrice ?? obj.costPrice, 0)
  );
  const flatPurchaseCurrencyRaw = obj.purchaseCurrency ?? obj.costCurrency ?? nativeCurrency;
  const flatPurchaseCurrency =
    typeof flatPurchaseCurrencyRaw === 'string' && flatPurchaseCurrencyRaw.trim()
      ? flatPurchaseCurrencyRaw.trim().toUpperCase()
      : nativeCurrency;
  const flatPurchaseDate = normalizeIsoDate(obj.purchaseDate ?? obj.buyDate ?? obj.date ?? createdAt);
  const flatCommission = Math.max(0, parseSafeNumber(obj.commission ?? obj.fee, 0));
  const flatNote = typeof obj.note === 'string' && obj.note.trim() ? obj.note.trim() : undefined;

  return {
    asset,
    embeddedLots,
    flatQuantity,
    flatPurchasePrice,
    flatPurchaseCurrency,
    flatPurchaseDate,
    flatCommission,
    flatNote,
  };
}

export function normalizeSettingsPartial(raw: unknown): Partial<AppSettings> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: Partial<AppSettings> = {};

  const defaultUnit = (obj.defaultBaseUnit ?? obj.baseCurrency ?? obj.baseUnit) as BaseUnitId | undefined;
  if (defaultUnit && VALID_BASE_UNITS.has(defaultUnit)) {
    out.defaultBaseUnit = defaultUnit;
  }

  const activeUnit = (obj.activeBaseUnit ?? defaultUnit) as BaseUnitId | undefined;
  if (activeUnit && VALID_BASE_UNITS.has(activeUnit)) {
    out.activeBaseUnit = activeUnit;
  }

  if (Array.isArray(obj.enabledBaseUnits)) {
    const cleanUnits = obj.enabledBaseUnits.filter(
      (u): u is BaseUnitId => typeof u === 'string' && VALID_BASE_UNITS.has(u as BaseUnitId)
    );
    if (cleanUnits.length > 0) out.enabledBaseUnits = Array.from(new Set(cleanUnits));
  }

  if (typeof obj.showInflation === 'boolean') out.showInflation = obj.showInflation;
  if (obj.inflationCurrency === 'EUR' || obj.inflationCurrency === 'USD' || obj.inflationCurrency === 'TRY') {
    out.inflationCurrency = obj.inflationCurrency;
  }
  const annualRate = parseSafeNumber(obj.annualInflationRate, NaN);
  if (Number.isFinite(annualRate)) out.annualInflationRate = annualRate;
  if (obj.inflationMode === 'source' || obj.inflationMode === 'annual' || obj.inflationMode === 'periodic') {
    out.inflationMode = obj.inflationMode;
  }
  const periodicRate = parseSafeNumber(obj.periodicInflationRate, NaN);
  if (Number.isFinite(periodicRate)) out.periodicInflationRate = periodicRate;
  if (typeof obj.inflationSourceMigrated === 'boolean') {
    out.inflationSourceMigrated = obj.inflationSourceMigrated;
  }

  if (
    obj.benchmarkType === 'none' ||
    obj.benchmarkType === 'gold' ||
    obj.benchmarkType === 'silver' ||
    obj.benchmarkType === 'eur' ||
    obj.benchmarkType === 'usd' ||
    obj.benchmarkType === 'try' ||
    obj.benchmarkType === 'stock_etf' ||
    obj.benchmarkType === 'gov_bond'
  ) {
    out.benchmarkType = obj.benchmarkType;
  }
  if (typeof obj.benchmarkStockSymbol === 'string' && obj.benchmarkStockSymbol.trim()) {
    out.benchmarkStockSymbol = obj.benchmarkStockSymbol.trim();
  }
  if (obj.benchmarkStockMode === 'symbol' || obj.benchmarkStockMode === 'annual_rate') {
    out.benchmarkStockMode = obj.benchmarkStockMode;
  }
  const benchStockRate = parseSafeNumber(obj.benchmarkStockAnnualRate, NaN);
  if (Number.isFinite(benchStockRate)) out.benchmarkStockAnnualRate = benchStockRate;
  const benchBondRate = parseSafeNumber(obj.benchmarkBondAnnualRate, NaN);
  if (Number.isFinite(benchBondRate)) out.benchmarkBondAnnualRate = benchBondRate;

  if (typeof obj.fxDataSource === 'string') out.fxDataSource = obj.fxDataSource as AppSettings['fxDataSource'];
  if (typeof obj.metalDataSource === 'string') {
    out.metalDataSource = obj.metalDataSource as AppSettings['metalDataSource'];
  }
  if (typeof obj.stockDataSource === 'string') {
    out.stockDataSource = obj.stockDataSource as AppSettings['stockDataSource'];
  }

  const watchedRaw = obj.watchedAssetIds ?? obj.watchlist;
  if (Array.isArray(watchedRaw)) {
    out.watchedAssetIds = watchedRaw.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
  }
  if (Array.isArray(obj.customWatchedStocks)) {
    out.customWatchedStocks = obj.customWatchedStocks.filter(
      (s): s is CatalogAsset => Boolean(s && typeof s === 'object' && typeof (s as CatalogAsset).symbol === 'string')
    );
  }

  const rawPeople = obj.portfolioPeople ?? obj.people ?? obj.persons ?? obj.profiles ?? obj.owners;
  if (Array.isArray(rawPeople)) {
    const normalizedPeople = rawPeople
      .map((p, idx) => normalizePersonRecord(p, idx))
      .filter((p): p is PortfolioPerson => p !== null);
    if (normalizedPeople.length > 0) {
      out.portfolioPeople = normalizedPeople;
    }
  }

  const rawPin = obj.portfolioPrivacyPin ?? obj.privacyPin ?? obj.pin ?? obj.passcode;
  const cleanPin = typeof rawPin === 'string' ? rawPin.replace(/\D/g, '') : '';
  const rawPrivacyMode = obj.portfolioPrivacyMode ?? obj.privacyMode;
  if (rawPrivacyMode === 'pin' && cleanPin.length === 6) {
    out.portfolioPrivacyMode = 'pin';
    out.portfolioPrivacyPin = cleanPin;
  } else if (rawPrivacyMode === 'none') {
    out.portfolioPrivacyMode = 'none';
    out.portfolioPrivacyPin = undefined;
  } else if (rawPrivacyMode === 'unset') {
    out.portfolioPrivacyMode = 'unset';
    out.portfolioPrivacyPin = undefined;
  } else if (cleanPin.length === 6) {
    out.portfolioPrivacyMode = 'pin';
    out.portfolioPrivacyPin = cleanPin;
  }

  if (obj.theme === 'dark' || obj.theme === 'light') {
    out.theme = obj.theme;
  }

  return out;
}

export function reconcilePortfolioRecords(
  rawAssets: unknown[],
  rawLots: unknown[],
  existingPeople: PortfolioPerson[] = [DEFAULT_PORTFOLIO_PERSON]
): {
  assets: PortfolioAssetRecord[];
  lots: LotRecord[];
  people: PortfolioPerson[];
  repairedCount: number;
} {
  let repairedCount = 0;
  const primaryPersonId = existingPeople[0]?.id || DEFAULT_PERSON_ID;

  const assetMap = new Map<string, PortfolioAssetRecord>();
  const candidateMeta = new Map<string, NormalizedAssetCandidate>();
  const lotMap = new Map<string, LotRecord>();

  rawAssets.forEach((raw, idx) => {
    const candidate = normalizeAssetCandidate(raw, idx, primaryPersonId);
    if (!candidate) return;
    if (!assetMap.has(candidate.asset.id)) {
      assetMap.set(candidate.asset.id, candidate.asset);
      candidateMeta.set(candidate.asset.id, candidate);
    }
    for (const embeddedLot of candidate.embeddedLots) {
      if (!lotMap.has(embeddedLot.id)) {
        lotMap.set(embeddedLot.id, embeddedLot);
        repairedCount += 1;
      }
    }
  });

  rawLots.forEach((raw, idx) => {
    const lot = normalizeLotRecord(raw, idx);
    if (!lot) return;
    if (!lotMap.has(lot.id)) {
      lotMap.set(lot.id, lot);
    }
  });

  // Ensure every flat legacy asset with quantity > 0 (and no separate lots) gets a fallback lot
  const lotAssetIds = new Set(Array.from(lotMap.values()).map((l) => l.assetId));
  for (const [assetId, meta] of candidateMeta.entries()) {
    if (!lotAssetIds.has(assetId) && meta.flatQuantity > 0) {
      const syntheticLot: LotRecord = {
        id: `lot_migrated_${assetId}`,
        assetId,
        quantity: meta.flatQuantity,
        purchaseDate: meta.flatPurchaseDate,
        purchasePrice: meta.flatPurchasePrice,
        purchaseCurrency: meta.flatPurchaseCurrency,
        commission: meta.flatCommission,
        purchaseRatesSnapshot: {},
        ...(meta.flatNote ? { note: meta.flatNote } : {}),
        createdAt: meta.asset.createdAt,
        updatedAt: meta.asset.updatedAt,
      };
      lotMap.set(syntheticLot.id, syntheticLot);
      lotAssetIds.add(assetId);
      repairedCount += 1;
    }
  }

  // Ensure no lot is orphaned if its asset record was missing in an older backup/store
  for (const lot of lotMap.values()) {
    if (!assetMap.has(lot.assetId)) {
      const fallbackCurrency = lot.purchaseCurrency || 'TRY';
      const match = findCatalogMatch(lot.assetId, fallbackCurrency);
      const recoveredAsset: PortfolioAssetRecord = {
        id: lot.assetId,
        personId: primaryPersonId,
        catalogId: match?.id || `recovered-${lot.assetId}`,
        symbol: match?.symbol || fallbackCurrency,
        name: match?.name || `Kurtarılan Varlık (${fallbackCurrency})`,
        category: match?.category || 'currency',
        unitLabel: match?.unitLabel || fallbackCurrency,
        nativeCurrency: match?.nativeCurrency || fallbackCurrency,
        color: SLICE_PALETTE[assetMap.size % SLICE_PALETTE.length],
        createdAt: lot.createdAt,
        updatedAt: lot.updatedAt,
      };
      assetMap.set(recoveredAsset.id, recoveredAsset);
      repairedCount += 1;
    }
  }

  // Preserve all person entries + recover any custom personId referenced by assets
  const peopleMap = new Map<string, PortfolioPerson>();
  for (const p of existingPeople) {
    if (p && p.id && p.name) {
      peopleMap.set(p.id, p);
    }
  }
  if (peopleMap.size === 0) {
    peopleMap.set(DEFAULT_PORTFOLIO_PERSON.id, DEFAULT_PORTFOLIO_PERSON);
  }

  for (const asset of assetMap.values()) {
    const pid = asset.personId || DEFAULT_PERSON_ID;
    if (!peopleMap.has(pid)) {
      if (pid === DEFAULT_PERSON_ID) {
        // Keep default person if assets explicitly point to 'default' and it was replaced
        peopleMap.set(DEFAULT_PORTFOLIO_PERSON.id, DEFAULT_PORTFOLIO_PERSON);
      } else {
        peopleMap.set(pid, {
          id: pid,
          name: `Portföy (${peopleMap.size + 1})`,
          icon: 'user',
          createdAt: asset.createdAt,
        });
        repairedCount += 1;
      }
    }
  }

  return {
    assets: Array.from(assetMap.values()),
    lots: Array.from(lotMap.values()),
    people: Array.from(peopleMap.values()),
    repairedCount,
  };
}

function readAllFromStore(db: IDBDatabase, storeName: string): Promise<unknown[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function openExistingDbReadonly(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(name);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function extractSettingsFromStoreRows(rows: unknown[]): Partial<AppSettings> {
  let merged: Partial<AppSettings> = {};
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const obj = row as Record<string, unknown>;
    if (obj.key === 'app_settings' && obj.value && typeof obj.value === 'object') {
      merged = { ...merged, ...normalizeSettingsPartial(obj.value) };
    } else if (obj.value && typeof obj.value === 'object') {
      merged = { ...normalizeSettingsPartial(obj.value), ...merged };
    } else {
      merged = { ...normalizeSettingsPartial(obj), ...merged };
    }
  }
  return merged;
}

function extractFromUnknownJsonBlob(
  parsed: unknown,
  sourceLabel: string
): DiscoveredLegacySource | null {
  if (!parsed || typeof parsed !== 'object') return null;

  const rawAssets: unknown[] = [];
  const rawLots: unknown[] = [];
  const rawPeople: unknown[] = [];
  const priceCache: PriceCacheRecord[] = [];
  let settingsPartial: Partial<AppSettings> | undefined;

  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (obj.assetId || obj.asset_id || obj.purchaseDate || obj.purchasePrice !== undefined) {
        rawLots.push(obj);
      } else if (obj.symbol || obj.ticker || obj.catalogId) {
        rawAssets.push(obj);
      }
    }
  } else {
    const obj = parsed as Record<string, unknown>;
    const assetLists = [obj.assets, obj.investments, obj.holdings, obj.portfolio, obj.varliklar];
    for (const list of assetLists) {
      if (Array.isArray(list)) rawAssets.push(...list);
    }
    const lotLists = [obj.lots, obj.transactions, obj.purchases, obj.entries];
    for (const list of lotLists) {
      if (Array.isArray(list)) rawLots.push(...list);
    }
    const peopleLists = [obj.portfolioPeople, obj.people, obj.persons, obj.profiles];
    for (const list of peopleLists) {
      if (Array.isArray(list)) rawPeople.push(...list);
    }
    if (Array.isArray(obj.priceCache)) {
      for (const c of obj.priceCache) {
        if (c && typeof c === 'object' && typeof (c as PriceCacheRecord).key === 'string') {
          priceCache.push(c as PriceCacheRecord);
        }
      }
    }
    if (obj.settings && typeof obj.settings === 'object') {
      settingsPartial = normalizeSettingsPartial(obj.settings);
    } else if (
      obj.defaultBaseUnit ||
      obj.portfolioPeople ||
      obj.portfolioPrivacyMode ||
      obj.watchedAssetIds
    ) {
      settingsPartial = normalizeSettingsPartial(obj);
    }
  }

  const normalizedPeople = rawPeople
    .map((p, i) => normalizePersonRecord(p, i))
    .filter((p): p is PortfolioPerson => p !== null);

  if (
    rawAssets.length === 0 &&
    rawLots.length === 0 &&
    normalizedPeople.length === 0 &&
    (!settingsPartial || Object.keys(settingsPartial).length === 0)
  ) {
    return null;
  }

  const reconciled = reconcilePortfolioRecords(
    rawAssets,
    rawLots,
    normalizedPeople.length > 0
      ? normalizedPeople
      : settingsPartial?.portfolioPeople || [DEFAULT_PORTFOLIO_PERSON]
  );

  if (
    reconciled.assets.length === 0 &&
    reconciled.lots.length === 0 &&
    normalizedPeople.length === 0
  ) {
    return null;
  }

  return {
    sourceType: 'localstorage',
    sourceLabel,
    assets: reconciled.assets,
    lots: reconciled.lots,
    people: reconciled.people,
    settingsPartial,
    priceCache,
  };
}

/**
 * Safely inspects ALL existing IndexedDB databases (via indexedDB.databases()) and
 * ALL LocalStorage keys in strict read-only mode — never deletes, modifies, or creates ghost DBs.
 */
export async function scanAllStorageDiagnostics(
  primaryDb: IDBDatabase | null
): Promise<StorageDiagnosticsReport> {
  const databases: IndexedDbDiagnostic[] = [];
  const legacySources: DiscoveredLegacySource[] = [];
  const localStorageKeys: LocalStorageKeyDiagnostic[] = [];

  const knownLsSet = new Set<string>(CURRENT_LOCAL_STORAGE_KEYS);

  // 1. Enumerate IndexedDB databases without creating any non-existent DB
  const dbList: Array<{ name: string; version?: number }> = [];
  if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
    try {
      const listed = await indexedDB.databases();
      for (const info of listed) {
        if (info.name) {
          dbList.push({ name: info.name, version: info.version });
        }
      }
    } catch {
      // Fallback below
    }
  }

  if (primaryDb && !dbList.some((d) => d.name === primaryDb.name)) {
    dbList.unshift({ name: primaryDb.name, version: primaryDb.version });
  }

  for (const info of dbList) {
    const isPrimary = info.name === PRIMARY_DB_NAME;
    const db = isPrimary && primaryDb ? primaryDb : await openExistingDbReadonly(info.name);
    if (!db) {
      databases.push({
        name: info.name,
        version: info.version || 0,
        isPrimary,
        stores: [],
        detectedAssetsCount: 0,
        detectedLotsCount: 0,
        detectedPeopleCount: 0,
        error: 'Veritabanı açılamadı',
      });
      continue;
    }

    try {
      const storeNames = Array.from(db.objectStoreNames);
      const storesDiag: StorageStoreDiagnostic[] = [];
      const rawAssets: unknown[] = [];
      const rawLots: unknown[] = [];
      const rawPeople: unknown[] = [];
      const priceCache: PriceCacheRecord[] = [];
      let settingsPartial: Partial<AppSettings> = {};

      for (const storeName of storeNames) {
        const rows = await readAllFromStore(db, storeName);
        storesDiag.push({ name: storeName, count: rows.length });
        const lower = storeName.toLowerCase();

        // Skip standard stores of the primary DB when collecting *legacy* sources,
        // EXCEPT non-standard extra stores inside the primary DB!
        const isPrimaryStandardStore =
          isPrimary &&
          (storeName === PRIMARY_STORES.ASSETS ||
            storeName === PRIMARY_STORES.LOTS ||
            storeName === PRIMARY_STORES.PRICE_CACHE ||
            storeName === PRIMARY_STORES.SETTINGS);

        if (ASSET_STORE_NAMES.has(lower)) {
          if (!isPrimaryStandardStore) rawAssets.push(...rows);
        } else if (LOT_STORE_NAMES.has(lower)) {
          if (!isPrimaryStandardStore) rawLots.push(...rows);
        } else if (PEOPLE_STORE_NAMES.has(lower)) {
          rawPeople.push(...rows);
        } else if (SETTINGS_STORE_NAMES.has(lower)) {
          if (!isPrimaryStandardStore) {
            settingsPartial = { ...settingsPartial, ...extractSettingsFromStoreRows(rows) };
          }
        } else if (PRICE_CACHE_STORE_NAMES.has(lower)) {
          if (!isPrimaryStandardStore) {
            for (const r of rows) {
              if (r && typeof r === 'object' && typeof (r as PriceCacheRecord).key === 'string') {
                priceCache.push(r as PriceCacheRecord);
              }
            }
          }
        } else if (!isPrimaryStandardStore && rows.length > 0) {
          // Heuristic inspection of unknown store names
          for (const r of rows) {
            if (!r || typeof r !== 'object') continue;
            const obj = r as Record<string, unknown>;
            if (obj.assetId || obj.purchaseDate) {
              rawLots.push(obj);
            } else if (obj.symbol || obj.ticker || obj.catalogId) {
              rawAssets.push(obj);
            }
          }
        }
      }

      let detectedAssetsCount = 0;
      let detectedLotsCount = 0;
      let detectedPeopleCount = 0;

      if (isPrimary) {
        const aStore = storesDiag.find((s) => s.name === PRIMARY_STORES.ASSETS);
        const lStore = storesDiag.find((s) => s.name === PRIMARY_STORES.LOTS);
        detectedAssetsCount = (aStore?.count || 0) + rawAssets.length;
        detectedLotsCount = (lStore?.count || 0) + rawLots.length;
        detectedPeopleCount = rawPeople.length;
      }

      if (rawAssets.length > 0 || rawLots.length > 0 || rawPeople.length > 0) {
        const normalizedPeople = rawPeople
          .map((p, i) => normalizePersonRecord(p, i))
          .filter((p): p is PortfolioPerson => p !== null);
        const reconciled = reconcilePortfolioRecords(
          rawAssets,
          rawLots,
          normalizedPeople.length > 0
            ? normalizedPeople
            : settingsPartial.portfolioPeople || [DEFAULT_PORTFOLIO_PERSON]
        );

        if (!isPrimary) {
          detectedAssetsCount = reconciled.assets.length;
          detectedLotsCount = reconciled.lots.length;
          detectedPeopleCount = reconciled.people.length;
        }

        if (reconciled.assets.length > 0 || reconciled.lots.length > 0 || normalizedPeople.length > 0) {
          legacySources.push({
            sourceType: 'indexeddb',
            sourceLabel: isPrimary
              ? `IndexedDB: ${db.name} (ek tablolar)`
              : `IndexedDB: ${db.name} (v${db.version})`,
            assets: reconciled.assets,
            lots: reconciled.lots,
            people: reconciled.people,
            settingsPartial: Object.keys(settingsPartial).length > 0 ? settingsPartial : undefined,
            priceCache,
          });
        }
      }

      databases.push({
        name: db.name,
        version: db.version,
        isPrimary,
        stores: storesDiag,
        detectedAssetsCount,
        detectedLotsCount,
        detectedPeopleCount,
      });
    } finally {
      if (!isPrimary) {
        try {
          db.close();
        } catch {
          // ignore
        }
      }
    }
  }

  // 2. Inspect LocalStorage keys (read-only)
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const totalKeys = window.localStorage.length;
      for (let i = 0; i < totalKeys; i++) {
        const key = window.localStorage.key(i);
        if (!key) continue;
        const val = window.localStorage.getItem(key) || '';
        const isKnownKey = knownLsSet.has(key);
        let detectedAssetsCount = 0;
        let detectedLotsCount = 0;
        let hasPortfolioData = false;

        // Only attempt JSON parse on values that look like JSON objects/arrays and aren't the 2048 game
        if (
          key !== 'md_portfoy_2048_state_v1' &&
          (val.startsWith('{') || val.startsWith('['))
        ) {
          try {
            const parsed = JSON.parse(val);
            const extracted = extractFromUnknownJsonBlob(parsed, `LocalStorage: ${key}`);
            if (extracted && (extracted.assets.length > 0 || extracted.lots.length > 0)) {
              hasPortfolioData = true;
              detectedAssetsCount = extracted.assets.length;
              detectedLotsCount = extracted.lots.length;
              legacySources.push(extracted);
            }
          } catch {
            // non-JSON value
          }
        }

        if (
          isKnownKey ||
          hasPortfolioData ||
          /(md_portfoy|md-portfoy|varlik|portfolio|asset|lot|yatirim)/i.test(key)
        ) {
          localStorageKeys.push({
            key,
            sizeBytes: val.length,
            hasPortfolioData,
            detectedAssetsCount,
            detectedLotsCount,
            isKnownKey,
          });
        }
      }
      localStorageKeys.sort((a, b) => a.key.localeCompare(b.key));
    } catch {
      // ignore storage errors
    }
  }

  const totalRecoverableAssets = legacySources.reduce((sum, s) => sum + s.assets.length, 0);
  const totalRecoverableLots = legacySources.reduce((sum, s) => sum + s.lots.length, 0);

  return {
    scannedAt: new Date().toISOString(),
    primaryDbName: PRIMARY_DB_NAME,
    primaryDbVersion: primaryDb?.version || PRIMARY_DB_VERSION,
    databases,
    localStorageKeys,
    legacySources,
    totalRecoverableAssets,
    totalRecoverableLots,
  };
}

export function buildDefaultMergedSettings(
  partial: Partial<AppSettings> | undefined
): AppSettings {
  if (!partial) return { ...DEFAULT_SETTINGS };
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    enabledBaseUnits:
      Array.isArray(partial.enabledBaseUnits) && partial.enabledBaseUnits.length > 0
        ? partial.enabledBaseUnits
        : DEFAULT_SETTINGS.enabledBaseUnits,
    portfolioPeople:
      Array.isArray(partial.portfolioPeople) && partial.portfolioPeople.length > 0
        ? partial.portfolioPeople
        : [DEFAULT_PORTFOLIO_PERSON],
  };
}

export function detectLegacyPrivacyFromLocalStorage(): {
  mode?: PortfolioPrivacyMode;
  pin?: string;
  hiddenFlag?: '0' | '1';
} {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const lsMode =
      window.localStorage.getItem('md_portfoy_privacy_mode') ||
      window.localStorage.getItem('varliklarim_privacy_mode');
    const lsPin = (
      window.localStorage.getItem('md_portfoy_privacy_pin') ||
      window.localStorage.getItem('varliklarim_privacy_pin') ||
      ''
    ).replace(/\D/g, '');
    const hiddenRaw = window.localStorage.getItem('md_portfoy_privacy_hidden');
    const hiddenFlag = hiddenRaw === '0' || hiddenRaw === '1' ? hiddenRaw : undefined;

    if (lsMode === 'pin' && lsPin.length === 6) {
      return { mode: 'pin', pin: lsPin, hiddenFlag };
    }
    if (lsMode === 'none') {
      return { mode: 'none', hiddenFlag };
    }
    if (lsPin.length === 6) {
      return { mode: 'pin', pin: lsPin, hiddenFlag };
    }
    return { hiddenFlag };
  } catch {
    return {};
  }
}
