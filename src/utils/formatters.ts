import { BASE_UNITS } from '../data/assetCatalog';
import { BaseUnitId } from '../types/portfolio';

export function formatNumber(value: number, minDecimals = 2, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '0,00';
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

export function formatBaseAmount(value: number, baseUnit: BaseUnitId, withUnit = true): string {
  const meta = BASE_UNITS[baseUnit];
  const formatted = formatNumber(value, meta.decimals, meta.decimals);
  if (!withUnit) return formatted;
  return `${formatted} ${meta.code}`;
}

export function formatSignedBaseAmount(value: number, baseUnit: BaseUnitId): string {
  const meta = BASE_UNITS[baseUnit];
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  const formatted = formatNumber(Math.abs(value), meta.decimals, meta.decimals);
  return `${sign}${formatted} ${meta.code}`;
}

export function formatUnitPriceInBase(value: number, baseUnit: BaseUnitId): string {
  const meta = BASE_UNITS[baseUnit];
  let decimals = meta.unitDecimals;
  if (value > 0 && value < 0.01) {
    decimals = 6;
  } else if (value >= 100) {
    decimals = 2;
  }
  return `${formatNumber(value, decimals, decimals)} ${meta.code}`;
}

export function formatCurrencyAmount(value: number, currency: string): string {
  const decimals = value > 0 && value < 1 ? 4 : 2;
  return `${formatNumber(value, decimals, decimals)} ${currency}`;
}

export function formatSignedCurrencyAmount(value: number, currency: string): string {
  if (!Number.isFinite(value)) return `0,00 ${currency}`;
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  const absVal = Math.abs(value);
  const decimals = absVal > 0 && absVal < 1 ? 4 : 2;
  return `${sign}${formatNumber(absVal, decimals, decimals)} ${currency}`;
}

export function formatQuantity(value: number, unitLabel: string): string {
  const isWhole = Math.abs(value - Math.round(value)) < 1e-6;
  const formatted = isWhole
    ? formatNumber(value, 0, 0)
    : formatNumber(value, 2, 4);
  return `${formatted} ${unitLabel}`;
}

export function formatSignedPercent(value: number): string {
  if (!Number.isFinite(value)) return '%0,00';
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}%${formatNumber(Math.abs(value), 2, 2)}`;
}

export function formatSharePercent(value: number): string {
  if (!Number.isFinite(value)) return '%0,0';
  return `%${formatNumber(value, 1, 1)}`;
}

export function formatDateTR(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function formatDateTimeTR(isoString: string): string {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

/**
 * Returns soft, translucent directional gradient + border tint classes for cards
 * (soft green for gain, soft red for loss, soft neutral gray for flat/unchanged)
 * without solidly painting the entire card.
 */
export function getPerformanceCardTint(
  value: number | null | undefined,
  threshold = 0.005
): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) < threshold) {
    return 'bg-gradient-to-r from-slate-500/[0.08] via-slate-500/[0.02] to-transparent dark:from-slate-400/[0.09] dark:via-slate-400/[0.025] dark:to-transparent border-slate-300/75 dark:border-slate-500/25';
  }
  if (value > 0) {
    return 'bg-gradient-to-r from-emerald-500/[0.11] via-emerald-500/[0.03] to-transparent dark:from-emerald-400/[0.13] dark:via-emerald-400/[0.04] dark:to-transparent border-emerald-500/25 dark:border-emerald-400/25';
  }
  return 'bg-gradient-to-r from-rose-500/[0.11] via-rose-500/[0.03] to-transparent dark:from-rose-400/[0.13] dark:via-rose-400/[0.04] dark:to-transparent border-rose-500/25 dark:border-rose-400/25';
}

/**
 * Same soft translucent directional gradient wash without border classes,
 * suited for list rows inside a bordered container.
 */
export function getPerformanceRowTint(
  value: number | null | undefined,
  threshold = 0.005
): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) < threshold) {
    return 'bg-gradient-to-r from-slate-500/[0.07] via-slate-500/[0.02] to-transparent dark:from-slate-400/[0.08] dark:via-slate-400/[0.02] dark:to-transparent';
  }
  if (value > 0) {
    return 'bg-gradient-to-r from-emerald-500/[0.10] via-emerald-500/[0.03] to-transparent dark:from-emerald-400/[0.12] dark:via-emerald-400/[0.035] dark:to-transparent';
  }
  return 'bg-gradient-to-r from-rose-500/[0.10] via-rose-500/[0.03] to-transparent dark:from-rose-400/[0.12] dark:via-rose-400/[0.035] dark:to-transparent';
}

