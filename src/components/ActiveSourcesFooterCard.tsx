import React from 'react';
import { Banknote, Coins, SlidersHorizontal, TrendingUp } from 'lucide-react';
import { FxDataSource, MetalDataSource, StockDataSource } from '../types/portfolio';

interface ActiveSourcesFooterCardProps {
  fxDataSource?: FxDataSource;
  metalDataSource?: MetalDataSource;
  stockDataSource?: StockDataSource;
  liveSourceSummary?: string;
  onOpenSources: () => void;
}

function getFxLabel(id: FxDataSource | undefined): string {
  switch (id) {
    case 'kapalicarsi':
      return 'Kapalıçarşı';
    case 'tcmb':
      return 'TCMB';
    case 'truncgil':
      return 'Truncgil';
    case 'frankfurter':
      return 'Frankfurter';
    case 'jsdelivr':
      return 'Currency API';
    case 'er-api':
      return 'ExchangeRate';
    default:
      return 'Otomatik';
  }
}

function getMetalLabel(id: MetalDataSource | undefined): string {
  switch (id) {
    case 'kapalicarsi':
      return 'Kapalıçarşı';
    case 'truncgil':
      return 'Truncgil';
    case 'gold-api':
      return 'Gold-API';
    case 'jsdelivr':
      return 'Currency API';
    case 'yahoo':
      return 'Yahoo';
    default:
      return 'Otomatik';
  }
}

function getStockLabel(id: StockDataSource | undefined): string {
  switch (id) {
    case 'bist':
      return 'BIST';
    case 'nasdaq':
      return 'NASDAQ';
    case 'tradingview':
      return 'TradingView';
    case 'tradegate':
      return 'Tradegate';
    case 'yahoo':
      return 'Yahoo';
    default:
      return 'Otomatik';
  }
}

export const ActiveSourcesFooterCard: React.FC<ActiveSourcesFooterCardProps> = ({
  fxDataSource,
  metalDataSource,
  stockDataSource,
  onOpenSources,
}) => {
  const segments = [
    {
      id: 'fx',
      label: 'Döviz',
      value: getFxLabel(fxDataSource),
      Icon: Banknote,
    },
    {
      id: 'metal',
      label: 'Altın · Gümüş',
      value: getMetalLabel(metalDataSource),
      Icon: Coins,
    },
    {
      id: 'stock',
      label: 'Hisse · ETF',
      value: getStockLabel(stockDataSource),
      Icon: TrendingUp,
    },
  ];

  return (
    <div
      id="active-sources-card"
      className="w-full rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-[#1F293B] overflow-hidden"
    >
      {/* Top Header Row: Title + Sleek Icon-Only Settings Button */}
      <div className="px-3.5 sm:px-4 py-2 border-b border-slate-200/70 dark:border-[#1E293D] flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-[#8494AB]">
          Kullanılan Veri Kaynakları
        </span>

        <button
          id="btn-active-sources-edit"
          type="button"
          onClick={onOpenSources}
          aria-label="Veri kaynaklarını değiştir"
          title="Veri kaynaklarını değiştir"
          className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-[#B88926]/15 dark:bg-[#192132] dark:hover:bg-[#D4A853]/18 border border-slate-200/80 dark:border-[#243046] hover:border-[#B88926]/60 dark:hover:border-[#D4A853]/60 text-[#9E741D] dark:text-[#D4A853] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom Row: 3-Column Segmented Strip with Lucide Icons */}
      <div className="grid grid-cols-3 divide-x divide-slate-200/75 dark:divide-[#1E293D]">
        {segments.map(({ id, label, value, Icon }) => (
          <div
            key={id}
            className="px-2.5 sm:px-3.5 py-2.5 flex flex-col items-start justify-center min-w-0"
          >
            <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400 dark:text-[#64748B] max-w-full">
              <Icon className="w-3 h-3 text-[#9E741D] dark:text-[#D4A853] shrink-0" />
              <span className="truncate">{label}</span>
            </div>
            <div className="mt-0.5 text-[11.5px] sm:text-xs font-semibold text-slate-800 dark:text-[#E2E8F0] truncate max-w-full">
              {value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
