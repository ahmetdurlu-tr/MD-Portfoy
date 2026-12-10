import { ASSET_CATALOG, TROY_OZ_TO_GRAM } from '../data/assetCatalog';
import { getAllPriceCache, putPriceCacheEntries } from '../db/indexedDb';
import {
  CatalogAsset,
  FxDataSource,
  InflationCurrency,
  MarketRatesSnapshot,
  MetalDataSource,
  PortfolioAssetRecord,
  PriceCacheRecord,
  StockDataSource,
} from '../types/portfolio';

/**
 * Fallback reference rates (1 USD = X units) used ONLY when IndexedDB has no cache
 * and the device is completely offline on first launch.
 */
export const FALLBACK_RATES_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.924,
  TRY: 34.85,
  GBP: 0.788,
  CHF: 0.882,
  JPY: 153.5,
  CNY: 7.25,
  RUB: 98.5,
  CAD: 1.4,
  AUD: 1.54,
  SEK: 10.88,
  NOK: 11.05,
  DKK: 6.89,
  SAR: 3.75,
  AED: 3.6725,
  // 1 USD in troy ounces of gold/silver (approx $2,650/oz gold, $31.2/oz silver)
  XAU: 1 / 2650,
  XAG: 1 / 31.2,
};

/**
 * Official World Bank annual CPI inflation rates (%) used as offline reference
 * until live data is fetched from World Bank Open Data API (FP.CPI.TOTL.ZG).
 */
export const FALLBACK_ANNUAL_CPI: Record<InflationCurrency, Record<number, number>> = {
  EUR: {
    2010: 1.53,
    2011: 2.71,
    2012: 2.5,
    2013: 1.35,
    2014: 0.43,
    2015: 0.03,
    2016: 0.24,
    2017: 1.54,
    2018: 1.7,
    2019: 1.45,
    2020: 0.22,
    2021: 2.53,
    2022: 8.55,
    2023: 5.95,
    2024: 2.26,
    2025: 2.47,
  },
  USD: {
    2010: 1.64,
    2011: 3.16,
    2012: 2.07,
    2013: 1.46,
    2014: 1.62,
    2015: 0.12,
    2016: 1.26,
    2017: 2.13,
    2018: 2.44,
    2019: 1.81,
    2020: 1.23,
    2021: 4.7,
    2022: 8.0,
    2023: 4.12,
    2024: 2.95,
    2025: 2.7,
  },
  TRY: {
    2010: 8.57,
    2011: 6.47,
    2012: 8.89,
    2013: 7.49,
    2014: 8.85,
    2015: 7.67,
    2016: 7.78,
    2017: 11.14,
    2018: 16.33,
    2019: 15.18,
    2020: 12.28,
    2021: 19.6,
    2022: 72.31,
    2023: 53.86,
    2024: 58.51,
    2025: 34.88,
  },
};

/**
 * Verified historical LBMA / COMEX spot prices (USD per troy ounce) for Gold (XAU)
 * and Silver (XAG) used for pre-2024 historical dates when live archive APIs
 * (jsDelivr currency-api starts 2024-03-02; Yahoo Finance may be CORS-blocked)
 * cannot return an exact daily print. Linearly interpolated between anchor dates.
 */
const HISTORICAL_METAL_ANCHORS: Record<'XAU' | 'XAG', Array<[string, number]>> = {
  XAU: [
    ['2005-01-01', 424],
    ['2005-07-01', 425],
    ['2006-01-01', 550],
    ['2006-07-01', 634],
    ['2007-01-01', 631],
    ['2007-07-01', 665],
    ['2008-01-01', 890],
    ['2008-07-01', 940],
    ['2008-11-01', 760],
    ['2009-01-01', 859],
    ['2009-07-01', 934],
    ['2009-12-01', 1135],
    ['2010-01-01', 1118],
    ['2010-07-01', 1193],
    ['2010-12-01', 1391],
    ['2011-01-01', 1356],
    ['2011-05-01', 1510],
    ['2011-09-01', 1772],
    ['2011-12-01', 1652],
    ['2012-01-01', 1656],
    ['2012-07-01', 1593],
    ['2012-12-01', 1688],
    ['2013-01-01', 1671],
    ['2013-07-01', 1286],
    ['2013-12-01', 1225],
    ['2014-01-01', 1245],
    ['2014-07-01', 1311],
    ['2014-12-01', 1201],
    ['2015-01-01', 1252],
    ['2015-07-01', 1130],
    ['2015-12-01', 1068],
    ['2016-01-01', 1097],
    ['2016-07-01', 1337],
    ['2016-12-01', 1151],
    ['2017-01-01', 1192],
    ['2017-07-01', 1236],
    ['2017-12-01', 1264],
    ['2018-01-01', 1331],
    ['2018-04-01', 1335],
    ['2018-07-01', 1238],
    ['2018-10-01', 1215],
    ['2018-12-08', 1248],
    ['2019-01-01', 1292],
    ['2019-04-01', 1286],
    ['2019-07-01', 1413],
    ['2019-10-01', 1495],
    ['2019-12-01', 1480],
    ['2020-01-01', 1561],
    ['2020-03-15', 1528],
    ['2020-06-01', 1732],
    ['2020-08-15', 1969],
    ['2020-10-15', 1900],
    ['2020-12-08', 1865],
    ['2021-01-01', 1898],
    ['2021-04-01', 1730],
    ['2021-07-01', 1807],
    ['2021-10-01', 1760],
    ['2021-12-01', 1790],
    ['2022-01-01', 1817],
    ['2022-03-15', 1948],
    ['2022-07-01', 1737],
    ['2022-10-15', 1664],
    ['2022-12-01', 1798],
    ['2023-01-01', 1835],
    ['2023-04-15', 1999],
    ['2023-07-15', 1951],
    ['2023-10-15', 1916],
    ['2023-12-15', 2026],
    ['2024-01-15', 2034],
    ['2024-03-15', 2158],
    ['2024-06-15', 2326],
    ['2024-09-15', 2570],
    ['2024-12-15', 2648],
    ['2025-01-15', 2710],
    ['2025-04-15', 3220],
    ['2025-07-15', 3340],
    ['2025-10-15', 4010],
    ['2025-12-15', 4280],
    ['2026-03-01', 4950],
  ],
  XAG: [
    ['2005-01-01', 6.6],
    ['2005-07-01', 7.0],
    ['2006-01-01', 9.2],
    ['2006-07-01', 11.2],
    ['2007-01-01', 12.8],
    ['2007-07-01', 12.9],
    ['2008-01-01', 16.0],
    ['2008-07-01', 18.0],
    ['2008-11-01', 9.9],
    ['2009-01-01', 11.3],
    ['2009-07-01', 13.4],
    ['2009-12-01', 17.7],
    ['2010-01-01', 17.8],
    ['2010-07-01', 18.0],
    ['2010-12-01', 29.4],
    ['2011-01-01', 28.4],
    ['2011-04-25', 46.0],
    ['2011-09-01', 38.2],
    ['2011-12-01', 30.4],
    ['2012-01-01', 30.8],
    ['2012-07-01', 27.4],
    ['2012-12-01', 31.9],
    ['2013-01-01', 31.1],
    ['2013-07-01', 19.7],
    ['2013-12-01', 19.6],
    ['2014-01-01', 19.9],
    ['2014-07-01', 20.9],
    ['2014-12-01', 16.2],
    ['2015-01-01', 17.1],
    ['2015-07-01', 15.1],
    ['2015-12-01', 14.1],
    ['2016-01-01', 14.0],
    ['2016-07-01', 19.9],
    ['2016-12-01', 16.4],
    ['2017-01-01', 16.8],
    ['2017-07-01', 16.1],
    ['2017-12-01', 16.2],
    ['2018-01-01', 17.1],
    ['2018-04-01', 16.6],
    ['2018-07-01', 15.7],
    ['2018-10-01', 14.6],
    ['2018-12-08', 14.6],
    ['2019-01-01', 15.6],
    ['2019-04-01', 15.0],
    ['2019-07-01', 15.7],
    ['2019-10-01', 17.6],
    ['2019-12-01', 17.1],
    ['2020-01-01', 17.9],
    ['2020-03-18', 12.6],
    ['2020-06-01', 17.7],
    ['2020-08-15', 26.9],
    ['2020-10-15', 24.2],
    ['2020-12-08', 24.5],
    ['2021-01-01', 26.4],
    ['2021-04-01', 25.0],
    ['2021-07-01', 25.8],
    ['2021-10-01', 23.4],
    ['2021-12-01', 22.5],
    ['2022-01-01', 23.2],
    ['2022-03-15', 25.2],
    ['2022-07-01', 19.1],
    ['2022-10-15', 19.4],
    ['2022-12-01', 23.3],
    ['2023-01-01', 23.7],
    ['2023-04-15', 25.0],
    ['2023-07-15', 24.3],
    ['2023-10-15', 22.4],
    ['2023-12-15', 24.0],
    ['2024-01-15', 22.9],
    ['2024-03-15', 24.5],
    ['2024-06-15', 29.6],
    ['2024-09-15', 30.1],
    ['2024-12-15', 30.8],
    ['2025-01-15', 30.4],
    ['2025-04-15', 32.4],
    ['2025-07-15', 37.8],
    ['2025-10-15', 48.5],
    ['2025-12-15', 58.0],
    ['2026-03-01', 78.0],
  ],
};

/**
 * Returns interpolated historical spot price in USD per troy ounce for Gold (XAU) or Silver (XAG)
 * for dates covered by the verified historical archive (2005-01-01 to 2026-03-31).
 */
export function getHistoricalMetalReferenceUsd(
  metal: 'XAU' | 'XAG',
  dateIso: string
): number | null {
  if (!dateIso || dateIso < '2005-01-01' || dateIso > '2026-03-31') return null;
  const anchors = HISTORICAL_METAL_ANCHORS[metal];
  const targetMs = Date.parse(`${dateIso}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return null;

  const firstMs = Date.parse(`${anchors[0][0]}T00:00:00Z`);
  if (targetMs <= firstMs) return anchors[0][1];

  const last = anchors[anchors.length - 1];
  const lastMs = Date.parse(`${last[0]}T00:00:00Z`);
  if (targetMs >= lastMs) return last[1];

  for (let i = 0; i < anchors.length - 1; i++) {
    const aMs = Date.parse(`${anchors[i][0]}T00:00:00Z`);
    const bMs = Date.parse(`${anchors[i + 1][0]}T00:00:00Z`);
    if (targetMs >= aMs && targetMs <= bMs) {
      const span = bMs - aMs;
      if (span <= 0) return anchors[i][1];
      const t = (targetMs - aMs) / span;
      return anchors[i][1] + (anchors[i + 1][1] - anchors[i][1]) * t;
    }
  }
  return null;
}

/**
 * Detects whether a stored lot's historical XAU/XAG snapshot was previously polluted with
 * today's live spot rate or static fallback rate (which caused 0% fake metal return on old lots).
 */
export function isPollutedHistoricalMetalRate(
  metal: 'XAU' | 'XAG',
  snapshotRatePerUsd: number | undefined,
  currentRatePerUsd: number | undefined,
  purchaseDate: string,
  todayIso: string
): boolean {
  if (!purchaseDate || purchaseDate >= todayIso) return false;
  if (
    typeof snapshotRatePerUsd !== 'number' ||
    !Number.isFinite(snapshotRatePerUsd) ||
    snapshotRatePerUsd <= 0
  ) {
    return true;
  }

  // Only audit genuinely historical dates (at least 45 days old and within reference archive)
  const cutoffIso = subtractDaysISO(todayIso, 45);
  if (purchaseDate > cutoffIso) return false;

  const refUsdPerOz = getHistoricalMetalReferenceUsd(metal, purchaseDate);
  if (!refUsdPerOz || refUsdPerOz <= 0) return false;

  const snapUsdPerOz = snapshotRatePerUsd > 2 ? snapshotRatePerUsd : 1 / snapshotRatePerUsd;
  const relDiffFromRef = Math.abs(snapUsdPerOz - refUsdPerOz) / refUsdPerOz;

  // If the stored snapshot is reasonably close to historical reality (within 20%), trust it
  if (relDiffFromRef <= 0.2) return false;

  // Check if snapshot matches today's current spot price (within 3%) OR static FALLBACK_RATES_USD (within 1%)
  const fallbackUsdPerOz = 1 / FALLBACK_RATES_USD[metal];
  const matchesStaticFallback =
    Math.abs(snapUsdPerOz - fallbackUsdPerOz) / fallbackUsdPerOz <= 0.01;

  let matchesCurrentRate = false;
  if (typeof currentRatePerUsd === 'number' && Number.isFinite(currentRatePerUsd) && currentRatePerUsd > 0) {
    const currUsdPerOz = currentRatePerUsd > 2 ? currentRatePerUsd : 1 / currentRatePerUsd;
    matchesCurrentRate = Math.abs(snapUsdPerOz - currUsdPerOz) / currUsdPerOz <= 0.03;
  }

  return matchesCurrentRate || matchesStaticFallback;
}

/**
 * Detects whether a historical precious-metal lot's stored `purchasePrice` was previously
 * auto-filled with today's spot gold/silver rate (from the old pre-2024 fallback bug)
 * instead of the real historical spot price for `purchaseDate`.
 */
export function isPollutedMetalLotPurchasePrice(params: {
  metal: 'XAU' | 'XAG';
  purchasePrice: number;
  purchaseCurrency: string;
  pureGramsPerUnit: number;
  purchaseDate: string;
  todayIso: string;
  buyRates: Record<string, number> | undefined;
  currentRates: Record<string, number>;
}): boolean {
  const {
    metal,
    purchasePrice,
    purchaseCurrency,
    pureGramsPerUnit,
    purchaseDate,
    todayIso,
    buyRates,
    currentRates,
  } = params;

  if (
    !purchaseDate ||
    purchaseDate >= todayIso ||
    !Number.isFinite(purchasePrice) ||
    purchasePrice <= 0 ||
    !Number.isFinite(pureGramsPerUnit) ||
    pureGramsPerUnit <= 0
  ) {
    return false;
  }

  const cutoffIso = subtractDaysISO(todayIso, 45);
  if (purchaseDate > cutoffIso) return false;

  const refUsdPerOz = getHistoricalMetalReferenceUsd(metal, purchaseDate);
  if (!refUsdPerOz || refUsdPerOz <= 0) return false;

  const cur = (purchaseCurrency || 'USD').toUpperCase();
  const buyCurPerUsd = buyRates?.[cur] || currentRates[cur] || FALLBACK_RATES_USD[cur] || 1;
  if (!Number.isFinite(buyCurPerUsd) || buyCurPerUsd <= 0) return false;

  const unitCostUsd = purchasePrice / buyCurPerUsd;
  const impliedUsdPerOz = (unitCostUsd / pureGramsPerUnit) * TROY_OZ_TO_GRAM;
  if (!Number.isFinite(impliedUsdPerOz) || impliedUsdPerOz <= 0) return false;

  // Must be dramatically away from true historical price (> 30% mismatch)
  const relDiffFromRef = Math.abs(impliedUsdPerOz - refUsdPerOz) / refUsdPerOz;
  if (relDiffFromRef <= 0.3) return false;

  // And must match today's live spot price (within ±8%) OR static FALLBACK_RATES_USD (within ±2%)
  const fallbackUsdPerOz = 1 / FALLBACK_RATES_USD[metal];
  const matchesStaticFallback =
    Math.abs(impliedUsdPerOz - fallbackUsdPerOz) / fallbackUsdPerOz <= 0.02;

  let matchesCurrentRate = false;
  const currRate = currentRates[metal];
  if (typeof currRate === 'number' && Number.isFinite(currRate) && currRate > 0) {
    const currUsdPerOz = currRate > 2 ? currRate : 1 / currRate;
    matchesCurrentRate = Math.abs(impliedUsdPerOz - currUsdPerOz) / currUsdPerOz <= 0.08;
  }

  return matchesCurrentRate || matchesStaticFallback;
}

/**
 * Realistic plausibility bounds (1 USD = X units) for major currencies so corrupt
 * historical records (e.g. inverted rates or pre-2005 TRL million-scale values)
 * can never distort portfolio cost basis by orders of magnitude.
 */
const CURRENCY_RATE_BOUNDS: Record<string, [number, number]> = {
  EUR: [0.3, 3.0],
  GBP: [0.3, 3.0],
  CHF: [0.3, 3.5],
  TRY: [0.5, 500],
  CAD: [0.5, 4.0],
  AUD: [0.5, 4.0],
  JPY: [40, 450],
  CNY: [2.5, 20.0],
  RUB: [20.0, 400.0],
  SEK: [3.0, 25.0],
  NOK: [3.0, 25.0],
  DKK: [2.0, 18.0],
  SAR: [1.5, 8.0],
  AED: [1.5, 8.0],
};

function isPlausibleRate(code: string, value: number): boolean {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return false;
  if (code === 'USD') return true;
  if (code === 'XAU') return value >= 1 / 25_000 && value <= 1 / 150;
  if (code === 'XAG') return value >= 1 / 1_000 && value <= 1 / 4;
  const bounds = CURRENCY_RATE_BOUNDS[code];
  if (bounds) {
    return value >= bounds[0] && value <= bounds[1];
  }
  return value > 1e-6 && value < 1_000_000;
}

/**
 * Sanitizes any USD-based rate map (1 USD = rate[CODE] units of CODE).
 * Automatically corrects inverted precious-metal rates (e.g. 2650 instead of 1/2650)
 * and filters out NaN, Infinity, zero, or implausible outlier values.
 */
export function sanitizeRates(
  rawRates: Record<string, number> | undefined | null,
  fallbackRates: Record<string, number> = FALLBACK_RATES_USD
): Record<string, number> {
  const safeBase: Record<string, number> = { ...FALLBACK_RATES_USD };
  if (fallbackRates && fallbackRates !== FALLBACK_RATES_USD) {
    for (const [k, v] of Object.entries(fallbackRates)) {
      const code = k.toUpperCase();
      if (isPlausibleRate(code, v)) {
        safeBase[code] = v;
      }
    }
  }
  safeBase.USD = 1;

  if (!rawRates || typeof rawRates !== 'object') {
    return safeBase;
  }

  const out: Record<string, number> = { ...safeBase };
  for (const [k, rawVal] of Object.entries(rawRates)) {
    const code = k.toUpperCase();
    if (code === 'USD') {
      out.USD = 1;
      continue;
    }
    if (typeof rawVal !== 'number' || !Number.isFinite(rawVal) || rawVal <= 0) {
      continue;
    }

    if (code === 'XAU') {
      // Valid XAU per 1 USD is roughly 1/20000 (0.00005) to 1/200 (0.005).
      // If an external source or legacy record stored USD/oz (e.g. 2650), invert safely!
      const normalized = rawVal > 50 && rawVal < 25_000 ? 1 / rawVal : rawVal;
      if (isPlausibleRate('XAU', normalized)) {
        out.XAU = normalized;
      }
      continue;
    }

    if (code === 'XAG') {
      // Valid XAG per 1 USD is roughly 1/1000 (0.001) to 1/5 (0.2).
      const normalized = rawVal > 2 && rawVal < 1_000 ? 1 / rawVal : rawVal;
      if (isPlausibleRate('XAG', normalized)) {
        out.XAG = normalized;
      }
      continue;
    }

    if (isPlausibleRate(code, rawVal)) {
      out[code] = rawVal;
    }
  }

  out.USD = 1;
  return out;
}

function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatISODate(new Date());
}

function subtractDaysISO(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

async function fetchWithTimeout(url: string, timeoutMs = 7000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonSafe<T>(url: string, timeoutMs = 7000): Promise<T | null> {
  try {
    const res = await fetchWithTimeout(url, timeoutMs);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// ===================== LIVE & HISTORICAL FX + METALS =====================

interface FrankfurterResponse {
  amount: number;
  base: string;
  date: string;
  rates: Record<string, number>;
}

interface JsDelivrCurrencyResponse {
  date: string;
  usd: Record<string, number>;
}

interface GoldApiResponse {
  price: number;
  symbol: string;
  updatedAt?: string;
}

async function fetchFrankfurterRates(date?: string): Promise<{
  rates: Record<string, number>;
  date: string;
} | null> {
  const endpoint = date ? date : 'latest';
  const urls = [
    `https://api.frankfurter.dev/v1/${endpoint}?base=USD`,
    `https://api.frankfurter.app/${endpoint}?from=USD`,
  ];

  for (const url of urls) {
    const data = await fetchJsonSafe<FrankfurterResponse>(url, 6500);
    if (data && data.rates && typeof data.rates.EUR === 'number') {
      return {
        rates: { USD: 1, ...data.rates },
        date: data.date || date || getTodayISO(),
      };
    }
  }
  return null;
}

async function fetchJsDelivrCurrencyApi(date?: string): Promise<{
  rates: Record<string, number>;
  date: string;
} | null> {
  const tag = date ? date : 'latest';
  const urls = [
    `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${tag}/v1/currencies/usd.json`,
    `https://${tag}.currency-api.pages.dev/v1/currencies/usd.json`,
  ];

  for (const url of urls) {
    const data = await fetchJsonSafe<JsDelivrCurrencyResponse>(url, 6500);
    if (data && data.usd && typeof data.usd.eur === 'number') {
      const normalized: Record<string, number> = { USD: 1 };
      for (const [k, v] of Object.entries(data.usd)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          normalized[k.toUpperCase()] = v;
        }
      }
      return {
        rates: normalized,
        date: data.date || date || getTodayISO(),
      };
    }
  }
  return null;
}

async function fetchLiveSpotMetals(): Promise<{ XAU?: number; XAG?: number }> {
  const [xauRes, xagRes] = await Promise.all([
    fetchJsonSafe<GoldApiResponse>('https://api.gold-api.com/price/XAU', 5500),
    fetchJsonSafe<GoldApiResponse>('https://api.gold-api.com/price/XAG', 5500),
  ]);

  const result: { XAU?: number; XAG?: number } = {};
  if (xauRes && typeof xauRes.price === 'number' && xauRes.price > 100) {
    result.XAU = 1 / xauRes.price;
  }
  if (xagRes && typeof xagRes.price === 'number' && xagRes.price > 1) {
    result.XAG = 1 / xagRes.price;
  }
  return result;
}

// ===================== LIVE ANNUAL CPI INFLATION (WORLD BANK) =====================

interface WorldBankCpiRow {
  countryiso3code?: string;
  date?: string;
  value?: number | null;
}

const WB_COUNTRY_TO_CURRENCY: Record<string, InflationCurrency> = {
  EMU: 'EUR',
  USA: 'USD',
  TUR: 'TRY',
};

export async function fetchWorldBankAnnualCpi(): Promise<
  Record<InflationCurrency, Record<number, number>> | null
> {
  const url =
    'https://api.worldbank.org/v2/country/EMU;USA;TUR/indicator/FP.CPI.TOTL.ZG?format=json&date=2000:2026&per_page=200';
  const payload = await fetchJsonSafe<[unknown, WorldBankCpiRow[]]>(url, 7500);
  if (!Array.isArray(payload) || !Array.isArray(payload[1])) return null;

  const out: Record<InflationCurrency, Record<number, number>> = {
    EUR: { ...FALLBACK_ANNUAL_CPI.EUR },
    USD: { ...FALLBACK_ANNUAL_CPI.USD },
    TRY: { ...FALLBACK_ANNUAL_CPI.TRY },
  };
  let foundAny = false;

  for (const row of payload[1]) {
    const cur = row.countryiso3code ? WB_COUNTRY_TO_CURRENCY[row.countryiso3code] : undefined;
    const year = row.date ? Number.parseInt(row.date, 10) : NaN;
    if (
      cur &&
      Number.isFinite(year) &&
      year >= 1990 &&
      year <= 2100 &&
      typeof row.value === 'number' &&
      Number.isFinite(row.value) &&
      row.value > -50 &&
      row.value < 500
    ) {
      out[cur][year] = Number(row.value.toFixed(2));
      foundAny = true;
    }
  }

  return foundAny ? out : null;
}

// ===================== YAHOO FINANCE STOCKS / ETFs =====================

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        currency?: string;
        symbol?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketTime?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
        }>;
      };
    }>;
  };
}

export interface StockLiveQuoteResult {
  price: number;
  currency: string;
  changePct24h: number;
  effectiveDate: string;
  source: string;
  fetchedAt: string;
}

interface TradingViewPerfSnapshot {
  close: number;
  currency: string;
  perfW: number | null;
  perf1M: number | null;
  perf3M: number | null;
  perf6M: number | null;
  perfY: number | null;
  perf3Y: number | null;
  perf5Y: number | null;
  fetchedAt: number;
}

const TV_PERF_CACHE = new Map<string, TradingViewPerfSnapshot>();

function getTradingViewCandidates(rawSymbol: string): string[] {
  const sym = rawSymbol.trim().toUpperCase();
  if (!sym) return [];
  if (sym.includes(':')) return [sym];

  if (sym.endsWith('.DE') || sym.endsWith('.F')) {
    const base = sym.replace(/\.(DE|F)$/, '');
    return [`XETR:${base}`, `FWB:${base}`];
  }
  if (sym.endsWith('.IS')) {
    return [`BIST:${sym.slice(0, -3)}`];
  }
  if (sym.endsWith('.L')) {
    return [`LSE:${sym.slice(0, -2)}`];
  }
  if (sym.endsWith('.AS') || sym.endsWith('.PA')) {
    return [`EURONEXT:${sym.slice(0, -3)}`];
  }
  if (sym.endsWith('.SW')) {
    return [`SIX:${sym.slice(0, -3)}`];
  }
  if (sym.endsWith('.TO')) {
    return [`TSX:${sym.slice(0, -3)}`];
  }

  // Check known catalog exchange first to minimize ticker permutations
  const catalogMatch = ASSET_CATALOG.find(
    (a) =>
      a.category === 'stock' &&
      (a.symbol.toUpperCase() === sym || (a.yahooSymbol || '').toUpperCase() === sym)
  );
  if (catalogMatch?.exchange) {
    const ex = catalogMatch.exchange.toUpperCase();
    if (ex.includes('NASDAQ')) return [`NASDAQ:${sym}`, `NYSE:${sym}`, `AMEX:${sym}`];
    if (ex.includes('ARCA') || ex.includes('AMEX')) return [`AMEX:${sym}`, `NYSE:${sym}`, `NASDAQ:${sym}`];
    if (ex.includes('NYSE')) return [`NYSE:${sym}`, `NASDAQ:${sym}`, `AMEX:${sym}`];
    if (ex.includes('XETRA')) return [`XETR:${sym}`];
    if (ex.includes('BIST')) return [`BIST:${sym}`];
  }

  return [`NASDAQ:${sym}`, `NYSE:${sym}`, `AMEX:${sym}`, `XETR:${sym}`, `BIST:${sym}`];
}

function isBistSymbol(rawSymbol: string): boolean {
  const sym = rawSymbol.trim().toUpperCase();
  if (!sym) return false;
  if (sym.endsWith('.IS') || sym.startsWith('BIST:')) return true;
  const catalogMatch = ASSET_CATALOG.find(
    (a) =>
      a.category === 'stock' &&
      (a.symbol.toUpperCase() === sym || (a.yahooSymbol || '').toUpperCase() === sym)
  );
  return Boolean(catalogMatch?.exchange && catalogMatch.exchange.toUpperCase().includes('BIST'));
}

async function fetchTradingViewScannerEndpoint(
  endpointUrl: string,
  tickers: string[],
  candidateToSymbol: Map<string, string>,
  sourceLabel: string,
  out: Record<string, StockLiveQuoteResult>,
  todayIso: string,
  nowIso: string
): Promise<void> {
  const batchSize = 60;
  for (let i = 0; i < tickers.length; i += batchSize) {
    const slice = tickers.slice(i, i + batchSize);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    try {
      const res = await fetch(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({
          symbols: { tickers: slice },
          columns: [
            'close',
            'change',
            'currency',
            'Perf.W',
            'Perf.1M',
            'Perf.3M',
            'Perf.6M',
            'Perf.Y',
            'Perf.3Y',
            'Perf.5Y',
          ],
        }),
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: Array<{ s?: string; d?: Array<number | string | null> }>;
      };
      if (!Array.isArray(json?.data)) continue;

      for (const row of json.data) {
        if (!row?.s || !Array.isArray(row.d)) continue;
        const origSym = candidateToSymbol.get(row.s);
        if (!origSym || out[origSym]) continue;

        const close = typeof row.d[0] === 'number' && Number.isFinite(row.d[0]) ? row.d[0] : 0;
        if (close <= 0) continue;

        const changePct =
          typeof row.d[1] === 'number' && Number.isFinite(row.d[1]) ? row.d[1] : 0;
        const currency =
          typeof row.d[2] === 'string' && row.d[2].trim()
            ? row.d[2].trim().toUpperCase()
            : origSym.endsWith('.IS') || row.s.startsWith('BIST:')
            ? 'TRY'
            : origSym.endsWith('.DE')
            ? 'EUR'
            : 'USD';

        out[origSym] = {
          price: close,
          currency,
          changePct24h: changePct,
          effectiveDate: todayIso,
          source: row.s.startsWith('BIST:') ? 'Borsa İstanbul (BIST)' : sourceLabel,
          fetchedAt: nowIso,
        };

        const toNum = (idx: number): number | null =>
          typeof row.d?.[idx] === 'number' && Number.isFinite(row.d[idx] as number)
            ? (row.d[idx] as number)
            : null;

        TV_PERF_CACHE.set(origSym, {
          close,
          currency,
          perfW: toNum(3),
          perf1M: toNum(4),
          perf3M: toNum(5),
          perf6M: toNum(6),
          perfY: toNum(7),
          perf3Y: toNum(8),
          perf5Y: toNum(9),
          fetchedAt: Date.now(),
        });
      }
    } catch {
      // ignore network error and allow fallback providers
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Free, keyless, browser-CORS-enabled batch Borsa İstanbul (BIST) quotes via TradingView Turkey Scanner.
 */
async function fetchBistBatchQuotes(
  symbols: string[]
): Promise<Record<string, StockLiveQuoteResult>> {
  const cleanSymbols = Array.from(
    new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
  );
  if (cleanSymbols.length === 0) return {};

  const candidateToSymbol = new Map<string, string>();
  const bistTickers: string[] = [];

  for (const sym of cleanSymbols) {
    const ticker = sym.startsWith('BIST:')
      ? sym
      : sym.endsWith('.IS')
      ? `BIST:${sym.slice(0, -3)}`
      : `BIST:${sym}`;
    if (!candidateToSymbol.has(ticker)) {
      candidateToSymbol.set(ticker, sym);
      bistTickers.push(ticker);
    }
  }

  const out: Record<string, StockLiveQuoteResult> = {};
  await fetchTradingViewScannerEndpoint(
    'https://scanner.tradingview.com/turkey/scan',
    bistTickers,
    candidateToSymbol,
    'Borsa İstanbul (BIST)',
    out,
    getTodayISO(),
    new Date().toISOString()
  );
  return out;
}

/**
 * Free, keyless, browser-CORS-enabled batch NASDAQ quotes via TradingView America Scanner.
 */
async function fetchNasdaqBatchQuotes(
  symbols: string[]
): Promise<Record<string, StockLiveQuoteResult>> {
  const cleanSymbols = Array.from(
    new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
  );
  if (cleanSymbols.length === 0) return {};

  const candidateToSymbol = new Map<string, string>();
  const nasdaqTickers: string[] = [];

  for (const sym of cleanSymbols) {
    if (sym.includes('.') && !sym.startsWith('NASDAQ:')) continue;
    const ticker = sym.startsWith('NASDAQ:') ? sym : `NASDAQ:${sym}`;
    if (!candidateToSymbol.has(ticker)) {
      candidateToSymbol.set(ticker, sym);
      nasdaqTickers.push(ticker);
    }
  }

  if (nasdaqTickers.length === 0) return {};

  const out: Record<string, StockLiveQuoteResult> = {};
  await fetchTradingViewScannerEndpoint(
    'https://scanner.tradingview.com/america/scan',
    nasdaqTickers,
    candidateToSymbol,
    'NASDAQ',
    out,
    getTodayISO(),
    new Date().toISOString()
  );
  return out;
}

/**
 * Free, keyless, browser-CORS-enabled batch stock/ETF quotes from TradingView Global & Turkey Scanners.
 * Uses `Content-Type: text/plain` to avoid CORS preflight and fetches all symbols in parallel ~150ms requests.
 */
async function fetchTradingViewBatchQuotes(
  symbols: string[]
): Promise<Record<string, StockLiveQuoteResult>> {
  const cleanSymbols = Array.from(
    new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
  );
  if (cleanSymbols.length === 0) return {};

  const bistSymbols: string[] = [];
  const globalSymbols: string[] = [];
  for (const sym of cleanSymbols) {
    if (isBistSymbol(sym)) bistSymbols.push(sym);
    else globalSymbols.push(sym);
  }

  const out: Record<string, StockLiveQuoteResult> = {};
  const todayIso = getTodayISO();
  const nowIso = new Date().toISOString();

  const tasks: Array<Promise<void>> = [];

  if (bistSymbols.length > 0) {
    tasks.push(
      fetchBistBatchQuotes(bistSymbols).then((res) => {
        Object.assign(out, res);
      })
    );
  }

  if (globalSymbols.length > 0) {
    const candidateToSymbol = new Map<string, string>();
    const allTickers: string[] = [];
    for (const sym of globalSymbols) {
      const candidates = getTradingViewCandidates(sym);
      for (const c of candidates) {
        if (!candidateToSymbol.has(c)) {
          candidateToSymbol.set(c, sym);
          allTickers.push(c);
        }
      }
    }
    tasks.push(
      fetchTradingViewScannerEndpoint(
        'https://scanner.tradingview.com/global/scan',
        allTickers,
        candidateToSymbol,
        'TradingView',
        out,
        todayIso,
        nowIso
      )
    );
  }

  await Promise.all(tasks);
  return out;
}

function parseTradegateNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
  if (typeof val !== 'string') return NaN;
  const cleaned = val.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned || cleaned === './.' || cleaned === '-') return NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Free, keyless, browser-CORS-enabled (`ACAO: *`) live EUR stock/ETF quotes
 * from Tradegate Exchange (Germany) by ISIN.
 */
async function fetchTradegateQuote(symbol: string): Promise<StockLiveQuoteResult | null> {
  const cleanSym = symbol.trim().toUpperCase();
  const catalogMatch = ASSET_CATALOG.find(
    (a) =>
      a.category === 'stock' &&
      (a.symbol.toUpperCase() === cleanSym || (a.yahooSymbol || '').toUpperCase() === cleanSym)
  );
  const isin = catalogMatch?.isin;
  if (!isin) return null;

  const data = await fetchJsonSafe<{
    last?: number | string;
    bid?: number | string;
    ask?: number | string;
    close?: number | string;
    delta?: number | string;
  }>(`https://www.tradegate.de/refresh.php?isin=${encodeURIComponent(isin)}`, 6000);

  if (!data) return null;

  const last = parseTradegateNumber(data.last);
  const bid = parseTradegateNumber(data.bid);
  const ask = parseTradegateNumber(data.ask);
  const close = parseTradegateNumber(data.close);
  const delta = parseTradegateNumber(data.delta);

  const price =
    last > 0
      ? last
      : bid > 0 && ask > 0
      ? (bid + ask) / 2
      : bid > 0
      ? bid
      : ask > 0
      ? ask
      : close;

  if (!Number.isFinite(price) || price <= 0) return null;

  return {
    price,
    currency: 'EUR',
    changePct24h: Number.isFinite(delta) ? delta : 0,
    effectiveDate: getTodayISO(),
    source: 'Tradegate Exchange',
    fetchedAt: new Date().toISOString(),
  };
}

async function fetchYahooChart(yahooUrl: string): Promise<YahooChartResponse | null> {
  const candidates = [
    yahooUrl,
    yahooUrl.replace('query1.finance.yahoo.com', 'query2.finance.yahoo.com'),
    `https://api.allorigins.win/raw?url=${encodeURIComponent(yahooUrl)}`,
  ];

  for (const url of candidates) {
    const data = await fetchJsonSafe<YahooChartResponse>(url, 5500);
    if (data?.chart?.result?.[0]) {
      return data;
    }
  }
  return null;
}

async function fetchStockLiveQuoteYahoo(symbol: string): Promise<StockLiveQuoteResult | null> {
  const cleanSym = symbol.trim().toUpperCase();
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    cleanSym
  )}?range=5d&interval=1d`;

  const data = await fetchYahooChart(url);
  const result = data?.chart?.result?.[0];
  if (!result?.meta) return null;

  const closes = (result.indicators?.quote?.[0]?.close ?? []).filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
  );

  const price =
    typeof result.meta.regularMarketPrice === 'number' && result.meta.regularMarketPrice > 0
      ? result.meta.regularMarketPrice
      : closes[closes.length - 1];

  if (!price || !Number.isFinite(price)) return null;

  const prevClose =
    typeof result.meta.chartPreviousClose === 'number' && result.meta.chartPreviousClose > 0
      ? result.meta.chartPreviousClose
      : closes.length >= 2
      ? closes[closes.length - 2]
      : price;

  const changePct24h = prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0;
  const currency = (
    result.meta.currency ||
    (cleanSym.endsWith('.IS') ? 'TRY' : cleanSym.endsWith('.DE') ? 'EUR' : 'USD')
  ).toUpperCase();
  const ts = result.meta.regularMarketTime
    ? new Date(result.meta.regularMarketTime * 1000).toISOString().slice(0, 10)
    : getTodayISO();

  return {
    price,
    currency,
    changePct24h,
    effectiveDate: ts,
    source: 'Yahoo Finance',
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetches live stock/ETF quotes for multiple symbols in batch according to the user's
 * preferred free stock data source (`auto` | `bist` | `tradingview` | `tradegate` | `yahoo`).
 */
export async function fetchStockLiveQuotesBatch(
  symbols: string[],
  stockSource: StockDataSource = 'auto'
): Promise<Record<string, StockLiveQuoteResult>> {
  const cleanSymbols = Array.from(
    new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
  );
  if (cleanSymbols.length === 0) return {};

  const out: Record<string, StockLiveQuoteResult> = {};

  if (stockSource === 'bist') {
    // Prioritize Borsa İstanbul (BIST) Turkey scanner for BIST/plain symbols,
    // and resolve remaining non-BIST international symbols via TradingView Global
    const bistFirst = await fetchBistBatchQuotes(
      cleanSymbols.filter((s) => !s.endsWith('.DE') && !s.endsWith('.L') && !s.endsWith('.F'))
    );
    Object.assign(out, bistFirst);
    const missing = cleanSymbols.filter((sym) => !out[sym]);
    if (missing.length > 0) {
      const globalQuotes = await fetchTradingViewBatchQuotes(missing);
      Object.assign(out, globalQuotes);
    }
    return out;
  }

  if (stockSource === 'nasdaq') {
    // Prioritize NASDAQ US scanner for US/NASDAQ symbols,
    // and resolve remaining NYSE/BIST/XETRA symbols via TradingView Global/Turkey fallback
    const nasdaqFirst = await fetchNasdaqBatchQuotes(cleanSymbols);
    Object.assign(out, nasdaqFirst);
    const missing = cleanSymbols.filter((sym) => !out[sym]);
    if (missing.length > 0) {
      const fallbackQuotes = await fetchTradingViewBatchQuotes(missing);
      Object.assign(out, fallbackQuotes);
    }
    return out;
  }

  if (stockSource === 'tradingview') {
    return fetchTradingViewBatchQuotes(cleanSymbols);
  }

  if (stockSource === 'tradegate') {
    const tgResults = await Promise.all(
      cleanSymbols.map(async (sym) => ({ sym, quote: await fetchTradegateQuote(sym) }))
    );
    const missing: string[] = [];
    for (const { sym, quote } of tgResults) {
      if (quote) out[sym] = quote;
      else missing.push(sym);
    }
    // Fallback to TradingView for any custom symbol without a known ISIN
    if (missing.length > 0) {
      const tvFallback = await fetchTradingViewBatchQuotes(missing);
      Object.assign(out, tvFallback);
    }
    return out;
  }

  if (stockSource === 'yahoo') {
    const yahooResults = await Promise.all(
      cleanSymbols.map(async (sym) => ({ sym, quote: await fetchStockLiveQuoteYahoo(sym) }))
    );
    for (const { sym, quote } of yahooResults) {
      if (quote) out[sym] = quote;
    }
    return out;
  }

  // 'auto': TradingView Global Scanner primary (single fast CORS-friendly batch),
  // Tradegate Exchange secondary, Yahoo Finance tertiary for any remaining gaps
  const tvQuotes = await fetchTradingViewBatchQuotes(cleanSymbols);
  Object.assign(out, tvQuotes);

  const missingAfterTv = cleanSymbols.filter((sym) => !out[sym]);
  if (missingAfterTv.length > 0) {
    const tgResults = await Promise.all(
      missingAfterTv.map(async (sym) => ({ sym, quote: await fetchTradegateQuote(sym) }))
    );
    for (const { sym, quote } of tgResults) {
      if (quote) out[sym] = quote;
    }
  }

  const missingAfterTg = cleanSymbols.filter((sym) => !out[sym]);
  if (missingAfterTg.length > 0) {
    const yahooResults = await Promise.all(
      missingAfterTg.map(async (sym) => ({ sym, quote: await fetchStockLiveQuoteYahoo(sym) }))
    );
    for (const { sym, quote } of yahooResults) {
      if (quote) out[sym] = quote;
    }
  }

  return out;
}

export async function fetchStockLiveQuote(
  symbol: string,
  stockSource: StockDataSource = 'auto'
): Promise<StockLiveQuoteResult | null> {
  const cleanSym = symbol.trim().toUpperCase();
  if (!cleanSym) return null;
  const batch = await fetchStockLiveQuotesBatch([cleanSym], stockSource);
  return batch[cleanSym] || null;
}

export async function fetchStockHistoricalPrice(
  symbol: string,
  targetDate: string
): Promise<{
  price: number;
  currency: string;
  effectiveDate: string;
  source: string;
  isPreviousBusinessDay: boolean;
} | null> {
  const cleanSym = symbol.trim().toUpperCase();
  const endDate = new Date(`${targetDate}T23:59:59Z`);
  const startDate = new Date(endDate.getTime() - 10 * 24 * 60 * 60 * 1000);
  const period1 = Math.floor(startDate.getTime() / 1000);
  const period2 = Math.floor(endDate.getTime() / 1000);

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    cleanSym
  )}?period1=${period1}&period2=${period2}&interval=1d`;

  const data = await fetchYahooChart(url);
  const result = data?.chart?.result?.[0];
  if (!result) return null;

  const timestamps = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const currency = (
    result.meta?.currency || (cleanSym.endsWith('.DE') ? 'EUR' : 'USD')
  ).toUpperCase();

  let bestPrice: number | null = null;
  let bestDate: string | null = null;

  for (let i = timestamps.length - 1; i >= 0; i--) {
    const closeVal = closes[i];
    if (typeof closeVal === 'number' && Number.isFinite(closeVal) && closeVal > 0) {
      const d = new Date(timestamps[i] * 1000).toISOString().slice(0, 10);
      if (d <= targetDate) {
        bestPrice = closeVal;
        bestDate = d;
        break;
      }
    }
  }

  if (bestPrice === null || !bestDate) return null;

  return {
    price: bestPrice,
    currency,
    effectiveDate: bestDate,
    source: 'Yahoo Finance',
    isPreviousBusinessDay: bestDate !== targetDate,
  };
}

// ===================== CACHE LOADING & PERSISTENCE =====================

export async function loadCachedMarketSnapshot(): Promise<MarketRatesSnapshot> {
  const entries = await getAllPriceCache();
  const rates: Record<string, number> = { ...FALLBACK_RATES_USD };
  const changes24h: Record<string, number> = {};
  const stockQuotes: MarketRatesSnapshot['stockQuotes'] = {};
  const metalQuotes: NonNullable<MarketRatesSnapshot['metalQuotes']> = {};
  const benchmarkHistory: NonNullable<MarketRatesSnapshot['benchmarkHistory']> = {};
  const inflationRates: Record<InflationCurrency, Record<number, number>> = {
    EUR: { ...FALLBACK_ANNUAL_CPI.EUR },
    USD: { ...FALLBACK_ANNUAL_CPI.USD },
    TRY: { ...FALLBACK_ANNUAL_CPI.TRY },
  };
  let hasCachedCpi = false;
  let latestFetchedAt = '';
  let latestEffectiveDate = getTodayISO();
  let source = 'Yerel Önbellek';

  for (const entry of entries) {
    if (entry.fetchedAt > latestFetchedAt) {
      latestFetchedAt = entry.fetchedAt;
      if (entry.effectiveDate) latestEffectiveDate = entry.effectiveDate;
      if (entry.source && !entry.key.startsWith('cpi:')) source = entry.source;
    }

    if (entry.key.startsWith('fx:')) {
      const code = entry.key.slice(3);
      if (entry.priceUsd > 0) {
        rates[code] = 1 / entry.priceUsd;
      }
      if (typeof entry.changePct24h === 'number') {
        changes24h[code] = entry.changePct24h;
      }
    } else if (entry.key.startsWith('metal:')) {
      const sym = entry.key.slice(6);
      if (
        (typeof entry.nativePrice === 'number' && entry.nativePrice > 0) ||
        (typeof entry.priceUsd === 'number' && entry.priceUsd > 0)
      ) {
        metalQuotes[sym] = {
          priceTry:
            entry.nativeCurrency === 'TRY' && typeof entry.nativePrice === 'number'
              ? entry.nativePrice
              : undefined,
          priceUsd: entry.priceUsd > 0 ? entry.priceUsd : undefined,
          changePct24h: entry.changePct24h,
          source: entry.source || 'Kapalıçarşı',
          fetchedAt: entry.fetchedAt,
        };
      }
    } else if (entry.key.startsWith('stock:')) {
      const sym = entry.key.slice(6);
      if (typeof entry.nativePrice === 'number' && entry.nativePrice > 0) {
        stockQuotes[sym] = {
          price: entry.nativePrice,
          currency: entry.nativeCurrency || 'USD',
          changePct24h: entry.changePct24h ?? 0,
          effectiveDate: entry.effectiveDate || getTodayISO(),
          source: entry.source || 'Önbellek',
          fetchedAt: entry.fetchedAt,
        };
      }
    } else if (entry.key.startsWith('bench:')) {
      const mapKey = entry.key.slice(6);
      if (typeof entry.nativePrice === 'number' && entry.nativePrice > 0) {
        benchmarkHistory[mapKey] = {
          price: entry.nativePrice,
          currency: entry.nativeCurrency || 'USD',
          effectiveDate: entry.effectiveDate || mapKey.split(':')[1] || getTodayISO(),
        };
      }
    } else if (entry.key.startsWith('cpi:')) {
      const [, curRaw, yearRaw] = entry.key.split(':');
      const year = Number.parseInt(yearRaw || '', 10);
      if (
        (curRaw === 'EUR' || curRaw === 'USD' || curRaw === 'TRY') &&
        Number.isFinite(year) &&
        typeof entry.nativePrice === 'number' &&
        Number.isFinite(entry.nativePrice)
      ) {
        inflationRates[curRaw][year] = entry.nativePrice;
        hasCachedCpi = true;
      }
    }
  }

  return {
    rates: sanitizeRates(rates, FALLBACK_RATES_USD),
    changes24h,
    stockQuotes,
    metalQuotes: Object.keys(metalQuotes).length > 0 ? metalQuotes : undefined,
    benchmarkHistory,
    inflationRates,
    inflationSource: hasCachedCpi ? 'Dünya Bankası TÜFE (Önbellek)' : 'Dünya Bankası TÜFE (Referans)',
    effectiveDate: latestEffectiveDate,
    source: latestFetchedAt ? source : 'Çevrimdışı Referans',
    fetchedAt: latestFetchedAt || new Date().toISOString(),
    isCachedFallback: true,
  };
}

/**
 * Fetches live quote + historical purchase-date prices for a user-selected benchmark stock/ETF
 * and stores them in IndexedDB priceCache so comparisons work offline thereafter.
 */
export async function syncBenchmarkStockHistory(
  symbol: string,
  purchaseDates: string[],
  currentMarket: MarketRatesSnapshot
): Promise<MarketRatesSnapshot> {
  const cleanSym = symbol.trim().toUpperCase();
  if (!cleanSym) return currentMarket;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return currentMarket;

  const existingStockQuotes = { ...currentMarket.stockQuotes };
  const existingHistory = { ...(currentMarket.benchmarkHistory || {}) };
  const cacheToWrite: PriceCacheRecord[] = [];
  const nowIso = new Date().toISOString();

  // 1. Ensure live quote for benchmark symbol
  if (!existingStockQuotes[cleanSym]) {
    const live = await fetchStockLiveQuote(cleanSym);
    if (live) {
      existingStockQuotes[cleanSym] = live;
      const fx = currentMarket.rates[live.currency] || 1;
      cacheToWrite.push({
        key: `stock:${cleanSym}`,
        priceUsd: live.price / fx,
        nativePrice: live.price,
        nativeCurrency: live.currency,
        changePct24h: live.changePct24h,
        effectiveDate: live.effectiveDate,
        source: live.source,
        fetchedAt: nowIso,
      });
    }
  }

  // 2. Ensure historical prices for unique purchase dates
  const uniqueDates = Array.from(new Set(purchaseDates.filter(Boolean)));
  const missingDates = uniqueDates.filter((d) => !existingHistory[`${cleanSym}:${d}`]);

  if (missingDates.length > 0) {
    const histResults = await Promise.all(
      missingDates.map(async (date) => ({
        date,
        res: await fetchStockHistoricalPrice(cleanSym, date),
      }))
    );

    for (const { date, res } of histResults) {
      if (res && res.price > 0) {
        const key = `${cleanSym}:${date}`;
        existingHistory[key] = {
          price: res.price,
          currency: res.currency,
          effectiveDate: res.effectiveDate,
        };
        const fx = currentMarket.rates[res.currency] || 1;
        cacheToWrite.push({
          key: `bench:${key}`,
          priceUsd: res.price / fx,
          nativePrice: res.price,
          nativeCurrency: res.currency,
          effectiveDate: res.effectiveDate,
          source: res.source,
          fetchedAt: nowIso,
        });
      }
    }
  }

  if (cacheToWrite.length > 0) {
    await putPriceCacheEntries(cacheToWrite).catch(() => {});
  }

  return {
    ...currentMarket,
    stockQuotes: existingStockQuotes,
    benchmarkHistory: existingHistory,
  };
}

/**
 * Fetches live historical spot USD/oz prices for Gold (XAU) or Silver (XAG) for unique
 * lot purchase dates (jsDelivr archive for >= 2024-03-02, Yahoo GC=F / SI=F for older dates)
 * and persists them into IndexedDB priceCache under `bench:XAU:YYYY-MM-DD` / `bench:XAG:YYYY-MM-DD`.
 */
export async function syncHistoricalMetalBenchmarks(
  metal: 'XAU' | 'XAG',
  purchaseDates: string[],
  currentMarket: MarketRatesSnapshot
): Promise<MarketRatesSnapshot> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return currentMarket;

  const today = getTodayISO();
  const existingHistory = { ...(currentMarket.benchmarkHistory || {}) };
  const uniqueDates = Array.from(
    new Set(purchaseDates.filter((d) => Boolean(d) && d < today))
  );
  const missingDates = uniqueDates.filter((d) => !existingHistory[`${metal}:${d}`]);

  if (missingDates.length === 0) return currentMarket;

  const yahooSym = metal === 'XAU' ? 'GC=F' : 'SI=F';
  const minPlausibleUsd = metal === 'XAU' ? 150 : 4;
  const nowIso = new Date().toISOString();
  const cacheToWrite: PriceCacheRecord[] = [];

  const results = await Promise.all(
    missingDates.map(async (date) => {
      // 1. Try jsDelivr archive for dates >= 2024-03-02
      if (date >= '2024-03-02') {
        for (let offset = 0; offset <= 3; offset++) {
          const probe = offset === 0 ? date : subtractDaysISO(date, offset);
          const jsRes = await fetchJsDelivrCurrencyApi(probe);
          const ratePerUsd = jsRes?.rates?.[metal];
          if (ratePerUsd && ratePerUsd > 0) {
            const usdPerOz = 1 / ratePerUsd;
            if (usdPerOz >= minPlausibleUsd) {
              return {
                date,
                usdPerOz,
                effectiveDate: jsRes.date,
                source: 'Currency API',
              };
            }
          }
        }
      }

      // 2. Try Yahoo Finance historical futures (GC=F / SI=F)
      const yahooRes = await fetchStockHistoricalPrice(yahooSym, date);
      if (yahooRes && yahooRes.price >= minPlausibleUsd) {
        return {
          date,
          usdPerOz: yahooRes.price,
          effectiveDate: yahooRes.effectiveDate,
          source: `Yahoo (${yahooSym})`,
        };
      }

      return null;
    })
  );

  for (const item of results) {
    if (!item) continue;
    const key = `${metal}:${item.date}`;
    existingHistory[key] = {
      price: item.usdPerOz,
      currency: 'USD',
      effectiveDate: item.effectiveDate,
    };
    cacheToWrite.push({
      key: `bench:${key}`,
      priceUsd: item.usdPerOz,
      nativePrice: item.usdPerOz,
      nativeCurrency: 'USD',
      effectiveDate: item.effectiveDate,
      source: item.source,
      fetchedAt: nowIso,
    });
  }

  if (cacheToWrite.length > 0) {
    await putPriceCacheEntries(cacheToWrite).catch(() => {});
  }

  return {
    ...currentMarket,
    benchmarkHistory: existingHistory,
  };
}

/**
 * Free, zero-key ExchangeRate-API Open Access endpoint (160+ fiat currencies, CORS-enabled).
 */
async function fetchOpenExchangeRateApi(): Promise<{
  rates: Record<string, number>;
  date: string;
} | null> {
  const data = await fetchJsonSafe<{
    result?: string;
    time_last_update_unix?: number;
    rates?: Record<string, number>;
  }>('https://open.er-api.com/v6/latest/USD', 6000);

  if (!data || data.result !== 'success' || !data.rates) return null;
  const out: Record<string, number> = { USD: 1 };
  for (const [k, v] of Object.entries(data.rates)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      out[k.toUpperCase()] = v;
    }
  }
  const date = data.time_last_update_unix
    ? new Date(data.time_last_update_unix * 1000).toISOString().slice(0, 10)
    : getTodayISO();
  return { rates: out, date };
}

/**
 * Fetches live COMEX gold (GC=F) & silver (SI=F) prices from Yahoo Finance (free).
 */
async function fetchYahooLiveSpotMetals(): Promise<{ XAU?: number; XAG?: number }> {
  const [gold, silver] = await Promise.all([
    fetchStockLiveQuote('GC=F'),
    fetchStockLiveQuote('SI=F'),
  ]);
  const out: { XAU?: number; XAG?: number } = {};
  if (gold && gold.price > 150) out.XAU = 1 / gold.price;
  if (silver && silver.price > 4) out.XAG = 1 / silver.price;
  return out;
}

/**
 * Safe text fetch helper with timeout (used for TCMB XML).
 */
async function fetchTextSafe(url: string, timeoutMs = 6500): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Free official TCMB (Central Bank of the Republic of Turkey) daily XML FX rates.
 * Uses direct fetch first, then public CORS proxies when called from a browser origin.
 */
async function fetchTcmbRates(): Promise<{
  rates: Record<string, number>;
  date: string;
} | null> {
  const target = 'https://www.tcmb.gov.tr/kurlar/today.xml';
  const candidates = [
    target,
    `https://corsproxy.io/?url=${encodeURIComponent(target)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`,
  ];

  let xml: string | null = null;
  for (const url of candidates) {
    const text = await fetchTextSafe(url, 6500);
    if (text && text.includes('<Tarih_Date') && text.includes('<Currency')) {
      xml = text;
      break;
    }
  }
  if (!xml) return null;

  const dateMatch = xml.match(/Tarih="(\d{2})\.(\d{2})\.(\d{4})"/);
  const date = dateMatch ? `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}` : getTodayISO();

  const tryPerUnit: Record<string, number> = {};
  const blockRegex = /<Currency\b[^>]*CurrencyCode="([A-Z]{3})"[^>]*>([\s\S]*?)<\/Currency>/g;
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(xml)) !== null) {
    const code = match[1];
    const body = match[2];
    const unitMatch = body.match(/<Unit>([\d.]+)<\/Unit>/);
    const sellMatch = body.match(/<ForexSelling>([\d.]+)<\/ForexSelling>/);
    const buyMatch = body.match(/<ForexBuying>([\d.]+)<\/ForexBuying>/);
    const unit = unitMatch ? Number.parseFloat(unitMatch[1]) : 1;
    const rawPrice = sellMatch
      ? Number.parseFloat(sellMatch[1])
      : buyMatch
      ? Number.parseFloat(buyMatch[1])
      : 0;
    if (Number.isFinite(rawPrice) && rawPrice > 0 && Number.isFinite(unit) && unit > 0) {
      tryPerUnit[code] = rawPrice / unit;
    }
  }

  const usdTry = tryPerUnit.USD;
  if (!usdTry || !Number.isFinite(usdTry) || usdTry <= 0) return null;

  const rates: Record<string, number> = {
    USD: 1,
    TRY: usdTry,
  };
  for (const [code, valTry] of Object.entries(tryPerUnit)) {
    if (code === 'USD' || valTry <= 0) continue;
    rates[code] = usdTry / valTry;
  }

  return { rates, date };
}

function parseTurkishMarketNumber(v: number | string | undefined): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v !== 'string') return 0;
  const trimmed = v.replace(/[\$₺€%\s]/g, '').trim();
  if (!trimmed) return 0;
  // Turkish format: "6.216,47" -> dots are thousands separators, comma is decimal separator
  if (trimmed.includes(',')) {
    const normalized = trimmed.replace(/\./g, '').replace(',', '.');
    const n = Number.parseFloat(normalized);
    return Number.isFinite(n) ? n : 0;
  }
  const n = Number.parseFloat(trimmed);
  return Number.isFinite(n) ? n : 0;
}

const KAPALICARSI_METAL_KEY_MAP: Array<{
  jsonKey: string;
  v4Key?: string;
  symbol: string;
  isUsd?: boolean;
}> = [
  { jsonKey: 'gram-altin', v4Key: 'GRA', symbol: 'XAU-GR' },
  { jsonKey: 'gram-has-altin', v4Key: 'HAS', symbol: 'XAU-HAS' },
  { jsonKey: 'ons', v4Key: 'ONS', symbol: 'XAU', isUsd: true },
  { jsonKey: '22-ayar-bilezik', v4Key: 'YIA', symbol: 'XAU-22' },
  { jsonKey: '18-ayar-altin', v4Key: 'OSA', symbol: 'XAU-18' },
  { jsonKey: '14-ayar-altin', v4Key: 'ODA', symbol: 'XAU-14' },
  { jsonKey: 'ceyrek-altin', v4Key: 'CEYREKALTIN', symbol: 'XAU-CEYREK' },
  { jsonKey: 'yarim-altin', v4Key: 'YARIMALTIN', symbol: 'XAU-YARIM' },
  { jsonKey: 'tam-altin', v4Key: 'TAMALTIN', symbol: 'XAU-TAM' },
  { jsonKey: 'gremse-altin', v4Key: 'GREMSEALTIN', symbol: 'XAU-GREMSE' },
  { jsonKey: 'ata-altin', v4Key: 'ATAALTIN', symbol: 'XAU-ATA' },
  { jsonKey: 'resat-altin', v4Key: 'RESATALTIN', symbol: 'XAU-RESAT' },
  { jsonKey: 'hamit-altin', v4Key: 'HAMITALTIN', symbol: 'XAU-HAMIT' },
  { jsonKey: 'gumus', v4Key: 'GUMUS', symbol: 'XAG-GR' },
];

interface KapalicarsiMarketResult {
  fiatRates: Record<string, number>;
  fiatChanges: Record<string, number>;
  metals: { XAU?: number; XAG?: number };
  metalChanges: Record<string, number>;
  metalQuotes: NonNullable<MarketRatesSnapshot['metalQuotes']>;
  date: string;
  sourceName: string;
}

/**
 * Backup free CORS-enabled Turkish free-market header feed from Bigpara (Hürriyet)
 * for USDTRY, EURTRY, GBPTRY and GLDGR (Gram Altın TL).
 */
async function fetchBigparaHeaderBackup(): Promise<KapalicarsiMarketResult | null> {
  const payload = await fetchJsonSafe<{
    data?: Array<{
      SEMBOL?: string;
      ALIS?: number;
      SATIS?: number;
      KAPANIS?: number;
      YUZDEDEGISIM?: number;
      TARIH?: string;
    }>;
  }>('https://api.bigpara.hurriyet.com.tr/doviz/headerlist/anasayfa', 6000);

  if (!Array.isArray(payload?.data) || payload.data.length === 0) return null;

  const bySym = new Map<string, (typeof payload.data)[number]>();
  for (const row of payload.data) {
    if (row?.SEMBOL) bySym.set(row.SEMBOL.toUpperCase(), row);
  }

  const usdRow = bySym.get('USDTRY');
  const usdTry = (usdRow?.SATIS || usdRow?.ALIS || usdRow?.KAPANIS || 0);
  if (!Number.isFinite(usdTry) || usdTry <= 0) return null;

  const nowIso = new Date().toISOString();
  const fiatRates: Record<string, number> = { USD: 1, TRY: usdTry };
  const fiatChanges: Record<string, number> = {};

  const eurRow = bySym.get('EURTRY');
  const eurTry = eurRow?.SATIS || eurRow?.ALIS || 0;
  if (eurTry > 0) {
    fiatRates.EUR = usdTry / eurTry;
    if (typeof eurRow?.YUZDEDEGISIM === 'number') fiatChanges.EUR = eurRow.YUZDEDEGISIM;
  }

  const gbpRow = bySym.get('GBPTRY');
  const gbpTry = gbpRow?.SATIS || gbpRow?.ALIS || 0;
  if (gbpTry > 0) {
    fiatRates.GBP = usdTry / gbpTry;
    if (typeof gbpRow?.YUZDEDEGISIM === 'number') fiatChanges.GBP = gbpRow.YUZDEDEGISIM;
  }

  const metals: { XAU?: number; XAG?: number } = {};
  const metalChanges: Record<string, number> = {};
  const metalQuotes: NonNullable<MarketRatesSnapshot['metalQuotes']> = {};

  const gldRow = bySym.get('GLDGR');
  const gldTry = gldRow?.SATIS || gldRow?.ALIS || 0;
  if (gldTry > 0) {
    const goldOzUsd = (gldTry * TROY_OZ_TO_GRAM) / usdTry;
    if (goldOzUsd > 150 && goldOzUsd < 25_000) {
      metals.XAU = 1 / goldOzUsd;
    }
    if (typeof gldRow?.YUZDEDEGISIM === 'number') {
      metalChanges.XAU = gldRow.YUZDEDEGISIM;
    }
    metalQuotes['XAU-GR'] = {
      priceTry: gldTry,
      buyTry: gldRow?.ALIS || undefined,
      sellTry: gldRow?.SATIS || undefined,
      priceUsd: gldTry / usdTry,
      changePct24h: typeof gldRow?.YUZDEDEGISIM === 'number' ? gldRow.YUZDEDEGISIM : undefined,
      source: 'Kapalıçarşı · Bigpara',
      fetchedAt: nowIso,
    };
  }

  const dateMatch = (usdRow?.TARIH || '').match(/(\d{4}-\d{2}-\d{2})/);
  return {
    fiatRates,
    fiatChanges,
    metals,
    metalChanges,
    metalQuotes,
    date: dateMatch ? dateMatch[1] : getTodayISO(),
    sourceName: 'Kapalıçarşı · Bigpara',
  };
}

/**
 * Free, keyless, browser-CORS-enabled (`ACAO: *`) Kapalıçarşı & Türkiye Serbest Piyasa
 * live FX and Gold/Silver feed (`finans.truncgil.com/today.json`) with Bigpara backup.
 */
async function fetchTruncgilFinans(): Promise<KapalicarsiMarketResult | null> {
  type TruncgilEntry = {
    'Alış'?: number | string;
    'Satış'?: number | string;
    'Tür'?: string;
    'Değişim'?: number | string;
    Buying?: number | string;
    Selling?: number | string;
    Type?: string;
    Change?: number | string;
  };

  const candidates = [
    'https://finans.truncgil.com/today.json',
    'https://finans.truncgil.com/v4/today.json',
    `https://api.allorigins.win/raw?url=${encodeURIComponent('https://finans.truncgil.com/today.json')}`,
  ];

  let data: Record<string, TruncgilEntry | string> | null = null;
  for (const url of candidates) {
    const res = await fetchJsonSafe<Record<string, TruncgilEntry | string>>(url, 6500);
    if (res && typeof res === 'object' && res.USD && typeof res.USD === 'object') {
      data = res;
      break;
    }
  }

  if (!data) {
    return fetchBigparaHeaderBackup();
  }

  const getBuy = (entry?: TruncgilEntry): number =>
    parseTurkishMarketNumber(entry?.['Alış'] ?? entry?.Buying);
  const getSell = (entry?: TruncgilEntry): number =>
    parseTurkishMarketNumber(entry?.['Satış'] ?? entry?.Selling);
  const getChange = (entry?: TruncgilEntry): number | undefined => {
    const raw = entry?.['Değişim'] ?? entry?.Change;
    if (raw === undefined || raw === null || raw === '') return undefined;
    const n = parseTurkishMarketNumber(raw);
    return Number.isFinite(n) ? n : undefined;
  };

  const usdEntry = data.USD as TruncgilEntry;
  const usdTry = getSell(usdEntry) || getBuy(usdEntry);
  if (!usdTry || usdTry <= 0) {
    return fetchBigparaHeaderBackup();
  }

  const nowIso = new Date().toISOString();
  const fiatRates: Record<string, number> = {
    USD: 1,
    TRY: usdTry,
  };
  const fiatChanges: Record<string, number> = {};
  const usdChg = getChange(usdEntry);
  if (usdChg !== undefined) {
    // TRY daily change vs USD is inverse of USD/TRY change
    fiatChanges.TRY = -usdChg;
  }

  for (const [key, val] of Object.entries(data)) {
    if (!val || typeof val !== 'object') continue;
    const typeStr = String(val['Tür'] ?? val.Type ?? '');
    if (
      (typeStr === 'Döviz' || typeStr === 'Currency') &&
      /^[A-Z]{3}$/.test(key) &&
      key !== 'USD'
    ) {
      const priceTry = getSell(val) || getBuy(val);
      if (priceTry > 0) {
        fiatRates[key] = usdTry / priceTry;
        const chg = getChange(val);
        if (chg !== undefined) fiatChanges[key] = chg;
      }
    }
  }

  const metals: { XAU?: number; XAG?: number } = {};
  const metalChanges: Record<string, number> = {};
  const metalQuotes: NonNullable<MarketRatesSnapshot['metalQuotes']> = {};

  for (const mapping of KAPALICARSI_METAL_KEY_MAP) {
    const rawEntry = (data[mapping.jsonKey] ||
      (mapping.v4Key ? data[mapping.v4Key] : undefined)) as TruncgilEntry | undefined;
    if (!rawEntry || typeof rawEntry !== 'object') continue;

    const buyVal = getBuy(rawEntry);
    const sellVal = getSell(rawEntry);
    const priceVal = sellVal || buyVal;
    if (priceVal <= 0) continue;
    const chg = getChange(rawEntry);

    if (mapping.isUsd) {
      metalQuotes[mapping.symbol] = {
        priceUsd: priceVal,
        priceTry: priceVal * usdTry,
        changePct24h: chg,
        source: 'Kapalıçarşı',
        fetchedAt: nowIso,
      };
    } else {
      metalQuotes[mapping.symbol] = {
        priceTry: priceVal,
        buyTry: buyVal > 0 ? buyVal : undefined,
        sellTry: sellVal > 0 ? sellVal : undefined,
        priceUsd: priceVal / usdTry,
        changePct24h: chg,
        source: 'Kapalıçarşı',
        fetchedAt: nowIso,
      };
    }
  }

  // Compute canonical XAU/XAG USD-per-oz rates from Kapalıçarşı Gram Altın & Gram Gümüş
  const graTry = metalQuotes['XAU-GR']?.priceTry;
  if (graTry && graTry > 0) {
    const goldOzUsd = (graTry * TROY_OZ_TO_GRAM) / usdTry;
    if (goldOzUsd > 150 && goldOzUsd < 25_000) {
      metals.XAU = 1 / goldOzUsd;
    }
    if (typeof metalQuotes['XAU-GR']?.changePct24h === 'number') {
      metalChanges.XAU = metalQuotes['XAU-GR'].changePct24h;
    }
  } else if (metalQuotes.XAU?.priceUsd && metalQuotes.XAU.priceUsd > 150) {
    metals.XAU = 1 / metalQuotes.XAU.priceUsd;
  }

  const silverTry = metalQuotes['XAG-GR']?.priceTry;
  if (silverTry && silverTry > 0) {
    const silverOzUsd = (silverTry * TROY_OZ_TO_GRAM) / usdTry;
    if (silverOzUsd > 4 && silverOzUsd < 1_000) {
      metals.XAG = 1 / silverOzUsd;
    }
    if (typeof metalQuotes['XAG-GR']?.changePct24h === 'number') {
      metalChanges.XAG = metalQuotes['XAG-GR'].changePct24h;
    }
  }

  const updateStr = typeof data.Update_Date === 'string' ? data.Update_Date : '';
  const dateMatch = updateStr.match(/(\d{4}-\d{2}-\d{2})/);
  const date = dateMatch ? dateMatch[1] : getTodayISO();

  return {
    fiatRates,
    fiatChanges,
    metals,
    metalChanges,
    metalQuotes,
    date,
    sourceName: 'Kapalıçarşı (TR)',
  };
}

/**
 * Fetches live international & Turkish market data using the user's preferred free data sources
 * (Kapalıçarşı TR, Borsa İstanbul BIST, TCMB, Truncgil, ECB/Frankfurter, Currency API, ExchangeRate-API,
 * Gold-API, TradingView, Tradegate, Yahoo Finance, World Bank CPI)
 * and persists all updated values into IndexedDB priceCache.
 */
export async function refreshLiveMarketData(
  portfolioAssets: PortfolioAssetRecord[],
  extraStockSymbols: string[] = [],
  sourcePrefs?: {
    fxSource?: FxDataSource;
    metalSource?: MetalDataSource;
    stockSource?: StockDataSource;
  }
): Promise<MarketRatesSnapshot> {
  const cached = await loadCachedMarketSnapshot();
  const nowIso = new Date().toISOString();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ...cached, isCachedFallback: true };
  }

  const fxSource: FxDataSource = sourcePrefs?.fxSource || 'auto';
  const metalSource: MetalDataSource = sourcePrefs?.metalSource || 'auto';
  const stockSource: StockDataSource = sourcePrefs?.stockSource || 'auto';
  const yesterdayIso = subtractDaysISO(getTodayISO(), 2);

  const needsKapalicarsi =
    fxSource === 'kapalicarsi' ||
    fxSource === 'truncgil' ||
    metalSource === 'kapalicarsi' ||
    metalSource === 'truncgil';

  // Fetch selected free FX, precious metals, and official World Bank annual CPI inflation in parallel
  const [
    ecbLatest,
    jsLatest,
    erApiLatest,
    tcmbLatest,
    kapalicarsiLatest,
    jsPrev,
    spotMetals,
    yahooMetals,
    liveCpi,
  ] = await Promise.all([
    fxSource === 'auto' || fxSource === 'frankfurter'
      ? fetchFrankfurterRates()
      : Promise.resolve(null),
    fxSource === 'auto' ||
    fxSource === 'jsdelivr' ||
    fxSource === 'tcmb' ||
    fxSource === 'kapalicarsi' ||
    metalSource === 'auto' ||
    metalSource === 'jsdelivr'
      ? fetchJsDelivrCurrencyApi()
      : Promise.resolve(null),
    fxSource === 'er-api' ? fetchOpenExchangeRateApi() : Promise.resolve(null),
    fxSource === 'tcmb' ? fetchTcmbRates() : Promise.resolve(null),
    needsKapalicarsi ? fetchTruncgilFinans() : Promise.resolve(null),
    fetchJsDelivrCurrencyApi(yesterdayIso),
    metalSource === 'auto' || metalSource === 'gold-api'
      ? fetchLiveSpotMetals()
      : Promise.resolve({} as { XAU?: number; XAG?: number }),
    metalSource === 'yahoo'
      ? fetchYahooLiveSpotMetals()
      : Promise.resolve({} as { XAU?: number; XAG?: number }),
    fetchWorldBankAnnualCpi(),
  ]);

  const mergedRates: Record<string, number> = { ...cached.rates };
  const mergedChanges: Record<string, number> = { ...cached.changes24h };
  const mergedInflationRates: Record<InflationCurrency, Record<number, number>> = liveCpi ||
    cached.inflationRates || {
      EUR: { ...FALLBACK_ANNUAL_CPI.EUR },
      USD: { ...FALLBACK_ANNUAL_CPI.USD },
      TRY: { ...FALLBACK_ANNUAL_CPI.TRY },
    };
  const sourcesUsed: string[] = [];
  let effectiveDate = cached.effectiveDate;
  const addSource = (label: string, prepend = false) => {
    if (sourcesUsed.includes(label)) return;
    if (prepend) sourcesUsed.unshift(label);
    else sourcesUsed.push(label);
  };

  // Apply FX rates according to selected free FX source (keep XAU/XAG controlled by metalSource below)
  const applyFiatRates = (rateMap: Record<string, number>) => {
    for (const [code, rate] of Object.entries(rateMap)) {
      if (code === 'XAU' || code === 'XAG') continue;
      mergedRates[code] = rate;
    }
  };

  if (fxSource === 'kapalicarsi' && kapalicarsiLatest) {
    if (jsLatest) applyFiatRates(jsLatest.rates);
    applyFiatRates(kapalicarsiLatest.fiatRates);
    effectiveDate = kapalicarsiLatest.date;
    addSource(kapalicarsiLatest.sourceName || 'Kapalıçarşı (TR)', true);
  } else if (fxSource === 'tcmb' && tcmbLatest) {
    // Seed any rare currency not listed by TCMB from jsDelivr first, then override with official TCMB
    if (jsLatest) applyFiatRates(jsLatest.rates);
    applyFiatRates(tcmbLatest.rates);
    effectiveDate = tcmbLatest.date;
    addSource('TCMB (TR)', true);
  } else if (fxSource === 'truncgil' && kapalicarsiLatest) {
    applyFiatRates(kapalicarsiLatest.fiatRates);
    effectiveDate = kapalicarsiLatest.date;
    addSource('Truncgil Finans (TR)', true);
  } else if (fxSource === 'er-api' && erApiLatest) {
    applyFiatRates(erApiLatest.rates);
    effectiveDate = erApiLatest.date;
    addSource('ExchangeRate-API', true);
  } else if (fxSource === 'jsdelivr' && jsLatest) {
    applyFiatRates(jsLatest.rates);
    effectiveDate = jsLatest.date;
    addSource('Currency API', true);
  } else if (fxSource === 'frankfurter' && ecbLatest) {
    applyFiatRates(ecbLatest.rates);
    effectiveDate = ecbLatest.date;
    addSource('ECB / Frankfurter', true);
  } else {
    // 'auto' or graceful fallback if preferred FX endpoint was unreachable
    if (jsLatest) {
      applyFiatRates(jsLatest.rates);
      effectiveDate = jsLatest.date;
      addSource('Currency API');
    }
    if (ecbLatest) {
      applyFiatRates(ecbLatest.rates);
      effectiveDate = ecbLatest.date;
      addSource('ECB / Frankfurter', true);
    }
    if (!ecbLatest && !jsLatest && kapalicarsiLatest) {
      applyFiatRates(kapalicarsiLatest.fiatRates);
      effectiveDate = kapalicarsiLatest.date;
      addSource(kapalicarsiLatest.sourceName || 'Kapalıçarşı (TR)', true);
    }
    if (!ecbLatest && !jsLatest && !kapalicarsiLatest && tcmbLatest) {
      applyFiatRates(tcmbLatest.rates);
      effectiveDate = tcmbLatest.date;
      addSource('TCMB (TR)', true);
    }
    if (!ecbLatest && !jsLatest && !kapalicarsiLatest && !tcmbLatest && erApiLatest) {
      applyFiatRates(erApiLatest.rates);
      effectiveDate = erApiLatest.date;
      addSource('ExchangeRate-API', true);
    }
  }

  // Apply Gold (XAU) & Silver (XAG) spot rates according to selected free metal source
  const jsXau = jsLatest?.rates?.XAU;
  const jsXag = jsLatest?.rates?.XAG;
  let activeMetalQuotes: MarketRatesSnapshot['metalQuotes'] = undefined;

  if (
    (metalSource === 'kapalicarsi' || metalSource === 'truncgil') &&
    (kapalicarsiLatest?.metals.XAU ||
      kapalicarsiLatest?.metals.XAG ||
      (kapalicarsiLatest && Object.keys(kapalicarsiLatest.metalQuotes).length > 0))
  ) {
    if (kapalicarsiLatest.metals.XAU) mergedRates.XAU = kapalicarsiLatest.metals.XAU;
    if (kapalicarsiLatest.metals.XAG) mergedRates.XAG = kapalicarsiLatest.metals.XAG;
    activeMetalQuotes = kapalicarsiLatest.metalQuotes;
    addSource(
      metalSource === 'kapalicarsi'
        ? kapalicarsiLatest.sourceName || 'Kapalıçarşı (TR)'
        : 'Truncgil Finans (TR)'
    );
  } else if (metalSource === 'yahoo' && (yahooMetals.XAU || yahooMetals.XAG)) {
    if (yahooMetals.XAU) mergedRates.XAU = yahooMetals.XAU;
    if (yahooMetals.XAG) mergedRates.XAG = yahooMetals.XAG;
    addSource('Yahoo Finance');
  } else if (metalSource === 'jsdelivr' && (jsXau || jsXag)) {
    if (jsXau) mergedRates.XAU = jsXau;
    if (jsXag) mergedRates.XAG = jsXag;
    addSource('Currency API');
  } else {
    // 'auto' or 'gold-api' (Gold-API primary, Currency API backup)
    if (jsXau) mergedRates.XAU = jsXau;
    if (jsXag) mergedRates.XAG = jsXag;
    if (spotMetals.XAU || spotMetals.XAG) {
      if (spotMetals.XAU) mergedRates.XAU = spotMetals.XAU;
      if (spotMetals.XAG) mergedRates.XAG = spotMetals.XAG;
      addSource('Gold-API');
    } else if (jsXau || jsXag) {
      addSource('Currency API');
    }
  }

  if (liveCpi) {
    addSource('Dünya Bankası TÜFE');
  }

  // Compute approximate 24h changes in USD value for every currency/metal
  if (jsPrev) {
    for (const [code, currRate] of Object.entries(mergedRates)) {
      const prevRate = jsPrev.rates[code];
      if (prevRate && prevRate > 0 && currRate > 0) {
        // Value of 1 unit of `code` in USD = 1 / rate
        const currUsd = 1 / currRate;
        const prevUsd = 1 / prevRate;
        mergedChanges[code] = ((currUsd - prevUsd) / prevUsd) * 100;
      }
    }
    mergedChanges.USD = 0;
  }

  // Apply direct Kapalıçarşı daily change percentages when Kapalıçarşı/Truncgil is active
  if ((fxSource === 'kapalicarsi' || fxSource === 'truncgil') && kapalicarsiLatest) {
    for (const [code, pct] of Object.entries(kapalicarsiLatest.fiatChanges)) {
      if (Number.isFinite(pct)) mergedChanges[code] = pct;
    }
  }
  if ((metalSource === 'kapalicarsi' || metalSource === 'truncgil') && kapalicarsiLatest) {
    for (const [code, pct] of Object.entries(kapalicarsiLatest.metalChanges)) {
      if (Number.isFinite(pct)) mergedChanges[code] = pct;
    }
  }

  // Fetch stock/ETF quotes for portfolio stocks AND optional benchmark stock symbol
  const stockSymbols = Array.from(
    new Set([
      ...portfolioAssets
        .filter((a) => a.category === 'stock')
        .map((a) => (a.yahooSymbol || a.symbol).toUpperCase()),
      ...extraStockSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean),
    ])
  );

  const stockQuotes: MarketRatesSnapshot['stockQuotes'] = { ...cached.stockQuotes };

  if (stockSymbols.length > 0) {
    const batchQuotes = await fetchStockLiveQuotesBatch(stockSymbols, stockSource);
    const stockSources = new Set<string>();
    for (const [sym, quote] of Object.entries(batchQuotes)) {
      stockQuotes[sym] = quote;
      if (quote.source) stockSources.add(quote.source);
    }
    for (const s of stockSources) {
      addSource(s);
    }
  }

  const gotAnyLiveData = Boolean(
    ecbLatest ||
      jsLatest ||
      erApiLatest ||
      tcmbLatest ||
      kapalicarsiLatest ||
      spotMetals.XAU ||
      spotMetals.XAG ||
      yahooMetals.XAU ||
      yahooMetals.XAG ||
      liveCpi
  );

  const cleanMergedRates = sanitizeRates(mergedRates, cached.rates);

  // Persist to IndexedDB priceCache
  if (gotAnyLiveData || stockSymbols.length > 0) {
    const cacheRecords: PriceCacheRecord[] = [];

    for (const [code, rate] of Object.entries(cleanMergedRates)) {
      if (rate > 0 && Number.isFinite(rate)) {
        cacheRecords.push({
          key: `fx:${code}`,
          priceUsd: 1 / rate,
          changePct24h: mergedChanges[code] ?? 0,
          effectiveDate,
          source: sourcesUsed.join(' + ') || 'Piyasa Verisi',
          fetchedAt: nowIso,
        });
      }
    }

    if (activeMetalQuotes) {
      for (const [sym, mq] of Object.entries(activeMetalQuotes)) {
        const usdVal =
          mq.priceUsd && mq.priceUsd > 0
            ? mq.priceUsd
            : mq.priceTry && cleanMergedRates.TRY > 0
            ? mq.priceTry / cleanMergedRates.TRY
            : 0;
        if (usdVal > 0) {
          cacheRecords.push({
            key: `metal:${sym}`,
            priceUsd: usdVal,
            nativePrice: mq.priceTry ?? mq.priceUsd,
            nativeCurrency: mq.priceTry ? 'TRY' : 'USD',
            changePct24h: mq.changePct24h,
            effectiveDate,
            source: mq.source,
            fetchedAt: mq.fetchedAt,
          });
        }
      }
    }

    for (const [sym, q] of Object.entries(stockQuotes)) {
      const fxRate = cleanMergedRates[q.currency] || 1;
      cacheRecords.push({
        key: `stock:${sym}`,
        priceUsd: q.price / fxRate,
        nativePrice: q.price,
        nativeCurrency: q.currency,
        changePct24h: q.changePct24h,
        effectiveDate: q.effectiveDate,
        source: q.source,
        fetchedAt: q.fetchedAt,
      });
    }

    if (liveCpi) {
      for (const cur of ['EUR', 'USD', 'TRY'] as const) {
        for (const [yearStr, ratePct] of Object.entries(liveCpi[cur])) {
          cacheRecords.push({
            key: `cpi:${cur}:${yearStr}`,
            priceUsd: 1,
            nativePrice: ratePct,
            nativeCurrency: cur,
            effectiveDate,
            source: 'Dünya Bankası TÜFE',
            fetchedAt: nowIso,
          });
        }
      }
    }

    await putPriceCacheEntries(cacheRecords).catch(() => {});
  }

  return {
    rates: cleanMergedRates,
    changes24h: mergedChanges,
    stockQuotes,
    metalQuotes: activeMetalQuotes,
    benchmarkHistory: cached.benchmarkHistory || {},
    inflationRates: mergedInflationRates,
    inflationSource: liveCpi ? 'Dünya Bankası TÜFE' : cached.inflationSource || 'Dünya Bankası TÜFE',
    effectiveDate,
    source: gotAnyLiveData ? sourcesUsed.join(' · ') : cached.source,
    fetchedAt: gotAnyLiveData ? nowIso : cached.fetchedAt,
    isCachedFallback: !gotAnyLiveData,
  };
}

// ===================== HISTORICAL LOOKUP FOR LOT ENTRY =====================

export interface HistoricalLookupResult {
  unitPriceInPurchaseCurrency: number;
  purchaseCurrency: string;
  ratesSnapshot: Record<string, number>;
  effectiveDate: string;
  source: string;
  isPreviousBusinessDay: boolean;
  isFallback: boolean;
}

/**
 * Fetches historical FX rates (ECB/Frankfurter + jsDelivr) for a target YYYY-MM-DD date.
 * Automatically steps back to the last business day if markets were closed.
 */
export async function fetchHistoricalRatesForDate(
  targetDate: string,
  fallbackRates: Record<string, number>
): Promise<{
  rates: Record<string, number>;
  effectiveDate: string;
  source: string;
  isPreviousBusinessDay: boolean;
  isFallback: boolean;
}> {
  const today = getTodayISO();
  if (targetDate >= today) {
    return {
      rates: { ...fallbackRates },
      effectiveDate: today,
      source: 'Güncel Kur',
      isPreviousBusinessDay: false,
      isFallback: false,
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      rates: { ...fallbackRates },
      effectiveDate: targetDate,
      source: 'Çevrimdışı Önbellek',
      isPreviousBusinessDay: false,
      isFallback: true,
    };
  }

  // Try ECB/Frankfurter (automatically resolves weekends/holidays to last ECB business day)
  // AND jsDelivr currency-api (which includes XAU/XAG historical spot rates!)
  const ecbPromise = fetchFrankfurterRates(targetDate);

  // jsDelivr historical dates exist from ~2024-03-02 onward; try targetDate and step back up to 3 days if needed
  const jsPromise = (async () => {
    for (let offset = 0; offset <= 3; offset++) {
      const probeDate = offset === 0 ? targetDate : subtractDaysISO(targetDate, offset);
      const res = await fetchJsDelivrCurrencyApi(probeDate);
      if (res) return res;
    }
    return null;
  })();

  const [ecbRes, jsRes] = await Promise.all([ecbPromise, jsPromise]);

  // Never seed XAU/XAG with today's fallbackRates when building a historical snapshot
  const merged: Record<string, number> = { ...fallbackRates };
  delete merged.XAU;
  delete merged.XAG;

  const sources: string[] = [];
  let effectiveDate = targetDate;

  if (jsRes) {
    for (const [k, v] of Object.entries(jsRes.rates)) {
      merged[k] = v;
    }
    effectiveDate = jsRes.date;
    sources.push('Currency API');
  }

  if (ecbRes) {
    for (const [k, v] of Object.entries(ecbRes.rates)) {
      merged[k] = v;
    }
    effectiveDate = ecbRes.date;
    sources.unshift('ECB / Frankfurter');
  }

  // If historical XAU or XAG wasn't supplied by jsDelivr (e.g. pre-2024 dates),
  // try Yahoo Finance GC=F / SI=F first, then fall back to verified historical LBMA reference table
  if (!merged.XAU || !merged.XAG) {
    const [goldHist, silverHist] = await Promise.all([
      !merged.XAU ? fetchStockHistoricalPrice('GC=F', targetDate) : Promise.resolve(null),
      !merged.XAG ? fetchStockHistoricalPrice('SI=F', targetDate) : Promise.resolve(null),
    ]);

    if (!merged.XAU && goldHist && goldHist.price > 150) {
      merged.XAU = 1 / goldHist.price;
      sources.push('Yahoo Gold (GC=F)');
    }
    if (!merged.XAG && silverHist && silverHist.price > 4) {
      merged.XAG = 1 / silverHist.price;
      if (!sources.includes('Yahoo Silver (SI=F)')) {
        sources.push('Yahoo Silver (SI=F)');
      }
    }

    if (!merged.XAU) {
      const refGold = getHistoricalMetalReferenceUsd('XAU', targetDate);
      if (refGold && refGold > 0) {
        merged.XAU = 1 / refGold;
      }
    }
    if (!merged.XAG) {
      const refSilver = getHistoricalMetalReferenceUsd('XAG', targetDate);
      if (refSilver && refSilver > 0) {
        merged.XAG = 1 / refSilver;
      }
    }
  }

  if (!ecbRes && !jsRes && !merged.XAU && !merged.XAG) {
    return {
      rates: { ...fallbackRates },
      effectiveDate: targetDate,
      source: 'Önbellek (Manuel girilebilir)',
      isPreviousBusinessDay: false,
      isFallback: true,
    };
  }

  const sanitized = sanitizeRates(merged, fallbackRates);
  // Preserve explicit absence if historical metal rate could not be resolved at all
  if (!merged.XAU) delete sanitized.XAU;
  if (!merged.XAG) delete sanitized.XAG;

  return {
    rates: sanitized,
    effectiveDate,
    source: sources.length > 0 ? sources.join(' · ') : 'Tarihsel Referans',
    isPreviousBusinessDay: effectiveDate !== targetDate,
    isFallback: !ecbRes && !jsRes,
  };
}

/**
 * Computes unit price of any catalog asset in a desired purchaseCurrency for a given date.
 */
export async function lookupHistoricalAssetPrice(
  asset: Pick<
    CatalogAsset,
    'symbol' | 'category' | 'nativeCurrency' | 'pureGramsPerUnit' | 'metalType' | 'yahooSymbol'
  >,
  targetDate: string,
  purchaseCurrency: string,
  currentMarket: MarketRatesSnapshot
): Promise<HistoricalLookupResult> {
  const isToday = targetDate >= getTodayISO();

  const histFx = isToday
    ? {
        rates: currentMarket.rates,
        effectiveDate: currentMarket.effectiveDate,
        source: currentMarket.source,
        isPreviousBusinessDay: false,
        isFallback: currentMarket.isCachedFallback,
      }
    : await fetchHistoricalRatesForDate(targetDate, currentMarket.rates);

  const rates = histFx.rates;
  const purchaseFxRate = rates[purchaseCurrency] || 1;

  // 1. Stock / ETF
  if (asset.category === 'stock') {
    const sym = (asset.yahooSymbol || asset.symbol).toUpperCase();

    if (isToday) {
      const liveQuote = currentMarket.stockQuotes[sym] || (await fetchStockLiveQuote(sym));
      if (liveQuote) {
        const quoteFx = rates[liveQuote.currency] || 1;
        const priceUsd = liveQuote.price / quoteFx;
        const unitPrice = priceUsd * purchaseFxRate;
        return {
          unitPriceInPurchaseCurrency: unitPrice,
          purchaseCurrency,
          ratesSnapshot: rates,
          effectiveDate: liveQuote.effectiveDate,
          source: liveQuote.source,
          isPreviousBusinessDay: false,
          isFallback: false,
        };
      }
    } else {
      const histStock = await fetchStockHistoricalPrice(sym, targetDate);
      if (histStock) {
        const quoteFx = rates[histStock.currency] || 1;
        const priceUsd = histStock.price / quoteFx;
        const unitPrice = priceUsd * purchaseFxRate;
        return {
          unitPriceInPurchaseCurrency: unitPrice,
          purchaseCurrency,
          ratesSnapshot: rates,
          effectiveDate: histStock.effectiveDate,
          source: histStock.source,
          isPreviousBusinessDay: histStock.isPreviousBusinessDay,
          isFallback: false,
        };
      }
    }

    return {
      unitPriceInPurchaseCurrency: 0,
      purchaseCurrency,
      ratesSnapshot: rates,
      effectiveDate: histFx.effectiveDate,
      source: 'Fiyat bulunamadı — manuel girin',
      isPreviousBusinessDay: false,
      isFallback: true,
    };
  }

  // 2. Precious Metal (Gold / Silver)
  if (asset.category === 'metal') {
    const metalKey = asset.metalType || 'XAU';
    const metalPerUsd = rates[metalKey] || FALLBACK_RATES_USD[metalKey];
    const pricePerOzUsd = metalPerUsd > 0 ? 1 / metalPerUsd : 0;
    const pureGrams = asset.pureGramsPerUnit ?? 1;
    const priceUsd = (pricePerOzUsd / TROY_OZ_TO_GRAM) * pureGrams;
    const unitPrice = priceUsd * purchaseFxRate;

    return {
      unitPriceInPurchaseCurrency: unitPrice,
      purchaseCurrency,
      ratesSnapshot: rates,
      effectiveDate: histFx.effectiveDate,
      source: histFx.source,
      isPreviousBusinessDay: histFx.isPreviousBusinessDay,
      isFallback: histFx.isFallback,
    };
  }

  // 3. Currency (FX)
  const assetRatePerUsd = rates[asset.symbol] || FALLBACK_RATES_USD[asset.symbol] || 1;
  const priceUsd = 1 / assetRatePerUsd;
  const unitPrice = priceUsd * purchaseFxRate;

  return {
    unitPriceInPurchaseCurrency: unitPrice,
    purchaseCurrency,
    ratesSnapshot: rates,
    effectiveDate: histFx.effectiveDate,
    source: histFx.source,
    isPreviousBusinessDay: histFx.isPreviousBusinessDay,
    isFallback: histFx.isFallback,
  };
}

// ===================== 5-YEAR HISTORICAL CHART SERIES =====================

export type HistoryRangeId = '6m' | '1y' | '3y' | '5y';

export interface AssetHistoryPoint {
  date: string; // YYYY-MM-DD
  price: number;
}

export interface AssetHistorySeries {
  points: AssetHistoryPoint[];
  currency: string;
  source: string;
  fetchedAt: string;
}

const HISTORY_5Y_CACHE = new Map<string, { ts: number; data: AssetHistorySeries }>();
const HISTORY_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

function downsampleHistoryPoints(
  points: AssetHistoryPoint[],
  maxPoints = 260
): AssetHistoryPoint[] {
  if (points.length <= maxPoints) return points;
  const out: AssetHistoryPoint[] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints - 1; i++) {
    out.push(points[Math.round(i * step)]);
  }
  out.push(points[points.length - 1]);
  return out;
}

function appendOrUpdateLivePoint(
  points: AssetHistoryPoint[],
  todayIso: string,
  livePrice: number
): AssetHistoryPoint[] {
  if (!Number.isFinite(livePrice) || livePrice <= 0) return points;
  const copy = points.slice();
  const last = copy[copy.length - 1];
  if (last && last.date >= todayIso) {
    copy[copy.length - 1] = { date: last.date, price: livePrice };
  } else {
    copy.push({ date: todayIso, price: livePrice });
  }
  return copy;
}

function lookupRateOnOrBefore(
  series: AssetHistoryPoint[],
  dateIso: string,
  fallback: number
): number {
  if (series.length === 0) return fallback;
  let lo = 0;
  let hi = series.length - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid].date <= dateIso) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return series[best]?.price || fallback;
}

async function fetchFrankfurterTimeSeries(
  baseCur: string,
  targetCur: string,
  startIso: string,
  endIso: string
): Promise<AssetHistoryPoint[] | null> {
  const from = baseCur.toUpperCase();
  const to = targetCur.toUpperCase();
  if (from === to) return null;

  const urls = [
    `https://api.frankfurter.dev/v1/${startIso}..${endIso}?base=${encodeURIComponent(
      from
    )}&symbols=${encodeURIComponent(to)}`,
    `https://api.frankfurter.app/${startIso}..${endIso}?from=${encodeURIComponent(
      from
    )}&to=${encodeURIComponent(to)}`,
  ];

  for (const url of urls) {
    const data = await fetchJsonSafe<{ rates?: Record<string, Record<string, number>> }>(
      url,
      8500
    );
    if (!data?.rates) continue;

    const entries = Object.entries(data.rates)
      .map(([date, map]) => ({ date, price: map?.[to] }))
      .filter(
        (p): p is AssetHistoryPoint =>
          typeof p.price === 'number' && Number.isFinite(p.price) && p.price > 0
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    if (entries.length >= 5) {
      return downsampleHistoryPoints(entries, 260);
    }
  }

  return null;
}

async function fetchYahoo5YSeries(
  symbol: string
): Promise<{ points: AssetHistoryPoint[]; currency: string } | null> {
  const cleanSym = symbol.trim().toUpperCase();
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    cleanSym
  )}?range=5y&interval=1wk`;

  const data = await fetchYahooChart(url);
  const result = data?.chart?.result?.[0];
  if (!result) return null;

  const timestamps = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const byDate = new Map<string, number>();

  for (let i = 0; i < timestamps.length; i++) {
    const ts = timestamps[i];
    const close = closes[i];
    if (
      typeof ts === 'number' &&
      typeof close === 'number' &&
      Number.isFinite(close) &&
      close > 0
    ) {
      const iso = new Date(ts * 1000).toISOString().slice(0, 10);
      byDate.set(iso, close);
    }
  }

  const points: AssetHistoryPoint[] = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, price]) => ({ date, price }));

  if (points.length < 3) return null;

  const currency = (
    result.meta?.currency ||
    (cleanSym.endsWith('.IS') ? 'TRY' : cleanSym.endsWith('.DE') ? 'EUR' : 'USD')
  ).toUpperCase();

  return { points, currency };
}

function buildReferenceMetalSeriesUsd(
  metal: 'XAU' | 'XAG',
  startIso: string,
  todayIso: string,
  liveOzUsd: number
): AssetHistoryPoint[] {
  const points: AssetHistoryPoint[] = [];
  const startMs = Date.parse(`${startIso}T00:00:00Z`);
  const endMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs >= endMs) return [];

  const lastAnchorDate = '2026-03-01';
  const lastAnchorMs = Date.parse(`${lastAnchorDate}T00:00:00Z`);
  const lastAnchorPrice = getHistoricalMetalReferenceUsd(metal, lastAnchorDate) ?? liveOzUsd;

  const weekMs = 7 * 86400 * 1000;
  for (let ms = startMs; ms <= endMs; ms += weekMs) {
    const iso = new Date(ms).toISOString().slice(0, 10);
    let price = getHistoricalMetalReferenceUsd(metal, iso);
    if (price == null) {
      if (ms > lastAnchorMs && endMs > lastAnchorMs && liveOzUsd > 0) {
        const t = Math.min(1, (ms - lastAnchorMs) / (endMs - lastAnchorMs));
        price = lastAnchorPrice + (liveOzUsd - lastAnchorPrice) * t;
      } else {
        price = liveOzUsd;
      }
    }
    if (price && Number.isFinite(price) && price > 0) {
      points.push({ date: iso, price });
    }
  }

  return appendOrUpdateLivePoint(points, todayIso, liveOzUsd);
}

function buildTradingViewPerfHistory(
  perf: TradingViewPerfSnapshot,
  todayIso: string
): AssetHistoryPoint[] {
  const anchors: Array<{ daysAgo: number; perfPct: number | null }> = [
    { daysAgo: 365 * 5, perfPct: perf.perf5Y },
    { daysAgo: 365 * 3, perfPct: perf.perf3Y },
    { daysAgo: 365, perfPct: perf.perfY },
    { daysAgo: 183, perfPct: perf.perf6M },
    { daysAgo: 91, perfPct: perf.perf3M },
    { daysAgo: 30, perfPct: perf.perf1M },
    { daysAgo: 7, perfPct: perf.perfW },
  ];

  const keyPoints: AssetHistoryPoint[] = [];
  for (const a of anchors) {
    if (a.perfPct === null || !Number.isFinite(a.perfPct)) continue;
    const denom = 1 + a.perfPct / 100;
    if (denom <= 0.001) continue;
    const price = perf.close / denom;
    if (Number.isFinite(price) && price > 0) {
      keyPoints.push({ date: subtractDaysISO(todayIso, a.daysAgo), price });
    }
  }
  keyPoints.push({ date: todayIso, price: perf.close });
  keyPoints.sort((a, b) => a.date.localeCompare(b.date));

  if (keyPoints.length < 2) return keyPoints;

  // Interpolate smoothly between verified anchor points so hovering works cleanly across the timeline
  const dense: AssetHistoryPoint[] = [];
  for (let i = 0; i < keyPoints.length - 1; i++) {
    const a = keyPoints[i];
    const b = keyPoints[i + 1];
    const aMs = Date.parse(`${a.date}T00:00:00Z`);
    const bMs = Date.parse(`${b.date}T00:00:00Z`);
    const days = Math.max(1, Math.round((bMs - aMs) / 86400000));
    const steps = Math.min(24, Math.max(2, Math.round(days / 30)));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const ms = Math.round(aMs + (bMs - aMs) * t);
      const iso = new Date(ms).toISOString().slice(0, 10);
      const price = a.price + (b.price - a.price) * t;
      dense.push({ date: iso, price });
    }
  }
  dense.push(keyPoints[keyPoints.length - 1]);
  return dense;
}

function getQuoteUnitMultiplierPerUsd(
  unit: string,
  rates: Record<string, number>
): number {
  const u = unit.toUpperCase();
  if (u === 'USD') return 1;
  if (u === 'XAU-GR') {
    const xauPerUsd = rates.XAU || FALLBACK_RATES_USD.XAU;
    return xauPerUsd * TROY_OZ_TO_GRAM;
  }
  if (u === 'XAG-GR') {
    const xagPerUsd = rates.XAG || FALLBACK_RATES_USD.XAG;
    return xagPerUsd * TROY_OZ_TO_GRAM;
  }
  return rates[u] || FALLBACK_RATES_USD[u] || 1;
}

async function fetchUsdToQuoteUnitSeries(
  targetUnit: string,
  startIso: string,
  todayIso: string,
  safeRates: Record<string, number>
): Promise<AssetHistoryPoint[] | null> {
  const u = targetUnit.toUpperCase();
  if (u === 'USD') return null;

  if (u === 'XAU' || u === 'XAU-GR' || u === 'XAG' || u === 'XAG-GR') {
    const metalKey: 'XAU' | 'XAG' = u.startsWith('XAG') ? 'XAG' : 'XAU';
    const isGram = u.endsWith('-GR');
    const metalPerUsd = safeRates[metalKey] || FALLBACK_RATES_USD[metalKey];
    const liveOzUsd = metalPerUsd > 0 ? 1 / metalPerUsd : 0;
    const ozSeries = buildReferenceMetalSeriesUsd(metalKey, startIso, todayIso, liveOzUsd);
    return ozSeries.map((pt) => ({
      date: pt.date,
      price: pt.price > 0 ? (isGram ? TROY_OZ_TO_GRAM / pt.price : 1 / pt.price) : 0,
    }));
  }

  const frank = await fetchFrankfurterTimeSeries('USD', u, startIso, todayIso);
  if (frank && frank.length >= 5) return frank;
  const yahoo = await fetchYahoo5YSeries(`USD${u}=X`);
  return yahoo?.points ?? null;
}

/**
 * Fetches a 5-year historical price series (weekly resolution + today's live price)
 * for any catalog asset (Gold/Silver, Currency, or Stock/ETF) expressed in any valuation unit,
 * enabling instant client-side slicing across 6M, 1Y, 3Y, and 5Y ranges.
 */
export async function fetchAssetHistory5Y(
  asset: CatalogAsset,
  quoteUnit: string,
  currentMarket: MarketRatesSnapshot
): Promise<AssetHistorySeries> {
  const todayIso = getTodayISO();
  const startIso = subtractDaysISO(todayIso, 5 * 365 + 7);
  const safeRates = sanitizeRates(currentMarket.rates, FALLBACK_RATES_USD);
  const cleanQuoteUnit = quoteUnit.toUpperCase();

  const cacheKey = `${asset.id}:${cleanQuoteUnit}`;
  const cached = HISTORY_5Y_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < HISTORY_CACHE_TTL_MS) {
    return cached.data;
  }

  // 1. STOCK / ETF
  if (asset.category === 'stock') {
    const sym = (asset.yahooSymbol || asset.symbol).toUpperCase();
    const liveQuote = currentMarket.stockQuotes[sym];

    // Fetch TradingView performance snapshot (browser-CORS safe) if not cached
    let tvPerf = TV_PERF_CACHE.get(sym);
    if (!tvPerf || Date.now() - tvPerf.fetchedAt > HISTORY_CACHE_TTL_MS) {
      await fetchTradingViewBatchQuotes([sym]);
      tvPerf = TV_PERF_CACHE.get(sym);
    }

    // Try Yahoo 5Y weekly series for highest chart resolution, with instant TradingView fallback
    const yahoo = await fetchYahoo5YSeries(sym);
    const nativeCur = (
      yahoo?.currency ||
      tvPerf?.currency ||
      liveQuote?.currency ||
      asset.nativeCurrency ||
      'USD'
    ).toUpperCase();

    let points: AssetHistoryPoint[] = [];
    let source = 'Veri alınamadı';

    if (yahoo && yahoo.points.length >= 10) {
      points = yahoo.points;
      source = 'Yahoo Finance (5 Yıl)';
    } else if (tvPerf && tvPerf.close > 0) {
      points = buildTradingViewPerfHistory(tvPerf, todayIso);
      source = 'TradingView (6A · 1Y · 3Y · 5Y)';
    }

    if (liveQuote && Number.isFinite(liveQuote.price) && liveQuote.price > 0) {
      points = appendOrUpdateLivePoint(points, todayIso, liveQuote.price);
    }

    const series: AssetHistorySeries = {
      points,
      currency: nativeCur,
      source,
      fetchedAt: new Date().toISOString(),
    };
    if (points.length >= 2) {
      HISTORY_5Y_CACHE.set(cacheKey, { ts: Date.now(), data: series });
    }
    return series;
  }

  // 2. CURRENCY (FX)
  if (asset.category === 'currency') {
    const fromCur = asset.symbol.toUpperCase();
    const targetUnit =
      fromCur === cleanQuoteUnit ? (cleanQuoteUnit === 'TRY' ? 'USD' : 'TRY') : cleanQuoteUnit;
    const isMetalTarget =
      targetUnit === 'XAU' ||
      targetUnit === 'XAU-GR' ||
      targetUnit === 'XAG' ||
      targetUnit === 'XAG-GR';

    let points: AssetHistoryPoint[] = [];
    let source = 'Geçmiş veri alınamadı';

    if (!isMetalTarget) {
      const frank = await fetchFrankfurterTimeSeries(fromCur, targetUnit, startIso, todayIso);
      if (frank && frank.length >= 5) {
        points = frank;
        source = 'ECB / Frankfurter (5 Yıl)';
      } else {
        const yahooFx = await fetchYahoo5YSeries(`${fromCur}${targetUnit}=X`);
        if (yahooFx && yahooFx.points.length >= 5) {
          points = yahooFx.points;
          source = 'Yahoo Finance FX (5 Yıl)';
        }
      }
    } else {
      const [fromToUsd, usdToMetal] = await Promise.all([
        fromCur === 'USD'
          ? Promise.resolve<AssetHistoryPoint[] | null>(null)
          : fetchFrankfurterTimeSeries(fromCur, 'USD', startIso, todayIso),
        fetchUsdToQuoteUnitSeries(targetUnit, startIso, todayIso, safeRates),
      ]);
      if (usdToMetal && usdToMetal.length >= 5) {
        const liveFromPerUsd = safeRates[fromCur] || FALLBACK_RATES_USD[fromCur] || 1;
        const liveFromToUsd = liveFromPerUsd > 0 ? 1 / liveFromPerUsd : 1;
        points = usdToMetal.map((pt) => {
          const usdPerFrom =
            fromCur === 'USD'
              ? 1
              : fromToUsd && fromToUsd.length > 0
              ? lookupRateOnOrBefore(fromToUsd, pt.date, liveFromToUsd)
              : liveFromToUsd;
          return { date: pt.date, price: usdPerFrom * pt.price };
        });
        source = 'ECB + Altın/Gümüş Arşivi (5 Yıl)';
      }
    }

    const fromPerUsd = safeRates[fromCur] || FALLBACK_RATES_USD[fromCur] || 1;
    const targetPerUsd = getQuoteUnitMultiplierPerUsd(targetUnit, safeRates);
    const liveRate = fromPerUsd > 0 ? targetPerUsd / fromPerUsd : 0;
    const finalPoints = appendOrUpdateLivePoint(points, todayIso, liveRate);

    const series: AssetHistorySeries = {
      points: finalPoints,
      currency: targetUnit,
      source,
      fetchedAt: new Date().toISOString(),
    };
    if (finalPoints.length >= 2) {
      HISTORY_5Y_CACHE.set(cacheKey, { ts: Date.now(), data: series });
    }
    return series;
  }

  // 3. PRECIOUS METAL (GOLD / SILVER)
  const metalKey: 'XAU' | 'XAG' = asset.metalType === 'XAG' ? 'XAG' : 'XAU';
  const displayUnit =
    asset.symbol === 'XAU' || asset.symbol === 'XAG'
      ? cleanQuoteUnit === asset.symbol
        ? 'USD'
        : cleanQuoteUnit
      : cleanQuoteUnit === asset.symbol
      ? 'USD'
      : cleanQuoteUnit;
  const pureGrams = asset.pureGramsPerUnit ?? 1;

  const metalPerUsd = safeRates[metalKey] || FALLBACK_RATES_USD[metalKey];
  const liveOzUsd = metalPerUsd > 0 ? 1 / metalPerUsd : 0;
  const liveDisplayFx = getQuoteUnitMultiplierPerUsd(displayUnit, safeRates);
  const liveUnitPrice = (liveOzUsd / TROY_OZ_TO_GRAM) * pureGrams * liveDisplayFx;

  const yahooMetalSymbol = metalKey === 'XAU' ? 'GC=F' : 'SI=F';

  const [yahooMetal, fxSeries] = await Promise.all([
    fetchYahoo5YSeries(yahooMetalSymbol),
    displayUnit === 'USD'
      ? Promise.resolve<AssetHistoryPoint[] | null>(null)
      : fetchUsdToQuoteUnitSeries(displayUnit, startIso, todayIso, safeRates),
  ]);

  let ozUsdPoints: AssetHistoryPoint[];
  let metalSourceLabel: string;

  if (yahooMetal && yahooMetal.points.length >= 10) {
    ozUsdPoints = yahooMetal.points;
    metalSourceLabel = 'Yahoo Finance (COMEX)';
  } else {
    ozUsdPoints = buildReferenceMetalSeriesUsd(metalKey, startIso, todayIso, liveOzUsd);
    metalSourceLabel = 'LBMA / COMEX Arşiv';
  }

  const convertedPoints: AssetHistoryPoint[] = ozUsdPoints.map((pt) => {
    const fx =
      displayUnit === 'USD'
        ? 1
        : fxSeries && fxSeries.length > 0
        ? lookupRateOnOrBefore(fxSeries, pt.date, liveDisplayFx)
        : liveDisplayFx;
    return {
      date: pt.date,
      price: (pt.price / TROY_OZ_TO_GRAM) * pureGrams * fx,
    };
  });

  const finalPoints = appendOrUpdateLivePoint(convertedPoints, todayIso, liveUnitPrice);
  const source =
    displayUnit === 'USD'
      ? `${metalSourceLabel} (5 Yıl)`
      : fxSeries && fxSeries.length > 0
      ? `${metalSourceLabel} + ECB Kur (5 Yıl)`
      : `${metalSourceLabel} (5 Yıl)`;

  const series: AssetHistorySeries = {
    points: finalPoints,
    currency: displayUnit,
    source,
    fetchedAt: new Date().toISOString(),
  };
  if (finalPoints.length >= 2) {
    HISTORY_5Y_CACHE.set(cacheKey, { ts: Date.now(), data: series });
  }
  return series;
}

const RANGE_DAYS: Record<HistoryRangeId, number> = {
  '6m': 183,
  '1y': 365,
  '3y': 365 * 3,
  '5y': 365 * 5,
};

export function computeHistoryRangeReturnPct(
  points: AssetHistoryPoint[],
  range: HistoryRangeId
): number | null {
  if (!points || points.length < 2) return null;
  const last = points[points.length - 1];
  const lastMs = Date.parse(`${last.date}T00:00:00Z`);
  if (!Number.isFinite(lastMs) || !(last.price > 0)) return null;

  const cutoffMs = lastMs - RANGE_DAYS[range] * 86400 * 1000;
  let startIdx = 0;
  for (let i = 0; i < points.length; i++) {
    const ms = Date.parse(`${points[i].date}T00:00:00Z`);
    if (ms >= cutoffMs) {
      startIdx = i > 0 ? i - 1 : 0;
      break;
    }
  }

  const startPrice = points[startIdx]?.price;
  if (!Number.isFinite(startPrice) || startPrice <= 0) return null;
  const pct = ((last.price - startPrice) / startPrice) * 100;
  return Number.isFinite(pct) ? pct : null;
}

export type AssetRangeReturns = Record<HistoryRangeId, number | null>;

const RANGE_RETURNS_CACHE = new Map<string, { ts: number; data: AssetRangeReturns }>();

/**
 * Computes percentage returns over 6M, 1Y, 3Y, and 5Y for any catalog asset expressed
 * consistently in the target quoteUnit (currency or metal base unit), cached in memory.
 */
export async function fetchAssetRangeReturns(
  asset: CatalogAsset,
  quoteUnit: string,
  currentMarket: MarketRatesSnapshot
): Promise<AssetRangeReturns> {
  const cleanQuoteUnit = quoteUnit.toUpperCase();
  const cacheKey = `${asset.id}:${cleanQuoteUnit}`;
  const cached = RANGE_RETURNS_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < HISTORY_CACHE_TTL_MS) {
    return cached.data;
  }

  // Same currency or same precious-metal family has 0% relative change in itself
  if (asset.category === 'currency' && asset.symbol.toUpperCase() === cleanQuoteUnit) {
    const zero: AssetRangeReturns = { '6m': 0, '1y': 0, '3y': 0, '5y': 0 };
    RANGE_RETURNS_CACHE.set(cacheKey, { ts: Date.now(), data: zero });
    return zero;
  }
  if (
    asset.category === 'metal' &&
    ((asset.metalType === 'XAU' && (cleanQuoteUnit === 'XAU' || cleanQuoteUnit === 'XAU-GR')) ||
      (asset.metalType === 'XAG' && (cleanQuoteUnit === 'XAG' || cleanQuoteUnit === 'XAG-GR')))
  ) {
    const zero: AssetRangeReturns = { '6m': 0, '1y': 0, '3y': 0, '5y': 0 };
    RANGE_RETURNS_CACHE.set(cacheKey, { ts: Date.now(), data: zero });
    return zero;
  }

  const series = await fetchAssetHistory5Y(asset, cleanQuoteUnit, currentMarket);
  let points = series.points;

  // For stocks/ETFs whose native currency differs from cleanQuoteUnit, convert points
  // into cleanQuoteUnit so BIST (TRY), EU (EUR), US (USD), and Gold/Silver compare apples-to-apples.
  const seriesCur = (series.currency || '').toUpperCase();
  if (asset.category === 'stock' && points.length >= 2 && seriesCur && seriesCur !== cleanQuoteUnit) {
    const todayIso = getTodayISO();
    const startIso = subtractDaysISO(todayIso, 5 * 365 + 7);
    const safeRates = sanitizeRates(currentMarket.rates, FALLBACK_RATES_USD);

    const [usdToNative, usdToTarget] = await Promise.all([
      seriesCur === 'USD'
        ? Promise.resolve<AssetHistoryPoint[] | null>(null)
        : fetchUsdToQuoteUnitSeries(seriesCur, startIso, todayIso, safeRates),
      cleanQuoteUnit === 'USD'
        ? Promise.resolve<AssetHistoryPoint[] | null>(null)
        : fetchUsdToQuoteUnitSeries(cleanQuoteUnit, startIso, todayIso, safeRates),
    ]);

    const liveNativePerUsd = getQuoteUnitMultiplierPerUsd(seriesCur, safeRates);
    const liveTargetPerUsd = getQuoteUnitMultiplierPerUsd(cleanQuoteUnit, safeRates);

    points = points
      .map((pt) => {
        const nativePerUsd =
          seriesCur === 'USD'
            ? 1
            : usdToNative && usdToNative.length > 0
            ? lookupRateOnOrBefore(usdToNative, pt.date, liveNativePerUsd)
            : liveNativePerUsd;
        const targetPerUsd =
          cleanQuoteUnit === 'USD'
            ? 1
            : usdToTarget && usdToTarget.length > 0
            ? lookupRateOnOrBefore(usdToTarget, pt.date, liveTargetPerUsd)
            : liveTargetPerUsd;
        const converted = nativePerUsd > 0 ? (pt.price / nativePerUsd) * targetPerUsd : pt.price;
        return { date: pt.date, price: converted };
      })
      .filter((pt) => Number.isFinite(pt.price) && pt.price > 0);
  }

  const result: AssetRangeReturns = {
    '6m': computeHistoryRangeReturnPct(points, '6m'),
    '1y': computeHistoryRangeReturnPct(points, '1y'),
    '3y': computeHistoryRangeReturnPct(points, '3y'),
    '5y': computeHistoryRangeReturnPct(points, '5y'),
  };

  if (points.length >= 2) {
    RANGE_RETURNS_CACHE.set(cacheKey, { ts: Date.now(), data: result });
  }
  return result;
}


