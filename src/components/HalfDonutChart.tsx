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
  const cy = 174;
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

  return (
    <div
      id="portfolio-donut-chart"
      className="relative flex flex-col items-center justify-center w-full select-none"
    >
      <svg
        viewBox={showRealProfitLoss ? '0 0 360 216' : '0 0 360 202'}
        className="w-full max-w-[380px] h-auto overflow-visible"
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
              strokeWidth={isHovered ? strokeWidth + 5 : strokeWidth}
              strokeLinecap="butt"
              opacity={isDimmed ? 0.35 : 1}
              className="cursor-pointer transition-all duration-150 ease-out"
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
              y={cy - 62}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-[#8494AB] text-[10.5px] font-medium"
            >
              Seçili Varlık Payı
            </text>
            <text
              x={cx}
              y={cy - 45}
              textAnchor="middle"
              className="fill-slate-800 dark:fill-[#E2E8F0] text-[12px] font-semibold"
            >
              {focusedAsset.asset.name}
            </text>
            <text
              x={cx}
              y={cy - 17}
              textAnchor="middle"
              className="fill-slate-900 dark:fill-[#F1F5F9] text-[22px] font-bold font-num"
            >
              {formatSharePercent(focusedAsset.sharePct)}
            </text>
            <text
              x={cx}
              y={cy + 4}
              textAnchor="middle"
              className="fill-slate-600 dark:fill-[#CBD5E1] text-[11.5px] font-num font-medium"
            >
              {formatBaseAmount(focusedAsset.currentValueInBase, baseUnit)}
            </text>
          </g>
        ) : positiveAssets.length > 0 ? (
          <g>
            <text
              x={cx}
              y={cy - 72}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-[#8494AB] text-[10.5px] font-medium"
            >
              Tüm Portföy Toplam K/Z
            </text>
            <text
              x={cx}
              y={cy - 44}
              textAnchor="middle"
              className={`text-[21px] font-bold font-num ${
                isTotalPositive
                  ? 'fill-[#0D9466] dark:fill-[#10B981]'
                  : 'fill-[#DC2626] dark:fill-[#EF4444]'
              }`}
            >
              {formatSignedPercent(totalProfitLossPct)}
            </text>
            <text
              x={cx}
              y={cy - 22}
              textAnchor="middle"
              className={`text-[12px] font-num font-semibold ${
                isTotalPositive
                  ? 'fill-[#0D9466] dark:fill-[#10B981]'
                  : 'fill-[#DC2626] dark:fill-[#EF4444]'
              }`}
            >
              K/Z - {formatSignedBaseAmount(totalProfitLossInBase, baseUnit)}
            </text>
            {showRealProfitLoss && (
              <text
                x={cx}
                y={cy - 4}
                textAnchor="middle"
                className={`text-[12px] font-num font-semibold ${
                  isRealPositive
                    ? 'fill-[#0D9466] dark:fill-[#10B981]'
                    : 'fill-[#DC2626] dark:fill-[#EF4444]'
                }`}
              >
                K/Z+E - {formatSignedBaseAmount(totalRealProfitLossInBase, baseUnit)}
              </text>
            )}
            <text
              x={cx}
              y={showRealProfitLoss ? cy + 14 : cy - 4}
              textAnchor="middle"
              className="fill-slate-800 dark:fill-[#E2E8F0] text-[12px] font-num font-semibold"
            >
              TP - {formatBaseAmount(totalValueInBase, baseUnit)}
            </text>
            <text
              x={cx}
              y={showRealProfitLoss ? cy + 31 : cy + 14}
              textAnchor="middle"
              className="fill-slate-400 dark:fill-[#64748B] text-[9.5px] font-medium"
            >
              {assets.length} varlığın toplamı · {baseUnit}
            </text>
          </g>
        ) : (
          <g>
            <text
              x={cx}
              y={cy - 38}
              textAnchor="middle"
              className="fill-slate-400 dark:fill-[#64748B] text-[12px] font-medium"
            >
              Portföy Dağılımı
            </text>
            <text
              x={cx}
              y={cy - 10}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-[#8494AB] text-[22px] font-semibold font-num"
            >
              %0,0
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
