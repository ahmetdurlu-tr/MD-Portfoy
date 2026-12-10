import {
  AppSettings,
  BaseUnitId,
  BaseUnitMeta,
  BenchmarkType,
  CatalogAsset,
  FxDataSource,
  MetalDataSource,
  StockDataSource,
} from '../types/portfolio';

export const TROY_OZ_TO_GRAM = 31.1034768;

export const BENCHMARK_OPTIONS: Array<{
  id: BenchmarkType;
  label: string;
  shortLabel: string;
  diffLabel: string;
  description: string;
}> = [
  {
    id: 'none',
    label: 'Kapalı (Gösterme)',
    shortLabel: 'Kapalı',
    diffLabel: '',
    description: 'Sadece nominal kâr/zarar gösterilir.',
  },
  {
    id: 'gold',
    label: 'Altın (XAU / Gram Altın)',
    shortLabel: 'Altın',
    diffLabel: 'Altına göre fark',
    description: 'Alım tarihinde aynı tutarla altın alınsaydı oluşacak fark.',
  },
  {
    id: 'silver',
    label: 'Gümüş (XAG / Gram Gümüş)',
    shortLabel: 'Gümüş',
    diffLabel: 'Gümüşe göre fark',
    description: 'Alım tarihinde aynı tutarla gümüş alınsaydı oluşacak fark.',
  },
  {
    id: 'eur',
    label: 'EUR (Euro)',
    shortLabel: 'EUR',
    diffLabel: 'EUR’ya göre fark',
    description: 'Alım tarihinde aynı tutarla Euro alınsaydı oluşacak fark.',
  },
  {
    id: 'usd',
    label: 'USD (ABD Doları)',
    shortLabel: 'USD',
    diffLabel: 'USD’ye göre fark',
    description: 'Alım tarihinde aynı tutarla ABD Doları alınsaydı oluşacak fark.',
  },
  {
    id: 'try',
    label: 'TRY (Türk Lirası)',
    shortLabel: 'TRY',
    diffLabel: 'TRY’ye göre fark',
    description: 'Alım tarihinde aynı tutar Türk Lirasında kalsaydı oluşacak fark.',
  },
  {
    id: 'stock_etf',
    label: 'Hisse / ETF',
    shortLabel: 'Hisse/ETF',
    diffLabel: 'Hisse/ETF’ye göre fark',
    description: 'Seçili referans hisse/ETF veya yıllık getiri oranına göre fark.',
  },
  {
    id: 'gov_bond',
    label: 'Devlet Tahvili',
    shortLabel: 'Tahvil',
    diffLabel: 'Devlet Tahviline göre fark',
    description: 'Tanımlanan yıllık getiri (%) oranına göre tahvil kıyası.',
  },
];

export const BENCHMARK_STOCK_PRESETS = [
  'VWCE.DE',
  'VOO',
  'SPY',
  'QQQ',
  'THYAO.IS',
  'GLDTR.IS',
] as const;

export function getBenchmarkDiffLabel(settings: AppSettings): string {
  switch (settings.benchmarkType) {
    case 'none':
      return '';
    case 'gold':
      return 'Altına göre fark';
    case 'silver':
      return 'Gümüşe göre fark';
    case 'eur':
      return 'EUR’ya göre fark';
    case 'usd':
      return 'USD’ye göre fark';
    case 'try':
      return 'TRY’ye göre fark';
    case 'stock_etf':
      return settings.benchmarkStockMode === 'symbol' && settings.benchmarkStockSymbol.trim()
        ? `${settings.benchmarkStockSymbol.trim().toUpperCase()} kıyas farkı`
        : `Hisse/ETF (%${settings.benchmarkStockAnnualRate}) farkı`;
    case 'gov_bond':
      return `Tahvile (%${settings.benchmarkBondAnnualRate}) göre fark`;
  }
}

export function getBenchmarkShortName(settings: AppSettings): string {
  switch (settings.benchmarkType) {
    case 'none':
      return 'Kapalı';
    case 'gold':
      return 'Altın';
    case 'silver':
      return 'Gümüş';
    case 'eur':
      return 'EUR';
    case 'usd':
      return 'USD';
    case 'try':
      return 'TRY';
    case 'stock_etf':
      return settings.benchmarkStockMode === 'symbol' && settings.benchmarkStockSymbol.trim()
        ? settings.benchmarkStockSymbol.trim().toUpperCase()
        : `Hisse/ETF (%${settings.benchmarkStockAnnualRate})`;
    case 'gov_bond':
      return `Devlet Tahvili (%${settings.benchmarkBondAnnualRate})`;
  }
}

export const SLICE_PALETTE = [
  '#D4A853', // Signature Gold
  '#3B82F6', // Royal Steel Blue
  '#10B981', // Emerald
  '#8B5CF6', // Violet
  '#F97316', // Warm Amber-Orange
  '#06B6D4', // Cyan
  '#EC4899', // Rose
  '#6366F1', // Indigo
  '#14B8A6', // Teal
  '#EAB308', // Bright Gold
  '#A855F7', // Purple
  '#64748B', // Slate Silver
];

export const BASE_UNITS: Record<BaseUnitId, BaseUnitMeta> = {
  XAU: {
    id: 'XAU',
    code: 'XAU',
    label: 'Ons Altın (XAU)',
    shortLabel: 'Ons Altın',
    symbol: 'oz',
    decimals: 4,
    unitDecimals: 4,
  },
  'XAU-GR': {
    id: 'XAU-GR',
    code: 'XAU-GR',
    label: 'Gram Altın (XAU-GR)',
    shortLabel: 'Gr Altın',
    symbol: 'gr Au',
    decimals: 2,
    unitDecimals: 3,
  },
  'XAG-GR': {
    id: 'XAG-GR',
    code: 'XAG-GR',
    label: 'Gram Gümüş (XAG-GR)',
    shortLabel: 'Gr Gümüş',
    symbol: 'gr Ag',
    decimals: 2,
    unitDecimals: 2,
  },
  EUR: {
    id: 'EUR',
    code: 'EUR',
    label: 'Euro (EUR)',
    shortLabel: 'EUR',
    symbol: '€',
    decimals: 2,
    unitDecimals: 4,
  },
  USD: {
    id: 'USD',
    code: 'USD',
    label: 'ABD Doları (USD)',
    shortLabel: 'USD',
    symbol: '$',
    decimals: 2,
    unitDecimals: 4,
  },
  TRY: {
    id: 'TRY',
    code: 'TRY',
    label: 'Türk Lirası (TRY)',
    shortLabel: 'TRY',
    symbol: '₺',
    decimals: 2,
    unitDecimals: 2,
  },
  GBP: {
    id: 'GBP',
    code: 'GBP',
    label: 'İngiliz Sterlini (GBP)',
    shortLabel: 'GBP',
    symbol: '£',
    decimals: 2,
    unitDecimals: 4,
  },
  CHF: {
    id: 'CHF',
    code: 'CHF',
    label: 'İsviçre Frangı (CHF)',
    shortLabel: 'CHF',
    symbol: 'CHF',
    decimals: 2,
    unitDecimals: 4,
  },
  XAG: {
    id: 'XAG',
    code: 'XAG',
    label: 'Ons Gümüş (XAG)',
    shortLabel: 'Ons Gümüş',
    symbol: 'oz Ag',
    decimals: 2,
    unitDecimals: 3,
  },
};

export const ALL_BASE_UNIT_IDS: BaseUnitId[] = [
  'XAU',
  'XAU-GR',
  'XAG-GR',
  'EUR',
  'USD',
  'TRY',
  'GBP',
  'CHF',
  'XAG',
];

export const INFLATION_CURRENCIES = ['EUR', 'USD', 'TRY'] as const;

export const FX_SOURCE_OPTIONS: Array<{
  id: FxDataSource;
  label: string;
  description: string;
}> = [
  {
    id: 'auto',
    label: 'Otomatik (ECB + Currency API)',
    description: 'Avrupa Merkez Bankası öncelikli, eksik kurlar Currency API ile tamamlanır.',
  },
  {
    id: 'kapalicarsi',
    label: 'Kapalıçarşı · Serbest Piyasa Döviz (Ücretsiz · TR)',
    description: 'İstanbul Kapalıçarşı canlı serbest piyasa döviz alış/satış kurları (Bigpara yedekli, anahtarsız).',
  },
  {
    id: 'tcmb',
    label: 'TCMB · Merkez Bankası (Ücretsiz · TR)',
    description: 'Türkiye Cumhuriyet Merkez Bankası resmi günlük döviz satış kurları.',
  },
  {
    id: 'truncgil',
    label: 'Truncgil Finans · TR Serbest Piyasa (Ücretsiz)',
    description: 'Türkiye serbest piyasa canlı döviz satış kurları (anahtarsız).',
  },
  {
    id: 'frankfurter',
    label: 'ECB / Frankfurter (Ücretsiz)',
    description: 'Avrupa Merkez Bankası resmi günlük döviz kurları (anahtarsız).',
  },
  {
    id: 'jsdelivr',
    label: 'Currency API / jsDelivr (Ücretsiz)',
    description: '150+ döviz kuru sağlayan açık kaynak CDN veri servisi.',
  },
  {
    id: 'er-api',
    label: 'ExchangeRate-API (Ücretsiz)',
    description: '160+ para birimi için ücretsiz açık erişimli günlük döviz kurları.',
  },
];

export const METAL_SOURCE_OPTIONS: Array<{
  id: MetalDataSource;
  label: string;
  description: string;
}> = [
  {
    id: 'auto',
    label: 'Otomatik (Gold-API + Currency API)',
    description: 'Canlı spot altın/gümüş ons fiyatı, yedekli çalışır.',
  },
  {
    id: 'kapalicarsi',
    label: 'Kapalıçarşı · Altın & Gümüş (Ücretsiz · TR)',
    description: 'Kapalıçarşı canlı Gram, Çeyrek, Yarım, Tam, Ata, 22/18/14 Ayar altın ve gümüş alış/satış fiyatları.',
  },
  {
    id: 'truncgil',
    label: 'Truncgil Finans · TR Altın & Gümüş (Ücretsiz)',
    description: 'Türkiye serbest piyasa gram altın, ziynet ve gram gümüş satış fiyatları.',
  },
  {
    id: 'gold-api',
    label: 'Gold-API.com (Ücretsiz)',
    description: 'Canlı uluslararası spot XAU / XAG ons fiyatı.',
  },
  {
    id: 'jsdelivr',
    label: 'Currency API / jsDelivr (Ücretsiz)',
    description: 'Günlük XAU ve XAG spot ons kurları.',
  },
  {
    id: 'yahoo',
    label: 'Yahoo Finance · GC=F / SI=F (Ücretsiz)',
    description: 'COMEX uluslararası altın ve gümüş piyasa fiyatları.',
  },
];

export const STOCK_SOURCE_OPTIONS: Array<{
  id: StockDataSource;
  label: string;
  description: string;
}> = [
  {
    id: 'auto',
    label: 'Otomatik (BIST + TradingView + Tradegate)',
    description: 'Borsa İstanbul (BIST), ABD ve Avrupa (XETRA) hisseleri için hızlı ve yedekli ücretsiz canlı fiyat.',
  },
  {
    id: 'bist',
    label: 'Borsa İstanbul · BIST (Ücretsiz · TR)',
    description: 'TC Borsa İstanbul (BIST) hisse senetleri ve altın/gümüş BYF’leri için canlı TL piyasa verisi (global hisseler yedekli).',
  },
  {
    id: 'nasdaq',
    label: 'NASDAQ (Ücretsiz · ABD Teknoloji & ETF)',
    description: 'NASDAQ borsası (AAPL, MSFT, NVDA, TSLA, AMZN, GOOGL, META, QQQ vb.) için canlı USD piyasa verisi (diğer hisseler yedekli).',
  },
  {
    id: 'tradingview',
    label: 'TradingView Scanner (Ücretsiz · Global & BIST)',
    description: 'NASDAQ, NYSE, XETRA ve BIST hisseleri/ETF’leri için tek istekte canlı fiyat (anahtarsız).',
  },
  {
    id: 'tradegate',
    label: 'Tradegate Exchange (Ücretsiz · Avrupa/Global EUR)',
    description: 'Almanya Tradegate borsası canlı alış/satış ve son işlem fiyatları (EUR, anahtarsız).',
  },
  {
    id: 'yahoo',
    label: 'Yahoo Finance (Ücretsiz)',
    description: 'Uluslararası hisse ve ETF piyasa verileri (proxy/tarayıcı desteği gerektirir).',
  },
];

export const DEFAULT_PERSON_ID = 'default';

export const DEFAULT_PORTFOLIO_PERSON = {
  id: DEFAULT_PERSON_ID,
  name: 'Ana Portföy',
  icon: 'wallet' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
};

export const DEFAULT_SETTINGS: AppSettings = {
  defaultBaseUnit: 'EUR',
  activeBaseUnit: 'EUR',
  enabledBaseUnits: ['XAU', 'XAU-GR', 'XAG-GR', 'EUR', 'USD', 'TRY'],
  showInflation: true,
  inflationCurrency: 'EUR',
  annualInflationRate: 3.5,
  inflationMode: 'source',
  periodicInflationRate: 7.0,
  inflationSourceMigrated: true,
  benchmarkType: 'none',
  benchmarkStockSymbol: 'VWCE.DE',
  benchmarkStockMode: 'symbol',
  benchmarkStockAnnualRate: 10.0,
  benchmarkBondAnnualRate: 35.0,
  fxDataSource: 'auto',
  metalDataSource: 'auto',
  stockDataSource: 'auto',
  watchedAssetIds: [],
  customWatchedStocks: [],
  portfolioPeople: [DEFAULT_PORTFOLIO_PERSON],
  portfolioPrivacyMode: 'unset',
  theme: 'dark',
};

export const PURCHASE_CURRENCIES = ['TRY', 'EUR', 'USD', 'GBP', 'CHF', 'JPY'] as const;

export const ASSET_CATALOG: CatalogAsset[] = [
  // ===================== DÖVİZ (CURRENCIES) =====================
  {
    id: 'fx-EUR',
    symbol: 'EUR',
    name: 'Euro',
    shortName: 'EUR',
    category: 'currency',
    unitLabel: 'EUR',
    nativeCurrency: 'EUR',
  },
  {
    id: 'fx-USD',
    symbol: 'USD',
    name: 'ABD Doları',
    shortName: 'USD',
    category: 'currency',
    unitLabel: 'USD',
    nativeCurrency: 'USD',
  },
  {
    id: 'fx-TRY',
    symbol: 'TRY',
    name: 'Türk Lirası',
    shortName: 'TRY',
    category: 'currency',
    unitLabel: 'TRY',
    nativeCurrency: 'TRY',
  },
  {
    id: 'fx-CHF',
    symbol: 'CHF',
    name: 'İsviçre Frangı',
    shortName: 'CHF',
    category: 'currency',
    unitLabel: 'CHF',
    nativeCurrency: 'CHF',
  },
  {
    id: 'fx-GBP',
    symbol: 'GBP',
    name: 'İngiliz Sterlini',
    shortName: 'GBP',
    category: 'currency',
    unitLabel: 'GBP',
    nativeCurrency: 'GBP',
  },
  {
    id: 'fx-JPY',
    symbol: 'JPY',
    name: 'Japon Yeni',
    shortName: 'JPY',
    category: 'currency',
    unitLabel: 'JPY',
    nativeCurrency: 'JPY',
  },
  {
    id: 'fx-CAD',
    symbol: 'CAD',
    name: 'Kanada Doları',
    shortName: 'CAD',
    category: 'currency',
    unitLabel: 'CAD',
    nativeCurrency: 'CAD',
  },
  {
    id: 'fx-AUD',
    symbol: 'AUD',
    name: 'Avustralya Doları',
    shortName: 'AUD',
    category: 'currency',
    unitLabel: 'AUD',
    nativeCurrency: 'AUD',
  },
  {
    id: 'fx-SEK',
    symbol: 'SEK',
    name: 'İsveç Kronu',
    shortName: 'SEK',
    category: 'currency',
    unitLabel: 'SEK',
    nativeCurrency: 'SEK',
  },
  {
    id: 'fx-NOK',
    symbol: 'NOK',
    name: 'Norveç Kronu',
    shortName: 'NOK',
    category: 'currency',
    unitLabel: 'NOK',
    nativeCurrency: 'NOK',
  },
  {
    id: 'fx-DKK',
    symbol: 'DKK',
    name: 'Danimarka Kronu',
    shortName: 'DKK',
    category: 'currency',
    unitLabel: 'DKK',
    nativeCurrency: 'DKK',
  },
  {
    id: 'fx-SAR',
    symbol: 'SAR',
    name: 'Suudi Riyali',
    shortName: 'SAR',
    category: 'currency',
    unitLabel: 'SAR',
    nativeCurrency: 'SAR',
  },
  {
    id: 'fx-AED',
    symbol: 'AED',
    name: 'BAE Dirhemi',
    shortName: 'AED',
    category: 'currency',
    unitLabel: 'AED',
    nativeCurrency: 'AED',
  },

  // ===================== ALTIN & GÜMÜŞ (METALS) =====================
  {
    id: 'metal-XAU-GR',
    symbol: 'XAU-GR',
    name: 'Gram Altın (24 Ayar)',
    shortName: 'Gr Altın',
    category: 'metal',
    unitLabel: 'gr',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 1.0,
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-HAS',
    symbol: 'XAU-HAS',
    name: 'Has Altın (999.9)',
    shortName: 'Has Altın',
    category: 'metal',
    unitLabel: 'gr',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 0.9999,
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-KULCE',
    symbol: 'XAU-KULCE',
    name: 'Külçe Altın (995)',
    shortName: 'Külçe Altın',
    category: 'metal',
    unitLabel: 'gr',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 0.995,
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU',
    symbol: 'XAU',
    name: 'Ons Altın (Troy Oz)',
    shortName: 'Ons Altın',
    category: 'metal',
    unitLabel: 'ons',
    nativeCurrency: 'USD',
    pureGramsPerUnit: TROY_OZ_TO_GRAM,
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-22',
    symbol: 'XAU-22',
    name: '22 Ayar Altın',
    shortName: '22 Ayar',
    category: 'metal',
    unitLabel: 'gr',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 0.916,
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-18',
    symbol: 'XAU-18',
    name: '18 Ayar Altın',
    shortName: '18 Ayar',
    category: 'metal',
    unitLabel: 'gr',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 0.75,
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-14',
    symbol: 'XAU-14',
    name: '14 Ayar Altın',
    shortName: '14 Ayar',
    category: 'metal',
    unitLabel: 'gr',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 0.585,
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-CEYREK',
    symbol: 'XAU-CEYREK',
    name: 'Çeyrek Altın',
    shortName: 'Çeyrek',
    category: 'metal',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 1.754 * 0.916, // 1.606664g pure gold
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-YARIM',
    symbol: 'XAU-YARIM',
    name: 'Yarım Altın',
    shortName: 'Yarım',
    category: 'metal',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 3.508 * 0.916, // 3.213328g pure gold
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-TAM',
    symbol: 'XAU-TAM',
    name: 'Tam Altın (Ziynet)',
    shortName: 'Tam Altın',
    category: 'metal',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 7.016 * 0.916, // 6.426656g pure gold
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-GREMSE',
    symbol: 'XAU-GREMSE',
    name: 'Gremse Altın',
    shortName: 'Gremse',
    category: 'metal',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 17.54 * 0.916, // 16.06664g pure gold
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-ATA',
    symbol: 'XAU-ATA',
    name: 'Ata Altın (Cumhuriyet)',
    shortName: 'Ata Altın',
    category: 'metal',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 7.216 * 0.916, // 6.609856g pure gold
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-RESAT',
    symbol: 'XAU-RESAT',
    name: 'Reşat Altın',
    shortName: 'Reşat',
    category: 'metal',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 7.2 * 0.916, // 6.5952g pure gold
    metalType: 'XAU',
  },
  {
    id: 'metal-XAU-HAMIT',
    symbol: 'XAU-HAMIT',
    name: 'Hamit Altın',
    shortName: 'Hamit',
    category: 'metal',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 7.2 * 0.916, // 6.5952g pure gold
    metalType: 'XAU',
  },
  {
    id: 'metal-XAG-GR',
    symbol: 'XAG-GR',
    name: 'Gram Gümüş',
    shortName: 'Gr Gümüş',
    category: 'metal',
    unitLabel: 'gr',
    nativeCurrency: 'TRY',
    pureGramsPerUnit: 1.0,
    metalType: 'XAG',
  },
  {
    id: 'metal-XAG',
    symbol: 'XAG',
    name: 'Ons Gümüş (Troy Oz)',
    shortName: 'Ons Gümüş',
    category: 'metal',
    unitLabel: 'ons',
    nativeCurrency: 'USD',
    pureGramsPerUnit: TROY_OZ_TO_GRAM,
    metalType: 'XAG',
  },

  // ===================== HİSSE & ETF — BORSA İSTANBUL (BIST) =====================
  {
    id: 'stock-THYAO.IS',
    symbol: 'THYAO.IS',
    name: 'Türk Hava Yolları',
    shortName: 'THYAO',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'THYAO.IS',
  },
  {
    id: 'stock-ASELS.IS',
    symbol: 'ASELS.IS',
    name: 'Aselsan Elektronik',
    shortName: 'ASELS',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'ASELS.IS',
  },
  {
    id: 'stock-GARAN.IS',
    symbol: 'GARAN.IS',
    name: 'Garanti BBVA',
    shortName: 'GARAN',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'GARAN.IS',
  },
  {
    id: 'stock-KCHOL.IS',
    symbol: 'KCHOL.IS',
    name: 'Koç Holding',
    shortName: 'KCHOL',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'KCHOL.IS',
  },
  {
    id: 'stock-TUPRS.IS',
    symbol: 'TUPRS.IS',
    name: 'Tüpraş Petrol Rafinerileri',
    shortName: 'TUPRS',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'TUPRS.IS',
  },
  {
    id: 'stock-BIMAS.IS',
    symbol: 'BIMAS.IS',
    name: 'BİM Birleşik Mağazalar',
    shortName: 'BIMAS',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'BIMAS.IS',
  },
  {
    id: 'stock-AKBNK.IS',
    symbol: 'AKBNK.IS',
    name: 'Akbank',
    shortName: 'AKBNK',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'AKBNK.IS',
  },
  {
    id: 'stock-EREGL.IS',
    symbol: 'EREGL.IS',
    name: 'Ereğli Demir ve Çelik (Erdemir)',
    shortName: 'EREGL',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'EREGL.IS',
  },
  {
    id: 'stock-SISE.IS',
    symbol: 'SISE.IS',
    name: 'Şişecam',
    shortName: 'SISE',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'SISE.IS',
  },
  {
    id: 'stock-SAHOL.IS',
    symbol: 'SAHOL.IS',
    name: 'Sabancı Holding',
    shortName: 'SAHOL',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'SAHOL.IS',
  },
  {
    id: 'stock-TCELL.IS',
    symbol: 'TCELL.IS',
    name: 'Turkcell İletişim',
    shortName: 'TCELL',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'TCELL.IS',
  },
  {
    id: 'stock-FROTO.IS',
    symbol: 'FROTO.IS',
    name: 'Ford Otosan',
    shortName: 'FROTO',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'FROTO.IS',
  },
  {
    id: 'stock-YKBNK.IS',
    symbol: 'YKBNK.IS',
    name: 'Yapı Kredi Bankası',
    shortName: 'YKBNK',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'YKBNK.IS',
  },
  {
    id: 'stock-ISCTR.IS',
    symbol: 'ISCTR.IS',
    name: 'Türkiye İş Bankası (C)',
    shortName: 'ISCTR',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'ISCTR.IS',
  },
  {
    id: 'stock-MGROS.IS',
    symbol: 'MGROS.IS',
    name: 'Migros Ticaret',
    shortName: 'MGROS',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'MGROS.IS',
  },
  {
    id: 'stock-PGSUS.IS',
    symbol: 'PGSUS.IS',
    name: 'Pegasus Hava Taşımacılığı',
    shortName: 'PGSUS',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'PGSUS.IS',
  },
  {
    id: 'stock-TOASO.IS',
    symbol: 'TOASO.IS',
    name: 'Tofaş Türk Otomobil',
    shortName: 'TOASO',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'TOASO.IS',
  },
  {
    id: 'stock-TAVHL.IS',
    symbol: 'TAVHL.IS',
    name: 'TAV Havalimanları',
    shortName: 'TAVHL',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'TAVHL.IS',
  },
  {
    id: 'stock-PETKM.IS',
    symbol: 'PETKM.IS',
    name: 'Petkim Petrokimya',
    shortName: 'PETKM',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'PETKM.IS',
  },
  {
    id: 'stock-SASA.IS',
    symbol: 'SASA.IS',
    name: 'Sasa Polyester',
    shortName: 'SASA',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST',
    yahooSymbol: 'SASA.IS',
  },
  {
    id: 'stock-GLDTR.IS',
    symbol: 'GLDTR.IS',
    name: 'QNB Altın BYF (GOLDIST)',
    shortName: 'GLDTR',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST ETF',
    yahooSymbol: 'GLDTR.IS',
  },
  {
    id: 'stock-ZGOLD.IS',
    symbol: 'ZGOLD.IS',
    name: 'Ziraat Portföy Altın Katılım BYF',
    shortName: 'ZGOLD',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST ETF',
    yahooSymbol: 'ZGOLD.IS',
  },
  {
    id: 'stock-GMSTR.IS',
    symbol: 'GMSTR.IS',
    name: 'QNB Gümüş BYF (GMSTR)',
    shortName: 'GMSTR',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'TRY',
    exchange: 'BIST ETF',
    yahooSymbol: 'GMSTR.IS',
  },

  // ===================== HİSSE & ETF — XETRA (.DE) =====================
  {
    id: 'stock-VWCE.DE',
    symbol: 'VWCE.DE',
    name: 'Vanguard FTSE All-World ETF',
    shortName: 'VWCE.DE',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'EUR',
    exchange: 'XETRA',
    yahooSymbol: 'VWCE.DE',
    isin: 'IE00BK5BQT80',
  },
  {
    id: 'stock-EUNL.DE',
    symbol: 'EUNL.DE',
    name: 'iShares Core MSCI World ETF',
    shortName: 'EUNL.DE',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'EUR',
    exchange: 'XETRA',
    yahooSymbol: 'EUNL.DE',
    isin: 'IE00B4L5Y983',
  },
  {
    id: 'stock-SXRV.DE',
    symbol: 'SXRV.DE',
    name: 'iShares NASDAQ 100 UCITS ETF',
    shortName: 'SXRV.DE',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'EUR',
    exchange: 'XETRA',
    yahooSymbol: 'SXRV.DE',
    isin: 'IE00B53SZB19',
  },
  {
    id: 'stock-4GLD.DE',
    symbol: '4GLD.DE',
    name: 'Xetra-Gold ETC',
    shortName: '4GLD.DE',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'EUR',
    exchange: 'XETRA',
    yahooSymbol: '4GLD.DE',
    isin: 'DE000A0S9GB0',
  },
  {
    id: 'stock-SAP.DE',
    symbol: 'SAP.DE',
    name: 'SAP SE',
    shortName: 'SAP.DE',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'EUR',
    exchange: 'XETRA',
    yahooSymbol: 'SAP.DE',
    isin: 'DE0007164600',
  },
  {
    id: 'stock-SIE.DE',
    symbol: 'SIE.DE',
    name: 'Siemens AG',
    shortName: 'SIE.DE',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'EUR',
    exchange: 'XETRA',
    yahooSymbol: 'SIE.DE',
    isin: 'DE0007236101',
  },
  {
    id: 'stock-ALV.DE',
    symbol: 'ALV.DE',
    name: 'Allianz SE',
    shortName: 'ALV.DE',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'EUR',
    exchange: 'XETRA',
    yahooSymbol: 'ALV.DE',
    isin: 'DE0008404005',
  },
  {
    id: 'stock-DTE.DE',
    symbol: 'DTE.DE',
    name: 'Deutsche Telekom AG',
    shortName: 'DTE.DE',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'EUR',
    exchange: 'XETRA',
    yahooSymbol: 'DTE.DE',
    isin: 'DE0005557508',
  },
  {
    id: 'stock-MBG.DE',
    symbol: 'MBG.DE',
    name: 'Mercedes-Benz Group AG',
    shortName: 'MBG.DE',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'EUR',
    exchange: 'XETRA',
    yahooSymbol: 'MBG.DE',
    isin: 'DE0007100000',
  },
  {
    id: 'stock-RHM.DE',
    symbol: 'RHM.DE',
    name: 'Rheinmetall AG',
    shortName: 'RHM.DE',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'EUR',
    exchange: 'XETRA',
    yahooSymbol: 'RHM.DE',
    isin: 'DE0007030009',
  },

  // ===================== HİSSE & ETF — ABD (NASDAQ / NYSE) =====================
  {
    id: 'stock-AAPL',
    symbol: 'AAPL',
    name: 'Apple Inc.',
    shortName: 'AAPL',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'USD',
    exchange: 'NASDAQ',
    yahooSymbol: 'AAPL',
    isin: 'US0378331005',
  },
  {
    id: 'stock-MSFT',
    symbol: 'MSFT',
    name: 'Microsoft Corp.',
    shortName: 'MSFT',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'USD',
    exchange: 'NASDAQ',
    yahooSymbol: 'MSFT',
    isin: 'US5949181045',
  },
  {
    id: 'stock-NVDA',
    symbol: 'NVDA',
    name: 'NVIDIA Corp.',
    shortName: 'NVDA',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'USD',
    exchange: 'NASDAQ',
    yahooSymbol: 'NVDA',
    isin: 'US67066G1040',
  },
  {
    id: 'stock-GOOGL',
    symbol: 'GOOGL',
    name: 'Alphabet Inc.',
    shortName: 'GOOGL',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'USD',
    exchange: 'NASDAQ',
    yahooSymbol: 'GOOGL',
    isin: 'US02079K3059',
  },
  {
    id: 'stock-AMZN',
    symbol: 'AMZN',
    name: 'Amazon.com Inc.',
    shortName: 'AMZN',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'USD',
    exchange: 'NASDAQ',
    yahooSymbol: 'AMZN',
    isin: 'US0231351067',
  },
  {
    id: 'stock-TSLA',
    symbol: 'TSLA',
    name: 'Tesla Inc.',
    shortName: 'TSLA',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'USD',
    exchange: 'NASDAQ',
    yahooSymbol: 'TSLA',
    isin: 'US88160R1014',
  },
  {
    id: 'stock-IBM',
    symbol: 'IBM',
    name: 'IBM (International Business Machines)',
    shortName: 'IBM',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'USD',
    exchange: 'NYSE',
    yahooSymbol: 'IBM',
    isin: 'US4592001014',
  },
  {
    id: 'stock-VOO',
    symbol: 'VOO',
    name: 'Vanguard S&P 500 ETF',
    shortName: 'VOO',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'USD',
    exchange: 'NYSE Arca',
    yahooSymbol: 'VOO',
    isin: 'US9229083632',
  },
  {
    id: 'stock-QQQ',
    symbol: 'QQQ',
    name: 'Invesco QQQ Trust ETF',
    shortName: 'QQQ',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'USD',
    exchange: 'NASDAQ',
    yahooSymbol: 'QQQ',
    isin: 'US46090E1038',
  },
  {
    id: 'stock-SPY',
    symbol: 'SPY',
    name: 'SPDR S&P 500 ETF',
    shortName: 'SPY',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'USD',
    exchange: 'NYSE Arca',
    yahooSymbol: 'SPY',
    isin: 'US78462F1030',
  },
  {
    id: 'stock-GLD',
    symbol: 'GLD',
    name: 'SPDR Gold Shares ETF',
    shortName: 'GLD',
    category: 'stock',
    unitLabel: 'adet',
    nativeCurrency: 'USD',
    exchange: 'NYSE Arca',
    yahooSymbol: 'GLD',
    isin: 'US78463V1070',
  },
];

export function findCatalogAsset(idOrSymbol: string): CatalogAsset | undefined {
  return ASSET_CATALOG.find(
    (item) =>
      item.id === idOrSymbol ||
      item.symbol.toUpperCase() === idOrSymbol.toUpperCase()
  );
}
