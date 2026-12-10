import React, { useEffect, useRef, useState } from 'react';
import {
  Baby,
  Briefcase,
  Check,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  GripVertical,
  Heart,
  Home,
  KeyRound,
  LockOpen,
  Pencil,
  Star,
  Trash2,
  Trophy,
  UserRound,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { usePointerReorder } from '../hooks/usePointerReorder';
import {
  PersonIconId,
  PortfolioPerson,
  PortfolioPrivacyMode,
} from '../types/portfolio';

export const ALL_PEOPLE_ID = 'all';

const LOCKOUT_DURATION_MS = 15_000;
const STORAGE_PIN_FAILS_KEY = 'md_portfoy_pin_fails_v1';
const STORAGE_PIN_LOCK_UNTIL_KEY = 'md_portfoy_pin_lock_until_v1';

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

function renderPersonIcon(
  iconId: PersonIconId | undefined,
  name: string,
  index: number,
  className: string
) {
  const resolved = iconId || inferPersonIcon(name, index);
  const found = PERSON_ICON_OPTIONS.find((opt) => opt.id === resolved) || PERSON_ICON_OPTIONS[1];
  const IconComp = found.Icon;
  return <IconComp className={className} />;
}

function formatLockoutTimer(ms: number): string {
  const clamped = Math.max(0, Math.min(LOCKOUT_DURATION_MS, Math.ceil(ms)));
  const secs = Math.floor(clamped / 1000);
  const remMs = clamped % 1000;
  const centis = Math.floor(remMs / 10);
  const sub = (remMs % 10) * 10;
  return `${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}.${String(sub).padStart(
    2,
    '0'
  )}`;
}

function loadStoredFailCount(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_PIN_FAILS_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 && parsed < 3 ? parsed : 0;
  } catch {
    return 0;
  }
}

function loadStoredLockUntil(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_PIN_LOCK_UNTIL_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > Date.now() ? parsed : 0;
  } catch {
    return 0;
  }
}

type ModalPinStep = 'closed' | 'create' | 'verify_old' | 'enter_new';
type UnlockTarget = 'portfolio' | 'manager';

interface PersonSwitcherBarProps {
  people: PortfolioPerson[];
  selectedPersonId: string;
  assetCountByPerson: Record<string, number>;
  totalAssetCount: number;
  privacyMode: PortfolioPrivacyMode;
  privacyPin?: string;
  isPortfolioHidden: boolean;
  best2048Score: number;
  onSelectPerson: (personId: string) => void;
  onAddPerson: (name: string, icon: PersonIconId) => Promise<void> | void;
  onUpdatePerson: (personId: string, newName: string, icon: PersonIconId) => Promise<void> | void;
  onDeletePerson: (personId: string) => Promise<void> | void;
  onReorderPeople?: (orderedPersonIds: string[]) => Promise<void> | void;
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
  best2048Score,
  onSelectPerson,
  onAddPerson,
  onUpdatePerson,
  onDeletePerson,
  onReorderPeople,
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

  // Modal top privacy flow state (create / 2-step verify_old -> enter_new)
  const [modalPinStep, setModalPinStep] = useState<ModalPinStep>('closed');
  const [modalPinInput, setModalPinInput] = useState('');
  const [modalPinError, setModalPinError] = useState('');
  const modalPinInputRef = useRef<HTMLInputElement>(null);

  // Top-bar same-row unlock prompt + 3-attempt 15s lockout timer
  const [unlockPromptOpen, setUnlockPromptOpen] = useState(false);
  const [unlockTarget, setUnlockTarget] = useState<UnlockTarget>('portfolio');
  const [unlockPinInput, setUnlockPinInput] = useState('');
  const [unlockPinError, setUnlockPinError] = useState('');
  const [failedAttempts, setFailedAttempts] = useState<number>(() => loadStoredFailCount());
  const [lockoutUntil, setLockoutUntil] = useState<number>(() => loadStoredLockUntil());
  const [lockoutRemainingMs, setLockoutRemainingMs] = useState<number>(() =>
    Math.max(0, loadStoredLockUntil() - Date.now())
  );
  const unlockInputRef = useRef<HTMLInputElement>(null);

  const isLockedOut = lockoutRemainingMs > 0;

  const canReorderPeople = Boolean(onReorderPeople) && people.length > 1 && !editingPersonId;
  const peopleIds = people.map((p) => p.id);
  const {
    orderedIds: reorderedPeopleIds,
    draggingId: draggingPersonId,
    wasRecentlyDragged: wasPersonRecentlyDragged,
    registerItemRef: registerPersonRef,
    getHandleProps: getPersonHandleProps,
  } = usePointerReorder({
    itemIds: peopleIds,
    onReorder: (nextIds) => {
      void onReorderPeople?.(nextIds);
    },
    disabled: !canReorderPeople,
  });

  const modalOrderedPeople = (() => {
    const byId = new Map(people.map((p) => [p.id, p]));
    return reorderedPeopleIds
      .map((id) => byId.get(id))
      .filter((p): p is PortfolioPerson => Boolean(p));
  })();

  // Reset modal sub-states when modal closes
  useEffect(() => {
    if (!managerOpen) {
      setNewPersonName('');
      setNewPersonIcon(inferPersonIcon('', people.length));
      setIconManuallyPicked(false);
      setEditingPersonId(null);
      setEditingName('');
      setConfirmDeleteId(null);
      setErrorMsg('');
      setModalPinStep('closed');
      setModalPinInput('');
      setModalPinError('');
    }
  }, [managerOpen, people.length]);

  // Auto-focus modal PIN input on step change
  useEffect(() => {
    if (modalPinStep !== 'closed') {
      window.setTimeout(() => {
        modalPinInputRef.current?.focus();
      }, 40);
    }
  }, [modalPinStep]);

  // Auto-focus top-bar unlock input whenever prompt opens & not locked out
  useEffect(() => {
    if (unlockPromptOpen && !isLockedOut) {
      window.setTimeout(() => {
        unlockInputRef.current?.focus();
      }, 40);
    }
  }, [unlockPromptOpen, isLockedOut]);

  // High-precision 15.00.00 countdown ticker while locked out
  useEffect(() => {
    if (lockoutUntil <= 0) {
      setLockoutRemainingMs(0);
      return;
    }

    const tick = () => {
      const rem = lockoutUntil - Date.now();
      if (rem <= 0) {
        setLockoutRemainingMs(0);
        setLockoutUntil(0);
        setUnlockPinError('');
        setUnlockPinInput('');
        try {
          window.localStorage.removeItem(STORAGE_PIN_LOCK_UNTIL_KEY);
          window.localStorage.removeItem(STORAGE_PIN_FAILS_KEY);
        } catch {
          // ignore
        }
        return false;
      }
      setLockoutRemainingMs(rem);
      return true;
    };

    if (!tick()) return;
    const intervalId = window.setInterval(() => {
      if (!tick()) {
        window.clearInterval(intervalId);
      }
    }, 33);

    return () => window.clearInterval(intervalId);
  }, [lockoutUntil]);

  // Clear unlock prompt if mode stops being locked PIN
  useEffect(() => {
    if (privacyMode !== 'pin' || !isPortfolioHidden) {
      setUnlockPromptOpen(false);
      setUnlockPinInput('');
      setUnlockPinError('');
    }
  }, [privacyMode, isPortfolioHidden]);

  const persistLockoutState = (fails: number, until: number) => {
    try {
      if (fails > 0) {
        window.localStorage.setItem(STORAGE_PIN_FAILS_KEY, String(fails));
      } else {
        window.localStorage.removeItem(STORAGE_PIN_FAILS_KEY);
      }
      if (until > Date.now()) {
        window.localStorage.setItem(STORAGE_PIN_LOCK_UNTIL_KEY, String(until));
      } else {
        window.localStorage.removeItem(STORAGE_PIN_LOCK_UNTIL_KEY);
      }
    } catch {
      // ignore
    }
  };

  const handleEyeClick = () => {
    // 1. First-time (unset): Eye opens Kişi Portföyleri directly
    if (privacyMode === 'unset') {
      setManagerOpen(true);
      return;
    }

    // 2. Passwordless (none): Eye directly toggles hidden/shown
    if (privacyMode === 'none') {
      onSetPortfolioHidden(!isPortfolioHidden);
      return;
    }

    // 3. PIN-protected (pin)
    if (isPortfolioHidden) {
      if (unlockPromptOpen && unlockTarget === 'portfolio') {
        setUnlockPromptOpen(false);
        setUnlockPinInput('');
        setUnlockPinError('');
      } else {
        setUnlockTarget('portfolio');
        setUnlockPinInput('');
        setUnlockPinError('');
        setUnlockPromptOpen(true);
      }
    } else {
      onSetPortfolioHidden(true);
      setUnlockPromptOpen(false);
    }
  };

  const handlePencilClick = () => {
    // 1. First-time (unset): Pencil opens Kişi Portföyleri directly
    if (privacyMode === 'unset') {
      setManagerOpen(true);
      return;
    }

    // 2. Passwordless (none) or already unlocked: open Kişi Portföyleri directly
    if (privacyMode === 'none' || !isPortfolioHidden) {
      setManagerOpen(true);
      return;
    }

    // 3. PIN-protected and currently locked: require PIN first, then open Kişi Portföyleri
    if (unlockPromptOpen && unlockTarget === 'manager') {
      setUnlockPromptOpen(false);
      setUnlockPinInput('');
      setUnlockPinError('');
    } else {
      setUnlockTarget('manager');
      setUnlockPinInput('');
      setUnlockPinError('');
      setUnlockPromptOpen(true);
    }
  };

  const verifyUnlockPin = (candidate: string) => {
    if (isLockedOut) return;

    if (candidate.length !== 6) {
      setUnlockPinInput('');
      setUnlockPinError('6 haneli şifre gir');
      return;
    }

    if (candidate === privacyPin) {
      setFailedAttempts(0);
      setLockoutUntil(0);
      setLockoutRemainingMs(0);
      persistLockoutState(0, 0);
      setUnlockPinInput('');
      setUnlockPinError('');
      setUnlockPromptOpen(false);
      onSetPortfolioHidden(false);
      if (unlockTarget === 'manager') {
        setManagerOpen(true);
      }
      return;
    }

    // Wrong 6-digit PIN: track attempts, lock out for 15s on 3rd failure
    const nextFails = failedAttempts + 1;
    setUnlockPinInput('');
    if (nextFails >= 3) {
      const until = Date.now() + LOCKOUT_DURATION_MS;
      setFailedAttempts(0);
      setLockoutUntil(until);
      setLockoutRemainingMs(LOCKOUT_DURATION_MS);
      setUnlockPinError('');
      persistLockoutState(0, until);
    } else {
      const remainingTries = 3 - nextFails;
      setFailedAttempts(nextFails);
      setUnlockPinError(`Hatalı şifre (${remainingTries} hak)`);
      persistLockoutState(nextFails, 0);
    }
  };

  const handleUnlockInputChange = (raw: string) => {
    if (isLockedOut) return;
    const digitsOnly = raw.replace(/\D/g, '');
    if (digitsOnly.length > 6) {
      setUnlockPinInput('');
      setUnlockPinError('6 haneli şifre gir');
      return;
    }
    setUnlockPinInput(digitsOnly);
    if (unlockPinError) setUnlockPinError('');

    if (digitsOnly.length === 6) {
      verifyUnlockPin(digitsOnly);
    }
  };

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyUnlockPin(unlockPinInput);
  };

  // Modal PIN handlers (Create + 2-Step Change: Verify Old -> Enter New)
  const handleModalPinInputChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '');
    if (digitsOnly.length > 6) {
      setModalPinInput('');
      setModalPinError('6 haneli şifre gir');
      return;
    }
    setModalPinInput(digitsOnly);
    if (modalPinError) setModalPinError('');

    if (modalPinStep === 'verify_old' && digitsOnly.length === 6) {
      if (digitsOnly === privacyPin) {
        setModalPinInput('');
        setModalPinError('');
        setModalPinStep('enter_new');
      } else {
        setModalPinInput('');
        setModalPinError('Eski şifre hatalı');
      }
    }
  };

  const handleModalPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = modalPinInput.replace(/\D/g, '');
    if (clean.length !== 6) {
      setModalPinInput('');
      setModalPinError('6 haneli şifre gir');
      return;
    }

    if (modalPinStep === 'verify_old') {
      if (clean === privacyPin) {
        setModalPinInput('');
        setModalPinError('');
        setModalPinStep('enter_new');
      } else {
        setModalPinInput('');
        setModalPinError('Eski şifre hatalı');
      }
      return;
    }

    if (modalPinStep === 'create') {
      await onSetPrivacyPin(clean, true);
      setModalPinInput('');
      setModalPinError('');
      setModalPinStep('closed');
      return;
    }

    if (modalPinStep === 'enter_new') {
      await onSetPrivacyPin(clean, false);
      setModalPinInput('');
      setModalPinError('');
      setModalPinStep('closed');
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

  const showPersonTabs =
    privacyMode === 'none' || (privacyMode === 'pin' && !isPortfolioHidden);

  const modalPlaceholder =
    modalPinError ||
    (modalPinStep === 'create'
      ? '6 haneli şifre oluştur'
      : modalPinStep === 'verify_old'
      ? 'Eski 6 haneli şifreyi gir'
      : 'Yeni 6 haneli şifre oluştur');

  return (
    <>
      <section
        id="portfolio-person-bar"
        aria-label="Kişi Bazlı Portföy Seçimi ve Gizlilik"
        className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-[#1F293B] px-3 py-2.5 sm:px-4 sm:py-3"
      >
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-h-[38px]">
          {/* Leftmost: Discreet Minimal Eye Button */}
          <button
            id="btn-portfolio-privacy-eye"
            type="button"
            onClick={handleEyeClick}
            aria-label={isPortfolioHidden ? 'Görünümü aç' : 'Görünümü gizle'}
            title={isPortfolioHidden ? 'Görünümü aç' : 'Görünümü gizle'}
            className={`min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl border transition-colors shrink-0 cursor-pointer ${
              unlockPromptOpen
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

          {/* CENTER CONTENT — Depends on Privacy State & Unlock Prompt */}
          {unlockPromptOpen && privacyMode === 'pin' && isPortfolioHidden ? (
            <div
              id="portfolio-privacy-strip"
              className="flex-1 min-w-0 flex items-center gap-1.5"
            >
              {isLockedOut ? (
                <div
                  id="portfolio-pin-lockout"
                  className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-red-50/90 dark:bg-red-950/35 border border-red-300/80 dark:border-red-900/60 flex items-center justify-center gap-2 text-[13.5px] font-semibold text-[#DC2626] dark:text-[#FCA5A5]"
                >
                  <Clock className="w-4 h-4 shrink-0" />
                  <span className="hidden xs:inline">Bekleme</span>
                  <span className="font-num text-[14.5px] sm:text-[15px] tracking-wider">
                    {formatLockoutTimer(lockoutRemainingMs)}
                  </span>
                </div>
              ) : (
                <form
                  onSubmit={handleUnlockSubmit}
                  className="flex-1 min-w-0 flex items-center gap-1.5"
                >
                  <input
                    ref={unlockInputRef}
                    id="input-portfolio-pin"
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    maxLength={12}
                    value={unlockPinInput}
                    onChange={(e) => handleUnlockInputChange(e.target.value)}
                    placeholder={unlockPinError || '6 haneli şifreyi gir'}
                    className={`flex-1 min-w-0 h-10 px-3 py-1 rounded-xl bg-slate-50 dark:bg-[#0E141F] border text-sm sm:text-[15px] font-num font-semibold tracking-[0.26em] text-slate-900 dark:text-[#F1F5F9] placeholder:tracking-normal placeholder:font-sans placeholder:font-normal placeholder:text-[13px] focus:outline-none ${
                      unlockPinError
                        ? 'border-[#DC2626] dark:border-[#EF4444] placeholder:text-[#DC2626] dark:placeholder:text-[#EF4444]'
                        : 'border-slate-200 dark:border-[#263248] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:border-[#B88926] dark:focus:border-[#D4A853]'
                    }`}
                  />

                  <button
                    id="btn-confirm-portfolio-pin"
                    type="submit"
                    aria-label="Onayla"
                    className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl bg-[#0D9466] hover:bg-[#0B7F57] text-white transition-colors shrink-0 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => {
                  setUnlockPromptOpen(false);
                  setUnlockPinInput('');
                  setUnlockPinError('');
                }}
                aria-label="Vazgeç"
                className="min-w-[36px] min-h-[38px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C2538] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              {/* State A: First-Time (unset) — Prompt right after closed eye */}
              {privacyMode === 'unset' && (
                <button
                  type="button"
                  onClick={() => setManagerOpen(true)}
                  className="flex-1 min-w-0 min-h-[38px] px-2 text-left sm:text-center text-[13.5px] sm:text-sm font-medium text-slate-600 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white transition-colors truncate cursor-pointer"
                >
                  Portföy oluşturmak için göz ikonuna tıklayın
                </button>
              )}

              {/* State B: PIN-Protected & Locked — Discreet 2048 Best Score */}
              {privacyMode === 'pin' && isPortfolioHidden && (
                <div
                  id="portfolio-bar-2048-best"
                  className="flex-1 min-w-0 min-h-[38px] px-2 inline-flex items-center justify-center gap-1.5 text-[13.5px] sm:text-sm text-slate-700 dark:text-[#CBD5E1] select-none"
                >
                  <Trophy className="w-4 h-4 text-[#9E741D] dark:text-[#D4A853] shrink-0" />
                  <span className="truncate font-medium">
                    2048 En İyi{' '}
                    <strong className="font-num font-bold text-[#9E741D] dark:text-[#F5C542]">
                      ({best2048Score})
                    </strong>
                  </span>
                </div>
              )}

              {/* State C: Passwordless OR Unlocked PIN — Equal-Width Person Tabs with Visible Scrollbar */}
              {showPersonTabs && (
                <div
                  role="tablist"
                  aria-label="Kişiler"
                  className="grid grid-flow-col auto-cols-[minmax(96px,1fr)] sm:auto-cols-[minmax(112px,1fr)] gap-1.5 overflow-x-auto person-tabs-scroll min-w-0 flex-1 py-0.5"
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
                        className={`w-full min-w-0 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[13.5px] sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer border ${
                          active
                            ? 'bg-[#B88926]/12 dark:bg-[#D4A853]/15 border-[#B88926]/50 dark:border-[#D4A853]/50 text-[#8A5A00] dark:text-[#F5C542]'
                            : 'bg-slate-50/80 dark:bg-[#0E141F] border-slate-200/70 dark:border-[#1E293D] text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#161F30]'
                        }`}
                      >
                        {renderPersonIcon(
                          person.icon,
                          person.name,
                          index,
                          `w-4 h-4 shrink-0 ${
                            active
                              ? 'text-[#9E741D] dark:text-[#F5C542]'
                              : 'text-slate-500 dark:text-[#94A3B8]'
                          }`
                        )}
                        <span className="truncate">{person.name}</span>
                        {count > 0 && !isPortfolioHidden && (
                          <span
                            className={`font-num text-xs shrink-0 ${
                              active
                                ? 'text-[#8A5A00]/85 dark:text-[#F5C542]/85'
                                : 'text-slate-500 dark:text-[#94A3B8]'
                            }`}
                          >
                            ({count})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Right Side: Icon-Only Tümü (when person tabs shown & 2+ people) + Pencil (Always Right) */}
              <div className="flex items-center gap-1.5 shrink-0">
                {showPersonTabs && people.length > 1 && (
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

                <button
                  id="btn-manage-people"
                  type="button"
                  onClick={handlePencilClick}
                  aria-label="Kişi portföyleri"
                  title="Kişi Portföyleri"
                  className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-[#192132] dark:hover:bg-[#222D42] border border-slate-200/80 dark:border-[#243046] text-slate-600 hover:text-slate-900 dark:text-[#CBD5E1] dark:hover:text-white transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Kişi Portföyleri Modal */}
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
              {/* TOP: Equal-Width Şifre oluştur (or Şifre değiştir) & Şifresiz kullan Buttons */}
              <div className="pb-3.5 border-b border-slate-200/80 dark:border-[#1E293D]">
                {modalPinStep === 'closed' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      id="btn-modal-privacy-pin"
                      type="button"
                      onClick={() => {
                        setModalPinInput('');
                        setModalPinError('');
                        setModalPinStep(privacyMode === 'pin' ? 'verify_old' : 'create');
                      }}
                      className={`w-full h-11 px-3 rounded-xl border text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        privacyMode === 'pin'
                          ? 'bg-[#B88926]/12 dark:bg-[#D4A853]/15 border-[#B88926]/55 dark:border-[#D4A853]/55 text-[#8A5A00] dark:text-[#F5C542]'
                          : 'bg-[#B88926]/12 dark:bg-[#D4A853]/15 border-[#B88926]/45 dark:border-[#D4A853]/45 text-[#8A5A00] dark:text-[#F5C542] hover:bg-[#B88926]/20 dark:hover:bg-[#D4A853]/25'
                      }`}
                    >
                      <KeyRound className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {privacyMode === 'pin' ? 'Şifre değiştir' : 'Şifre oluştur'}
                      </span>
                    </button>

                    <button
                      id="btn-modal-privacy-none"
                      type="button"
                      onClick={async () => {
                        await onSetPrivacyPasswordless(
                          totalAssetCount > 0
                            ? false
                            : privacyMode === 'unset'
                            ? true
                            : isPortfolioHidden
                        );
                      }}
                      className={`w-full h-11 px-3 rounded-xl border text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        privacyMode === 'none'
                          ? 'bg-[#B88926]/12 dark:bg-[#D4A853]/15 border-[#B88926]/55 dark:border-[#D4A853]/55 text-[#8A5A00] dark:text-[#F5C542]'
                          : 'bg-slate-100 dark:bg-[#192132] border-slate-200/80 dark:border-[#263248] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-200/80 dark:hover:bg-[#222D42]'
                      }`}
                    >
                      <LockOpen className="w-4 h-4 shrink-0" />
                      <span className="truncate">Şifresiz kullan</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleModalPinSubmit} className="flex items-center gap-1.5">
                    <input
                      ref={modalPinInputRef}
                      id="input-modal-privacy-pin"
                      type={modalPinStep === 'verify_old' ? 'password' : 'text'}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      maxLength={12}
                      value={modalPinInput}
                      onChange={(e) => handleModalPinInputChange(e.target.value)}
                      placeholder={modalPlaceholder}
                      className={`flex-1 min-w-0 h-10 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0E141F] border text-sm font-num font-semibold tracking-[0.26em] text-slate-900 dark:text-[#F1F5F9] placeholder:tracking-normal placeholder:font-sans placeholder:font-normal placeholder:text-xs focus:outline-none ${
                        modalPinError
                          ? 'border-[#DC2626] dark:border-[#EF4444] placeholder:text-[#DC2626] dark:placeholder:text-[#EF4444]'
                          : 'border-slate-200 dark:border-[#263248] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:border-[#B88926] dark:focus:border-[#D4A853]'
                      }`}
                    />
                    <button
                      type="submit"
                      aria-label="Onayla"
                      className="w-10 h-10 inline-flex items-center justify-center rounded-xl bg-[#0D9466] hover:bg-[#0B7F57] text-white shrink-0 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalPinStep('closed');
                        setModalPinInput('');
                        setModalPinError('');
                      }}
                      aria-label="Vazgeç"
                      className="w-9 h-10 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </form>
                )}
              </div>

              {/* BOTTOM: Add New Person Form + Lucide Icon Selector (unchanged) */}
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
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                  <span>Kayıtlı Kişiler ({people.length})</span>
                  {canReorderPeople && (
                    <span className="text-[11px] text-slate-400 dark:text-[#8494AB]">
                      Sürükleyerek sırala
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {modalOrderedPeople.map((person, index) => {
                    const isEditing = editingPersonId === person.id;
                    const isConfirmingDelete = confirmDeleteId === person.id;
                    const count = assetCountByPerson[person.id] || 0;
                    const isPersonDragging = draggingPersonId === person.id;

                    return (
                      <div
                        key={person.id}
                        ref={canReorderPeople ? registerPersonRef(person.id) : undefined}
                        className={`rounded-xl border border-slate-200/80 dark:border-[#243046] bg-slate-50/70 dark:bg-[#0E141F] px-3 py-2.5 space-y-2 transition-colors ${
                          isPersonDragging
                            ? 'relative z-30 ring-2 ring-[#B88926] dark:ring-[#D4A853] shadow-2xl shadow-black/25 select-none'
                            : ''
                        }`}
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
                            {canReorderPeople && (
                              <button
                                type="button"
                                aria-label={`${person.name} sırasını sürükleyerek değiştir`}
                                title="Sıralamak için basılı tutup sürükleyin"
                                {...getPersonHandleProps(person.id)}
                                className="min-w-[28px] min-h-[36px] -ml-1 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#9E741D] dark:text-[#64748B] dark:hover:text-[#D4A853] touch-none select-none cursor-grab active:cursor-grabbing shrink-0"
                              >
                                <GripVertical className="w-4 h-4" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                if (wasPersonRecentlyDragged()) return;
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
                                <div className="text-[14.5px] font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                                  {person.name}
                                </div>
                                <div className="text-xs font-num text-slate-500 dark:text-[#94A3B8]">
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
            </div>
          </div>
        </div>
      )}
    </>
  );
};
