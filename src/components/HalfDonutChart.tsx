import React from 'react';
import { AssetValuation, BaseUnitId } from '../types/portfolio';
import {
  formatBaseAmount,
  formatSharePercent,
  formatSignedBaseAmount,
  formatSignedPercent,
} from '../utils/formatters';

interface HalfDonutChartProps {
  assets: AssetValuation[];
  baseUnit: BaseUnitId;
  totalValueInBase: number;
  totalProfitLossInBase: number;
  totalProfitLossPct: number;
  totalRealProfitLossInBase?: number;
  showRealProfitLoss?: boolean;
  hoveredAssetId: string | null;
  onHoverAsset: (assetId: string | null) => void;
  onSelectAsset: (assetId: string) => void;
}

interface ArcSlice {
  asset: AssetValuation;
  d: string;
  midAngle: number;
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy - radius * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, radius, startAngle);
  const end = polarToCartesian(cx, cy, radius, endAngle);
  const sweep = startAngle - endAngle;
  const largeArcFlag = sweep > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x.toFixed(
    2
  )} ${end.y.toFixed(2)}`;
}

export const HalfDonutChart: React.FC<HalfDonutChartProps> = ({
  assets,
  baseUnit,
  totalValueInBase,
  totalProfitLossInBase,
  totalProfitLossPct,
  totalRealProfitLossInBase = 0,
  showRealProfitLoss = false,
  hoveredAssetId,
  onHoverAsset,
  onSelectAsset,
}) => {
  const cx = 180;
  const cy = 166;
  const radius = 134;
  const strokeWidth = 38;

  const positiveAssets = assets.filter((a) => a.currentValueInBase > 0 && a.sharePct > 0);
  const gapDeg = positiveAssets.length > 1 ? 1.8 : 0;
  const totalAvailableDeg = 180 - gapDeg * Math.max(0, positiveAssets.length - 1);

  const slices: ArcSlice[] = [];
  let cursorAngle = 180;

  for (let i = 0; i < positiveAssets.length; i++) {
    const item = positiveAssets[i];
    const sweep = Math.max(1.2, (item.sharePct / 100) * totalAvailableDeg);
    const startAngle = cursorAngle;
    const endAngle = Math.max(0, cursorAngle - sweep);

    slices.push({
      asset: item,
      d: describeArc(cx, cy, radius, startAngle, endAngle),
      midAngle: (startAngle + endAngle) / 2,
    });

    cursorAngle = endAngle - gapDeg;
  }

  const focusedAsset = hoveredAssetId
    ? assets.find((a) => a.asset.id === hoveredAssetId) || null
    : null;

  const isTotalPositive = totalProfitLossInBase >= 0;
  const isRealPositive = totalRealProfitLossInBase >= 0;
  const isFocusedPositive = focusedAsset ? focusedAsset.profitLossInBase >= 0 : true;
  const isFocusedRealPositive = focusedAsset ? focusedAsset.realProfitLossInBase >= 0 : true;

  const truncatedFocusedName = focusedAsset
    ? focusedAsset.asset.name.length > 22
      ? `${focusedAsset.asset.name.slice(0, 21)}…`
      : focusedAsset.asset.name
    : '';

  const displayKZValue = focusedAsset ? focusedAsset.profitLossInBase : totalProfitLossInBase;
  const displayKZPositive = focusedAsset ? isFocusedPositive : isTotalPositive;
  const displayRealValue = focusedAsset
    ? focusedAsset.realProfitLossInBase
    : totalRealProfitLossInBase;
  const displayRealPositive = focusedAsset ? isFocusedRealPositive : isRealPositive;
  const displayTotalValue = focusedAsset ? focusedAsset.currentValueInBase : totalValueInBase;

  return (
    <div
      id="portfolio-donut-chart"
      className="relative flex flex-col items-center justify-center w-full select-none"
    >
      <div className="w-full max-w-[396px] aspect-[360/182] shrink-0">
        <svg
          viewBox="0 0 360 182"
          className="w-full h-full block overflow-visible"
          role="img"
          aria-label="Portföy varlık dağılımı yarım halka grafiği"
        >
          {/* Background track */}
          <path
            d={describeArc(cx, cy, radius, 180, 0)}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="butt"
            className="text-slate-200 dark:text-[#1B2435]"
          />

          {/* Colored portfolio slices */}
          {slices.map(({ asset, d }) => {
            const isHovered = hoveredAssetId === asset.asset.id;
            const isDimmed = hoveredAssetId !== null && !isHovered;

            return (
              <path
                key={asset.asset.id}
                d={d}
                fill="none"
                stroke={asset.asset.color}
                strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                strokeLinecap="butt"
                opacity={isDimmed ? 0.35 : 1}
                className="cursor-pointer transition-[opacity,stroke-width] duration-150 ease-out"
                onMouseEnter={() => onHoverAsset(asset.asset.id)}
                onMouseLeave={() => onHoverAsset(null)}
                onClick={() => onSelectAsset(asset.asset.id)}
              >
                <title>
                  {asset.asset.name}: {formatSharePercent(asset.sharePct)} (
                  {formatBaseAmount(asset.currentValueInBase, baseUnit)})
                </title>
              </path>
            );
          })}

          {/* Center Readout inside the arch */}
          {focusedAsset ? (
            <g>
              <text
                x={cx}
                y={cy - 68}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-[#94A3B8] text-[12.5px] font-medium"
              >
                Seçili Varlık Payı
              </text>
              <text
                x={cx}
                y={cy - 46}
                textAnchor="middle"
                className="fill-slate-900 dark:fill-[#F1F5F9] text-[15px] font-bold"
              >
                {truncatedFocusedName}
              </text>
              <text
                x={cx}
                y={cy - 10}
                textAnchor="middle"
                className="fill-slate-900 dark:fill-[#F8FAFC] text-[30px] font-bold font-num tabular-nums"
              >
                {formatSharePercent(focusedAsset.sharePct)}
              </text>
            </g>
          ) : positiveAssets.length > 0 ? (
            <g>
              <text
                x={cx}
                y={cy - 54}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-[#94A3B8] text-[13px] font-semibold"
              >
                Tüm Portföy Toplam K/Z
              </text>
              <text
                x={cx}
                y={cy - 12}
                textAnchor="middle"
                className={`text-[32px] font-extrabold font-num tabular-nums ${
                  isTotalPositive
                    ? 'fill-[#0D9466] dark:fill-[#10B981]'
                    : 'fill-[#DC2626] dark:fill-[#EF4444]'
                }`}
              >
                {formatSignedPercent(totalProfitLossPct)}
              </text>
            </g>
          ) : (
            <g>
              <text
                x={cx}
                y={cy - 44}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-[#94A3B8] text-[14px] font-medium"
              >
                Portföy Dağılımı
              </text>
              <text
                x={cx}
                y={cy - 10}
                textAnchor="middle"
                className="fill-slate-600 dark:fill-[#CBD5E1] text-[28px] font-bold font-num tabular-nums"
              >
                %0,0
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Fixed-geometry HTML readout below the half-donut arch (identical row count & heights on hover vs total) */}
      {positiveAssets.length > 0 && (
        <div
          id="portfolio-chart-metrics"
          className="w-full max-w-[400px] mt-1.5 space-y-2"
        >
          <div className="rounded-xl bg-slate-50/85 dark:bg-[#0E141F]/90 border border-slate-200/80 dark:border-[#1E293D] px-3.5 sm:px-4 py-3 space-y-2">
            {/* K/Z Row */}
            <div className="h-7 flex items-center justify-between gap-2 flex-nowrap">
              <span className="min-w-0 truncate text-[14px] sm:text-[15px] font-semibold text-slate-700 dark:text-[#CBD5E1]">
                K/Z{' '}
                <span className="text-[12px] sm:text-[13px] font-normal text-slate-500 dark:text-[#94A3B8]">
                  {focusedAsset ? '(Varlık)' : '(Kâr / Zarar)'}
                </span>
              </span>
              <span
                className={`shrink-0 font-num tabular-nums text-[16px] sm:text-[18px] font-bold whitespace-nowrap ${
                  displayKZPositive
                    ? 'text-[#0D9466] dark:text-[#10B981]'
                    : 'text-[#DC2626] dark:text-[#EF4444]'
                }`}
              >
                {formatSignedBaseAmount(displayKZValue, baseUnit)}
              </span>
            </div>

            {/* K/Z+E Row (always kept consistent between total & hovered asset when inflation is enabled) */}
            {showRealProfitLoss && (
              <div className="h-7 flex items-center justify-between gap-2 flex-nowrap">
                <span className="min-w-0 truncate text-[14px] sm:text-[15px] font-semibold text-slate-700 dark:text-[#CBD5E1]">
                  K/Z+E{' '}
                  <span className="text-[12px] sm:text-[13px] font-normal text-slate-500 dark:text-[#94A3B8]">
                    (Enflasyonlu)
                  </span>
                </span>
                <span
                  className={`shrink-0 font-num tabular-nums text-[16px] sm:text-[18px] font-bold whitespace-nowrap ${
                    displayRealPositive
                      ? 'text-[#0D9466] dark:text-[#10B981]'
                      : 'text-[#DC2626] dark:text-[#EF4444]'
                  }`}
                >
                  {formatSignedBaseAmount(displayRealValue, baseUnit)}
                </span>
              </div>
            )}

            {/* TP / Değer Row */}
            <div className="pt-2 border-t border-slate-200/75 dark:border-[#1E293D] h-9 flex items-center justify-between gap-2 flex-nowrap">
              <span className="min-w-0 truncate text-[14px] sm:text-[15px] font-semibold text-slate-800 dark:text-[#E2E8F0]">
                {focusedAsset ? 'Değer' : 'TP'}{' '}
                <span className="text-[12px] sm:text-[13px] font-normal text-slate-500 dark:text-[#94A3B8]">
                  {focusedAsset ? '(Güncel)' : '(Toplam Portföy)'}
                </span>
              </span>
              <span className="shrink-0 font-num tabular-nums text-[17px] sm:text-[19px] font-bold text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                {formatBaseAmount(displayTotalValue, baseUnit)}
              </span>
            </div>
          </div>

          <p className="h-5 leading-5 truncate px-1 text-center text-[13.5px] sm:text-sm font-medium text-slate-500 dark:text-[#94A3B8]">
            {focusedAsset
              ? `${focusedAsset.asset.name} · ${formatSharePercent(focusedAsset.sharePct)} pay · ${baseUnit}`
              : `${assets.length} varlığın toplamı · ${baseUnit}`}
          </p>
        </div>
      )}
    </div>
  );
};
