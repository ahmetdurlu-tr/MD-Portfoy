import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Database,
  FolderDown,
  GripVertical,
  Moon,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BackupSaveResult, pickBackupFileWithDialog } from '../services/backupFile';
import { usePointerReorder } from '../hooks/usePointerReorder';
import { StorageDiagnosticsReport } from '../db/legacyMigration';
import {
  ALL_BASE_UNIT_IDS,
  BASE_UNITS,
  BENCHMARK_OPTIONS,
  BENCHMARK_STOCK_PRESETS,
  FX_SOURCE_OPTIONS,
  INFLATION_CURRENCIES,
  METAL_SOURCE_OPTIONS,
  STOCK_SOURCE_OPTIONS,
} from '../data/assetCatalog';
import {
  AppSettings,
  BaseUnitId,
  BenchmarkType,
  FxDataSource,
  InflationCurrency,
  MetalDataSource,
  StockDataSource,
} from '../types/portfolio';
import { AppSelect } from './AppSelect';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  inflationRates?: Record<InflationCurrency, Record<number, number>>;
  inflationSource?: string;
  initialOpenTab?: SettingsTabId | null;
  onUpdateSettings: (next: AppSettings) => void;
  onExportJson: (
    includeLegacySources?: boolean,
    mode?: 'download' | 'saveAs',
  ) => Promise<BackupSaveResult>;
  onImportJson: (fileOrText: File | string) => Promise<{ assetsCount: number; lotsCount: number }>;
  onScanStorageDiagnostics: () => Promise<StorageDiagnosticsReport>;
  onRecoverLegacyStorage: () => Promise<{
    migratedAssetsCount: number;
    migratedLotsCount: number;
    totalAssetsCount: number;
    totalLotsCount: number;
    diagnostics: StorageDiagnosticsReport;
  }>;
  onClearAll: () => Promise<void>;
}

export type SettingsTabId = 'benchmark' | 'inflation' | 'sources' | 'baseUnit' | 'diagnostics';

type HelpTopicId =
  | 'benchmark'
  | 'inflation'
  | 'sources'
  | 'baseUnit'
  | 'backup'
  | 'diagnostics'
  | 'theme'
  | 'clear';

interface HelpContent {
  title: string;
  paragraphs: string[];
}

const SETTING_HELP: Record<HelpTopicId, HelpContent> = {
  benchmark: {
    title: 'Ne Yerine Ne Alsaydım?',
    paragraphs: [
      'Bu ayar, portföy özetindeki "Bunun Yerine Ne Alsaydım?" karşılaştırmasında varsayılan olarak hangi alternatifin kullanılacağını belirler.',
      'Örneğin "Altın" veya "Türk Lirası" seçerseniz uygulama şunu hesaplar: Her alımı yaptığınız tarihte o parayla elinizdeki varlık yerine tamamen bu seçeneği alsaydınız bugün kaç paranız olurdu ve şu anki portföyünüz bundan ne kadar avantajlı ya da geride?',
      'Hisse / ETF veya Devlet Tahvili seçtiğinizde, referans bir sembol (örneğin VWCE.DE, VOO) ya da tahmini yıllık getiri oranı (%) belirleyebilirsiniz.',
    ],
  },
  inflation: {
    title: 'Enflasyon ve Gerçek Alım Gücü',
    paragraphs: [
      'Enflasyon açıkken uygulama, alım tarihlerinizden bugüne kadar geçen sürede paranın değer kaybını hesaplar ve bugünkü toplam paranızın gerçek alım gücünü gösterir.',
      'Kaynaktan seçeneği: Resmi yıllık tüketici enflasyonu (TÜFE) oranları ücretsiz Dünya Bankası Açık Veri (World Bank Open Data · FP.CPI.TOTL.ZG) servisinden alınır. Euro Bölgesi (EUR), ABD (USD) ve Türkiye (TRY) için yıllık resmi veriler kullanılır.',
      'Yıllık (%) veya Dönemsel (%) seçenekleriyle kendi tahmin ettiğiniz enflasyon oranını elle girebilirsiniz. Her alımın kendi tarihinden bugüne kadar olan süresi gün bazında hesaplanır.',
    ],
  },
  sources: {
    title: 'Piyasa Veri Kaynakları (Ücretsiz)',
    paragraphs: [
      'Buradaki tüm kaynaklar tamamen ücretsizdir ve hiçbir API anahtarı veya üyelik gerektirmez. "Otomatik" seçiliyken bir kaynak geçici olarak yanıt vermezse uygulama otomatik olarak diğer ücretsiz kaynağa geçer.',
      'Kapalıçarşı & Türkiye Döviz/Altın: Döviz ve Altın/Gümüş için "Kapalıçarşı" seçtiğinizde canlı serbest piyasa döviz kurları ile Gram, Çeyrek, Yarım, Tam, Ata, 22/18/14 Ayar altın ve gümüş alış/satış fiyatları doğrudan yansır. Ayrıca TCMB, Truncgil Finans, ECB / Frankfurter, Gold-API, Currency API veya ExchangeRate-API seçebilirsiniz.',
      'TC Borsa (BIST), NASDAQ & Global Hisse/ETF: "Borsa İstanbul · BIST" kaynağı THYAO, ASELS, GARAN, KCHOL, TUPRS ve BIST BYF’leri için canlı TL fiyat; "NASDAQ" kaynağı AAPL, MSFT, NVDA, TSLA, QQQ gibi ABD teknoloji hisseleri için canlı USD fiyat sunar. TradingView Scanner, Tradegate Exchange veya Yahoo Finance da seçilebilir.',
    ],
  },
  baseUnit: {
    title: 'Varsayılan Varlık Cinsi',
    paragraphs: [
      'Üstteki açılır kutu (örneğin Euro (EUR)), uygulama her açıldığında portföyünüzün hangi para veya altın biriminde açılacağını belirler.',
      'Alttaki 11 işaretli kutu (XAU, XAU-GR, XAG-GR, EUR, USD, TRY, GBP, CHF, CNY, RUB, XAG) ise ana ekranın sağ üstündeki hızlı birim değiştirme listesinde hangilerinin görüneceğini açıp kapatır.',
      'Kullanmadığınız birimleri kapatarak ana ekrandaki listeyi sadeleştirebilirsiniz (en az 2 birim açık kalmalıdır).',
    ],
  },
  backup: {
    title: 'IndexedDB JSON Yedekleme',
    paragraphs: [
      'Tüm varlıklarınız, parçalı alım kayıtlarınız, piyasa fiyat önbelleği ve ayarlarınız hiçbir sunucuya gönderilmeden yalnızca kendi cihazınızda saklanır.',
      '"Yedek Kaydet" ile klasör ve dosya adı seçerek tüm verilerinizi cihazınızda istediğiniz konuma .json yedek dosyası olarak kaydedebilirsiniz.',
      '"Yedek Geri Yükle" ile cihazınızdaki istediğiniz klasörden .json yedek dosyasını seçip tüm kayıtlarınızı eksiksiz geri getirebilirsiniz.',
    ],
  },
  diagnostics: {
    title: 'Veri Tanı ve Eski Kayıt Kurtarma',
    paragraphs: [
      'Bu bölüm cihazınızdaki tüm IndexedDB veritabanlarını, tabloları ve LocalStorage anahtarlarını salt-okunur olarak tarar; hiçbir mevcut kaydı silmez veya üzerine yazmaz.',
      'Önceki sürümlerde farklı bir veritabanı, tablo veya LocalStorage anahtarında kalmış kayıt tespit edilirse "Eski Kayıtları Güvenle Aktar" ile mevcut portföyünüzle birleştirebilir ya da tüm kaynakları tek JSON yedeğinde indirebilirsiniz.',
    ],
  },
  theme: {
    title: 'Görünüm Teması',
    paragraphs: [
      'Uygulamanın arayüzünü Koyu veya Açık tema olarak değiştirebilirsiniz.',
      'Seçiminiz cihazınıza kaydedilir ve uygulamayı bir sonraki açışınızda aynı tema ile başlar.',
    ],
  },
  clear: {
    title: 'Tüm Kayıtları Temizle',
    paragraphs: [
      'Bu işlem cihazınızda kayıtlı olan tüm varlıkları ve parçalı alım geçmişini kalıcı olarak siler.',
      'Silme işlemi geri alınamaz. Temizlemeden önce verilerinizi saklamak isterseniz yukarıdaki "JSON Yedek İndir" düğmesiyle yedek almanız önerilir.',
    ],
  },
};

function getShortFxSourceName(id: FxDataSource | undefined): string {
  switch (id) {
    case 'kapalicarsi':
      return 'Kapalıçarşı (TR)';
    case 'tcmb':
      return 'TCMB (TR)';
    case 'truncgil':
      return 'Truncgil (TR)';
    case 'frankfurter':
      return 'ECB / Frankfurter';
    case 'jsdelivr':
      return 'Currency API';
    case 'er-api':
      return 'ExchangeRate-API';
    default:
      return 'Otomatik';
  }
}

function getShortMetalSourceName(id: MetalDataSource | undefined): string {
  switch (id) {
    case 'kapalicarsi':
      return 'Kapalıçarşı (TR)';
    case 'truncgil':
      return 'Truncgil (TR)';
    case 'gold-api':
      return 'Gold-API';
    case 'jsdelivr':
      return 'Currency API';
    case 'yahoo':
      return 'Yahoo Finance';
    default:
      return 'Otomatik';
  }
}

function getShortStockSourceName(id: StockDataSource | undefined): string {
  switch (id) {
    case 'bist':
      return 'Borsa İstanbul (BIST)';
    case 'nasdaq':
      return 'NASDAQ (ABD)';
    case 'tradingview':
      return 'TradingView';
    case 'tradegate':
      return 'Tradegate';
    case 'yahoo':
      return 'Yahoo Finance';
    default:
      return 'Otomatik';
  }
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  inflationRates,
  inflationSource,
  initialOpenTab = null,
  onUpdateSettings,
  onExportJson,
  onImportJson,
  onScanStorageDiagnostics,
  onRecoverLegacyStorage,
  onClearAll,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [openTab, setOpenTab] = useState<SettingsTabId | null>(initialOpenTab);
  const [activeHelp, setActiveHelp] = useState<HelpTopicId | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [diagnostics, setDiagnostics] = useState<StorageDiagnosticsReport | null>(null);
  const [scanningDiag, setScanningDiag] = useState(false);
  const [recoveringDiag, setRecoveringDiag] = useState(false);

  const runDiagnosticsScan = async () => {
    setScanningDiag(true);
    try {
      const report = await onScanStorageDiagnostics();
      setDiagnostics(report);
    } catch {
      // ignore
    } finally {
      setScanningDiag(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setOpenTab(initialOpenTab ?? null);
      void runDiagnosticsScan();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialOpenTab]);

  if (!isOpen) return null;

  const toggleTab = (tabId: SettingsTabId) => {
    setOpenTab((prev) => (prev === tabId ? null : tabId));
  };

  const openHelp = (e: React.MouseEvent, topic: HelpTopicId) => {
    e.stopPropagation();
    setActiveHelp(topic);
  };

  const renderHelpButton = (topic: HelpTopicId, label: string) => (
    <button
      type="button"
      id={`btn-help-${topic}`}
      onClick={(e) => openHelp(e, topic)}
      aria-label={`${label} açıklaması`}
      title={`${label} hakkında açıklama`}
      className="w-7 h-7 shrink-0 inline-flex items-center justify-center rounded-full border border-amber-500/35 dark:border-[#D4A853]/35 bg-amber-500/10 dark:bg-[#D4A853]/12 text-[#9E741D] dark:text-[#D4A853] hover:bg-amber-500/20 dark:hover:bg-[#D4A853]/22 transition-colors cursor-pointer"
    >
      <AlertCircle className="w-3.5 h-3.5" />
    </button>
  );

  const toggleEnabledUnit = (unitId: BaseUnitId) => {
    const exists = settings.enabledBaseUnits.includes(unitId);
    if (exists && settings.enabledBaseUnits.length <= 2) return;
    const nextUnits = exists
      ? settings.enabledBaseUnits.filter((u) => u !== unitId)
      : [...settings.enabledBaseUnits, unitId];

    const nextDefault = nextUnits.includes(settings.defaultBaseUnit)
      ? settings.defaultBaseUnit
      : nextUnits[0];
    const nextActive = nextUnits.includes(settings.activeBaseUnit)
      ? settings.activeBaseUnit
      : nextDefault;

    onUpdateSettings({
      ...settings,
      enabledBaseUnits: nextUnits,
      defaultBaseUnit: nextDefault,
      activeBaseUnit: nextActive,
    });
  };

  const handleSelectBenchmark = (benchmarkType: BenchmarkType) => {
    onUpdateSettings({ ...settings, benchmarkType });
  };

  const handleRestoreClick = async () => {
    setStatusMessage(null);
    const nativeOrPickerResult = await pickBackupFileWithDialog();
    if (nativeOrPickerResult === null) {
      fileInputRef.current?.click();
      return;
    }
    if (nativeOrPickerResult.cancelled || !nativeOrPickerResult.content) {
      return;
    }
    try {
      const res = await onImportJson(nativeOrPickerResult.content);
      const namePart = nativeOrPickerResult.fileName ? ` (${nativeOrPickerResult.fileName})` : '';
      setStatusMessage({
        type: 'success',
        text: `Yedek geri yüklendi${namePart}: ${res.assetsCount} varlık ve ${res.lotsCount} parça alım.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Yedek geri yüklenemedi.',
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMessage(null);
    try {
      const res = await onImportJson(file);
      setStatusMessage({
        type: 'success',
        text: `Yedek geri yüklendi (${file.name}): ${res.assetsCount} varlık ve ${res.lotsCount} parça alım.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Yedek geri yüklenemedi.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleExport = async (includeLegacy = false, mode: 'download' | 'saveAs' = 'saveAs') => {
    setStatusMessage(null);
    try {
      const result = await onExportJson(includeLegacy, mode);
      if (result?.cancelled) {
        return;
      }
      const locationText = result?.location ? ` (${result.location})` : '';
      setStatusMessage({
        type: 'success',
        text:
          mode === 'saveAs'
            ? `Yedek seçilen konuma kaydedildi${locationText}.`
            : includeLegacy
              ? `Mevcut + eski kaynakları içeren tam JSON yedek indirildi${locationText}.`
              : `JSON yedek dosyası indirildi${locationText}.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Yedek oluşturulurken hata oluştu.',
      });
    }
  };

  const handleRecoverLegacy = async () => {
    setRecoveringDiag(true);
    setStatusMessage(null);
    try {
      const res = await onRecoverLegacyStorage();
      setDiagnostics(res.diagnostics);
      setStatusMessage({
        type: 'success',
        text:
          res.migratedAssetsCount > 0 || res.migratedLotsCount > 0
            ? `Eski kaynaklardan ${res.migratedAssetsCount} varlık ve ${res.migratedLotsCount} alım kaydı güvenle birleştirildi.`
            : `Tarama tamamlandı · Aktif veritabanında ${res.totalAssetsCount} varlık ve ${res.totalLotsCount} alım kaydı bulunuyor.`,
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Eski kayıtlar taranırken hata oluştu.',
      });
    } finally {
      setRecoveringDiag(false);
    }
  };

  const selectedBenchmarkLabel =
    BENCHMARK_OPTIONS.find((o) => o.id === settings.benchmarkType)?.label ||
    'Altın (XAU / Gram Altın)';

  const inflationModeShort =
    settings.inflationMode === 'source'
      ? 'Kaynaktan'
      : settings.inflationMode === 'annual'
        ? `Yıllık %${settings.annualInflationRate}`
        : `Dönemsel %${settings.periodicInflationRate}`;

  const sourcesSummary = `${getShortFxSourceName(settings.fxDataSource)} · ${getShortMetalSourceName(
    settings.metalDataSource,
  )} · ${getShortStockSourceName(settings.stockDataSource)}`;

  const defaultBaseUnitMeta = BASE_UNITS[settings.defaultBaseUnit];
  const helpItem = activeHelp ? SETTING_HELP[activeHelp] : null;

  return (
    <div
      id="modal-settings"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#243046] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-200/80 dark:border-[#1E293D]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Ayarlar ve Yerel Yedekleme
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C2538] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3">
          {/* 1. TAB: Ne Yerine Ne Alsaydım? */}
          <section
            id="benchmark-settings-section"
            className="rounded-2xl border border-slate-200/90 dark:border-[#1F2A3E] bg-slate-50/50 dark:bg-[#151C2B] overflow-hidden"
          >
            <div
              id="settings-tab-benchmark"
              role="button"
              tabIndex={0}
              aria-expanded={openTab === 'benchmark'}
              onClick={() => toggleTab('benchmark')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleTab('benchmark');
                }
              }}
              className="w-full flex items-center justify-between gap-2.5 px-4 py-3.5 text-left hover:bg-slate-100/70 dark:hover:bg-[#1A2336] transition-colors cursor-pointer select-none"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Ne Yerine Ne Alsaydım?
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#8494AB] mt-0.5 truncate">
                  Varsayılan kıyaslama ölçüsü ·{' '}
                  <span className="text-slate-700 dark:text-[#CBD5E1] font-medium">
                    {selectedBenchmarkLabel}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {renderHelpButton('benchmark', 'Ne Yerine Ne Alsaydım?')}
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 dark:text-[#8494AB] transition-transform duration-200 ${
                    openTab === 'benchmark' ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </div>

            {openTab === 'benchmark' && (
              <div className="px-4 pb-4 pt-2 border-t border-slate-200/70 dark:border-[#1F2A3E] space-y-3 bg-white/70 dark:bg-[#121824]">
                <div
                  id="benchmark-selector-group"
                  role="radiogroup"
                  aria-label="Kıyaslama ölçüsü"
                  className="space-y-1.5"
                >
                  {BENCHMARK_OPTIONS.map((opt) => {
                    const selected = settings.benchmarkType === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-start gap-3 px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#B88926] dark:border-[#D4A853] bg-[#B88926]/8 dark:bg-[#D4A853]/10'
                            : 'border-slate-200/80 dark:border-[#1F2A3E] hover:bg-slate-50 dark:hover:bg-[#182133]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="benchmarkType"
                          value={opt.id}
                          checked={selected}
                          onChange={() => handleSelectBenchmark(opt.id)}
                          className="mt-1 accent-[#B88926] dark:accent-[#D4A853]"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                            {opt.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-[#8494AB]">
                            {opt.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {/* Sub-options for Stock / ETF */}
                {settings.benchmarkType === 'stock_etf' && (
                  <div className="rounded-xl bg-slate-50 dark:bg-[#161E2E] border border-slate-200 dark:border-[#243046] p-3.5 space-y-3">
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/60 dark:bg-[#0E131D]">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ ...settings, benchmarkStockMode: 'symbol' })
                        }
                        className={`min-h-[34px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          settings.benchmarkStockMode === 'symbol'
                            ? 'bg-white dark:bg-[#232F46] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500 dark:text-[#8494AB]'
                        }`}
                      >
                        Referans Sembol
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ ...settings, benchmarkStockMode: 'annual_rate' })
                        }
                        className={`min-h-[34px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          settings.benchmarkStockMode === 'annual_rate'
                            ? 'bg-white dark:bg-[#232F46] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500 dark:text-[#8494AB]'
                        }`}
                      >
                        Yıllık Getiri (%)
                      </button>
                    </div>

                    {settings.benchmarkStockMode === 'symbol' ? (
                      <div className="space-y-2">
                        <label
                          htmlFor="input-benchmark-stock-symbol"
                          className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]"
                        >
                          Referans Hisse / ETF Sembolü (XETRA .DE veya ABD)
                        </label>
                        <input
                          id="input-benchmark-stock-symbol"
                          type="text"
                          value={settings.benchmarkStockSymbol}
                          onChange={(e) =>
                            onUpdateSettings({
                              ...settings,
                              benchmarkStockSymbol: e.target.value.toUpperCase(),
                            })
                          }
                          placeholder="Örn: VWCE.DE, VOO, SPY"
                          className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#263248] text-sm font-num text-slate-900 dark:text-[#F1F5F9]"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {BENCHMARK_STOCK_PRESETS.map((sym) => (
                            <button
                              key={sym}
                              type="button"
                              onClick={() =>
                                onUpdateSettings({ ...settings, benchmarkStockSymbol: sym })
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-num font-medium border transition-colors cursor-pointer ${
                                settings.benchmarkStockSymbol.toUpperCase() === sym
                                  ? 'border-[#B88926] dark:border-[#D4A853] bg-[#B88926]/12 text-[#9E741D] dark:text-[#D4A853]'
                                  : 'border-slate-200 dark:border-[#263248] text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              {sym}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor="input-benchmark-stock-rate"
                          className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1"
                        >
                          Beklenen Yıllık Hisse/ETF Getirisi (%)
                        </label>
                        <input
                          id="input-benchmark-stock-rate"
                          type="number"
                          step="0.5"
                          min="-50"
                          max="300"
                          value={settings.benchmarkStockAnnualRate}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              onUpdateSettings({ ...settings, benchmarkStockAnnualRate: val });
                            }
                          }}
                          className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#263248] text-sm font-num text-slate-900 dark:text-[#F1F5F9]"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Sub-options for Government Bond */}
                {settings.benchmarkType === 'gov_bond' && (
                  <div className="rounded-xl bg-slate-50 dark:bg-[#161E2E] border border-slate-200 dark:border-[#243046] p-3.5 space-y-2">
                    <label
                      htmlFor="input-benchmark-bond-rate"
                      className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]"
                    >
                      Devlet Tahvili Yıllık Getiri Oranı (%)
                    </label>
                    <input
                      id="input-benchmark-bond-rate"
                      type="number"
                      step="0.5"
                      min="0"
                      max="300"
                      value={settings.benchmarkBondAnnualRate}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) {
                          onUpdateSettings({ ...settings, benchmarkBondAnnualRate: val });
                        }
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#263248] text-sm font-num text-slate-900 dark:text-[#F1F5F9]"
                    />
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 2. TAB: Enflasyon */}
          <section className="rounded-2xl border border-slate-200/90 dark:border-[#1F2A3E] bg-slate-50/50 dark:bg-[#151C2B] overflow-hidden">
            <div
              id="settings-tab-inflation"
              role="button"
              tabIndex={0}
              aria-expanded={openTab === 'inflation'}
              onClick={() => toggleTab('inflation')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleTab('inflation');
                }
              }}
              className="w-full flex items-center justify-between gap-2.5 px-4 py-3.5 text-left hover:bg-slate-100/70 dark:hover:bg-[#1A2336] transition-colors cursor-pointer select-none"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Enflasyon
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#8494AB] mt-0.5 truncate">
                  {settings.showInflation ? (
                    <>
                      Açık ·{' '}
                      <span className="text-slate-700 dark:text-[#CBD5E1] font-medium">
                        {settings.inflationCurrency} · {inflationModeShort}
                      </span>
                    </>
                  ) : (
                    'Kapalı'
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  id="toggle-inflation"
                  type="button"
                  role="switch"
                  aria-checked={settings.showInflation}
                  aria-label="Enflasyon hesabını aç veya kapat"
                  onClick={(e) => {
                    e.stopPropagation();
                    const nextShow = !settings.showInflation;
                    onUpdateSettings({
                      ...settings,
                      showInflation: nextShow,
                    });
                    if (nextShow && openTab !== 'inflation') {
                      setOpenTab('inflation');
                    }
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                    settings.showInflation
                      ? 'bg-[#B88926] dark:bg-[#D4A853]'
                      : 'bg-slate-300 dark:bg-[#263248]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                      settings.showInflation ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
                {renderHelpButton('inflation', 'Enflasyon')}
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 dark:text-[#8494AB] transition-transform duration-200 ${
                    openTab === 'inflation' ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </div>

            {openTab === 'inflation' && (
              <div className="px-4 pb-4 pt-3 border-t border-slate-200/70 dark:border-[#1F2A3E] space-y-3 bg-white/70 dark:bg-[#121824]">
                {!settings.showInflation ? (
                  <p className="text-xs text-slate-500 dark:text-[#8494AB]">
                    Enflasyon ve gerçek alım gücü hesabını görmek için sağ üstteki anahtarı açın.
                  </p>
                ) : (
                  <>
                    <div>
                      <span className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5">
                        Enflasyon Hesaplama Kaynağı
                      </span>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#192132]">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ ...settings, inflationMode: 'source' })
                          }
                          className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            settings.inflationMode === 'source'
                              ? 'bg-white dark:bg-[#232F46] text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-[#8494AB]'
                          }`}
                        >
                          Kaynaktan
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ ...settings, inflationMode: 'annual' })
                          }
                          className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            settings.inflationMode === 'annual'
                              ? 'bg-white dark:bg-[#232F46] text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-[#8494AB]'
                          }`}
                        >
                          Yıllık (%)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ ...settings, inflationMode: 'periodic' })
                          }
                          className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            settings.inflationMode === 'periodic'
                              ? 'bg-white dark:bg-[#232F46] text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-[#8494AB]'
                          }`}
                        >
                          Dönemsel (%)
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5">
                        Enflasyon Para Birimi
                      </span>
                      <div
                        id="select-inflation-currency"
                        className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#192132]"
                      >
                        {INFLATION_CURRENCIES.map((cur: InflationCurrency) => {
                          const active = settings.inflationCurrency === cur;
                          return (
                            <button
                              key={cur}
                              type="button"
                              onClick={() =>
                                onUpdateSettings({ ...settings, inflationCurrency: cur })
                              }
                              className={`min-h-[34px] rounded-lg text-xs font-num font-semibold transition-colors cursor-pointer ${
                                active
                                  ? 'bg-white dark:bg-[#232F46] text-[#9E741D] dark:text-[#D4A853] shadow-xs'
                                  : 'text-slate-500 dark:text-[#8494AB]'
                              }`}
                            >
                              {cur}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {settings.inflationMode === 'source' ? (
                      <div className="rounded-xl bg-slate-50 dark:bg-[#161E2E] border border-slate-200/80 dark:border-[#243046] p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-slate-700 dark:text-[#E2E8F0]">
                            {settings.inflationCurrency} Yıllık Resmi TÜFE
                          </span>
                          <span className="text-[#9E741D] dark:text-[#D4A853] font-medium">
                            {inflationSource || 'Dünya Bankası TÜFE'}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 font-num text-xs">
                          {Object.entries(inflationRates?.[settings.inflationCurrency] || {})
                            .map(([y, v]) => [Number(y), v] as [number, number])
                            .sort((a, b) => b[0] - a[0])
                            .slice(0, 6)
                            .reverse()
                            .map(([year, rate]) => (
                              <div
                                key={year}
                                className="rounded-lg bg-white dark:bg-[#121824] border border-slate-200/70 dark:border-[#1F2A3E] px-2 py-1.5 text-center"
                              >
                                <div className="text-[10px] text-slate-400 dark:text-[#64748B]">
                                  {year}
                                </div>
                                <div className="font-semibold text-slate-800 dark:text-[#E2E8F0]">
                                  %
                                  {rate.toLocaleString('tr-TR', {
                                    minimumFractionDigits: 1,
                                    maximumFractionDigits: 1,
                                  })}
                                </div>
                              </div>
                            ))}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="input-inflation-rate"
                          className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]"
                        >
                          {settings.inflationMode === 'annual'
                            ? `Yıllık ${settings.inflationCurrency} Enflasyon Oranı (%)`
                            : `Dönemsel ${settings.inflationCurrency} Enflasyon Oranı (%)`}
                        </label>
                        <input
                          id="input-inflation-rate"
                          type="number"
                          step="0.1"
                          min="0"
                          max="500"
                          value={
                            settings.inflationMode === 'annual'
                              ? settings.annualInflationRate
                              : settings.periodicInflationRate
                          }
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (!Number.isFinite(val)) return;
                            if (settings.inflationMode === 'annual') {
                              onUpdateSettings({ ...settings, annualInflationRate: val });
                            } else {
                              onUpdateSettings({ ...settings, periodicInflationRate: val });
                            }
                          }}
                          className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-sm font-num text-slate-900 dark:text-[#F1F5F9]"
                        />
                        {(() => {
                          const rate =
                            settings.inflationMode === 'annual'
                              ? settings.annualInflationRate
                              : settings.periodicInflationRate;
                          const safeR = Math.max(0, Number.isFinite(rate) ? rate : 0);
                          const sampleReal = 4000 / (1 + safeR / 100);
                          const sampleDrop = sampleReal - 4000;
                          return (
                            <p className="text-[11px] font-num text-slate-500 dark:text-[#8494AB]">
                              Örnek (%{safeR.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}):
                              4.000 {settings.inflationCurrency} → Gerçek değer{' '}
                              <strong className="text-slate-700 dark:text-[#CBD5E1]">
                                {sampleReal.toLocaleString('tr-TR', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}{' '}
                                {settings.inflationCurrency}
                              </strong>{' '}
                              (
                              {sampleDrop.toLocaleString('tr-TR', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}{' '}
                              {settings.inflationCurrency})
                            </p>
                          );
                        })()}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </section>

          {/* 3. TAB: Piyasa Veri Kaynakları (Ücretsiz) */}
          <section
            id="data-source-settings-section"
            className="rounded-2xl border border-slate-200/90 dark:border-[#1F2A3E] bg-slate-50/50 dark:bg-[#151C2B] overflow-hidden"
          >
            <div
              id="settings-tab-sources"
              role="button"
              tabIndex={0}
              aria-expanded={openTab === 'sources'}
              onClick={() => toggleTab('sources')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleTab('sources');
                }
              }}
              className="w-full flex items-center justify-between gap-2.5 px-4 py-3.5 text-left hover:bg-slate-100/70 dark:hover:bg-[#1A2336] transition-colors cursor-pointer select-none"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Piyasa Veri Kaynakları (Ücretsiz)
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#8494AB] mt-0.5 truncate">
                  {sourcesSummary}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {renderHelpButton('sources', 'Piyasa Veri Kaynakları')}
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 dark:text-[#8494AB] transition-transform duration-200 ${
                    openTab === 'sources' ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </div>

            {openTab === 'sources' && (
              <div className="px-4 pb-4 pt-3 border-t border-slate-200/70 dark:border-[#1F2A3E] space-y-3 bg-white/70 dark:bg-[#121824]">
                {/* Quick Preset Bar: TR Paketi, NASDAQ (ABD), Global Otomatik */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    id="btn-preset-tr-sources"
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        fxDataSource: 'kapalicarsi',
                        metalDataSource: 'kapalicarsi',
                        stockDataSource: 'bist',
                      })
                    }
                    className={`min-h-[38px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      settings.fxDataSource === 'kapalicarsi' &&
                      settings.metalDataSource === 'kapalicarsi' &&
                      settings.stockDataSource === 'bist'
                        ? 'border-[#B88926] dark:border-[#D4A853] bg-[#B88926]/12 dark:bg-[#D4A853]/15 text-[#9E741D] dark:text-[#D4A853]'
                        : 'border-slate-200 dark:border-[#263248] bg-slate-50 dark:bg-[#192132] text-slate-700 dark:text-[#CBD5E1] hover:border-[#B88926]/60 dark:hover:border-[#D4A853]/60'
                    }`}
                  >
                    TR Paketi: Kapalıçarşı + BIST
                  </button>
                  <button
                    id="btn-preset-nasdaq-sources"
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        stockDataSource: 'nasdaq',
                      })
                    }
                    className={`min-h-[38px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      settings.stockDataSource === 'nasdaq'
                        ? 'border-[#B88926] dark:border-[#D4A853] bg-[#B88926]/12 dark:bg-[#D4A853]/15 text-[#9E741D] dark:text-[#D4A853]'
                        : 'border-slate-200 dark:border-[#263248] bg-slate-50 dark:bg-[#192132] text-slate-700 dark:text-[#CBD5E1] hover:border-[#B88926]/60 dark:hover:border-[#D4A853]/60'
                    }`}
                  >
                    NASDAQ (ABD Hisse)
                  </button>
                  <button
                    id="btn-preset-global-sources"
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        fxDataSource: 'auto',
                        metalDataSource: 'auto',
                        stockDataSource: 'auto',
                      })
                    }
                    className={`min-h-[38px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      (settings.fxDataSource || 'auto') === 'auto' &&
                      (settings.metalDataSource || 'auto') === 'auto' &&
                      (settings.stockDataSource || 'auto') === 'auto'
                        ? 'border-[#B88926] dark:border-[#D4A853] bg-[#B88926]/12 dark:bg-[#D4A853]/15 text-[#9E741D] dark:text-[#D4A853]'
                        : 'border-slate-200 dark:border-[#263248] bg-slate-50 dark:bg-[#192132] text-slate-700 dark:text-[#CBD5E1] hover:border-[#B88926]/60 dark:hover:border-[#D4A853]/60'
                    }`}
                  >
                    Global Otomatik
                  </button>
                </div>

                <div>
                  <span className="block text-[13px] font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5">
                    Döviz Kuru Kaynağı
                  </span>
                  <AppSelect
                    id="select-fx-data-source"
                    value={settings.fxDataSource || 'auto'}
                    ariaLabel="Döviz Kuru Kaynağı"
                    menuTitle="Döviz Kuru Kaynağı"
                    options={FX_SOURCE_OPTIONS.map((opt) => ({
                      value: opt.id,
                      label: opt.label,
                      sublabel: opt.description,
                    }))}
                    onChange={(val) =>
                      onUpdateSettings({
                        ...settings,
                        fxDataSource: val as FxDataSource,
                      })
                    }
                    buttonClassName="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-[14px] sm:text-[15px] font-medium text-slate-900 dark:text-[#F1F5F9]"
                  />
                  <p className="text-[12.5px] text-slate-500 dark:text-[#94A3B8] mt-1">
                    {
                      FX_SOURCE_OPTIONS.find((o) => o.id === (settings.fxDataSource || 'auto'))
                        ?.description
                    }
                  </p>
                </div>

                <div>
                  <span className="block text-[13px] font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5">
                    Altın & Gümüş Kaynağı
                  </span>
                  <AppSelect
                    id="select-metal-data-source"
                    value={settings.metalDataSource || 'auto'}
                    ariaLabel="Altın ve Gümüş Kaynağı"
                    menuTitle="Altın & Gümüş Kaynağı"
                    options={METAL_SOURCE_OPTIONS.map((opt) => ({
                      value: opt.id,
                      label: opt.label,
                      sublabel: opt.description,
                    }))}
                    onChange={(val) =>
                      onUpdateSettings({
                        ...settings,
                        metalDataSource: val as MetalDataSource,
                      })
                    }
                    buttonClassName="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-[14px] sm:text-[15px] font-medium text-slate-900 dark:text-[#F1F5F9]"
                  />
                  <p className="text-[12.5px] text-slate-500 dark:text-[#94A3B8] mt-1">
                    {
                      METAL_SOURCE_OPTIONS.find(
                        (o) => o.id === (settings.metalDataSource || 'auto'),
                      )?.description
                    }
                  </p>
                </div>

                <div>
                  <span className="block text-[13px] font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5">
                    Hisse & ETF Kaynağı
                  </span>
                  <AppSelect
                    id="select-stock-data-source"
                    value={settings.stockDataSource || 'auto'}
                    ariaLabel="Hisse ve ETF Kaynağı"
                    menuTitle="Hisse & ETF Kaynağı"
                    options={STOCK_SOURCE_OPTIONS.map((opt) => ({
                      value: opt.id,
                      label: opt.label,
                      sublabel: opt.description,
                    }))}
                    onChange={(val) =>
                      onUpdateSettings({
                        ...settings,
                        stockDataSource: val as StockDataSource,
                      })
                    }
                    buttonClassName="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-[14px] sm:text-[15px] font-medium text-slate-900 dark:text-[#F1F5F9]"
                  />
                  <p className="text-[12.5px] text-slate-500 dark:text-[#94A3B8] mt-1">
                    {
                      STOCK_SOURCE_OPTIONS.find(
                        (o) => o.id === (settings.stockDataSource || 'auto'),
                      )?.description
                    }
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* 4. TAB: Varsayılan Varlık Cinsi */}
          <section className="rounded-2xl border border-slate-200/90 dark:border-[#1F2A3E] bg-slate-50/50 dark:bg-[#151C2B] overflow-hidden">
            <div
              id="settings-tab-base-unit"
              role="button"
              tabIndex={0}
              aria-expanded={openTab === 'baseUnit'}
              onClick={() => toggleTab('baseUnit')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleTab('baseUnit');
                }
              }}
              className="w-full flex items-center justify-between gap-2.5 px-4 py-3.5 text-left hover:bg-slate-100/70 dark:hover:bg-[#1A2336] transition-colors cursor-pointer select-none"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Varsayılan Varlık Cinsi
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#8494AB] mt-0.5 truncate">
                  <span className="text-slate-700 dark:text-[#CBD5E1] font-medium">
                    {defaultBaseUnitMeta.label}
                  </span>{' '}
                  · {settings.enabledBaseUnits.length} birim aktif
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {renderHelpButton('baseUnit', 'Varsayılan Varlık Cinsi')}
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 dark:text-[#8494AB] transition-transform duration-200 ${
                    openTab === 'baseUnit' ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </div>

            {openTab === 'baseUnit' && (
              <div className="px-4 pb-4 pt-3 border-t border-slate-200/70 dark:border-[#1F2A3E] space-y-3 bg-white/70 dark:bg-[#121824]">
                <AppSelect
                  id="select-default-base-unit"
                  value={settings.defaultBaseUnit}
                  ariaLabel="Varsayılan Varlık Cinsi"
                  menuTitle="Varsayılan Varlık Cinsi"
                  options={ALL_BASE_UNIT_IDS.map((id) => ({
                    value: id,
                    badge: BASE_UNITS[id].code,
                    label: BASE_UNITS[id].label,
                  }))}
                  onChange={(val) => {
                    const nextDefault = val as BaseUnitId;
                    const enabled = settings.enabledBaseUnits.includes(nextDefault)
                      ? settings.enabledBaseUnits
                      : [...settings.enabledBaseUnits, nextDefault];
                    onUpdateSettings({
                      ...settings,
                      defaultBaseUnit: nextDefault,
                      activeBaseUnit: nextDefault,
                      enabledBaseUnits: enabled,
                    });
                  }}
                  buttonClassName="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-[14.5px] font-medium text-slate-900 dark:text-[#F1F5F9]"
                />

                <div className="grid grid-cols-3 gap-2">
                  {ALL_BASE_UNIT_IDS.map((unitId) => {
                    const enabled = settings.enabledBaseUnits.includes(unitId);
                    const meta = BASE_UNITS[unitId];
                    return (
                      <button
                        key={unitId}
                        type="button"
                        onClick={() => toggleEnabledUnit(unitId)}
                        className={`min-h-[48px] flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          enabled
                            ? 'border-[#B88926] dark:border-[#D4A853] bg-[#B88926]/10 dark:bg-[#D4A853]/12 text-[#9E741D] dark:text-[#D4A853]'
                            : 'border-slate-200 dark:border-[#243046] text-slate-500 dark:text-[#64748B]'
                        }`}
                      >
                        <div className="min-w-0 leading-tight">
                          <div className="text-[13px] font-num font-bold">{meta.code}</div>
                          <div className="text-[11.5px] opacity-85 truncate">
                            {meta.label.split(' (')[0]}
                          </div>
                        </div>
                        {enabled && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {settings.enabledBaseUnits.length > 1 && (
                  <EnabledUnitsOrderList
                    units={settings.enabledBaseUnits}
                    defaultUnit={settings.defaultBaseUnit}
                    onReorder={(nextUnits) =>
                      onUpdateSettings({
                        ...settings,
                        enabledBaseUnits: nextUnits,
                      })
                    }
                  />
                )}
              </div>
            )}
          </section>

          <hr className="border-slate-200/80 dark:border-[#1E293D] my-1" />

          {/* 5. JSON Backup & Restore */}
          <section className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                IndexedDB JSON Yedekleme
              </h3>
              {renderHelpButton('backup', 'IndexedDB JSON Yedekleme')}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                id="btn-export-json"
                type="button"
                onClick={() => handleExport(false, 'saveAs')}
                className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#B88926] dark:bg-[#D4A853] text-white dark:text-[#0B0F17] text-sm font-semibold hover:opacity-95 transition-opacity cursor-pointer"
              >
                <FolderDown className="w-4 h-4 shrink-0" />
                <span>Yedek Kaydet</span>
              </button>

              <button
                id="btn-import-json"
                type="button"
                onClick={handleRestoreClick}
                className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#263248] bg-slate-50 dark:bg-[#192132] text-slate-800 dark:text-[#F1F5F9] text-sm font-medium hover:bg-slate-100 dark:hover:bg-[#222D42] transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>Yedek Geri Yükle</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {statusMessage && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300'
                    : 'bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300'
                }`}
              >
                {statusMessage.text}
              </div>
            )}

            {/* 5b. Storage Diagnostics & Legacy Recovery */}
            <div
              id="storage-diagnostics-section"
              className="rounded-2xl border border-slate-200/90 dark:border-[#1F2A3E] bg-slate-50/50 dark:bg-[#151C2B] overflow-hidden"
            >
              <div
                id="settings-tab-diagnostics"
                role="button"
                tabIndex={0}
                aria-expanded={openTab === 'diagnostics'}
                onClick={() => toggleTab('diagnostics')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleTab('diagnostics');
                  }
                }}
                className="w-full flex items-center justify-between gap-2.5 px-4 py-3 text-left hover:bg-slate-100/70 dark:hover:bg-[#1A2336] transition-colors cursor-pointer select-none"
              >
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] inline-flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-[#9E741D] dark:text-[#D4A853] shrink-0" />
                    <span>Veri Tanı ve Eski Kayıt Kurtarma</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-[#8494AB] mt-0.5 truncate">
                    {diagnostics
                      ? `${diagnostics.databases.length} IndexedDB · ${diagnostics.localStorageKeys.length} LocalStorage anahtarı${
                          diagnostics.legacySources.length > 0
                            ? ` · ${diagnostics.legacySources.length} ek/eski kaynak`
                            : ''
                        }`
                      : 'Cihaz depolama alanları taranıyor…'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {renderHelpButton('diagnostics', 'Veri Tanı ve Eski Kayıt Kurtarma')}
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 dark:text-[#8494AB] transition-transform duration-200 ${
                      openTab === 'diagnostics' ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </div>

              {openTab === 'diagnostics' && (
                <div className="px-4 pb-4 pt-3 border-t border-slate-200/70 dark:border-[#1F2A3E] space-y-3 bg-white/70 dark:bg-[#121824] text-xs">
                  {/* IndexedDB List */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-700 dark:text-[#CBD5E1]">
                        IndexedDB Veritabanları
                      </span>
                      <button
                        type="button"
                        onClick={runDiagnosticsScan}
                        disabled={scanningDiag}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9E741D] dark:text-[#D4A853] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3 h-3 ${scanningDiag ? 'animate-spin' : ''}`} />
                        <span>Yeniden Tara</span>
                      </button>
                    </div>
                    {diagnostics && diagnostics.databases.length > 0 ? (
                      <div className="space-y-1.5">
                        {diagnostics.databases.map((dbInfo) => (
                          <div
                            key={dbInfo.name}
                            className="rounded-xl border border-slate-200/80 dark:border-[#243046] bg-slate-50/70 dark:bg-[#161E2E] px-3 py-2 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-num font-semibold text-slate-800 dark:text-[#F1F5F9] truncate">
                                {dbInfo.name}{' '}
                                <span className="text-[10px] font-normal text-slate-500 dark:text-[#8494AB]">
                                  (v{dbInfo.version})
                                </span>
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 ${
                                  dbInfo.isPrimary
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {dbInfo.isPrimary ? 'Aktif DB' : 'Eski / Ek DB'}
                              </span>
                            </div>
                            <div className="text-[11px] font-num text-slate-500 dark:text-[#94A3B8]">
                              {dbInfo.stores.length > 0
                                ? dbInfo.stores.map((s) => `${s.name}: ${s.count}`).join(' · ')
                                : dbInfo.error || 'Tablo yok'}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-[#8494AB]">
                        Kayıtlı IndexedDB bulunamadı.
                      </p>
                    )}
                  </div>

                  {/* LocalStorage Keys */}
                  {diagnostics && diagnostics.localStorageKeys.length > 0 && (
                    <div className="space-y-1">
                      <span className="block font-semibold text-slate-700 dark:text-[#CBD5E1]">
                        LocalStorage Anahtarları ({diagnostics.localStorageKeys.length})
                      </span>
                      <div className="max-h-28 overflow-y-auto rounded-xl border border-slate-200/80 dark:border-[#243046] bg-slate-50/70 dark:bg-[#161E2E] divide-y divide-slate-200/60 dark:divide-[#1F2A3E]">
                        {diagnostics.localStorageKeys.map((item) => (
                          <div
                            key={item.key}
                            className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="font-num text-slate-700 dark:text-[#CBD5E1] truncate">
                              {item.key}
                            </span>
                            <span className="font-num text-[10px] text-slate-500 dark:text-[#8494AB] shrink-0">
                              {item.hasPortfolioData
                                ? `${item.detectedAssetsCount} varlık · ${item.detectedLotsCount} alım`
                                : `${item.sizeBytes} B`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recovery & Combined Export Actions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <button
                      id="btn-recover-legacy-storage"
                      type="button"
                      disabled={recoveringDiag}
                      onClick={handleRecoverLegacy}
                      className="min-h-[38px] px-3 py-2 rounded-xl border border-[#B88926]/50 dark:border-[#D4A853]/50 bg-[#B88926]/10 dark:bg-[#D4A853]/12 text-[#8A5A00] dark:text-[#F5C542] text-xs font-semibold hover:bg-[#B88926]/18 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {recoveringDiag ? 'Taranıyor…' : 'Eski Kayıtları Güvenle Aktar'}
                    </button>
                    <button
                      id="btn-export-combined-json"
                      type="button"
                      onClick={() => handleExport(true)}
                      className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#263248] bg-slate-50 dark:bg-[#192132] text-slate-700 dark:text-[#CBD5E1] text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#222D42] transition-colors cursor-pointer"
                    >
                      Tüm Kaynakları JSON Yedekle
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          <hr className="border-slate-200/80 dark:border-[#1E293D]" />

          {/* 6. Theme Toggle */}
          <section className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Görünüm Teması
              </h3>
              {renderHelpButton('theme', 'Görünüm Teması')}
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#192132] shrink-0">
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  settings.theme === 'dark'
                    ? 'bg-white dark:bg-[#232F46] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-[#8494AB]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Koyu</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  settings.theme === 'light'
                    ? 'bg-white dark:bg-[#232F46] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-[#8494AB]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Açık</span>
              </button>
            </div>
          </section>

          {/* 7. PWA Install Section */}
          <PWAInstallButton />

          <hr className="border-slate-200/80 dark:border-[#1E293D]" />

          {/* 8. Danger Zone */}
          <section className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Tüm Kayıtları Temizle
              </h3>
              {renderHelpButton('clear', 'Tüm Kayıtları Temizle')}
            </div>
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/50 text-xs font-medium text-[#DC2626] dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Temizle</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  await onClearAll();
                  setConfirmClear(false);
                  setStatusMessage({ type: 'success', text: 'Tüm kayıtlar temizlendi.' });
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0"
              >
                Silmeyi Onayla
              </button>
            )}
          </section>
        </div>

        {/* Exclamation (!) Explanation Popup Modal */}
        {helpItem && (
          <div
            id="modal-setting-help"
            role="dialog"
            aria-modal="true"
            aria-labelledby="setting-help-title"
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
            onClick={() => setActiveHelp(null)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#161F30] border border-slate-200 dark:border-[#293852] shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2.5 px-4 py-3.5 border-b border-slate-200/80 dark:border-[#24324A]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 shrink-0 inline-flex items-center justify-center rounded-full bg-amber-500/15 dark:bg-[#D4A853]/15 text-[#9E741D] dark:text-[#D4A853]">
                    <AlertCircle className="w-4 h-4" />
                  </span>
                  <h4
                    id="setting-help-title"
                    className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] truncate"
                  >
                    {helpItem.title}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveHelp(null)}
                  aria-label="Açıklamayı kapat"
                  className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#212D44] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 py-3.5 max-h-[55dvh] overflow-y-auto space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-[#CBD5E1]">
                {helpItem.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              <div className="px-4 py-3 border-t border-slate-200/80 dark:border-[#24324A] flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveHelp(null)}
                  className="min-h-[36px] px-4 py-1.5 rounded-xl bg-[#B88926] dark:bg-[#D4A853] text-white dark:text-[#0B0F17] text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                >
                  Anladım
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface EnabledUnitsOrderListProps {
  units: BaseUnitId[];
  defaultUnit: BaseUnitId;
  onReorder: (nextUnits: BaseUnitId[]) => void;
}

const EnabledUnitsOrderList: React.FC<EnabledUnitsOrderListProps> = ({
  units,
  defaultUnit,
  onReorder,
}) => {
  const { orderedIds, draggingId, registerItemRef, getHandleProps } = usePointerReorder({
    itemIds: units,
    disabled: units.length < 2,
    onReorder: (next) => onReorder(next as BaseUnitId[]),
  });

  return (
    <div className="pt-2 border-t border-slate-200/70 dark:border-[#1F2A3E] space-y-1.5">
      <div className="flex items-center justify-between text-[12px] text-slate-500 dark:text-[#94A3B8]">
        <span className="font-semibold text-slate-700 dark:text-[#CBD5E1]">
          Menü Sıralaması
        </span>
        <span>Sürükleyerek sıralayın</span>
      </div>
      <div className="space-y-1.5">
        {orderedIds.map((id) => {
          const unitId = id as BaseUnitId;
          const meta = BASE_UNITS[unitId];
          if (!meta) return null;
          const isBeingDragged = draggingId === unitId;
          return (
            <div
              key={unitId}
              ref={registerItemRef(unitId)}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-colors ${
                isBeingDragged
                  ? 'border-[#B88926] dark:border-[#D4A853] bg-[#B88926]/14 dark:bg-[#D4A853]/16 shadow-xl shadow-black/20 z-30 relative select-none'
                  : 'border-slate-200/80 dark:border-[#243046] bg-slate-50/75 dark:bg-[#161E2E]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  aria-label={`${meta.code} sırasını değiştir`}
                  title="Sürükleyerek sırayı değiştirin"
                  {...getHandleProps(unitId)}
                  className="w-7 h-7 shrink-0 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:text-[#8494AB] dark:hover:text-[#F1F5F9] hover:bg-slate-200/60 dark:hover:bg-[#233049] cursor-grab active:cursor-grabbing touch-none select-none"
                >
                  <GripVertical className="w-4 h-4" />
                </button>
                <span className="text-[13px] font-num font-bold text-[#9E741D] dark:text-[#D4A853] shrink-0">
                  {meta.code}
                </span>
                <span className="text-[13px] text-slate-700 dark:text-[#CBD5E1] truncate">
                  {meta.label.split(' (')[0]}
                </span>
              </div>
              {unitId === defaultUnit && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#B88926]/15 dark:bg-[#D4A853]/15 text-[#9E741D] dark:text-[#D4A853] shrink-0">
                  Varsayılan
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
