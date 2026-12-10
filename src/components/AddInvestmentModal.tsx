import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { AppSelect } from './AppSelect';
import {
  ASSET_CATALOG,
  PURCHASE_CURRENCIES,
  StockRegionFilter,
  findCatalogAsset,
  getStockRegion,
} from '../data/assetCatalog';
import {
  fetchHistoricalRatesForDate,
  getTodayISO,
  lookupHistoricalAssetPrice,
  sanitizeRates,
} from '../services/marketData';
import {
  AssetCategory,
  CatalogAsset,
  LotRecord,
  MarketRatesSnapshot,
  PortfolioAssetRecord,
  PortfolioPerson,
} from '../types/portfolio';
import { formatCurrencyAmount, formatDateTR } from '../utils/formatters';

interface AddInvestmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  market: MarketRatesSnapshot;
  preselectedAsset?: PortfolioAssetRecord | null;
  editingLot?: { asset: PortfolioAssetRecord; lot: LotRecord } | null;
  people?: PortfolioPerson[];
  defaultPersonId?: string;
  onSaveLot: (payload: {
    catalogAsset: CatalogAsset;
    existingAssetId?: string;
    editingLotId?: string;
    personId?: string;
    quantity: number;
    purchaseDate: string;
    purchasePrice: number;
    purchaseCurrency: string;
    commission: number;
    purchaseRatesSnapshot: Record<string, number>;
    note?: string;
    manualPriceNative?: number | null;
  }) => Promise<void>;
  onSaveManualPrice?: (assetId: string, manualPriceNative: number | null) => Promise<void> | void;
}

const CATEGORY_TABS: Array<{ id: AssetCategory; label: string }> = [
  { id: 'currency', label: 'Döviz' },
  { id: 'metal', label: 'Altın & Gümüş' },
  { id: 'stock', label: 'Hisse & ETF' },
];

export const AddInvestmentModal: React.FC<AddInvestmentModalProps> = ({
  isOpen,
  onClose,
  market,
  preselectedAsset,
  editingLot,
  people = [],
  defaultPersonId,
  onSaveLot,
  onSaveManualPrice,
}) => {
  const [category, setCategory] = useState<AssetCategory>('metal');
  const [stockRegion, setStockRegion] = useState<StockRegionFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCatalog, setSelectedCatalog] = useState<CatalogAsset | null>(null);
  const [selectedPersonId, setSelectedPersonId] = useState<string>(
    defaultPersonId || people[0]?.id || 'default'
  );

  // Form fields
  const [quantity, setQuantity] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(getTodayISO());
  const [purchaseCurrency, setPurchaseCurrency] = useState('TRY');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [priceInputMode, setPriceInputMode] = useState<'unit' | 'total'>('unit');
  const [commission, setCommission] = useState('0');
  const [note, setNote] = useState('');

  // Historical lookup state
  const [ratesSnapshot, setRatesSnapshot] = useState<Record<string, number>>(market.rates);
  const [lastRefUnitPrice, setLastRefUnitPrice] = useState<number>(0);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceStatusText, setPriceStatusText] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Manual current price override state (moved next to "Tarihli Kur Getir")
  const [manualPriceOpen, setManualPriceOpen] = useState(false);
  const [manualPriceInput, setManualPriceInput] = useState('');
  const [activeManualPrice, setActiveManualPrice] = useState<number | null>(null);
  const [manualPriceTouched, setManualPriceTouched] = useState(false);

  // Initialize modal state whenever opened
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setSearchQuery('');
    setPriceInputMode('unit');
    setLastRefUnitPrice(0);
    setManualPriceOpen(false);
    setManualPriceTouched(false);
    const initialAsset = editingLot?.asset || preselectedAsset || null;
    const initialPerson =
      initialAsset?.personId || defaultPersonId || people[0]?.id || 'default';
    setSelectedPersonId(initialPerson);
    const initialManual =
      initialAsset && typeof initialAsset.manualPriceNative === 'number' && initialAsset.manualPriceNative > 0
        ? initialAsset.manualPriceNative
        : null;
    setActiveManualPrice(initialManual);
    setManualPriceInput(initialManual ? String(initialManual) : '');

    if (editingLot) {
      const { asset, lot } = editingLot;
      const cat = findCatalogAsset(asset.catalogId) || {
        id: asset.catalogId,
        symbol: asset.symbol,
        name: asset.name,
        shortName: asset.symbol,
        category: asset.category,
        unitLabel: asset.unitLabel,
        nativeCurrency: asset.nativeCurrency,
        pureGramsPerUnit: asset.pureGramsPerUnit,
        metalType: asset.metalType,
        yahooSymbol: asset.yahooSymbol,
      };
      setSelectedCatalog(cat);
      setQuantity(String(lot.quantity));
      setPurchaseDate(lot.purchaseDate);
      setPurchaseCurrency(lot.purchaseCurrency);
      const isSameCur =
        cat.category === 'currency' &&
        lot.purchaseCurrency.toUpperCase() === cat.symbol.toUpperCase();
      setPurchasePrice(isSameCur ? '1' : String(lot.purchasePrice));
      setCommission(String(lot.commission || 0));
      setNote(lot.note || '');
      setRatesSnapshot(lot.purchaseRatesSnapshot || market.rates);
      setPriceStatusText(`Kayıtlı alış verisi (${formatDateTR(lot.purchaseDate)})`);
      return;
    }

    if (preselectedAsset) {
      const cat = findCatalogAsset(preselectedAsset.catalogId) || {
        id: preselectedAsset.catalogId,
        symbol: preselectedAsset.symbol,
        name: preselectedAsset.name,
        shortName: preselectedAsset.symbol,
        category: preselectedAsset.category,
        unitLabel: preselectedAsset.unitLabel,
        nativeCurrency: preselectedAsset.nativeCurrency,
        pureGramsPerUnit: preselectedAsset.pureGramsPerUnit,
        metalType: preselectedAsset.metalType,
        yahooSymbol: preselectedAsset.yahooSymbol,
      };
      setSelectedCatalog(cat);
      setQuantity('');
      setPurchaseDate(getTodayISO());
      setPurchaseCurrency(
        cat.category === 'currency'
          ? cat.symbol === 'TRY'
            ? 'EUR'
            : 'TRY'
          : cat.nativeCurrency || 'TRY'
      );
      setPurchasePrice('');
      setCommission('0');
      setNote('');
      setPriceStatusText('');
      return;
    }

    setSelectedCatalog(null);
    setQuantity('');
    setPurchaseDate(getTodayISO());
    setPurchasePrice('');
    setCommission('0');
    setNote('');
    setPriceStatusText('');
  }, [isOpen, preselectedAsset, editingLot, market.rates, defaultPersonId, people]);

  const isSameCurrencyCash = Boolean(
    selectedCatalog &&
      selectedCatalog.category === 'currency' &&
      purchaseCurrency.toUpperCase() === selectedCatalog.symbol.toUpperCase()
  );

  // Trigger live/historical price lookup when asset, date, or currency changes (not on initial edit load)
  const runHistoricalLookup = async (
    asset: CatalogAsset,
    date: string,
    currency: string
  ) => {
    setPriceLoading(true);
    setPriceStatusText('Geçmiş/güncel piyasa verisi çekiliyor…');
    try {
      const res = await lookupHistoricalAssetPrice(asset, date, currency, market);
      setRatesSnapshot(res.ratesSnapshot);

      const sameCur =
        asset.category === 'currency' &&
        currency.toUpperCase() === asset.symbol.toUpperCase();

      if (sameCur) {
        setPriceInputMode('unit');
        setPurchasePrice('1');
        setLastRefUnitPrice(1);
        const dateNote = res.isPreviousBusinessDay
          ? `Piyasa kapalı — son iş günü (${formatDateTR(res.effectiveDate)})`
          : `${formatDateTR(res.effectiveDate)} tarihli kurlar getirildi`;
        setPriceStatusText(`${dateNote} · ${res.source}`);
      } else if (res.unitPriceInPurchaseCurrency > 0) {
        setLastRefUnitPrice(res.unitPriceInPurchaseCurrency);
        const decimals = res.unitPriceInPurchaseCurrency < 1 ? 4 : 2;
        if (priceInputMode === 'total') {
          const q = Number(quantity.replace(',', '.'));
          if (Number.isFinite(q) && q > 0) {
            setPurchasePrice((res.unitPriceInPurchaseCurrency * q).toFixed(2));
          } else {
            setPriceInputMode('unit');
            setPurchasePrice(res.unitPriceInPurchaseCurrency.toFixed(decimals));
          }
        } else {
          setPurchasePrice(res.unitPriceInPurchaseCurrency.toFixed(decimals));
        }
        const dateNote = res.isPreviousBusinessDay
          ? `Piyasa kapalı — son iş günü (${formatDateTR(res.effectiveDate)})`
          : `${formatDateTR(res.effectiveDate)}`;
        setPriceStatusText(`${dateNote} · ${res.source}`);
      } else {
        setPriceStatusText(res.source);
      }
    } catch {
      setPriceStatusText('Otomatik fiyat alınamadı — manuel girebilirsiniz');
    } finally {
      setPriceLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !selectedCatalog) return;
    if (isSameCurrencyCash) {
      setPriceInputMode('unit');
      setPurchasePrice('1');
      setLastRefUnitPrice(1);
    }
    if (editingLot) {
      // When editing an existing lot, if the user changes purchaseDate, refresh FX snapshot silently
      // without overwriting their manually edited purchasePrice.
      if (purchaseDate && purchaseDate !== editingLot.lot.purchaseDate) {
        fetchHistoricalRatesForDate(purchaseDate, market.rates)
          .then((res) => {
            setRatesSnapshot(res.rates);
            setPriceStatusText(
              `${formatDateTR(res.effectiveDate)} tarihli parite güncellendi · ${res.source}`
            );
          })
          .catch(() => {});
      }
      return;
    }
    runHistoricalLookup(selectedCatalog, purchaseDate, purchaseCurrency);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCatalog?.id, purchaseDate, purchaseCurrency, isOpen]);

  const normalizeSearchText = (value: string): string =>
    value
      .replace(/İ/g, 'i')
      .replace(/I/g, 'i')
      .replace(/ı/g, 'i')
      .toLocaleLowerCase('tr-TR');

  const filteredCatalog = useMemo(() => {
    const q = normalizeSearchText(searchQuery.trim());
    const filtered = ASSET_CATALOG.filter((item) => {
      if (!q && item.category !== category) return false;
      if (
        !q &&
        category === 'stock' &&
        stockRegion !== 'all' &&
        getStockRegion(item) !== stockRegion
      ) {
        return false;
      }
      if (!q) return true;
      return (
        normalizeSearchText(item.name).includes(q) ||
        normalizeSearchText(item.symbol).includes(q) ||
        (item.exchange && normalizeSearchText(item.exchange).includes(q))
      );
    });
    return [...filtered].sort((a, b) =>
      a.name.localeCompare(b.name, 'tr-TR', { sensitivity: 'base' })
    );
  }, [category, searchQuery, stockRegion]);

  const handleSelectAsset = (asset: CatalogAsset) => {
    setSelectedCatalog(asset);
    setErrorMsg('');
    setPriceInputMode('unit');
    const defaultCur =
      asset.category === 'currency'
        ? asset.symbol === 'TRY'
          ? 'EUR'
          : 'TRY'
        : asset.nativeCurrency || 'TRY';
    setPurchaseCurrency(defaultCur);
  };

  const handleAddCustomTicker = () => {
    const rawSym = searchQuery
      .trim()
      .replace(/ı/g, 'I')
      .replace(/İ/g, 'I')
      .replace(/i/g, 'I')
      .toUpperCase();
    if (!rawSym) return;
    const isXetra = rawSym.endsWith('.DE') || rawSym.endsWith('.F');
    const custom: CatalogAsset = {
      id: `stock-${rawSym}`,
      symbol: rawSym,
      name: rawSym,
      shortName: rawSym,
      category: 'stock',
      unitLabel: 'adet',
      nativeCurrency: isXetra ? 'EUR' : 'USD',
      exchange: isXetra ? 'XETRA' : 'ABD / Global',
      yahooSymbol: rawSym,
    };
    handleSelectAsset(custom);
  };

  const parsedQty = Number(quantity.replace(',', '.'));
  const parsedRawPriceInput = Number(purchasePrice.replace(',', '.'));
  const parsedCommission = Number((commission || '0').replace(',', '.'));

  const effectiveUnitPrice = isSameCurrencyCash
    ? 1
    : priceInputMode === 'total'
    ? Number.isFinite(parsedQty) && parsedQty > 0 && Number.isFinite(parsedRawPriceInput)
      ? parsedRawPriceInput / parsedQty
      : 0
    : parsedRawPriceInput;

  const totalCostPreview =
    Number.isFinite(parsedQty) &&
    Number.isFinite(effectiveUnitPrice) &&
    parsedQty > 0 &&
    effectiveUnitPrice > 0
      ? parsedQty * effectiveUnitPrice + (Number.isFinite(parsedCommission) ? parsedCommission : 0)
      : 0;

  const showExtremeUnitPriceHint =
    !isSameCurrencyCash &&
    priceInputMode === 'unit' &&
    lastRefUnitPrice > 0 &&
    Number.isFinite(parsedQty) &&
    parsedQty > 1 &&
    Number.isFinite(parsedRawPriceInput) &&
    parsedRawPriceInput > lastRefUnitPrice * 20;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCatalog) return;

    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setErrorMsg('Lütfen 0’dan büyük geçerli bir miktar girin.');
      return;
    }
    if (!Number.isFinite(effectiveUnitPrice) || effectiveUnitPrice <= 0) {
      setErrorMsg('Lütfen geçerli bir alış birim fiyatı/kuru girin.');
      return;
    }
    if (!purchaseDate) {
      setErrorMsg('Lütfen alım tarihini seçin.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      await onSaveLot({
        catalogAsset: selectedCatalog,
        existingAssetId: editingLot?.asset.id || preselectedAsset?.id,
        editingLotId: editingLot?.lot.id,
        personId: editingLot?.asset.personId || preselectedAsset?.personId || selectedPersonId,
        quantity: parsedQty,
        purchaseDate,
        purchasePrice: effectiveUnitPrice,
        purchaseCurrency,
        commission: Number.isFinite(parsedCommission) && parsedCommission >= 0 ? parsedCommission : 0,
        purchaseRatesSnapshot: sanitizeRates(ratesSnapshot, market.rates),
        note: note.trim() || undefined,
        ...(manualPriceTouched ? { manualPriceNative: activeManualPrice } : {}),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Kayıt sırasında bir hata oluştu.');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      id="modal-add-investment"
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#243046] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/80 dark:border-[#1E293D]">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedCatalog && !preselectedAsset && !editingLot && (
              <button
                type="button"
                onClick={() => setSelectedCatalog(null)}
                aria-label="Varlık seçimine dön"
                className="p-1.5 -ml-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-[#8494AB] dark:hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
              {editingLot
                ? 'Parçalı Alım Kaydını Düzenle'
                : selectedCatalog
                ? `${selectedCatalog.name} — Alım Ekle`
                : 'Yeni Yatırım Ekle'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C2538] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {!selectedCatalog ? (
          <div className="flex-1 flex flex-col min-h-0 p-5 gap-4">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 dark:text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="input-asset-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Varlık veya sembol ara (EUR, Çeyrek, VWCE.DE, AAPL)…"
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-sm text-slate-900 dark:text-[#F1F5F9] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#B88926] dark:focus:border-[#D4A853]"
              />
            </div>

            {/* Category Segmented Tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#192132]">
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategory(tab.id)}
                    className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-[#232F46] text-slate-900 dark:text-[#F1F5F9] shadow-xs'
                        : 'text-slate-600 dark:text-[#8494AB] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {category === 'stock' && !searchQuery.trim() && (
              <div
                role="tablist"
                aria-label="Borsa bölgesi filtresi"
                className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100/80 dark:bg-[#141C2B] border border-slate-200/70 dark:border-[#243046]"
              >
                {(
                  [
                    { id: 'all', label: 'Tümü' },
                    { id: 'us', label: 'ABD' },
                    { id: 'eu', label: 'Avrupa' },
                    { id: 'tr', label: 'BIST' },
                  ] as const
                ).map((reg) => {
                  const active = stockRegion === reg.id;
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStockRegion(reg.id)}
                      className={`min-h-[34px] px-2 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#232F46] text-[#9E741D] dark:text-[#D4A853] shadow-xs'
                          : 'text-slate-600 dark:text-[#8494AB] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {reg.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Asset List */}
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {filteredCatalog.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectAsset(item)}
                  className="w-full min-h-[52px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-transparent hover:border-slate-200 dark:hover:border-[#263248] hover:bg-slate-50 dark:hover:bg-[#192132] text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                      {item.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-[#8494AB] font-num">
                      {item.symbol}
                      {item.exchange ? ` · ${item.exchange}` : ''}
                      {item.pureGramsPerUnit && item.category === 'metal'
                        ? ` · ${item.pureGramsPerUnit.toFixed(3)} gr saf`
                        : ''}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-slate-400 dark:text-[#64748B] shrink-0">
                    {item.unitLabel}
                  </span>
                </button>
              ))}

              {/* Allow arbitrary custom XETRA (.DE) or US stock/ETF ticker */}
              {searchQuery.trim().length >= 1 && (
                <button
                  type="button"
                  onClick={handleAddCustomTicker}
                  className="w-full min-h-[52px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-dashed border-[#B88926]/50 dark:border-[#D4A853]/50 bg-[#B88926]/5 dark:bg-[#D4A853]/8 text-left hover:bg-[#B88926]/10 dark:hover:bg-[#D4A853]/15 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#9E741D] dark:text-[#D4A853] truncate">
                      Özel Sembol Ekle: {searchQuery.trim().toUpperCase()}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-[#8494AB]">
                      XETRA (.DE) veya ABD / Global hisse-ETF sembolü olarak ekle
                    </div>
                  </div>
                  <Plus className="w-4 h-4 text-[#B88926] dark:text-[#D4A853] shrink-0" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Selected Asset Summary Line */}
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-100/80 dark:bg-[#192132] border border-slate-200/70 dark:border-[#263248]">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  {selectedCatalog.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-[#8494AB] font-num">
                  {selectedCatalog.symbol} · Birim: {selectedCatalog.unitLabel}
                  {people.length > 1 && (preselectedAsset || editingLot) && (
                    <>
                      {' '}
                      ·{' '}
                      {people.find((p) => p.id === selectedPersonId)?.name || people[0]?.name}
                    </>
                  )}
                </div>
              </div>
              {!preselectedAsset && !editingLot && (
                <button
                  type="button"
                  onClick={() => setSelectedCatalog(null)}
                  className="text-xs font-medium text-[#B88926] dark:text-[#D4A853] hover:underline cursor-pointer"
                >
                  Değiştir
                </button>
              )}
            </div>

            {/* Person / Owner Selector (shown when multiple people exist and adding new investment) */}
            {people.length > 1 && !preselectedAsset && !editingLot && (
              <div>
                <span className="block text-[13px] font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5">
                  Kişi / Portföy
                </span>
                <AppSelect
                  id="select-lot-person"
                  value={selectedPersonId}
                  ariaLabel="Kişi veya portföy seçin"
                  menuTitle="Kişi / Portföy"
                  options={people.map((person) => ({
                    value: person.id,
                    label: person.name,
                  }))}
                  onChange={(val) => setSelectedPersonId(val)}
                  buttonClassName="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-[15px] font-medium text-slate-900 dark:text-[#F1F5F9]"
                />
              </div>
            )}

            {/* Quantity & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="input-lot-quantity"
                  className="block text-[13px] font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5"
                >
                  Miktar ({selectedCatalog.unitLabel})
                </label>
                <input
                  id="input-lot-quantity"
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="Örn: 5000"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-[15px] font-num text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#B88926] dark:focus:border-[#D4A853]"
                />
              </div>

              <div>
                <label
                  htmlFor="input-lot-date"
                  className="block text-[13px] font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5"
                >
                  Alım Tarihi
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="input-lot-date"
                    type="date"
                    max={getTodayISO()}
                    required
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full min-h-[44px] pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-sm font-num text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#B88926] dark:focus:border-[#D4A853]"
                  />
                </div>
              </div>
            </div>

            {/* Purchase Price & Purchase Currency */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="input-lot-price"
                    className="text-xs font-medium text-slate-600 dark:text-[#94A3B8]"
                  >
                    {priceInputMode === 'total'
                      ? 'Ödenen Toplam Tutar'
                      : 'Alım Birim Fiyatı / Kuru'}
                  </label>
                  {!isSameCurrencyCash && (
                    <div className="inline-flex rounded-lg bg-slate-100 dark:bg-[#192132] p-0.5 border border-slate-200 dark:border-[#263248] text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          if (priceInputMode === 'total') {
                            setPriceInputMode('unit');
                            if (effectiveUnitPrice > 0) {
                              setPurchasePrice(
                                effectiveUnitPrice.toFixed(effectiveUnitPrice < 1 ? 4 : 2)
                              );
                            }
                          }
                        }}
                        className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                          priceInputMode === 'unit'
                            ? 'bg-white dark:bg-[#232F46] text-slate-900 dark:text-[#F1F5F9]'
                            : 'text-slate-500 dark:text-[#8494AB]'
                        }`}
                      >
                        Birim
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (priceInputMode === 'unit') {
                            setPriceInputMode('total');
                            if (
                              Number.isFinite(parsedQty) &&
                              parsedQty > 0 &&
                              Number.isFinite(parsedRawPriceInput) &&
                              parsedRawPriceInput > 0
                            ) {
                              setPurchasePrice((parsedQty * parsedRawPriceInput).toFixed(2));
                            }
                          }
                        }}
                        className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                          priceInputMode === 'total'
                            ? 'bg-white dark:bg-[#232F46] text-slate-900 dark:text-[#F1F5F9]'
                            : 'text-slate-500 dark:text-[#8494AB]'
                        }`}
                      >
                        Toplam
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    id="btn-fetch-historical-rate"
                    type="button"
                    disabled={priceLoading}
                    onClick={() =>
                      runHistoricalLookup(selectedCatalog, purchaseDate, purchaseCurrency)
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#B88926] dark:text-[#D4A853] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {priceLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3 h-3" />
                    )}
                    <span>Tarihli Kur Getir</span>
                  </button>

                  <span aria-hidden="true" className="text-slate-300 dark:text-[#334155]">
                    ·
                  </span>

                  <button
                    id="btn-manual-price"
                    type="button"
                    onClick={() => {
                      setManualPriceInput(
                        activeManualPrice && activeManualPrice > 0
                          ? String(activeManualPrice)
                          : ''
                      );
                      setManualPriceOpen((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#B88926] dark:text-[#D4A853] hover:underline cursor-pointer"
                  >
                    <span>
                      {activeManualPrice ? 'Manuel Fiyatı Düzenle' : 'Manuel Fiyat Gir'}
                    </span>
                  </button>
                </div>
              </div>

              {manualPriceOpen && (
                <div className="mb-2.5 rounded-xl bg-slate-100/90 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] px-3 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-[#94A3B8]">
                    <span>
                      Güncel piyasa fiyatı yerine sabit manuel fiyat ({selectedCatalog.nativeCurrency})
                    </span>
                    {activeManualPrice && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveManualPrice(null);
                          setManualPriceInput('');
                          setManualPriceTouched(true);
                          const existingId = editingLot?.asset.id || preselectedAsset?.id;
                          if (existingId && onSaveManualPrice) {
                            onSaveManualPrice(existingId, null);
                          }
                          setManualPriceOpen(false);
                        }}
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Otomatiğe Dön</span>
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="input-manual-current-price"
                      type="number"
                      step="any"
                      min="0"
                      value={manualPriceInput}
                      onChange={(e) => setManualPriceInput(e.target.value)}
                      placeholder={`Güncel fiyat (${selectedCatalog.nativeCurrency})`}
                      className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121824] border border-slate-300 dark:border-[#2A374F] text-xs font-num text-slate-900 dark:text-white focus:outline-none focus:border-[#B88926] dark:focus:border-[#D4A853]"
                    />
                    <span className="text-xs font-num font-semibold text-slate-500 dark:text-[#8494AB]">
                      {selectedCatalog.nativeCurrency}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const val = Number(manualPriceInput.replace(',', '.'));
                        if (Number.isFinite(val) && val > 0) {
                          setActiveManualPrice(val);
                          setManualPriceTouched(true);
                          const existingId = editingLot?.asset.id || preselectedAsset?.id;
                          if (existingId && onSaveManualPrice) {
                            onSaveManualPrice(existingId, val);
                          }
                          setManualPriceOpen(false);
                        }
                      }}
                      className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg bg-[#0D9466] text-white cursor-pointer"
                      aria-label="Manuel fiyatı kaydet"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualPriceOpen(false)}
                      className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      aria-label="Vazgeç"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-[1fr_112px] gap-2.5">
                <input
                  id="input-lot-price"
                  type="number"
                  step="any"
                  min="0"
                  required
                  readOnly={isSameCurrencyCash}
                  value={isSameCurrencyCash ? '1' : purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder="0,00"
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-[15px] font-num text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#B88926] dark:focus:border-[#D4A853] ${
                    isSameCurrencyCash ? 'opacity-70 cursor-not-allowed' : ''
                  }`}
                />
                <AppSelect
                  id="select-lot-currency"
                  value={purchaseCurrency}
                  ariaLabel="Alım para birimi"
                  menuTitle="Para Birimi"
                  fontNum
                  minMenuWidth={136}
                  options={PURCHASE_CURRENCIES.map((cur) => ({
                    value: cur,
                    label: cur,
                  }))}
                  onChange={(val) => setPurchaseCurrency(val)}
                  buttonClassName="w-full min-h-[46px] px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-[15px] font-semibold text-slate-900 dark:text-[#F1F5F9]"
                />
              </div>

              {isSameCurrencyCash ? (
                <div className="mt-1.5 space-y-0.5 text-[12.5px] text-slate-500 dark:text-[#94A3B8]">
                  <p>
                    Aynı para biriminde 1 {selectedCatalog.symbol} alış fiyatı her zaman 1,00{' '}
                    {purchaseCurrency} olarak hesaplanır.
                  </p>
                  {priceStatusText && (
                    <p className="font-num text-[#9E741D] dark:text-[#D4A853]">
                      {priceStatusText}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  {effectiveUnitPrice > 0 && (
                    <p className="mt-1.5 text-[12.5px] text-slate-500 dark:text-[#94A3B8] font-num">
                      Birim alış: 1 {selectedCatalog.unitLabel} ={' '}
                      {effectiveUnitPrice.toLocaleString('tr-TR', {
                        minimumFractionDigits: effectiveUnitPrice < 1 ? 4 : 2,
                        maximumFractionDigits: effectiveUnitPrice < 1 ? 6 : 4,
                      })}{' '}
                      {purchaseCurrency}
                      {priceStatusText ? ` · ${priceStatusText}` : ''}
                    </p>
                  )}
                  {!effectiveUnitPrice && priceStatusText && (
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-[#8494AB]">
                      {priceStatusText}
                    </p>
                  )}
                </>
              )}

              {showExtremeUnitPriceHint && (
                <div className="mt-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Girilen değer birim fiyat için çok yüksek görünüyor. Toplam ödediğiniz tutarı mı
                    girdiniz?
                  </span>
                  <button
                    type="button"
                    onClick={() => setPriceInputMode('total')}
                    className="font-semibold underline cursor-pointer whitespace-nowrap"
                  >
                    Toplam Tutar Olarak Kullan
                  </button>
                </div>
              )}
            </div>

            {/* Commission & Note */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="input-lot-commission"
                  className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5"
                >
                  Komisyon ({purchaseCurrency}, opsiyonel)
                </label>
                <input
                  id="input-lot-commission"
                  type="number"
                  step="any"
                  min="0"
                  value={commission}
                  onChange={(e) => setCommission(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-sm font-num text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#B88926] dark:focus:border-[#D4A853]"
                />
              </div>

              <div>
                <label
                  htmlFor="input-lot-note"
                  className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5"
                >
                  Not (opsiyonel)
                </label>
                <input
                  id="input-lot-note"
                  type="text"
                  maxLength={80}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Örn: 1. parça alım"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-sm text-slate-900 dark:text-[#F1F5F9] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#B88926] dark:focus:border-[#D4A853]"
                />
              </div>
            </div>

            {/* Total Cost Preview */}
            {totalCostPreview > 0 && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 dark:border-[#1E293D] text-sm">
                <span className="text-slate-500 dark:text-[#8494AB]">Toplam Maliyet</span>
                <span className="font-num font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  {formatCurrencyAmount(totalCostPreview, purchaseCurrency)}
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {/* Submit Actions */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[46px] rounded-xl border border-slate-200 dark:border-[#263248] text-sm font-medium text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-100 dark:hover:bg-[#1A2232] transition-colors cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                id="btn-save-lot"
                type="submit"
                disabled={saving}
                className="flex-1 min-h-[46px] rounded-xl bg-[#B88926] dark:bg-[#D4A853] hover:opacity-95 text-white dark:text-[#0B0F17] text-sm font-semibold transition-opacity disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Kaydediliyor…' : 'Kaydet'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
