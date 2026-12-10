import { TROY_OZ_TO_GRAM } from '../data/assetCatalog';
import {
  AppSettings,
  AssetValuation,
  BaseUnitId,
  InflationCurrency,
  LotRecord,
  LotValuation,
  MarketRatesSnapshot,
  PortfolioAssetRecord,
  PortfolioSelfCheck,
} from '../types/portfolio';
import { formatDateTR } from '../utils/formatters';
import {
  FALLBACK_ANNUAL_CPI,
  FALLBACK_RATES_USD,
  getHistoricalMetalReferenceUsd,
  getTodayISO,
  isPollutedHistoricalMetalRate,
  sanitizeRates,
} from './marketData';

const MS_PER_DAY = 86_400_000;

export const METAL_BASE_UNITS = new Set<BaseUnitId>(['XAU', 'XAU-GR', 'XAG', 'XAG-GR']);

export function isMetalBaseUnit(unit: BaseUnitId): boolean {
  return METAL_BASE_UNITS.has(unit);
}

function cleanZero(value: number): number {
  if (!Number.isFinite(value) || Math.abs(value) < 1e-8) return 0;
  return value;
}

function coerceNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const trimmed = value.trim().replace(/\s+/g, '');
    if (!trimmed) return NaN;
    const normalized =
      trimmed.includes(',') && !trimmed.includes('.') ? trimmed.replace(',', '.') : trimmed;
    return Number(normalized);
  }
  return NaN;
}

function safeFinite(value: unknown, fallback = 0): number {
  const n = coerceNumber(value);
  return Number.isFinite(n) ? n : fallback;
}

function safePositive(value: unknown, fallback = 0): number {
  const n = coerceNumber(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function safeNonNegative(value: unknown): number {
  const n = coerceNumber(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function safeDiv(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return fallback;
  }
  const res = numerator / denominator;
  return Number.isFinite(res) ? res : fallback;
}

/**
 * Safely resolves 1 USD = X units of `code` from primary rates -> fallback rates -> built-in defaults.
 * Guaranteed strictly positive and finite.
 */
export function getSafeRatePerUsd(
  code: string,
  primaryRates: Record<string, number>,
  secondaryRates?: Record<string, number>
): number {
  const upper = (code || 'USD').toUpperCase();
  if (upper === 'USD') return 1;

  const p = primaryRates[upper];
  if (typeof p === 'number' && Number.isFinite(p) && p > 0) return p;

  const s = secondaryRates?.[upper];
  if (typeof s === 'number' && Number.isFinite(s) && s > 0) return s;

  const f = FALLBACK_RATES_USD[upper];
  if (typeof f === 'number' && Number.isFinite(f) && f > 0) return f;

  return 1;
}

/**
 * Converts a USD amount into any BaseUnitId using a sanitized USD-based rate table
 * (where rates[CODE] = units of CODE per 1 USD).
 */
export function convertUsdToBaseUnit(
  amountUsd: number,
  baseUnit: BaseUnitId,
  rates: Record<string, number>
): number {
  const safeUsd = safeFinite(amountUsd, 0);
  const xauPerUsd = getSafeRatePerUsd('XAU', rates);
  const xagPerUsd = getSafeRatePerUsd('XAG', rates);

  switch (baseUnit) {
    case 'USD':
      return safeUsd;
    case 'XAU':
      return safeFinite(safeUsd * xauPerUsd, 0);
    case 'XAU-GR':
      return safeFinite(safeUsd * xauPerUsd * TROY_OZ_TO_GRAM, 0);
    case 'XAG':
      return safeFinite(safeUsd * xagPerUsd, 0);
    case 'XAG-GR':
      return safeFinite(safeUsd * xagPerUsd * TROY_OZ_TO_GRAM, 0);
    default: {
      const fx = getSafeRatePerUsd(baseUnit, rates);
      return safeFinite(safeUsd * fx, 0);
    }
  }
}

/**
 * Computes the current USD price of 1 unit of a portfolio asset.
 * Never returns 0 when a valid lot cost fallback exists, preventing false -100.00% losses.
 */
export function getAssetCurrentUnitPriceUsd(
  asset: PortfolioAssetRecord,
  currentRates: Record<string, number>,
  market: MarketRatesSnapshot,
  lotsForAsset: LotRecord[]
): {
  priceUsd: number;
  nativePrice: number;
  nativeCurrency: string;
  changePct24h: number;
  source: string;
  isManualPrice: boolean;
} {
  // 1. User manual override takes precedence
  if (typeof asset.manualPriceNative === 'number' && Number.isFinite(asset.manualPriceNative) && asset.manualPriceNative > 0) {
    const cur = (asset.nativeCurrency || 'USD').toUpperCase();
    const fx = getSafeRatePerUsd(cur, currentRates);
    return {
      priceUsd: safeDiv(asset.manualPriceNative, fx, 0),
      nativePrice: asset.manualPriceNative,
      nativeCurrency: cur,
      changePct24h: safeFinite(market.changes24h[asset.symbol], 0),
      source: 'Manuel Fiyat',
      isManualPrice: true,
    };
  }

  // 2. Precious Metal (Gold / Silver — uses direct Kapalıçarşı quote if active, else exact 31.1034768 troy oz-to-gram math)
  if (asset.category === 'metal') {
    const metalKey = asset.metalType || 'XAU';
    const directQuote = market.metalQuotes?.[(asset.symbol || '').toUpperCase()];
    const cur = (asset.nativeCurrency || 'TRY').toUpperCase();
    const fx = getSafeRatePerUsd(cur, currentRates);
    const tryPerUsd = getSafeRatePerUsd('TRY', currentRates);

    let priceUsd: number;
    if (directQuote?.priceUsd && directQuote.priceUsd > 0) {
      priceUsd = directQuote.priceUsd;
    } else if (directQuote?.priceTry && directQuote.priceTry > 0 && tryPerUsd > 0) {
      priceUsd = directQuote.priceTry / tryPerUsd;
    } else {
      const perUsd = getSafeRatePerUsd(metalKey, currentRates);
      const ozPriceUsd = safeDiv(1, perUsd, 0);
      const pureGrams = safePositive(asset.pureGramsPerUnit ?? 1, 1);
      priceUsd = safeDiv(ozPriceUsd, TROY_OZ_TO_GRAM, 0) * pureGrams;
    }

    const nativePrice =
      cur === 'TRY' && directQuote?.priceTry && directQuote.priceTry > 0
        ? directQuote.priceTry
        : safeFinite(priceUsd * fx, 0);

    const changePct24h =
      typeof directQuote?.changePct24h === 'number' && Number.isFinite(directQuote.changePct24h)
        ? directQuote.changePct24h
        : safeFinite(market.changes24h[metalKey], 0);

    return {
      priceUsd: safeFinite(priceUsd, 0),
      nativePrice,
      nativeCurrency: cur,
      changePct24h,
      source: directQuote?.source || market.source,
      isManualPrice: false,
    };
  }

  // 3. Stock / ETF
  if (asset.category === 'stock') {
    const sym = (asset.yahooSymbol || asset.symbol).toUpperCase();
    const quote = market.stockQuotes[sym];
    if (quote && Number.isFinite(quote.price) && quote.price > 0) {
      const cur = (quote.currency || asset.nativeCurrency || 'USD').toUpperCase();
      const fx = getSafeRatePerUsd(cur, currentRates);
      return {
        priceUsd: safeDiv(quote.price, fx, 0),
        nativePrice: quote.price,
        nativeCurrency: cur,
        changePct24h: safeFinite(quote.changePct24h, 0),
        source: quote.source,
        isManualPrice: false,
      };
    }

    // Fallback to latest lot's purchase price (prevents fake -100% loss when Yahoo is offline/blocked)
    const latestLot = [...lotsForAsset].sort((a, b) =>
      String(b.purchaseDate || '').localeCompare(String(a.purchaseDate || ''))
    )[0];
    if (latestLot && Number.isFinite(latestLot.purchasePrice) && latestLot.purchasePrice > 0) {
      const cur = (latestLot.purchaseCurrency || asset.nativeCurrency || 'USD').toUpperCase();
      const buyRates = sanitizeRates(latestLot.purchaseRatesSnapshot, currentRates);
      const fx = getSafeRatePerUsd(cur, buyRates, currentRates);
      return {
        priceUsd: safeDiv(latestLot.purchasePrice, fx, 0),
        nativePrice: latestLot.purchasePrice,
        nativeCurrency: cur,
        changePct24h: 0,
        source: 'Alış Fiyatı (Canlı veri bekleniyor)',
        isManualPrice: false,
      };
    }

    return {
      priceUsd: 0,
      nativePrice: 0,
      nativeCurrency: (asset.nativeCurrency || 'USD').toUpperCase(),
      changePct24h: 0,
      source: 'Veri Bekleniyor',
      isManualPrice: false,
    };
  }

  // 4. Currency (FX)
  const safeAssetSym = (asset.symbol || 'USD').toUpperCase();
  const assetRatePerUsd = getSafeRatePerUsd(safeAssetSym, currentRates);
  const priceUsd = safeDiv(1, assetRatePerUsd, 0);

  return {
    priceUsd,
    nativePrice: 1,
    nativeCurrency: safeAssetSym,
    changePct24h: safeFinite(market.changes24h[asset.symbol], 0),
    source: market.source,
    isManualPrice: false,
  };
}

/**
 * Exact elapsed days since purchase date:
 * days = Math.max(0, (now - buyDate) / 86400000)
 */
function calcElapsedDays(purchaseDate: string, nowMs: number): number {
  const buyMs = new Date(`${purchaseDate}T00:00:00`).getTime();
  if (!Number.isFinite(buyMs)) return 0;
  return Math.max(0, (nowMs - buyMs) / MS_PER_DAY);
}

/**
 * Computes exact cumulative inflation factor F (>= 0.01) from purchaseDate to nowMs:
 * - mode === 'source': compounds official annual CPI rates year-by-year with exact day fractions
 *   (extrapolating current partial year from latest published year's rate).
 * - mode === 'annual': (1 + annualRate/100)^(elapsedDays / 365).
 * - mode === 'periodic': (1 + periodicRate/100).
 *
 * Example: 4.000 EUR with 7% cumulative inflation (F = 1.07) -> real purchasing power = 4.000 / 1.07 = 3.738,32 EUR.
 */
export function computeCumulativeInflationFactor(params: {
  purchaseDate: string;
  nowMs: number;
  currency: InflationCurrency;
  mode: AppSettings['inflationMode'];
  annualRatePct: number;
  periodicRatePct: number;
  annualCpiTable?: Record<InflationCurrency, Record<number, number>>;
}): { factor: number; cumulativePct: number } {
  const {
    purchaseDate,
    nowMs,
    currency,
    mode,
    annualRatePct,
    periodicRatePct,
    annualCpiTable,
  } = params;

  const elapsedDays = calcElapsedDays(purchaseDate, nowMs);

  if (mode === 'periodic') {
    const factor = Math.max(0.01, 1 + safeFinite(periodicRatePct, 0) / 100);
    return { factor, cumulativePct: (factor - 1) * 100 };
  }

  if (mode === 'annual') {
    const factor =
      elapsedDays > 0
        ? Math.pow(Math.max(0.01, 1 + safeFinite(annualRatePct, 0) / 100), elapsedDays / 365)
        : 1;
    return { factor, cumulativePct: (factor - 1) * 100 };
  }

  // mode === 'source': exact year-by-year compounding from World Bank annual CPI
  if (elapsedDays <= 0) {
    return { factor: 1, cumulativePct: 0 };
  }

  const buyDateObj = new Date(`${purchaseDate}T00:00:00Z`);
  const buyMs = buyDateObj.getTime();
  if (!Number.isFinite(buyMs) || buyMs >= nowMs) {
    return { factor: 1, cumulativePct: 0 };
  }

  const nowDateObj = new Date(nowMs);
  const startYear = buyDateObj.getUTCFullYear();
  const endYear = nowDateObj.getUTCFullYear();

  const table =
    annualCpiTable?.[currency] && Object.keys(annualCpiTable[currency]).length > 0
      ? annualCpiTable[currency]
      : FALLBACK_ANNUAL_CPI[currency];

  const availableYears = Object.keys(table)
    .map((y) => Number.parseInt(y, 10))
    .filter((y) => Number.isFinite(y))
    .sort((a, b) => a - b);

  const earliestYear = availableYears[0];
  const latestYear = availableYears[availableYears.length - 1];
  const fallbackLatestRate = latestYear !== undefined ? table[latestYear] : 2.5;
  const fallbackEarliestRate = earliestYear !== undefined ? table[earliestYear] : fallbackLatestRate;

  let factor = 1;
  for (let y = startYear; y <= endYear; y++) {
    const yearStart = Date.UTC(y, 0, 1);
    const yearEnd = Date.UTC(y + 1, 0, 1);
    const segStart = Math.max(buyMs, yearStart);
    const segEnd = Math.min(nowMs, yearEnd);
    const fraction = Math.max(0, (segEnd - segStart) / (yearEnd - yearStart));
    if (fraction <= 0) continue;

    let ratePct: number;
    if (typeof table[y] === 'number' && Number.isFinite(table[y])) {
      ratePct = table[y];
    } else if (latestYear !== undefined && y > latestYear) {
      ratePct = fallbackLatestRate;
    } else {
      ratePct = fallbackEarliestRate;
    }

    factor *= Math.pow(Math.max(0.01, 1 + ratePct / 100), fraction);
  }

  const safeFactor = safePositive(factor, 1);
  return {
    factor: safeFactor,
    cumulativePct: (safeFactor - 1) * 100,
  };
}

type HistoricalMetalSource = 'live' | 'snapshot' | 'reference' | 'missing';

/**
 * Resolves historical XAU or XAG rate (troy oz per 1 USD) for a lot's purchase date:
 *   1. Live historical cache (`market.benchmarkHistory['XAU:YYYY-MM-DD']` / `XAG:...`)
 *   2. Non-polluted `lot.purchaseRatesSnapshot[metal]`
 *   3. Verified LBMA historical reference curve (`getHistoricalMetalReferenceUsd`)
 *   4. Missing -> falls back to `currentRates[metal]` ONLY while flagging `source = 'missing'`
 */
function resolveHistoricalMetalRatePerUsd(params: {
  metal: 'XAU' | 'XAG';
  lot: LotRecord;
  currentRates: Record<string, number>;
  market: MarketRatesSnapshot;
  todayIso: string;
}): { ratePerUsd: number; source: HistoricalMetalSource } {
  const { metal, lot, currentRates, market, todayIso } = params;
  const nowRate = getSafeRatePerUsd(metal, currentRates);
  const isHistoricalDate = Boolean(lot.purchaseDate && lot.purchaseDate < todayIso);

  if (!isHistoricalDate) {
    return { ratePerUsd: nowRate, source: 'live' };
  }

  // 1. Live cached historical spot/futures price in USD/oz
  const liveHist = market.benchmarkHistory?.[`${metal}:${lot.purchaseDate}`];
  if (liveHist && Number.isFinite(liveHist.price) && liveHist.price > 0) {
    return { ratePerUsd: 1 / liveHist.price, source: 'live' };
  }

  // 2. Stored lot snapshot — only trust if it was NOT polluted with today's/fallback rate
  const rawSnap = lot.purchaseRatesSnapshot?.[metal];
  if (
    typeof rawSnap === 'number' &&
    Number.isFinite(rawSnap) &&
    rawSnap > 0 &&
    !isPollutedHistoricalMetalRate(metal, rawSnap, nowRate, lot.purchaseDate, todayIso)
  ) {
    const normalized = rawSnap > 2 ? 1 / rawSnap : rawSnap;
    if (normalized > 0 && Number.isFinite(normalized)) {
      return { ratePerUsd: normalized, source: 'snapshot' };
    }
  }

  // 3. Verified LBMA / COMEX historical reference curve (2005–2026)
  const refUsdPerOz = getHistoricalMetalReferenceUsd(metal, lot.purchaseDate);
  if (refUsdPerOz && refUsdPerOz > 0) {
    return { ratePerUsd: 1 / refUsdPerOz, source: 'reference' };
  }

  // 4. Truly unavailable
  return { ratePerUsd: nowRate, source: 'missing' };
}

/**
 * Computes lot-level benchmark alternative value in common USD base:
 *   altUnits = lotCostAtBuyUsd / altUnitPriceAtBuyUsd
 *   altCurrentValueUsd = altUnits * altUnitPriceNowUsd
 */
function calcLotBenchmarkUsd(params: {
  lot: LotRecord;
  costUsd: number;
  currentValueUsd: number;
  buyRates: Record<string, number>;
  currentRates: Record<string, number>;
  market: MarketRatesSnapshot;
  days: number;
  todayIso: string;
  settings: AppSettings;
}): {
  altCurrentValueUsd: number;
  missingData: boolean;
  warning?: string;
  isEstimate: boolean;
  usedReferenceData?: boolean;
} {
  const {
    lot,
    costUsd,
    currentValueUsd,
    buyRates,
    currentRates,
    market,
    days,
    todayIso,
    settings,
  } = params;

  const isHistoricalDate = Boolean(lot.purchaseDate && lot.purchaseDate < todayIso);

  switch (settings.benchmarkType) {
    case 'none':
      return {
        altCurrentValueUsd: currentValueUsd,
        missingData: false,
        isEstimate: false,
      };

    case 'gold': {
      const resolved = resolveHistoricalMetalRatePerUsd({
        metal: 'XAU',
        lot,
        currentRates,
        market,
        todayIso,
      });
      const nowXauPerUsd = getSafeRatePerUsd('XAU', currentRates);

      const altUnitPriceAtBuyUsd = safeDiv(1, resolved.ratePerUsd, 0);
      const altUnitPriceNowUsd = safeDiv(1, nowXauPerUsd, 0);
      const altUnits = safeDiv(costUsd, altUnitPriceAtBuyUsd, 0);
      const altCurrentValueUsd = safeFinite(altUnits * altUnitPriceNowUsd, costUsd);

      const isMissing = resolved.source === 'missing';
      const isRef = resolved.source === 'reference';

      return {
        altCurrentValueUsd,
        missingData: isMissing,
        warning: isMissing
          ? `${formatDateTR(lot.purchaseDate)} tarihli altın kuru bulunamadı — kıyaslama yaklaşık olarak hesaplandı`
          : undefined,
        isEstimate: isMissing || isRef,
        usedReferenceData: isRef,
      };
    }

    case 'silver': {
      const resolved = resolveHistoricalMetalRatePerUsd({
        metal: 'XAG',
        lot,
        currentRates,
        market,
        todayIso,
      });
      const nowXagPerUsd = getSafeRatePerUsd('XAG', currentRates);

      const altUnitPriceAtBuyUsd = safeDiv(1, resolved.ratePerUsd, 0);
      const altUnitPriceNowUsd = safeDiv(1, nowXagPerUsd, 0);
      const altUnits = safeDiv(costUsd, altUnitPriceAtBuyUsd, 0);
      const altCurrentValueUsd = safeFinite(altUnits * altUnitPriceNowUsd, costUsd);

      const isMissing = resolved.source === 'missing';
      const isRef = resolved.source === 'reference';

      return {
        altCurrentValueUsd,
        missingData: isMissing,
        warning: isMissing
          ? `${formatDateTR(lot.purchaseDate)} tarihli gümüş kuru bulunamadı — kıyaslama yaklaşık olarak hesaplandı`
          : undefined,
        isEstimate: isMissing || isRef,
        usedReferenceData: isRef,
      };
    }

    case 'eur':
    case 'usd':
    case 'try': {
      const code = settings.benchmarkType.toUpperCase();
      const hasHistoricalRate =
        code === 'USD' ||
        !isHistoricalDate ||
        (typeof lot.purchaseRatesSnapshot?.[code] === 'number' &&
          Number.isFinite(lot.purchaseRatesSnapshot[code]) &&
          lot.purchaseRatesSnapshot[code] > 0);

      const buyCodePerUsd = getSafeRatePerUsd(code, buyRates, currentRates);
      const nowCodePerUsd = getSafeRatePerUsd(code, currentRates);

      const altUnitPriceAtBuyUsd = safeDiv(1, buyCodePerUsd, 0);
      const altUnitPriceNowUsd = safeDiv(1, nowCodePerUsd, 0);
      const altUnits = safeDiv(costUsd, altUnitPriceAtBuyUsd, 0);
      const altCurrentValueUsd = safeFinite(altUnits * altUnitPriceNowUsd, costUsd);

      return {
        altCurrentValueUsd,
        missingData: !hasHistoricalRate,
        warning: hasHistoricalRate
          ? undefined
          : `${formatDateTR(lot.purchaseDate)} tarihli ${code} kuru eksik — güncel kur referans alındı`,
        isEstimate: !hasHistoricalRate,
      };
    }

    case 'gov_bond': {
      const annualRatePct = safeFinite(settings.benchmarkBondAnnualRate, 0);
      const r = Math.max(-0.99, annualRatePct / 100);
      const factor = days > 0 ? Math.pow(1 + r, days / 365) : 1;
      const altCurrentValueUsd = safeFinite(costUsd * factor, costUsd);
      return {
        altCurrentValueUsd,
        missingData: false,
        isEstimate: false,
      };
    }

    case 'stock_etf': {
      const sym = (settings.benchmarkStockSymbol || '').trim().toUpperCase();
      if (settings.benchmarkStockMode === 'symbol' && sym) {
        const liveQuote = market.stockQuotes[sym];
        const histQuote = !isHistoricalDate
          ? liveQuote
            ? { price: liveQuote.price, currency: liveQuote.currency }
            : undefined
          : market.benchmarkHistory?.[`${sym}:${lot.purchaseDate}`];

        if (
          liveQuote &&
          Number.isFinite(liveQuote.price) &&
          liveQuote.price > 0 &&
          histQuote &&
          Number.isFinite(histQuote.price) &&
          histQuote.price > 0
        ) {
          const histFx = getSafeRatePerUsd(histQuote.currency, buyRates, currentRates);
          const liveFx = getSafeRatePerUsd(liveQuote.currency, currentRates);
          const altUnitPriceAtBuyUsd = safeDiv(histQuote.price, histFx, 0);
          const altUnitPriceNowUsd = safeDiv(liveQuote.price, liveFx, 0);

          if (altUnitPriceAtBuyUsd > 0 && altUnitPriceNowUsd > 0) {
            const altUnits = safeDiv(costUsd, altUnitPriceAtBuyUsd, 0);
            const altCurrentValueUsd = safeFinite(altUnits * altUnitPriceNowUsd, costUsd);
            return {
              altCurrentValueUsd,
              missingData: false,
              isEstimate: false,
            };
          }
        }

        // Missing historical or live symbol price — warn user & avoid division by 0 or bogus -100%
        return {
          altCurrentValueUsd: costUsd,
          missingData: true,
          warning: `${sym} için ${formatDateTR(lot.purchaseDate)} tarihli piyasa fiyatı eksik`,
          isEstimate: true,
        };
      }

      // User-defined annual return % mode for Stock/ETF
      const annualRatePct = safeFinite(settings.benchmarkStockAnnualRate, 0);
      const r = Math.max(-0.99, annualRatePct / 100);
      const factor = days > 0 ? Math.pow(1 + r, days / 365) : 1;
      return {
        altCurrentValueUsd: safeFinite(costUsd * factor, costUsd),
        missingData: false,
        isEstimate: false,
      };
    }
  }
}

export interface PortfolioSummary {
  baseUnit: BaseUnitId;
  /** Conversion multiplier applied linearly from USD to activeBaseUnit */
  usdToBaseFactor: number;
  /** Normalized USD Totals */
  totalValueUsd: number;
  totalRealValueUsd: number;
  totalCostUsd: number;
  totalProfitLossUsd: number;
  totalInflationAdjustedCostUsd: number;
  totalInflationLossUsd: number;
  totalRealProfitLossUsd: number;
  totalBenchmarkValueUsd: number;
  totalBenchmarkDiffUsd: number;
  /** Final Display Totals (exact sum of asset rows in activeBaseUnit) */
  totalValueInBase: number;
  /** Purchasing-power adjusted real total value in activeBaseUnit */
  totalRealValueInBase: number;
  totalCostInBase: number;
  totalProfitLossInBase: number;
  totalProfitLossPct: number;
  totalInflationAdjustedCostInBase: number;
  /** Signed purchasing-power loss due to inflation: totalRealValueInBase - totalValueInBase */
  totalInflationLossInBase: number;
  /** Unsigned magnitude kept for compatibility */
  totalInflationDiffInBase: number;
  totalRealProfitLossInBase: number;
  totalRealProfitLossPct: number;
  totalBenchmarkValueInBase: number;
  totalBenchmarkDiffInBase: number;
  totalBenchmarkDiffPct: number;
  /** Weighted effective cumulative inflation % across the portfolio */
  effectiveInflationPct: number;
  /** Active inflation currency used for CPI lookup */
  effectiveInflationCurrency: InflationCurrency;
  /** True when activeBaseUnit is a physical metal unit (XAU, XAU-GR, XAG, XAG-GR) where fiat CPI should not deflate grams/oz */
  isMetalBase: boolean;
  /** Portfolio current value in effectiveInflationCurrency (for fiat purchasing-power reference when viewing in metal units) */
  referenceCurrentValueInInflCur: number;
  /** Portfolio deflated real value in effectiveInflationCurrency */
  referenceRealValueInInflCur: number;
  /** Signed fiat purchasing-power loss in effectiveInflationCurrency */
  referenceInflationLossInInflCur: number;
  /** True when one or more lots lack historical data for the active benchmark */
  hasBenchmarkWarning: boolean;
  /** First human-readable benchmark missing-data warning */
  benchmarkWarningText?: string;
  /** True when historical LBMA reference gold/silver curves were used for pre-2024 dates */
  benchmarkUsesReferenceData: boolean;
  assets: AssetValuation[];
  /** Automatic runtime reconciliation self-check */
  selfCheck: PortfolioSelfCheck;
}

/**
 * SINGLE CENTRALIZED PORTFOLIO METRICS ENGINE (COMMON BASE: USD)
 *
 * 1. Normalizes every lot's cost, current value, inflation-adjusted cost, and benchmark alternative into USD.
 * 2. Computes inflation strictly inside the user's configured inflationCurrency (EUR, USD, or TRY) before converting back to USD.
 * 3. Aggregates bottom-up (Lots -> Asset -> Portfolio Total) with zero duplicate accumulators.
 * 4. Converts all USD results linearly into the selected display unit (Varlık Cinsi) at the final step.
 * 5. Runs an automatic mathematical self-check verifying row sums === summary totals and share sum === 100.0%.
 */
export function calculatePortfolioMetrics(
  assets: PortfolioAssetRecord[],
  lots: LotRecord[],
  market: MarketRatesSnapshot,
  settings: AppSettings
): PortfolioSummary {
  const baseUnit = settings.activeBaseUnit;
  const isMetalBase = isMetalBaseUnit(baseUnit);
  const currentRates = sanitizeRates(market.rates, FALLBACK_RATES_USD);
  const usdToBaseFactor = safePositive(convertUsdToBaseUnit(1, baseUnit, currentRates), 1);

  const nowMs = Date.now();
  const todayIso = getTodayISO();

  const configuredInflCurrency: InflationCurrency =
    settings.inflationCurrency === 'USD' ||
    settings.inflationCurrency === 'TRY' ||
    settings.inflationCurrency === 'EUR'
      ? settings.inflationCurrency
      : 'EUR';

  // In live 'source' mode, match EUR/USD/TRY baseUnit automatically so purchasing-power loss matches the displayed currency
  const effectiveInflationCurrency: InflationCurrency =
    settings.inflationMode === 'source' &&
    (baseUnit === 'EUR' || baseUnit === 'USD' || baseUnit === 'TRY')
      ? baseUnit
      : configuredInflCurrency;

  // Group lots by assetId
  const lotsByAsset = new Map<string, LotRecord[]>();
  for (const lot of lots) {
    const arr = lotsByAsset.get(lot.assetId) || [];
    arr.push(lot);
    lotsByAsset.set(lot.assetId, arr);
  }

  const assetValuations: AssetValuation[] = [];
  let referenceCurrentValueInInflCur = 0;
  let referenceRealValueInInflCur = 0;
  let portfolioBenchmarkWarning: string | undefined;
  let portfolioBenchmarkUsesReference = false;

  for (const asset of assets) {
    // Chronological order: oldest purchase -> newest purchase
    const assetLots = (lotsByAsset.get(asset.id) || []).sort((a, b) => {
      const dateCmp = String(a.purchaseDate || '').localeCompare(String(b.purchaseDate || ''));
      if (dateCmp !== 0) return dateCmp;
      return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    });

    const priceInfo = getAssetCurrentUnitPriceUsd(asset, currentRates, market, assetLots);
    const currentUnitPriceUsd = safeNonNegative(priceInfo.priceUsd);
    const currentUnitPriceInBase = safeFinite(currentUnitPriceUsd * usdToBaseFactor, 0);

    const lotValuations: LotValuation[] = [];
    let totalQuantity = 0;

    // Exact bottom-up USD accumulators from lot rows
    let assetCurrentValueUsd = 0;
    let assetRealValueUsd = 0;
    let assetTotalCostUsd = 0;
    let assetInflationAdjustedCostUsd = 0;
    let assetBenchmarkValueUsd = 0;

    // Exact bottom-up display-unit accumulators (using purchase-date FX for costInBase -> zero phantom FX loss)
    let assetCurrentValueInBase = 0;
    let assetRealValueInBase = 0;
    let assetTotalCostInBase = 0;
    let assetInflationAdjustedCostInBase = 0;
    let assetBenchmarkValueInBase = 0;

    let firstBenchmarkWarning: string | undefined;
    let hasCostAnomaly = false;

    for (const lot of assetLots) {
      const lotQty = safeNonNegative(lot.quantity);
      const rawLotBuyPrice = safeNonNegative(lot.purchasePrice);
      const lotCommission = safeNonNegative(lot.commission);
      const buyCurrency = (lot.purchaseCurrency || 'USD').toUpperCase();

      // Same-currency cash identity: 1 TRY in TRY or 1 EUR in EUR always costs 1 unit
      const isSameCurrencyCash =
        asset.category === 'currency' && buyCurrency === (asset.symbol || '').toUpperCase();
      const lotBuyPrice = isSameCurrencyCash ? 1 : rawLotBuyPrice;

      // Sanitized purchase-date FX table with clean historical XAU/XAG resolution
      // (prevents polluted today's metal prices from distorting XAU/XAG base-unit cost or benchmarks)
      const buyRates = sanitizeRates(lot.purchaseRatesSnapshot, currentRates);
      const histGold = resolveHistoricalMetalRatePerUsd({
        metal: 'XAU',
        lot,
        currentRates,
        market,
        todayIso,
      });
      const histSilver = resolveHistoricalMetalRatePerUsd({
        metal: 'XAG',
        lot,
        currentRates,
        market,
        todayIso,
      });
      buyRates.XAU = histGold.ratePerUsd;
      buyRates.XAG = histSilver.ratePerUsd;
      const buyCurPerUsd = getSafeRatePerUsd(buyCurrency, buyRates, currentRates);

      // 1. Common-base USD Cost & Current Value
      const totalSpendInBuyCur = lotQty * lotBuyPrice + lotCommission;
      const costUsd = safeDiv(totalSpendInBuyCur, buyCurPerUsd, 0);
      const currentValueUsd = safeFinite(lotQty * currentUnitPriceUsd, 0);
      const profitLossUsd = safeFinite(currentValueUsd - costUsd, 0);

      // Detect likely unit-price vs total-amount / inverted-rate input mistake
      let costAnomalyWarning: string | undefined;
      if (
        !isSameCurrencyCash &&
        lotQty > 1 &&
        currentUnitPriceUsd > 0 &&
        lotBuyPrice > 0
      ) {
        const unitCostUsd = safeDiv(lotBuyPrice, buyCurPerUsd, 0);
        if (unitCostUsd > currentUnitPriceUsd * 25) {
          costAnomalyWarning =
            'Alış birim fiyatı olağandışı yüksek görünüyor (toplam tutar veya ters kur girilmiş olabilir) — kalem simgesiyle düzenleyin.';
          hasCostAnomaly = true;
        }
      }

      // 2. Display-Unit Cost (at PURCHASE-DATE rates -> eliminates phantom USD/EUR FX loss!)
      //    and Display-Unit Current Value (at CURRENT rates)
      const costInBase = cleanZero(convertUsdToBaseUnit(costUsd, baseUnit, buyRates));
      const currentValueInBase = cleanZero(
        convertUsdToBaseUnit(currentValueUsd, baseUnit, currentRates)
      );
      const profitLossInBase = cleanZero(currentValueInBase - costInBase);
      const profitLossPct =
        costInBase > 0 ? safeDiv(profitLossInBase, costInBase, 0) * 100 : 0;

      // 3. Purchasing-Power Real Value & Real Erosion (Exact Fisher Equation)
      //    Applied directly to fiat base units (EUR, USD, TRY, GBP, CHF);
      //    Physical metal units (XAU, XAU-GR, XAG, XAG-GR) are NOT double-deflated by fiat CPI.
      const elapsedDays = calcElapsedDays(lot.purchaseDate, nowMs);
      const holdingDays = Math.floor(elapsedDays);

      const lotInflCurrency: InflationCurrency =
        settings.inflationMode === 'source'
          ? baseUnit === 'EUR' || baseUnit === 'USD' || baseUnit === 'TRY'
            ? baseUnit
            : buyCurrency === 'EUR' || buyCurrency === 'USD' || buyCurrency === 'TRY'
            ? buyCurrency
            : effectiveInflationCurrency
          : configuredInflCurrency;

      const { factor: cumulativeInflationFactor, cumulativePct: cumulativeInflationPct } =
        computeCumulativeInflationFactor({
          purchaseDate: lot.purchaseDate,
          nowMs,
          currency: lotInflCurrency,
          mode: settings.inflationMode,
          annualRatePct: settings.annualInflationRate,
          periodicRatePct: settings.periodicInflationRate,
          annualCpiTable: market.inflationRates,
        });

      const realValueUsd = safeDiv(currentValueUsd, cumulativeInflationFactor, currentValueUsd);
      const inflationAdjustedCostUsd = safeFinite(costUsd * cumulativeInflationFactor, costUsd);
      const inflationLossUsd = safeFinite(realValueUsd - currentValueUsd, 0);
      const realProfitLossUsd = safeFinite(realValueUsd - costUsd, 0);

      // Reference fiat purchasing power (for display when viewing in metal units)
      const lotRefCurrent = convertUsdToBaseUnit(
        currentValueUsd,
        effectiveInflationCurrency,
        currentRates
      );
      const lotRefReal = safeDiv(lotRefCurrent, cumulativeInflationFactor, lotRefCurrent);
      referenceCurrentValueInInflCur += lotRefCurrent;
      referenceRealValueInInflCur += lotRefReal;

      const realValueInBase = isMetalBase
        ? currentValueInBase
        : cleanZero(safeDiv(currentValueInBase, cumulativeInflationFactor, currentValueInBase));
      const inflationAdjustedCostInBase = isMetalBase
        ? costInBase
        : cleanZero(safeFinite(costInBase * cumulativeInflationFactor, costInBase));
      const inflationLossInBase = isMetalBase
        ? 0
        : cleanZero(realValueInBase - currentValueInBase);
      const realProfitLossInBase = isMetalBase
        ? profitLossInBase
        : cleanZero(realValueInBase - costInBase);
      const realProfitLossPct =
        costInBase > 0 ? safeDiv(realProfitLossInBase, costInBase, 0) * 100 : 0;

      // 4. Cross-Comparison Benchmark ("Ne Yerine Ne Alsaydım?") in USD -> Base Unit
      const bench = calcLotBenchmarkUsd({
        lot,
        costUsd,
        currentValueUsd,
        buyRates,
        currentRates,
        market,
        days: elapsedDays,
        todayIso,
        settings,
      });

      const benchmarkValueUsd = safeFinite(bench.altCurrentValueUsd, costUsd);
      const benchmarkDiffUsd = safeFinite(currentValueUsd - benchmarkValueUsd, 0);
      const benchmarkValueInBase = cleanZero(
        convertUsdToBaseUnit(benchmarkValueUsd, baseUnit, currentRates)
      );
      const benchmarkDiffInBase = cleanZero(currentValueInBase - benchmarkValueInBase);
      const benchmarkDiffPct =
        benchmarkValueInBase > 0
          ? safeDiv(benchmarkDiffInBase, benchmarkValueInBase, 0) * 100
          : 0;

      if (bench.missingData) {
        if (!firstBenchmarkWarning) firstBenchmarkWarning = bench.warning;
        if (!portfolioBenchmarkWarning) portfolioBenchmarkWarning = bench.warning;
      }
      if (bench.usedReferenceData) {
        portfolioBenchmarkUsesReference = true;
      }

      const unitCostInBase = lotQty > 0 ? safeDiv(costInBase, lotQty, 0) : 0;

      lotValuations.push({
        lot,
        costUsd,
        currentValueUsd,
        profitLossUsd,
        realValueUsd,
        inflationAdjustedCostUsd,
        inflationLossUsd,
        realProfitLossUsd,
        benchmarkValueUsd,
        benchmarkDiffUsd,
        cumulativeInflationFactor,
        cumulativeInflationPct,
        costInBase,
        unitCostInBase,
        currentValueInBase,
        realValueInBase,
        profitLossInBase,
        profitLossPct,
        inflationAdjustedCostInBase,
        inflationLossInBase,
        inflationDiffInBase: Math.abs(inflationLossInBase),
        realProfitLossInBase,
        realProfitLossPct,
        benchmarkValueInBase,
        benchmarkDiffInBase,
        benchmarkDiffPct,
        benchmarkMissingData: bench.missingData,
        benchmarkWarning: bench.warning,
        benchmarkIsEstimate: bench.isEstimate,
        holdingDays,
        costAnomalyWarning,
      });

      totalQuantity += lotQty;
      assetCurrentValueUsd += currentValueUsd;
      assetRealValueUsd += realValueUsd;
      assetTotalCostUsd += costUsd;
      assetInflationAdjustedCostUsd += inflationAdjustedCostUsd;
      assetBenchmarkValueUsd += benchmarkValueUsd;

      assetCurrentValueInBase += currentValueInBase;
      assetRealValueInBase += realValueInBase;
      assetTotalCostInBase += costInBase;
      assetInflationAdjustedCostInBase += inflationAdjustedCostInBase;
      assetBenchmarkValueInBase += benchmarkValueInBase;
    }

    const assetProfitLossUsd = assetCurrentValueUsd - assetTotalCostUsd;
    const assetInflationLossUsd = assetRealValueUsd - assetCurrentValueUsd;
    const assetRealProfitLossUsd = assetRealValueUsd - assetTotalCostUsd;
    const assetBenchmarkDiffUsd = assetCurrentValueUsd - assetBenchmarkValueUsd;

    const currentValueInBase = cleanZero(assetCurrentValueInBase);
    const realValueInBase = cleanZero(assetRealValueInBase);
    const totalCostInBase = cleanZero(assetTotalCostInBase);
    const profitLossInBase = cleanZero(currentValueInBase - totalCostInBase);
    const assetProfitLossPct =
      totalCostInBase > 0 ? safeDiv(profitLossInBase, totalCostInBase, 0) * 100 : 0;

    const inflationAdjustedCostInBase = cleanZero(assetInflationAdjustedCostInBase);
    const inflationLossInBase = isMetalBase
      ? 0
      : cleanZero(realValueInBase - currentValueInBase);
    const realProfitLossInBase = isMetalBase
      ? profitLossInBase
      : cleanZero(realValueInBase - totalCostInBase);
    const assetRealProfitLossPct =
      totalCostInBase > 0 ? safeDiv(realProfitLossInBase, totalCostInBase, 0) * 100 : 0;

    const benchmarkValueInBase = cleanZero(assetBenchmarkValueInBase);
    const benchmarkDiffInBase = cleanZero(currentValueInBase - benchmarkValueInBase);
    const assetBenchmarkDiffPct =
      benchmarkValueInBase > 0
        ? safeDiv(benchmarkDiffInBase, benchmarkValueInBase, 0) * 100
        : 0;

    // Exact Weighted Average Unit Cost: Total Lot Cost / Total Quantity
    const avgUnitCostInBase =
      totalQuantity > 0 ? safeDiv(totalCostInBase, totalQuantity, 0) : 0;

    assetValuations.push({
      asset,
      lots: lotValuations,
      totalQuantity,
      currentValueUsd: assetCurrentValueUsd,
      totalCostUsd: assetTotalCostUsd,
      profitLossUsd: assetProfitLossUsd,
      realValueUsd: assetRealValueUsd,
      inflationAdjustedCostUsd: assetInflationAdjustedCostUsd,
      inflationLossUsd: assetInflationLossUsd,
      realProfitLossUsd: assetRealProfitLossUsd,
      benchmarkValueUsd: assetBenchmarkValueUsd,
      benchmarkDiffUsd: assetBenchmarkDiffUsd,
      currentUnitPriceInBase,
      currentUnitPriceNative: safeFinite(priceInfo.nativePrice, 0),
      nativeDisplayCurrency: priceInfo.nativeCurrency,
      changePct24h: safeFinite(priceInfo.changePct24h, 0),
      currentValueInBase,
      realValueInBase,
      totalCostInBase,
      profitLossInBase,
      profitLossPct: assetProfitLossPct,
      sharePct: 0,
      inflationAdjustedCostInBase,
      inflationLossInBase,
      inflationDiffInBase: Math.abs(inflationLossInBase),
      realProfitLossInBase,
      realProfitLossPct: assetRealProfitLossPct,
      benchmarkValueInBase,
      benchmarkDiffInBase,
      benchmarkDiffPct: assetBenchmarkDiffPct,
      hasBenchmarkWarning: Boolean(firstBenchmarkWarning),
      benchmarkWarningText: firstBenchmarkWarning,
      hasCostAnomaly,
      avgUnitCostInBase,
      priceSource: priceInfo.source,
      isManualPrice: priceInfo.isManualPrice,
    });
  }

  // Sort by largest portfolio value first
  assetValuations.sort((a, b) => b.currentValueUsd - a.currentValueUsd);

  // Portfolio Totals = Exact Mathematical Sum of All Asset Rows
  const totalValueUsd = assetValuations.reduce((sum, a) => sum + a.currentValueUsd, 0);
  const totalRealValueUsd = assetValuations.reduce((sum, a) => sum + a.realValueUsd, 0);
  const totalCostUsd = assetValuations.reduce((sum, a) => sum + a.totalCostUsd, 0);
  const totalProfitLossUsd = assetValuations.reduce((sum, a) => sum + a.profitLossUsd, 0);
  const totalInflationAdjustedCostUsd = assetValuations.reduce(
    (sum, a) => sum + a.inflationAdjustedCostUsd,
    0
  );
  const totalInflationLossUsd = assetValuations.reduce((sum, a) => sum + a.inflationLossUsd, 0);
  const totalRealProfitLossUsd = assetValuations.reduce((sum, a) => sum + a.realProfitLossUsd, 0);
  const totalBenchmarkValueUsd = assetValuations.reduce((sum, a) => sum + a.benchmarkValueUsd, 0);
  const totalBenchmarkDiffUsd = assetValuations.reduce((sum, a) => sum + a.benchmarkDiffUsd, 0);

  const totalValueInBase = cleanZero(
    assetValuations.reduce((sum, a) => sum + a.currentValueInBase, 0)
  );
  const totalRealValueInBase = cleanZero(
    assetValuations.reduce((sum, a) => sum + a.realValueInBase, 0)
  );
  const totalCostInBase = cleanZero(
    assetValuations.reduce((sum, a) => sum + a.totalCostInBase, 0)
  );
  const totalProfitLossInBase = cleanZero(
    assetValuations.reduce((sum, a) => sum + a.profitLossInBase, 0)
  );
  const totalProfitLossPct =
    totalCostInBase > 0 ? safeDiv(totalProfitLossInBase, totalCostInBase, 0) * 100 : 0;

  const totalInflationAdjustedCostInBase = cleanZero(
    assetValuations.reduce((sum, a) => sum + a.inflationAdjustedCostInBase, 0)
  );
  const totalInflationLossInBase = isMetalBase
    ? 0
    : cleanZero(assetValuations.reduce((sum, a) => sum + a.inflationLossInBase, 0));
  const totalRealProfitLossInBase = isMetalBase
    ? totalProfitLossInBase
    : cleanZero(assetValuations.reduce((sum, a) => sum + a.realProfitLossInBase, 0));
  const totalRealProfitLossPct =
    totalCostInBase > 0 ? safeDiv(totalRealProfitLossInBase, totalCostInBase, 0) * 100 : 0;

  const effectiveInflationPct =
    referenceRealValueInInflCur > 0
      ? Math.max(
          0,
          (safeDiv(referenceCurrentValueInInflCur, referenceRealValueInInflCur, 1) - 1) * 100
        )
      : 0;
  const referenceInflationLossInInflCur = cleanZero(
    referenceRealValueInInflCur - referenceCurrentValueInInflCur
  );

  const totalBenchmarkValueInBase = cleanZero(
    assetValuations.reduce((sum, a) => sum + a.benchmarkValueInBase, 0)
  );
  const totalBenchmarkDiffInBase = cleanZero(
    assetValuations.reduce((sum, a) => sum + a.benchmarkDiffInBase, 0)
  );
  const totalBenchmarkDiffPct =
    totalBenchmarkValueInBase > 0
      ? safeDiv(totalBenchmarkDiffInBase, totalBenchmarkValueInBase, 0) * 100
      : 0;

  // Exact share percentage normalization so sum(sharePct) === 100.0 when portfolio has positive value
  if (totalValueUsd > 0 && assetValuations.length > 0) {
    let runningShare = 0;
    for (let i = 0; i < assetValuations.length; i++) {
      if (i === assetValuations.length - 1) {
        assetValuations[i].sharePct = Math.max(0, 100 - runningShare);
      } else {
        const raw = safeDiv(assetValuations[i].currentValueUsd, totalValueUsd, 0) * 100;
        const rounded = Math.round(raw * 10) / 10;
        assetValuations[i].sharePct = rounded;
        runningShare += rounded;
      }
    }
  }

  // ===================== AUTOMATIC INTERNAL SELF-CHECK =====================
  const eps = Math.max(1e-6, Math.abs(totalValueInBase) * 1e-9);
  const sumAssetValues = assetValuations.reduce((s, a) => s + a.currentValueInBase, 0);
  const sumAssetNominalPL = assetValuations.reduce((s, a) => s + a.profitLossInBase, 0);
  const sumAssetRealPL = assetValuations.reduce((s, a) => s + a.realProfitLossInBase, 0);
  const sumSharePct = assetValuations.reduce((s, a) => s + a.sharePct, 0);

  const valueSumOk = Math.abs(sumAssetValues - totalValueInBase) <= eps;
  const nominalPlSumOk = Math.abs(sumAssetNominalPL - totalProfitLossInBase) <= eps;
  const realPlSumOk = Math.abs(sumAssetRealPL - totalRealProfitLossInBase) <= eps;
  const shareSumOk =
    assetValuations.length === 0 ||
    totalValueInBase <= 0 ||
    Math.abs(sumSharePct - 100) <= 0.05;

  const finiteOk =
    Number.isFinite(totalValueInBase) &&
    Number.isFinite(totalRealValueInBase) &&
    Number.isFinite(totalCostInBase) &&
    Number.isFinite(totalProfitLossInBase) &&
    Number.isFinite(totalProfitLossPct) &&
    Number.isFinite(totalInflationLossInBase) &&
    Number.isFinite(totalRealProfitLossInBase) &&
    Number.isFinite(totalRealProfitLossPct) &&
    Number.isFinite(totalBenchmarkValueInBase) &&
    Number.isFinite(totalBenchmarkDiffInBase) &&
    assetValuations.every(
      (a) =>
        Number.isFinite(a.currentValueInBase) &&
        Number.isFinite(a.realValueInBase) &&
        Number.isFinite(a.totalCostInBase) &&
        Number.isFinite(a.profitLossInBase) &&
        Number.isFinite(a.realProfitLossInBase) &&
        Number.isFinite(a.sharePct)
    );

  const issues: string[] = [];
  if (!valueSumOk) issues.push('Varlık değerleri toplamı üst özet ile eşleşmedi');
  if (!nominalPlSumOk) issues.push('Nominal K/Z toplamı üst özet ile eşleşmedi');
  if (!realPlSumOk) issues.push('Reel K/Z toplamı üst özet ile eşleşmedi');
  if (!shareSumOk) issues.push('Pay yüzdeleri toplamı %100,0 etmedi');
  if (!finiteOk) issues.push('Geçersiz (NaN/Infinity) sayısal değer tespit edildi');

  const selfCheck: PortfolioSelfCheck = {
    ok: valueSumOk && nominalPlSumOk && realPlSumOk && shareSumOk && finiteOk,
    checks: {
      valueSumOk,
      nominalPlSumOk,
      realPlSumOk,
      shareSumOk,
      finiteOk,
    },
    issues,
  };

  if (!selfCheck.ok && typeof console !== 'undefined') {
    console.warn('[Portfolio Self-Check]', selfCheck.issues);
  }

  return {
    baseUnit,
    usdToBaseFactor,
    totalValueUsd,
    totalRealValueUsd,
    totalCostUsd,
    totalProfitLossUsd,
    totalInflationAdjustedCostUsd,
    totalInflationLossUsd,
    totalRealProfitLossUsd,
    totalBenchmarkValueUsd,
    totalBenchmarkDiffUsd,
    totalValueInBase,
    totalRealValueInBase,
    totalCostInBase,
    totalProfitLossInBase,
    totalProfitLossPct,
    totalInflationAdjustedCostInBase,
    totalInflationLossInBase,
    totalInflationDiffInBase: Math.abs(totalInflationLossInBase),
    totalRealProfitLossInBase,
    totalRealProfitLossPct,
    totalBenchmarkValueInBase,
    totalBenchmarkDiffInBase,
    totalBenchmarkDiffPct,
    effectiveInflationPct,
    effectiveInflationCurrency,
    isMetalBase,
    referenceCurrentValueInInflCur: cleanZero(referenceCurrentValueInInflCur),
    referenceRealValueInInflCur: cleanZero(referenceRealValueInInflCur),
    referenceInflationLossInInflCur,
    hasBenchmarkWarning: Boolean(portfolioBenchmarkWarning),
    benchmarkWarningText: portfolioBenchmarkWarning,
    benchmarkUsesReferenceData: !portfolioBenchmarkWarning && portfolioBenchmarkUsesReference,
    assets: assetValuations,
    selfCheck,
  };
}

/** Backwards-compatible alias for calculatePortfolioMetrics */
export const evaluatePortfolio = calculatePortfolioMetrics;
