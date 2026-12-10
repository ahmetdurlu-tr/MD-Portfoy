import { DEFAULT_PORTFOLIO_PERSON, DEFAULT_SETTINGS } from '../data/assetCatalog';
import {
  AppSettings,
  LotRecord,
  PortfolioAssetRecord,
  PortfolioBackupPayload,
  PortfolioPerson,
  PriceCacheRecord,
} from '../types/portfolio';
import {
  PRIMARY_DB_NAME,
  PRIMARY_DB_VERSION,
  PRIMARY_STORES,
  StorageDiagnosticsReport,
  buildDefaultMergedSettings,
  normalizeSettingsPartial,
  reconcilePortfolioRecords,
  scanAllStorageDiagnostics,
} from './legacyMigration';

export const DB_NAME = PRIMARY_DB_NAME;
export const DB_VERSION = PRIMARY_DB_VERSION;

export const STORES = PRIMARY_STORES;

let dbPromise: Promise<IDBDatabase> | null = null;

function ensureRequiredStores(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains(STORES.ASSETS)) {
    const assetStore = db.createObjectStore(STORES.ASSETS, { keyPath: 'id' });
    assetStore.createIndex('catalogId', 'catalogId', { unique: false });
    assetStore.createIndex('symbol', 'symbol', { unique: false });
  }

  if (!db.objectStoreNames.contains(STORES.LOTS)) {
    const lotStore = db.createObjectStore(STORES.LOTS, { keyPath: 'id' });
    lotStore.createIndex('assetId', 'assetId', { unique: false });
    lotStore.createIndex('purchaseDate', 'purchaseDate', { unique: false });
  }

  if (!db.objectStoreNames.contains(STORES.PRICE_CACHE)) {
    db.createObjectStore(STORES.PRICE_CACHE, { keyPath: 'key' });
  }

  if (!db.objectStoreNames.contains(STORES.SETTINGS)) {
    db.createObjectStore(STORES.SETTINGS, { keyPath: 'key' });
  }
}

function hasAllRequiredStores(db: IDBDatabase): boolean {
  return (
    db.objectStoreNames.contains(STORES.ASSETS) &&
    db.objectStoreNames.contains(STORES.LOTS) &&
    db.objectStoreNames.contains(STORES.PRICE_CACHE) &&
    db.objectStoreNames.contains(STORES.SETTINGS)
  );
}

function openWithVersion(version?: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request =
      typeof version === 'number' ? indexedDB.open(DB_NAME, version) : indexedDB.open(DB_NAME);

    request.onupgradeneeded = () => {
      ensureRequiredStores(request.result);
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Opens the primary IndexedDB database safely.
 * Resilient to VersionError (if a previous deploy created a higher schema version)
 * and never deletes or overwrites existing object stores or records.
 */
export function openPortfolioDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = (async () => {
    try {
      const db = await openWithVersion(DB_VERSION);
      if (hasAllRequiredStores(db)) {
        return db;
      }
      const nextVersion = db.version + 1;
      db.close();
      return await openWithVersion(nextVersion);
    } catch (err) {
      const isVersionErr =
        err instanceof DOMException
          ? err.name === 'VersionError'
          : Boolean(err && typeof err === 'object' && (err as { name?: string }).name === 'VersionError');

      if (!isVersionErr) {
        dbPromise = null;
        throw err;
      }

      // Existing DB has a higher version than DB_VERSION: open at its current version non-destructively
      const existingDb = await openWithVersion();
      if (hasAllRequiredStores(existingDb)) {
        return existingDb;
      }
      const upgradedVersion = existingDb.version + 1;
      existingDb.close();
      return await openWithVersion(upgradedVersion);
    }
  })().catch((err) => {
    dbPromise = null;
    throw err;
  });

  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openPortfolioDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

// ===================== ASSETS =====================

export async function getAllAssets(): Promise<PortfolioAssetRecord[]> {
  const raw = await runTx<unknown[]>(STORES.ASSETS, 'readonly', (store) => store.getAll());
  if (!Array.isArray(raw)) return [];
  return reconcilePortfolioRecords(raw, []).assets;
}

export async function putAsset(asset: PortfolioAssetRecord): Promise<void> {
  await runTx(STORES.ASSETS, 'readwrite', (store) => store.put(asset));
}

export async function deleteAssetWithLots(assetId: string): Promise<void> {
  const db = await openPortfolioDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORES.ASSETS, STORES.LOTS], 'readwrite');
    tx.objectStore(STORES.ASSETS).delete(assetId);

    const lotStore = tx.objectStore(STORES.LOTS);
    if (lotStore.indexNames.contains('assetId')) {
      const index = lotStore.index('assetId');
      const req = index.getAllKeys(assetId);
      req.onsuccess = () => {
        for (const key of req.result) {
          lotStore.delete(key);
        }
      };
    } else {
      const req = lotStore.getAll();
      req.onsuccess = () => {
        for (const row of req.result || []) {
          if (row && (row as LotRecord).assetId === assetId && (row as LotRecord).id) {
            lotStore.delete((row as LotRecord).id);
          }
        }
      };
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteMultipleAssetsWithLots(assetIds: string[]): Promise<void> {
  if (assetIds.length === 0) return;
  const db = await openPortfolioDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORES.ASSETS, STORES.LOTS], 'readwrite');
    const assetStore = tx.objectStore(STORES.ASSETS);
    const lotStore = tx.objectStore(STORES.LOTS);
    const hasIndex = lotStore.indexNames.contains('assetId');

    if (hasIndex) {
      const lotIndex = lotStore.index('assetId');
      for (const assetId of assetIds) {
        assetStore.delete(assetId);
        const req = lotIndex.getAllKeys(assetId);
        req.onsuccess = () => {
          for (const key of req.result) {
            lotStore.delete(key);
          }
        };
      }
    } else {
      const idSet = new Set(assetIds);
      for (const assetId of assetIds) {
        assetStore.delete(assetId);
      }
      const req = lotStore.getAll();
      req.onsuccess = () => {
        for (const row of req.result || []) {
          if (row && idSet.has((row as LotRecord).assetId) && (row as LotRecord).id) {
            lotStore.delete((row as LotRecord).id);
          }
        }
      };
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ===================== LOTS =====================

export async function getAllLots(): Promise<LotRecord[]> {
  const raw = await runTx<unknown[]>(STORES.LOTS, 'readonly', (store) => store.getAll());
  if (!Array.isArray(raw)) return [];
  return reconcilePortfolioRecords([], raw).lots;
}

export async function putLot(lot: LotRecord): Promise<void> {
  await runTx(STORES.LOTS, 'readwrite', (store) => store.put(lot));
}

export async function deleteLot(lotId: string): Promise<void> {
  await runTx(STORES.LOTS, 'readwrite', (store) => store.delete(lotId));
}

// ===================== PRICE CACHE =====================

export async function getAllPriceCache(): Promise<PriceCacheRecord[]> {
  return runTx<PriceCacheRecord[]>(STORES.PRICE_CACHE, 'readonly', (store) => store.getAll());
}

export async function getPriceCacheEntry(key: string): Promise<PriceCacheRecord | undefined> {
  return runTx<PriceCacheRecord | undefined>(STORES.PRICE_CACHE, 'readonly', (store) =>
    store.get(key)
  );
}

export async function putPriceCacheEntries(entries: PriceCacheRecord[]): Promise<void> {
  if (entries.length === 0) return;
  const db = await openPortfolioDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORES.PRICE_CACHE, 'readwrite');
    const store = tx.objectStore(STORES.PRICE_CACHE);
    for (const entry of entries) {
      store.put(entry);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ===================== SETTINGS =====================

export async function getAppSettings(): Promise<AppSettings> {
  const row = await runTx<{ key: string; value: Partial<AppSettings> } | undefined>(
    STORES.SETTINGS,
    'readonly',
    (store) => store.get('app_settings')
  );

  let rawSettingsValue: unknown = row?.value;

  // Fallback: if 'app_settings' does not exist, inspect all rows in SETTINGS store for legacy keys
  if (!rawSettingsValue) {
    const allRows = await runTx<unknown[]>(STORES.SETTINGS, 'readonly', (store) => store.getAll());
    if (Array.isArray(allRows) && allRows.length > 0) {
      let combined: Partial<AppSettings> = {};
      for (const item of allRows) {
        if (!item || typeof item !== 'object') continue;
        const obj = item as Record<string, unknown>;
        const candidate = obj.value && typeof obj.value === 'object' ? obj.value : obj;
        combined = { ...combined, ...normalizeSettingsPartial(candidate) };
      }
      if (Object.keys(combined).length > 0) {
        rawSettingsValue = combined;
      }
    }
  }

  if (!rawSettingsValue || typeof rawSettingsValue !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }

  const normalizedPartial = normalizeSettingsPartial(rawSettingsValue);
  const rawTyped = rawSettingsValue as Partial<AppSettings>;
  const merged: AppSettings = buildDefaultMergedSettings({
    ...rawTyped,
    ...normalizedPartial,
  });

  // One-time upgrade for existing local profiles to live source-based CPI inflation
  if (!rawTyped.inflationSourceMigrated) {
    merged.showInflation = true;
    merged.inflationMode = 'source';
    merged.inflationSourceMigrated = true;
    await saveAppSettings(merged).catch(() => {});
  }

  return merged;
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  await runTx(STORES.SETTINGS, 'readwrite', (store) =>
    store.put({ key: 'app_settings', value: settings })
  );
}

// ===================== NON-DESTRUCTIVE MIGRATION & DIAGNOSTICS =====================

async function putMergedRecordsNonDestructive(
  assetsToPut: PortfolioAssetRecord[],
  lotsToPut: LotRecord[],
  priceCacheToPut: PriceCacheRecord[],
  updatedSettings?: AppSettings
): Promise<void> {
  if (
    assetsToPut.length === 0 &&
    lotsToPut.length === 0 &&
    priceCacheToPut.length === 0 &&
    !updatedSettings
  ) {
    return;
  }
  const db = await openPortfolioDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [STORES.ASSETS, STORES.LOTS, STORES.PRICE_CACHE, STORES.SETTINGS],
      'readwrite'
    );
    const assetStore = tx.objectStore(STORES.ASSETS);
    const lotStore = tx.objectStore(STORES.LOTS);
    const cacheStore = tx.objectStore(STORES.PRICE_CACHE);
    const settingsStore = tx.objectStore(STORES.SETTINGS);

    for (const a of assetsToPut) assetStore.put(a);
    for (const l of lotsToPut) lotStore.put(l);
    for (const c of priceCacheToPut) {
      if (c && c.key) cacheStore.put(c);
    }
    if (updatedSettings) {
      settingsStore.put({ key: 'app_settings', value: updatedSettings });
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface HydratedPortfolioResult {
  assets: PortfolioAssetRecord[];
  lots: LotRecord[];
  settings: AppSettings;
  diagnostics: StorageDiagnosticsReport;
  migratedAssetsCount: number;
  migratedLotsCount: number;
  migratedSources: string[];
}

/**
 * Safely hydrates all portfolio records from IndexedDB, normalizes any legacy/partial schemas,
 * and non-destructively merges records discovered in legacy IndexedDB databases, extra stores,
 * or LocalStorage keys (never deletes or overwrites legacy storage).
 */
export async function hydrateAndMigratePortfolioStorage(): Promise<HydratedPortfolioResult> {
  const db = await openPortfolioDB();
  const [rawAssets, rawLots, initialSettings] = await Promise.all([
    runTx<unknown[]>(STORES.ASSETS, 'readonly', (store) => store.getAll()).catch(() => []),
    runTx<unknown[]>(STORES.LOTS, 'readonly', (store) => store.getAll()).catch(() => []),
    getAppSettings().catch(() => ({ ...DEFAULT_SETTINGS })),
  ]);

  const primaryReconciled = reconcilePortfolioRecords(
    Array.isArray(rawAssets) ? rawAssets : [],
    Array.isArray(rawLots) ? rawLots : [],
    initialSettings.portfolioPeople && initialSettings.portfolioPeople.length > 0
      ? initialSettings.portfolioPeople
      : [DEFAULT_PORTFOLIO_PERSON]
  );

  const diagnostics = await scanAllStorageDiagnostics(db);

  // Merge any missing legacy records non-destructively (deduplicated by ID)
  const assetById = new Map<string, PortfolioAssetRecord>(
    primaryReconciled.assets.map((a) => [a.id, a])
  );
  const lotById = new Map<string, LotRecord>(primaryReconciled.lots.map((l) => [l.id, l]));
  const peopleById = new Map<string, PortfolioPerson>(
    primaryReconciled.people.map((p) => [p.id, p])
  );

  const newAssetsToPersist: PortfolioAssetRecord[] = [];
  const newLotsToPersist: LotRecord[] = [];
  const newCacheToPersist: PriceCacheRecord[] = [];
  const migratedSources: string[] = [];
  let settingsMerged: AppSettings = {
    ...initialSettings,
    portfolioPeople: Array.from(peopleById.values()),
  };
  let settingsChanged =
    primaryReconciled.people.length !== (initialSettings.portfolioPeople?.length || 0);

  for (const source of diagnostics.legacySources) {
    let sourceContributed = false;

    for (const p of source.people) {
      if (p && p.id && p.name && !peopleById.has(p.id)) {
        peopleById.set(p.id, p);
        settingsChanged = true;
        sourceContributed = true;
      }
    }

    for (const a of source.assets) {
      if (!assetById.has(a.id)) {
        assetById.set(a.id, a);
        newAssetsToPersist.push(a);
        sourceContributed = true;
      }
    }

    for (const l of source.lots) {
      if (!lotById.has(l.id)) {
        lotById.set(l.id, l);
        newLotsToPersist.push(l);
        sourceContributed = true;
      }
    }

    if (source.priceCache.length > 0) {
      newCacheToPersist.push(...source.priceCache);
    }

    if (source.settingsPartial && primaryReconciled.assets.length === 0) {
      const mergedWatchlist = Array.from(
        new Set([
          ...(settingsMerged.watchedAssetIds || []),
          ...(source.settingsPartial.watchedAssetIds || []),
        ])
      );
      settingsMerged = buildDefaultMergedSettings({
        ...source.settingsPartial,
        ...settingsMerged,
        watchedAssetIds: mergedWatchlist,
        portfolioPeople: Array.from(peopleById.values()),
      });
      settingsChanged = true;
    }

    if (sourceContributed) {
      migratedSources.push(source.sourceLabel);
    }
  }

  // Re-run reconciliation on the merged set so every asset/lot/person cross-reference is guaranteed valid
  const finalReconciled = reconcilePortfolioRecords(
    Array.from(assetById.values()),
    Array.from(lotById.values()),
    Array.from(peopleById.values())
  );

  // Persist any newly migrated or repaired records safely into primary DB without touching legacy sources
  const finalAssetMap = new Map(finalReconciled.assets.map((a) => [a.id, a]));
  const finalLotMap = new Map(finalReconciled.lots.map((l) => [l.id, l]));

  if (primaryReconciled.repairedCount > 0 || finalReconciled.repairedCount > 0) {
    for (const a of finalAssetMap.values()) {
      if (!newAssetsToPersist.some((x) => x.id === a.id)) {
        newAssetsToPersist.push(a);
      }
    }
    for (const l of finalLotMap.values()) {
      if (!newLotsToPersist.some((x) => x.id === l.id)) {
        newLotsToPersist.push(l);
      }
    }
  }

  settingsMerged = {
    ...settingsMerged,
    portfolioPeople: finalReconciled.people,
  };

  if (
    newAssetsToPersist.length > 0 ||
    newLotsToPersist.length > 0 ||
    newCacheToPersist.length > 0 ||
    settingsChanged
  ) {
    await putMergedRecordsNonDestructive(
      newAssetsToPersist,
      newLotsToPersist,
      newCacheToPersist,
      settingsChanged ? settingsMerged : undefined
    ).catch(() => {});
  }

  const migratedAssetsCount = migratedSources.length > 0
    ? finalReconciled.assets.length - primaryReconciled.assets.length
    : 0;
  const migratedLotsCount = migratedSources.length > 0
    ? finalReconciled.lots.length - primaryReconciled.lots.length
    : 0;

  return {
    assets: finalReconciled.assets,
    lots: finalReconciled.lots,
    settings: settingsMerged,
    diagnostics,
    migratedAssetsCount: Math.max(0, migratedAssetsCount),
    migratedLotsCount: Math.max(0, migratedLotsCount),
    migratedSources,
  };
}

export async function getStorageDiagnostics(): Promise<StorageDiagnosticsReport> {
  const db = await openPortfolioDB().catch(() => null);
  return scanAllStorageDiagnostics(db);
}

// ===================== JSON BACKUP / RESTORE =====================

export async function exportPortfolioBackup(includeLegacySources = false): Promise<PortfolioBackupPayload> {
  const [settings, rawAssets, rawLots, priceCache] = await Promise.all([
    getAppSettings(),
    getAllAssets(),
    getAllLots(),
    getAllPriceCache(),
  ]);

  let finalAssets = rawAssets;
  let finalLots = rawLots;
  let finalPeople = settings.portfolioPeople || [DEFAULT_PORTFOLIO_PERSON];

  if (includeLegacySources) {
    const diag = await getStorageDiagnostics();
    const extraAssets: PortfolioAssetRecord[] = [];
    const extraLots: LotRecord[] = [];
    const extraPeople: PortfolioPerson[] = [];
    for (const src of diag.legacySources) {
      extraAssets.push(...src.assets);
      extraLots.push(...src.lots);
      extraPeople.push(...src.people);
    }
    const combined = reconcilePortfolioRecords(
      [...rawAssets, ...extraAssets],
      [...rawLots, ...extraLots],
      [...finalPeople, ...extraPeople]
    );
    finalAssets = combined.assets;
    finalLots = combined.lots;
    finalPeople = combined.people;
  }

  return {
    schemaVersion: 1,
    app: 'VarliklarimPWA',
    exportedAt: new Date().toISOString(),
    settings: {
      ...settings,
      portfolioPeople: finalPeople,
    },
    assets: finalAssets,
    lots: finalLots,
    priceCache,
  };
}

export async function importPortfolioBackup(raw: unknown): Promise<{
  assetsCount: number;
  lotsCount: number;
}> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Geçersiz yedek dosyası formatı.');
  }

  const data = raw as Record<string, unknown>;
  const rawAssets = Array.isArray(data.assets)
    ? data.assets
    : Array.isArray(data.investments)
    ? data.investments
    : Array.isArray(data.holdings)
    ? data.holdings
    : Array.isArray(raw)
    ? raw
    : null;
  const rawLots = Array.isArray(data.lots)
    ? data.lots
    : Array.isArray(data.transactions)
    ? data.transactions
    : Array.isArray(data.purchases)
    ? data.purchases
    : [];

  if (!rawAssets && rawLots.length === 0) {
    throw new Error('Yedek dosyasında varlık veya alım kayıtları eksik.');
  }

  const normalizedSettingsPartial =
    data.settings && typeof data.settings === 'object'
      ? normalizeSettingsPartial(data.settings)
      : {};
  const basePeople =
    normalizedSettingsPartial.portfolioPeople && normalizedSettingsPartial.portfolioPeople.length > 0
      ? normalizedSettingsPartial.portfolioPeople
      : [DEFAULT_PORTFOLIO_PERSON];

  const reconciled = reconcilePortfolioRecords(rawAssets || [], rawLots, basePeople);

  if (reconciled.assets.length === 0 && reconciled.lots.length === 0) {
    throw new Error('Yedek dosyasında geçerli varlık veya alım kaydı bulunamadı.');
  }

  const db = await openPortfolioDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [STORES.ASSETS, STORES.LOTS, STORES.PRICE_CACHE, STORES.SETTINGS],
      'readwrite'
    );

    const assetStore = tx.objectStore(STORES.ASSETS);
    const lotStore = tx.objectStore(STORES.LOTS);
    const cacheStore = tx.objectStore(STORES.PRICE_CACHE);
    const settingsStore = tx.objectStore(STORES.SETTINGS);

    assetStore.clear();
    lotStore.clear();

    for (const a of reconciled.assets) {
      assetStore.put(a);
    }
    for (const l of reconciled.lots) {
      lotStore.put(l);
    }
    if (Array.isArray(data.priceCache)) {
      for (const c of data.priceCache) {
        if (c && typeof c === 'object' && (c as PriceCacheRecord).key) {
          cacheStore.put(c);
        }
      }
    }
    if (data.settings && typeof data.settings === 'object') {
      const mergedSettings = buildDefaultMergedSettings({
        ...(data.settings as Partial<AppSettings>),
        ...normalizedSettingsPartial,
        portfolioPeople: reconciled.people,
      });
      settingsStore.put({
        key: 'app_settings',
        value: mergedSettings,
      });
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return {
    assetsCount: reconciled.assets.length,
    lotsCount: reconciled.lots.length,
  };
}

export async function clearAllPortfolioData(): Promise<void> {
  const db = await openPortfolioDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORES.ASSETS, STORES.LOTS], 'readwrite');
    tx.objectStore(STORES.ASSETS).clear();
    tx.objectStore(STORES.LOTS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
