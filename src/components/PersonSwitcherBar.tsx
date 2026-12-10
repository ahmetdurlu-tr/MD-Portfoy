import React, { useEffect, useRef, useState } from 'react';
import {
  Baby,
  Briefcase,
  Check,
  Eye,
  EyeOff,
  GraduationCap,
  Heart,
  Home,
  KeyRound,
  Lock,
  LockOpen,
  Pencil,
  Star,
  Trash2,
  UserRound,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  PersonIconId,
  PortfolioPerson,
  PortfolioPrivacyMode,
} from '../types/portfolio';

export const ALL_PEOPLE_ID = 'all';

const PERSON_ICON_OPTIONS: Array<{
  id: PersonIconId;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'wallet', label: 'Cüzdan', Icon: Wallet },
  { id: 'user', label: 'Kişi', Icon: UserRound },
  { id: 'heart', label: 'Eş / Aile', Icon: Heart },
  { id: 'baby', label: 'Çocuk', Icon: Baby },
  { id: 'home', label: 'Ev / Aile', Icon: Home },
  { id: 'briefcase', label: 'İş', Icon: Briefcase },
  { id: 'graduation', label: 'Eğitim', Icon: GraduationCap },
  { id: 'star', label: 'Özel', Icon: Star },
];

const FALLBACK_ICON_CYCLE: PersonIconId[] = [
  'user',
  'heart',
  'star',
  'briefcase',
  'home',
  'graduation',
  'baby',
];

export function inferPersonIcon(name: string, index = 0): PersonIconId {
  const lower = name
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .toLocaleLowerCase('tr-TR');

  if (/(ana portf|benim|kendi|şahsi|sahsi)/.test(lower)) return 'wallet';
  if (/(eş|esim|hanım|hanim|karım|karim|kocam|sevgili|aşk|ask)/.test(lower)) return 'heart';
  if (/(çocuk|cocuk|bebek|oğul|ogul|oğlum|oglum|kız|kiz|evlat)/.test(lower)) return 'baby';
  if (/(anne|baba|aile|ev|ortak)/.test(lower)) return 'home';
  if (/(iş|is |şirket|sirket|ofis|ticaret|firma)/.test(lower)) return 'briefcase';
  if (/(okul|eğitim|egitim|üniversite|universite|öğrenci|ogrenci)/.test(lower)) return 'graduation';

  return FALLBACK_ICON_CYCLE[index % FALLBACK_ICON_CYCLE.length];
}

function renderPersonIcon(iconId: PersonIconId | undefined, name: string, index: number, className: string) {
  const resolved = iconId || inferPersonIcon(name, index);
  const found = PERSON_ICON_OPTIONS.find((opt) => opt.id === resolved) || PERSON_ICON_OPTIONS[1];
  const IconComp = found.Icon;
  return <IconComp className={className} />;
}

type PrivacyPanelState =
  | 'closed'
  | 'choose'
  | 'create'
  | 'unlock'
  | 'unlocked_actions'
  | 'change';

interface PersonSwitcherBarProps {
  people: PortfolioPerson[];
  selectedPersonId: string;
  assetCountByPerson: Record<string, number>;
  totalAssetCount: number;
  privacyMode: PortfolioPrivacyMode;
  privacyPin?: string;
  isPortfolioHidden: boolean;
  onSelectPerson: (personId: string) => void;
  onAddPerson: (name: string, icon: PersonIconId) => Promise<void> | void;
  onUpdatePerson: (personId: string, newName: string, icon: PersonIconId) => Promise<void> | void;
  onDeletePerson: (personId: string) => Promise<void> | void;
  onSetPrivacyPin: (pin: string, shouldHide: boolean) => Promise<void> | void;
  onSetPrivacyPasswordless: (shouldHide: boolean) => Promise<void> | void;
  onSetPortfolioHidden: (hidden: boolean) => void;
}

export const PersonSwitcherBar: React.FC<PersonSwitcherBarProps> = ({
  people,
  selectedPersonId,
  assetCountByPerson,
  totalAssetCount,
  privacyMode,
  privacyPin,
  isPortfolioHidden,
  onSelectPerson,
  onAddPerson,
  onUpdatePerson,
  onDeletePerson,
  onSetPrivacyPin,
  onSetPrivacyPasswordless,
  onSetPortfolioHidden,
}) => {
  // Person manager modal state
  const [managerOpen, setManagerOpen] = useState(false);
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonIcon, setNewPersonIcon] = useState<PersonIconId>('user');
  const [iconManuallyPicked, setIconManuallyPicked] = useState(false);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingIcon, setEditingIcon] = useState<PersonIconId>('user');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Inline privacy PIN strip state
  const [privacyPanel, setPrivacyPanel] = useState<PrivacyPanelState>('closed');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [modalPinMode, setModalPinMode] = useState<'closed' | 'create' | 'change'>('closed');
  const [modalPinInput, setModalPinInput] = useState('');
  const [modalPinError, setModalPinError] = useState('');
  const pinInputRef = useRef<HTMLInputElement>(null);
  const eyeLongPressTimerRef = useRef<number | null>(null);
  const eyeLongPressedRef = useRef(false);

  useEffect(() => {
    if (!managerOpen) {
      setNewPersonName('');
      setNewPersonIcon(inferPersonIcon('', people.length));
      setIconManuallyPicked(false);
      setEditingPersonId(null);
      setEditingName('');
      setConfirmDeleteId(null);
      setErrorMsg('');
      setModalPinMode('closed');
      setModalPinInput('');
      setModalPinError('');
    }
  }, [managerOpen, people.length]);

  useEffect(() => {
    if (isPortfolioHidden && managerOpen) {
      setManagerOpen(false);
    }
  }, [isPortfolioHidden, managerOpen]);

  useEffect(() => {
    return () => {
      if (eyeLongPressTimerRef.current !== null) {
        window.clearTimeout(eyeLongPressTimerRef.current);
      }
    };
  }, []);

  // Auto-focus numeric PIN input whenever entering a PIN-entry panel
  useEffect(() => {
    if (privacyPanel === 'create' || privacyPanel === 'unlock' || privacyPanel === 'change') {
      window.setTimeout(() => {
        pinInputRef.current?.focus();
      }, 40);
    }
  }, [privacyPanel]);

  const startEyeLongPress = () => {
    eyeLongPressedRef.current = false;
    if (privacyMode !== 'none') return;
    if (eyeLongPressTimerRef.current !== null) {
      window.clearTimeout(eyeLongPressTimerRef.current);
    }
    eyeLongPressTimerRef.current = window.setTimeout(() => {
      eyeLongPressedRef.current = true;
      setPinInput('');
      setPinError('');
      setPrivacyPanel('choose');
    }, 550);
  };

  const cancelEyeLongPress = () => {
    if (eyeLongPressTimerRef.current !== null) {
      window.clearTimeout(eyeLongPressTimerRef.current);
      eyeLongPressTimerRef.current = null;
    }
  };

  const handleEyeClick = () => {
    if (eyeLongPressedRef.current) {
      eyeLongPressedRef.current = false;
      return;
    }
    setPinInput('');
    setPinError('');

    if (privacyMode === 'unset') {
      setPrivacyPanel((prev) => (prev === 'closed' ? 'choose' : 'closed'));
      return;
    }

    if (privacyMode === 'none') {
      setPrivacyPanel('closed');
      onSetPortfolioHidden(!isPortfolioHidden);
      return;
    }

    // privacyMode === 'pin'
    if (isPortfolioHidden) {
      setPrivacyPanel((prev) => (prev === 'unlock' ? 'closed' : 'unlock'));
    } else {
      setPrivacyPanel('closed');
      onSetPortfolioHidden(true);
    }
  };

  const handlePinDigitsChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '');
    if (digitsOnly.length > 6) {
      setPinInput(digitsOnly.slice(0, 6));
      setPinError('6 haneli şifre gir');
      return;
    }
    setPinInput(digitsOnly);
    if (pinError) setPinError('');

    // Instant unlock when 6th digit matches in unlock mode
    if (privacyPanel === 'unlock' && digitsOnly.length === 6) {
      if (digitsOnly === privacyPin) {
        onSetPortfolioHidden(false);
        setPinInput('');
        setPinError('');
        setPrivacyPanel('unlocked_actions');
      } else {
        setPinError('Hatalı şifre');
        setPinInput('');
      }
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.length !== 6) {
      setPinError('6 haneli şifre gir');
      return;
    }

    if (privacyPanel === 'create') {
      await onSetPrivacyPin(pinInput, true);
      setPinInput('');
      setPinError('');
      setPrivacyPanel('closed');
      return;
    }

    if (privacyPanel === 'change') {
      await onSetPrivacyPin(pinInput, false);
      setPinInput('');
      setPinError('');
      setPrivacyPanel('closed');
      return;
    }

    if (privacyPanel === 'unlock') {
      if (pinInput === privacyPin) {
        onSetPortfolioHidden(false);
        setPinInput('');
        setPinError('');
        setPrivacyPanel('unlocked_actions');
      } else {
        setPinError('Hatalı şifre');
        setPinInput('');
      }
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPersonName.trim();
    if (!trimmed) {
      setErrorMsg('Lütfen bir kişi adı girin.');
      return;
    }
    if (
      people.some(
        (p) => p.name.trim().toLocaleLowerCase('tr-TR') === trimmed.toLocaleLowerCase('tr-TR')
      )
    ) {
      setErrorMsg('Bu isimde bir kişi zaten kayıtlı.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const finalIcon = iconManuallyPicked
        ? newPersonIcon
        : inferPersonIcon(trimmed, people.length);
      await onAddPerson(trimmed, finalIcon);
      setNewPersonName('');
      setIconManuallyPicked(false);
      setManagerOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRename = async (personId: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setErrorMsg('Kişi adı boş olamaz.');
      return;
    }
    if (
      people.some(
        (p) =>
          p.id !== personId &&
          p.name.trim().toLocaleLowerCase('tr-TR') === trimmed.toLocaleLowerCase('tr-TR')
      )
    ) {
      setErrorMsg('Bu isimde başka bir kişi zaten var.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      await onUpdatePerson(personId, trimmed, editingIcon);
      setEditingPersonId(null);
      setEditingName('');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async (personId: string) => {
    if (people.length <= 1) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await onDeletePerson(personId);
      setConfirmDeleteId(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section
        id="portfolio-person-bar"
        aria-label="Kişi Bazlı Portföy Seçimi ve Gizlilik"
        className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-[#1F293B] px-3 py-2.5 sm:px-4 sm:py-3"
      >
        {/* Single Row: [Eye] | ([Equal-Width Person Tabs] + [Tümü] [Pencil]) OR (Inline Same-Row Privacy Control) */}
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-h-[38px]">
          {/* Leftmost: Discreet Minimal Eye Toggle Button */}
          <button
            id="btn-portfolio-privacy-eye"
            type="button"
            onClick={handleEyeClick}
            onPointerDown={startEyeLongPress}
            onPointerUp={cancelEyeLongPress}
            onPointerLeave={cancelEyeLongPress}
            onPointerCancel={cancelEyeLongPress}
            onContextMenu={(e) => {
              if (privacyMode === 'none') {
                e.preventDefault();
                setPinInput('');
                setPinError('');
                setPrivacyPanel('choose');
              }
            }}
            aria-label={isPortfolioHidden ? 'Görünümü aç' : 'Görünümü gizle'}
            title={isPortfolioHidden ? 'Görünümü aç' : 'Görünümü gizle'}
            className={`min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl border transition-colors shrink-0 cursor-pointer ${
              privacyPanel !== 'closed'
                ? 'bg-[#B88926]/12 dark:bg-[#D4A853]/15 border-[#B88926]/50 dark:border-[#D4A853]/50 text-[#8A5A00] dark:text-[#F5C542]'
                : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-[#192132] dark:hover:bg-[#222D42] border-slate-200/80 dark:border-[#243046] text-slate-500 hover:text-slate-800 dark:text-[#94A3B8] dark:hover:text-white'
            }`}
          >
            {isPortfolioHidden ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>

          {privacyPanel === 'closed' ? (
            <>
              {/* Center: Equal-Width Person Tabs with Lucide Icons */}
              <div
                role="tablist"
                aria-label="Kişiler"
                className="grid grid-flow-col auto-cols-[minmax(88px,1fr)] sm:auto-cols-[minmax(104px,1fr)] gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1 py-0.5"
              >
                {people.map((person, index) => {
                  const active = selectedPersonId === person.id;
                  const count = assetCountByPerson[person.id] || 0;
                  return (
                    <button
                      key={person.id}
                      id={`btn-person-tab-${person.id}`}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onSelectPerson(person.id)}
                      title={person.name}
                      className={`w-full min-w-0 min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer border ${
                        active
                          ? 'bg-[#B88926]/12 dark:bg-[#D4A853]/15 border-[#B88926]/50 dark:border-[#D4A853]/50 text-[#8A5A00] dark:text-[#F5C542]'
                          : 'bg-slate-50/80 dark:bg-[#0E141F] border-slate-200/70 dark:border-[#1E293D] text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#161F30]'
                      }`}
                    >
                      {renderPersonIcon(
                        person.icon,
                        person.name,
                        index,
                        `w-3.5 h-3.5 shrink-0 ${
                          active
                            ? 'text-[#9E741D] dark:text-[#F5C542]'
                            : 'text-slate-400 dark:text-[#64748B]'
                        }`
                      )}
                      <span className="truncate">{person.name}</span>
                      {count > 0 && !isPortfolioHidden && (
                        <span
                          className={`font-num text-[11px] shrink-0 ${
                            active
                              ? 'text-[#8A5A00]/80 dark:text-[#F5C542]/80'
                              : 'text-slate-400 dark:text-[#64748B]'
                          }`}
                        >
                          ({count})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Right Side: Icon-Only Tümü Button (when 2+ people) + Pencil (only when unlocked/visible) */}
              {(people.length > 1 || !isPortfolioHidden) && (
                <div className="flex items-center gap-1.5 shrink-0">
                  {people.length > 1 && (
                    <button
                      id="btn-person-tab-all"
                      type="button"
                      role="tab"
                      aria-selected={selectedPersonId === ALL_PEOPLE_ID}
                      aria-label="Tümü — tüm kişilerin birleşik portföyü"
                      onClick={() => onSelectPerson(ALL_PEOPLE_ID)}
                      title={
                        totalAssetCount > 0 && !isPortfolioHidden
                          ? `Tümü (${totalAssetCount})`
                          : 'Tümü — Birleşik portföy'
                      }
                      className={`min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl transition-colors shrink-0 cursor-pointer border ${
                        selectedPersonId === ALL_PEOPLE_ID
                          ? 'bg-[#B88926]/12 dark:bg-[#D4A853]/15 border-[#B88926]/50 dark:border-[#D4A853]/50 text-[#8A5A00] dark:text-[#F5C542]'
                          : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-[#192132] dark:hover:bg-[#222D42] border-slate-200/80 dark:border-[#243046] text-slate-600 hover:text-slate-900 dark:text-[#CBD5E1] dark:hover:text-white'
                      }`}
                    >
                      <Users className="w-4 h-4" />
                    </button>
                  )}

                  {!isPortfolioHidden && (
                    <button
                      id="btn-manage-people"
                      type="button"
                      onClick={() => setManagerOpen(true)}
                      aria-label="Kişi portföylerini yönet (ekle, düzenle, sil)"
                      title="Kişi Portföyleri (Ekle / Düzenle / Sil)"
                      className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-[#192132] dark:hover:bg-[#222D42] border border-slate-200/80 dark:border-[#243046] text-slate-600 hover:text-slate-900 dark:text-[#CBD5E1] dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <div
              id="portfolio-privacy-strip"
              className="flex-1 min-w-0 flex items-center gap-1.5"
            >
              {/* 1. First-time Setup Choice on Same Row: Şifre oluştur | Şifresiz kullan | X */}
              {privacyPanel === 'choose' && (
                <>
                  <div className="flex-1 min-w-0 grid grid-cols-2 gap-1.5">
                    <button
                      id="btn-privacy-choose-pin"
                      type="button"
                      onClick={() => {
                        setPinInput('');
                        setPinError('');
                        setPrivacyPanel('create');
                      }}
                      className="w-full h-9 px-2 rounded-xl bg-[#B88926]/12 dark:bg-[#D4A853]/15 border border-[#B88926]/45 dark:border-[#D4A853]/45 text-[#8A5A00] dark:text-[#F5C542] inline-flex items-center justify-center gap-1 text-[11.5px] sm:text-xs font-semibold hover:bg-[#B88926]/20 dark:hover:bg-[#D4A853]/25 transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Şifre oluştur</span>
                    </button>

                    <button
                      id="btn-privacy-choose-none"
                      type="button"
                      onClick={async () => {
                        await onSetPrivacyPasswordless(true);
                        setPrivacyPanel('closed');
                      }}
                      className="w-full h-9 px-2 rounded-xl bg-slate-100 dark:bg-[#192132] border border-slate-200/80 dark:border-[#263248] text-slate-700 dark:text-[#CBD5E1] inline-flex items-center justify-center gap-1 text-[11.5px] sm:text-xs font-semibold hover:bg-slate-200/80 dark:hover:bg-[#222D42] transition-colors cursor-pointer"
                    >
                      <LockOpen className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Şifresiz kullan</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPrivacyPanel('closed')}
                    aria-label="Kapat"
                    className="min-w-[34px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C2538] shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              )}

              {/* 2. Create / Change / Unlock 6-Digit Numeric PIN on Same Row */}
              {(privacyPanel === 'create' ||
                privacyPanel === 'change' ||
                privacyPanel === 'unlock') && (
                <form
                  onSubmit={handlePinSubmit}
                  className="flex-1 min-w-0 flex items-center gap-1.5"
                >
                  <input
                    ref={pinInputRef}
                    id="input-portfolio-pin"
                    type={privacyPanel === 'unlock' ? 'password' : 'text'}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    maxLength={12}
                    value={pinInput}
                    onChange={(e) => handlePinDigitsChange(e.target.value)}
                    placeholder={
                      pinError
                        ? pinError
                        : privacyPanel === 'create'
                        ? '6 haneli şifre oluştur'
                        : privacyPanel === 'change'
                        ? 'Yeni 6 haneli şifre'
                        : '6 haneli şifre'
                    }
                    className={`flex-1 min-w-0 min-h-[36px] px-3 py-1 rounded-xl bg-slate-50 dark:bg-[#0E141F] border text-xs sm:text-sm font-num font-semibold tracking-[0.26em] text-slate-900 dark:text-[#F1F5F9] placeholder:tracking-normal placeholder:font-sans placeholder:font-normal placeholder:text-xs focus:outline-none ${
                      pinError
                        ? 'border-[#DC2626] dark:border-[#EF4444] placeholder:text-[#DC2626] dark:placeholder:text-[#EF4444]'
                        : 'border-slate-200 dark:border-[#263248] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:border-[#B88926] dark:focus:border-[#D4A853]'
                    }`}
                  />

                  <button
                    id="btn-confirm-portfolio-pin"
                    type="submit"
                    aria-label="Onayla"
                    className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl bg-[#0D9466] hover:bg-[#0B7F57] text-white transition-colors shrink-0 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPinInput('');
                      setPinError('');
                      setPrivacyPanel(
                        privacyPanel === 'change' ? 'unlocked_actions' : 'closed'
                      );
                    }}
                    aria-label="Vazgeç"
                    className="min-w-[34px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C2538] shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </form>
              )}

              {/* 3. Unlocked Management Compact Icon Buttons on Same Row */}
              {privacyPanel === 'unlocked_actions' && (
                <>
                  <div className="flex-1 min-w-0 grid grid-cols-3 gap-1">
                    <button
                      id="btn-privacy-change-pin"
                      type="button"
                      onClick={() => {
                        setPinInput('');
                        setPinError('');
                        setPrivacyPanel('change');
                      }}
                      title="6 haneli şifreyi değiştir"
                      className="min-w-0 min-h-[36px] px-1.5 rounded-xl bg-slate-100 dark:bg-[#192132] border border-slate-200/80 dark:border-[#263248] text-slate-700 dark:text-[#CBD5E1] hover:border-[#B88926]/50 dark:hover:border-[#D4A853]/50 inline-flex items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#9E741D] dark:text-[#D4A853] shrink-0" />
                      <span className="truncate">Değiştir</span>
                    </button>

                    <button
                      id="btn-privacy-switch-passwordless"
                      type="button"
                      onClick={async () => {
                        await onSetPrivacyPasswordless(false);
                        setPrivacyPanel('closed');
                      }}
                      title="Şifreyi kaldır ve şifresiz kullan"
                      className="min-w-0 min-h-[36px] px-1.5 rounded-xl bg-slate-100 dark:bg-[#192132] border border-slate-200/80 dark:border-[#263248] text-slate-700 dark:text-[#CBD5E1] hover:border-[#B88926]/50 dark:hover:border-[#D4A853]/50 inline-flex items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <LockOpen className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Şifresiz</span>
                    </button>

                    <button
                      id="btn-privacy-lock-now"
                      type="button"
                      onClick={() => {
                        onSetPortfolioHidden(true);
                        setPrivacyPanel('closed');
                      }}
                      title="Gizle ve kilitle"
                      className="min-w-0 min-h-[36px] px-1.5 rounded-xl bg-[#B88926]/12 dark:bg-[#D4A853]/15 border border-[#B88926]/45 dark:border-[#D4A853]/45 text-[#8A5A00] dark:text-[#F5C542] inline-flex items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Kilitle</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPrivacyPanel('closed')}
                    aria-label="Kapat"
                    className="min-w-[34px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C2538] shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        {privacyPanel !== 'closed' && pinError && (
          <div className="mt-1.5 pl-11 text-[11px] font-medium text-[#DC2626] dark:text-[#EF4444]">
            {pinError}
          </div>
        )}
      </section>

      {/* All Person Management Modal (Add + Icon Pick + Rename + Delete) */}
      {managerOpen && (
        <div
          id="modal-person-manager"
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs sm:p-4"
          onClick={() => setManagerOpen(false)}
        >
          <div
            className="w-full sm:max-w-md max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#243046] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-200/80 dark:border-[#1E293D]">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#9E741D] dark:text-[#D4A853]" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Kişi Portföyleri
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setManagerOpen(false)}
                aria-label="Kapat"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C2538] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
              {/* Add New Person Form + Lucide Icon Selector */}
              <form onSubmit={handleAddSubmit} className="space-y-2.5">
                <label
                  htmlFor="input-new-person-name"
                  className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]"
                >
                  Yeni Kişi Ekle
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="input-new-person-name"
                    type="text"
                    maxLength={32}
                    value={newPersonName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewPersonName(val);
                      if (!iconManuallyPicked) {
                        setNewPersonIcon(inferPersonIcon(val, people.length));
                      }
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="Örn: Ahmet, Eşim, Çocuklar…"
                    className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#192132] border border-slate-200 dark:border-[#263248] text-sm text-slate-900 dark:text-[#F1F5F9] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#B88926] dark:focus:border-[#D4A853]"
                  />
                  <button
                    id="btn-confirm-add-person"
                    type="submit"
                    disabled={busy}
                    className="min-h-[42px] px-4 rounded-xl bg-[#B88926] dark:bg-[#D4A853] hover:opacity-95 text-white dark:text-[#0B0F17] text-sm font-semibold transition-opacity disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    Ekle
                  </button>
                </div>

                {/* Compact Lucide Icon Picker */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {PERSON_ICON_OPTIONS.map(({ id, label, Icon }) => {
                    const selected = newPersonIcon === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setNewPersonIcon(id);
                          setIconManuallyPicked(true);
                        }}
                        title={label}
                        aria-label={`Simge: ${label}`}
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#B88926]/15 dark:bg-[#D4A853]/20 border-[#B88926] dark:border-[#D4A853] text-[#8A5A00] dark:text-[#F5C542]'
                            : 'bg-slate-50 dark:bg-[#192132] border-slate-200/80 dark:border-[#243046] text-slate-500 dark:text-[#8494AB] hover:text-slate-800 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </form>

              {errorMsg && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              {/* Existing People List */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8494AB]">
                  Kayıtlı Kişiler ({people.length})
                </div>

                <div className="space-y-2">
                  {people.map((person, index) => {
                    const isEditing = editingPersonId === person.id;
                    const isConfirmingDelete = confirmDeleteId === person.id;
                    const count = assetCountByPerson[person.id] || 0;

                    return (
                      <div
                        key={person.id}
                        className="rounded-xl border border-slate-200/80 dark:border-[#243046] bg-slate-50/70 dark:bg-[#0E141F] px-3 py-2.5 space-y-2"
                      >
                        {isEditing ? (
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                maxLength={32}
                                value={editingName}
                                onChange={(e) => {
                                  setEditingName(e.target.value);
                                  if (errorMsg) setErrorMsg('');
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleSaveRename(person.id);
                                  } else if (e.key === 'Escape') {
                                    setEditingPersonId(null);
                                    setEditingName('');
                                  }
                                }}
                                autoFocus
                                className="flex-1 min-w-0 min-h-[36px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#141C2B] border border-slate-300 dark:border-[#2A374F] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#B88926] dark:focus:border-[#D4A853]"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleSaveRename(person.id)}
                                aria-label="İsmi kaydet"
                                className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg bg-[#0D9466] text-white cursor-pointer"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPersonId(null);
                                  setEditingName('');
                                }}
                                aria-label="Vazgeç"
                                className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {PERSON_ICON_OPTIONS.map(({ id, label, Icon }) => {
                                const selected = editingIcon === id;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() => setEditingIcon(id)}
                                    title={label}
                                    className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                                      selected
                                        ? 'bg-[#B88926]/15 dark:bg-[#D4A853]/20 border-[#B88926] dark:border-[#D4A853] text-[#8A5A00] dark:text-[#F5C542]'
                                        : 'bg-white dark:bg-[#141C2B] border-slate-200/80 dark:border-[#243046] text-slate-500 dark:text-[#8494AB]'
                                    }`}
                                  >
                                    <Icon className="w-3.5 h-3.5" />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectPerson(person.id);
                                setManagerOpen(false);
                              }}
                              className="min-w-0 flex-1 flex items-center gap-2.5 text-left cursor-pointer"
                            >
                              <span className="w-8 h-8 rounded-lg bg-white dark:bg-[#161F30] border border-slate-200/80 dark:border-[#243046] flex items-center justify-center shrink-0">
                                {renderPersonIcon(
                                  person.icon,
                                  person.name,
                                  index,
                                  'w-4 h-4 text-[#9E741D] dark:text-[#D4A853]'
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                                  {person.name}
                                </div>
                                <div className="text-[11px] font-num text-slate-500 dark:text-[#8494AB]">
                                  {count} kayıtlı varlık
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  setEditingPersonId(person.id);
                                  setEditingName(person.name);
                                  setEditingIcon(
                                    person.icon || inferPersonIcon(person.name, index)
                                  );
                                }}
                                aria-label={`${person.name} adını düzenle`}
                                className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E293D] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              {people.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPersonId(null);
                                    setConfirmDeleteId(isConfirmingDelete ? null : person.id);
                                  }}
                                  aria-label={`${person.name} kişisini sil`}
                                  className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#DC2626] dark:hover:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {isConfirmingDelete && (
                          <div className="pt-2 border-t border-slate-200/80 dark:border-[#1E293D] flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-red-600 dark:text-red-400">
                              {count > 0
                                ? `Bu kişiye ait ${count} varlık ve alım kaydı silinecek.`
                                : 'Bu kişi listeden silinsin mi?'}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#263248] text-slate-600 dark:text-[#CBD5E1] cursor-pointer"
                              >
                                Vazgeç
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleConfirmDelete(person.id)}
                                className="px-2.5 py-1 rounded-lg bg-[#DC2626] text-white font-semibold cursor-pointer disabled:opacity-60"
                              >
                                Sil
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Privacy Action Buttons inside Kişi Portföyleri Modal */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-[#1E293D]">
                {modalPinMode === 'closed' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setModalPinInput('');
                        setModalPinError('');
                        setModalPinMode(privacyMode === 'pin' ? 'change' : 'create');
                      }}
                      className={`w-full h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        privacyMode === 'pin'
                          ? 'bg-[#B88926]/12 dark:bg-[#D4A853]/15 border-[#B88926]/50 dark:border-[#D4A853]/50 text-[#8A5A00] dark:text-[#F5C542]'
                          : 'bg-[#B88926]/12 dark:bg-[#D4A853]/15 border-[#B88926]/45 dark:border-[#D4A853]/45 text-[#8A5A00] dark:text-[#F5C542] hover:bg-[#B88926]/20 dark:hover:bg-[#D4A853]/25'
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {privacyMode === 'pin' ? 'Şifre değiştir' : 'Şifre oluştur'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await onSetPrivacyPasswordless(false);
                      }}
                      className={`w-full h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        privacyMode === 'none'
                          ? 'bg-[#B88926]/12 dark:bg-[#D4A853]/15 border-[#B88926]/50 dark:border-[#D4A853]/50 text-[#8A5A00] dark:text-[#F5C542]'
                          : 'bg-slate-100 dark:bg-[#192132] border-slate-200/80 dark:border-[#263248] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-200/80 dark:hover:bg-[#222D42]'
                      }`}
                    >
                      <LockOpen className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Şifresiz kullan</span>
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const clean = modalPinInput.replace(/\D/g, '');
                      if (clean.length !== 6) {
                        setModalPinError('6 haneli şifre gir');
                        return;
                      }
                      const shouldHide = modalPinMode === 'create';
                      await onSetPrivacyPin(clean, shouldHide);
                      setModalPinInput('');
                      setModalPinError('');
                      setModalPinMode('closed');
                      if (shouldHide) {
                        setManagerOpen(false);
                      }
                    }}
                    className="space-y-1.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="off"
                        autoFocus
                        maxLength={12}
                        value={modalPinInput}
                        onChange={(e) => {
                          const digitsOnly = e.target.value.replace(/\D/g, '');
                          if (digitsOnly.length > 6) {
                            setModalPinInput(digitsOnly.slice(0, 6));
                            setModalPinError('6 haneli şifre gir');
                            return;
                          }
                          setModalPinInput(digitsOnly);
                          if (modalPinError) setModalPinError('');
                        }}
                        placeholder={
                          modalPinMode === 'create'
                            ? '6 haneli şifre oluştur'
                            : 'Yeni 6 haneli şifre'
                        }
                        className={`flex-1 min-w-0 h-10 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0E141F] border text-sm font-num font-semibold tracking-[0.26em] text-slate-900 dark:text-[#F1F5F9] placeholder:tracking-normal placeholder:font-sans placeholder:font-normal placeholder:text-xs focus:outline-none ${
                          modalPinError
                            ? 'border-[#DC2626] dark:border-[#EF4444] placeholder:text-[#DC2626] dark:placeholder:text-[#EF4444]'
                            : 'border-slate-200 dark:border-[#263248] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:border-[#B88926] dark:focus:border-[#D4A853]'
                        }`}
                      />
                      <button
                        type="submit"
                        aria-label="Şifreyi kaydet"
                        className="w-10 h-10 inline-flex items-center justify-center rounded-xl bg-[#0D9466] hover:bg-[#0B7F57] text-white shrink-0 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setModalPinMode('closed');
                          setModalPinInput('');
                          setModalPinError('');
                        }}
                        aria-label="Vazgeç"
                        className="w-9 h-10 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {modalPinError && (
                      <div className="text-[11px] font-medium text-[#DC2626] dark:text-[#EF4444]">
                        {modalPinError}
                      </div>
                    )}
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
