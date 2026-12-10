export type AssetCategory = 'currency' | 'metal' | 'stock';

export type BaseUnitId =
  | 'XAU'
  | 'XAU-GR'
  | 'XAG-GR'
  | 'EUR'
  | 'USD'
  | 'TRY'
  | 'GBP'
  | 'CHF'
  | 'CNY'
  | 'RUB'
  | 'XAG';

export interface BaseUnitMeta {
  id: BaseUnitId;
  code: string;
  label: string;
  shortLabel: string;
  symbol: string;
  decimals: number;
  unitDecimals: number;
}

export interface CatalogAsset {
  id: string;
  symbol: string;
  name: string;
  shortName: string;
  category: AssetCategory;
  unitLabel: string;
  nativeCurrency: string;
  /** For metals: pure metal grams per 1 unit of this asset */
  pureGramsPerUnit?: number;
  metalType?: 'XAU' | 'XAG';
  exchange?: string;
  yahooSymbol?: string;
  isin?: string;
}

export type PersonIconId =
  | 'wallet'
  | 'user'
  | 'heart'
  | 'baby'
  | 'home'
  | 'briefcase'
  | 'graduation'
  | 'star';

export type PortfolioPrivacyMode = 'unset' | 'none' | 'pin';

export interface PortfolioPerson {
  id: string;
  name: string;
  icon?: PersonIconId;
  createdAt: string;
}

export interface PortfolioAssetRecord {
  id: string;
  /** Portfolio owner person ID; undefined maps to default primary person */
  personId?: string;
  catalogId: string;
  symbol: string;
  name: string;
  category: AssetCategory;
  unitLabel: string;
  nativeCurrency: string;
  color: string;
  pureGramsPerUnit?: number;
  metalType?: 'XAU' | 'XAG';
  yahooSymbol?: string;
  /** Optional user-overridden current unit price in nativeCurrency */
  manualPriceNative?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface LotRecord {
  id: string;
  assetId: string;
  quantity: number;
  /** ISO date string YYYY-MM-DD */
  purchaseDate: string;
  /** Unit price paid at purchase time, denominated in purchaseCurrency */
  purchasePrice: number;
  /** Currency code used for purchasePrice & commission (e.g. TRY, EUR, USD) */
  purchaseCurrency: string;
  /** Commission paid in purchaseCurrency */
  commission: number;
  /**
   * USD-based FX & metal rate snapshot on purchaseDate:
   * 1 USD = rate[CODE] units of CODE (e.g., TRY: 34.5, EUR: 0.92, XAU: 0.000375)
   */
  purchaseRatesSnapshot: Record<string, number>;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PriceCacheRecord {
  key: string;
  priceUsd: number;
  nativePrice?: number;
  nativeCurrency?: string;
  changePct24h?: number;
  effectiveDate?: string;
  source: string;
  fetchedAt: string;
}

export type BenchmarkType =
  | 'none'
  | 'gold'
  | 'silver'
  | 'eur'
  | 'usd'
  | 'try'
  | 'stock_etf'
  | 'gov_bond';

export type InflationCurrency = 'EUR' | 'USD' | 'TRY';

export type InflationMode = 'source' | 'annual' | 'periodic';

export type FxDataSource =
  | 'auto'
  | 'kapalicarsi'
  | 'tcmb'
  | 'truncgil'
  | 'frankfurter'
  | 'jsdelivr'
  | 'er-api';

export type MetalDataSource =
  | 'auto'
  | 'kapalicarsi'
  | 'truncgil'
  | 'gold-api'
  | 'jsdelivr'
  | 'yahoo';

export type StockDataSource = 'auto' | 'bist' | 'nasdaq' | 'tradingview' | 'tradegate' | 'yahoo';

export interface AppSettings {
  defaultBaseUnit: BaseUnitId;
  activeBaseUnit: BaseUnitId;
  enabledBaseUnits: BaseUnitId[];
  showInflation: boolean;
  /** Currency that the configured inflation rate applies to (EUR, USD, or TRY) */
  inflationCurrency: InflationCurrency;
  /** Percentage value, e.g. 3.5 for 3.5% */
  annualInflationRate: number;
  inflationMode: InflationMode;
  /** Periodic cumulative percentage if inflationMode === 'periodic' */
  periodicInflationRate: number;
  /** One-time migration marker for upgrading legacy settings to live source CPI */
  inflationSourceMigrated?: boolean;
  /** "Ne yerine ne alsaydım?" benchmark comparison selection */
  benchmarkType: BenchmarkType;
  /** Reference stock/ETF ticker when benchmarkType === 'stock_etf' */
  benchmarkStockSymbol: string;
  /** Whether stock/ETF benchmark uses live+historical symbol price or custom annual rate */
  benchmarkStockMode: 'symbol' | 'annual_rate';
  /** Custom annual return % for stock/ETF when using annual_rate mode or as offline fallback */
  benchmarkStockAnnualRate: number;
  /** User-defined annual return % for government bond benchmark */
  benchmarkBondAnnualRate: number;
  /** Preferred free FX market data provider */
  fxDataSource?: FxDataSource;
  /** Preferred free precious-metals (XAU/XAG) market data provider */
  metalDataSource?: MetalDataSource;
  /** Preferred free stock/ETF market data provider */
  stockDataSource?: StockDataSource;
  /** Catalog asset IDs followed by the user in the Watchlist tab */
  watchedAssetIds?: string[];
  /** Custom user-added stock/ETF symbols tracked in Markets/Watchlist */
  customWatchedStocks?: CatalogAsset[];
  /** Custom user-defined display order of portfolio asset IDs */
  portfolioAssetOrder?: string[];
  /** People / portfolio owners tracked in the Varlıklarım tab */
  portfolioPeople?: PortfolioPerson[];
  /** Privacy lock mode for the Varlıklarım tab ('unset' | 'none' | 'pin') */
  portfolioPrivacyMode?: PortfolioPrivacyMode;
  /** Simple 6-digit numeric PIN for hiding/showing Varlıklarım on device */
  portfolioPrivacyPin?: string;
  theme: 'dark' | 'light';
}

export interface PortfolioBackupPayload {
  schemaVersion: 1;
  app: 'VarliklarimPWA';
  exportedAt: string;
  settings: AppSettings;
  assets: PortfolioAssetRecord[];
  lots: LotRecord[];
  priceCache: PriceCacheRecord[];
}

export interface MarketRatesSnapshot {
  /** 1 USD = rates[CODE] */
  rates: Record<string, number>;
  /** 24h percentage change against USD (approx) */
  changes24h: Record<string, number>;
  /** Individual stock/ETF quotes keyed by yahooSymbol/symbol */
  stockQuotes: Record<
    string,
    {
      price: number;
      currency: string;
      changePct24h: number;
      effectiveDate: string;
      source: string;
      fetchedAt: string;
    }
  >;
  /**
   * Direct per-variety metal quotes (e.g. Kapalıçarşı Çeyrek, Yarım, Tam, Ata, 22 Ayar, Gram Altın)
   * keyed by catalog symbol (e.g. 'XAU-GR', 'XAU-CEYREK', 'XAG-GR').
   */
  metalQuotes?: Record<
    string,
    {
      priceTry?: number;
      buyTry?: number;
      sellTry?: number;
      priceUsd?: number;
      changePct24h?: number;
      source: string;
      fetchedAt: string;
    }
  >;
  /**
   * Historical benchmark stock/ETF close prices keyed by `${SYMBOL}:${YYYY-MM-DD}`
   * so lot-level "Ne yerine ne alsaydım?" calculations are instant and cached in IndexedDB.
   */
  benchmarkHistory?: Record<
    string,
    {
      price: number;
      currency: string;
      effectiveDate: string;
    }
  >;
  /**
   * Official annual CPI inflation rates (%) keyed by currency ('EUR' | 'USD' | 'TRY') and 4-digit year.
   * Fetched live from World Bank Open Data API (FP.CPI.TOTL.ZG) and cached in IndexedDB.
   */
  inflationRates?: Record<InflationCurrency, Record<number, number>>;
  inflationSource?: string;
  effectiveDate: string;
  source: string;
  fetchedAt: string;
  isCachedFallback: boolean;
}

export interface LotValuation {
  lot: LotRecord;
  /** Common normalized USD values */
  costUsd: number;
  currentValueUsd: number;
  profitLossUsd: number;
  /** Purchasing-power adjusted real value in USD: currentValueUsd / cumulativeInflationFactor */
  realValueUsd: number;
  inflationAdjustedCostUsd: number;
  /** Purchasing-power loss in USD: realValueUsd - currentValueUsd (<= 0 when inflation > 0) */
  inflationLossUsd: number;
  realProfitLossUsd: number;
  benchmarkValueUsd: number;
  benchmarkDiffUsd: number;
  /** Cumulative inflation factor from purchaseDate to today (e.g. 1.07 for 7% inflation) */
  cumulativeInflationFactor: number;
  /** Cumulative inflation percentage from purchaseDate to today (e.g. 7.0 for 7%) */
  cumulativeInflationPct: number;
  /** Display values converted linearly from USD into selected activeBaseUnit */
  costInBase: number;
  unitCostInBase: number;
  currentValueInBase: number;
  /** Real purchasing-power value of this lot in activeBaseUnit */
  realValueInBase: number;
  profitLossInBase: number;
  profitLossPct: number;
  inflationAdjustedCostInBase: number;
  /** Signed purchasing-power loss due to inflation: realValueInBase - currentValueInBase */
  inflationLossInBase: number;
  /** Unsigned magnitude of inflation erosion kept for compatibility */
  inflationDiffInBase: number;
  realProfitLossInBase: number;
  realProfitLossPct: number;
  /** Value today if same cost had been invested in selected benchmark on purchaseDate */
  benchmarkValueInBase: number;
  /** Difference: currentValueInBase - benchmarkValueInBase */
  benchmarkDiffInBase: number;
  /** Percentage difference vs benchmark */
  benchmarkDiffPct: number;
  /** True when historical benchmark price was missing for this lot's purchase date */
  benchmarkMissingData: boolean;
  /** Optional user-facing warning message when historical benchmark/FX data was missing */
  benchmarkWarning?: string;
  /** True when stock/ETF benchmark fell back to annual rate estimate */
  benchmarkIsEstimate: boolean;
  /** Holding duration in days */
  holdingDays: number;
  /** Non-empty when purchasePrice appears orders of magnitude off (e.g. total amount entered as unit price) */
  costAnomalyWarning?: string;
}

export interface AssetValuation {
  asset: PortfolioAssetRecord;
  lots: LotValuation[];
  totalQuantity: number;
  /** Common normalized USD totals */
  currentValueUsd: number;
  totalCostUsd: number;
  profitLossUsd: number;
  realValueUsd: number;
  inflationAdjustedCostUsd: number;
  inflationLossUsd: number;
  realProfitLossUsd: number;
  benchmarkValueUsd: number;
  benchmarkDiffUsd: number;
  /** Current unit price expressed in the selected base unit */
  currentUnitPriceInBase: number;
  /** Current unit price expressed in asset's native quote currency (or TRY/USD) */
  currentUnitPriceNative: number;
  nativeDisplayCurrency: string;
  /** 24h change percentage */
  changePct24h: number;
  /** Total current market value in selected base unit */
  currentValueInBase: number;
  /** Total real purchasing-power value in selected base unit */
  realValueInBase: number;
  /** Total cost basis in selected base unit */
  totalCostInBase: number;
  /** Net profit/loss in selected base unit */
  profitLossInBase: number;
  /** Net profit/loss percentage */
  profitLossPct: number;
  /** Portfolio share 0..100 */
  sharePct: number;
  /** Inflation-adjusted total cost basis */
  inflationAdjustedCostInBase: number;
  /** Signed purchasing-power loss due to inflation: realValueInBase - currentValueInBase */
  inflationLossInBase: number;
  /** Unsigned inflation erosion magnitude */
  inflationDiffInBase: number;
  /** Total real P/L in base unit */
  realProfitLossInBase: number;
  /** Total real P/L % */
  realProfitLossPct: number;
  /** Total value today if all lots had been invested in selected benchmark */
  benchmarkValueInBase: number;
  /** Total difference: currentValueInBase - benchmarkValueInBase */
  benchmarkDiffInBase: number;
  /** Total percentage difference vs benchmark */
  benchmarkDiffPct: number;
  /** True if any lot under this asset had missing historical benchmark data */
  hasBenchmarkWarning: boolean;
  benchmarkWarningText?: string;
  /** True if any lot under this asset has an implausible unit purchase price */
  hasCostAnomaly?: boolean;
  /** Weighted average unit purchase price in selected base unit (totalCostInBase / totalQuantity) */
  avgUnitCostInBase: number;
  priceSource: string;
  isManualPrice: boolean;
}

export interface PortfolioSelfCheck {
  ok: boolean;
  checks: {
    valueSumOk: boolean;
    nominalPlSumOk: boolean;
    realPlSumOk: boolean;
    shareSumOk: boolean;
    finiteOk: boolean;
  };
  issues: string[];
}
