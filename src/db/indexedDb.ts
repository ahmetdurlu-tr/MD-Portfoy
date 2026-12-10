import { DEFAULT_PORTFOLIO_PERSON, DEFAULT_SETTINGS } from '../data/assetCatalog';
import {
  AppSettings,
  LotRecord,
  PortfolioAssetRecord,
  PortfolioBackupPayload,
  PriceCacheRecord,
} from '../types/portfolio';

export const DB_NAME = 'varliklarim_portfolio_db';
export const DB_VERSION = 1;

export const STORES = {
  ASSETS: 'assets',
  LOTS: 'lots',
  PRICE_CACHE: 'priceCache',
  SETTINGS: 'settings',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

export function openPortfolioDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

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
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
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
  return runTx<PortfolioAssetRecord[]>(STORES.ASSETS, 'readonly', (store) => store.getAll());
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
    const index = lotStore.index('assetId');
    const req = index.getAllKeys(assetId);
    req.onsuccess = () => {
      for (const key of req.result) {
        lotStore.delete(key);
      }
    };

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

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ===================== LOTS =====================

export async function getAllLots(): Promise<LotRecord[]> {
  return runTx<LotRecord[]>(STORES.LOTS, 'readonly', (store) => store.getAll());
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
  if (!row?.value) {
    return { ...DEFAULT_SETTINGS };
  }
  const merged: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...row.value,
    enabledBaseUnits:
      Array.isArray(row.value.enabledBaseUnits) && row.value.enabledBaseUnits.length > 0
        ? row.value.enabledBaseUnits
        : DEFAULT_SETTINGS.enabledBaseUnits,
    portfolioPeople:
      Array.isArray(row.value.portfolioPeople) && row.value.portfolioPeople.length > 0
        ? row.value.portfolioPeople
        : [DEFAULT_PORTFOLIO_PERSON],
  };

  // One-time upgrade for existing local profiles to live source-based CPI inflation
  if (!row.value.inflationSourceMigrated) {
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

// ===================== JSON BACKUP / RESTORE =====================

export async function exportPortfolioBackup(): Promise<PortfolioBackupPayload> {
  const [settings, assets, lots, priceCache] = await Promise.all([
    getAppSettings(),
    getAllAssets(),
    getAllLots(),
    getAllPriceCache(),
  ]);

  return {
    schemaVersion: 1,
    app: 'VarliklarimPWA',
    exportedAt: new Date().toISOString(),
    settings,
    assets,
    lots,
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

  const data = raw as Partial<PortfolioBackupPayload>;
  if (!Array.isArray(data.assets) || !Array.isArray(data.lots)) {
    throw new Error('Yedek dosyasında varlık veya alım kayıtları eksik.');
  }

  // Basic record validation
  for (const a of data.assets) {
    if (!a.id || !a.symbol || !a.name) {
      throw new Error('Yedek dosyasındaki varlık kaydı bozuk.');
    }
  }
  for (const l of data.lots) {
    if (!l.id || !l.assetId || typeof l.quantity !== 'number' || !l.purchaseDate) {
      throw new Error('Yedek dosyasındaki parçalı alım kaydı bozuk.');
    }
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

    for (const a of data.assets!) {
      assetStore.put(a);
    }
    for (const l of data.lots!) {
      lotStore.put(l);
    }
    if (Array.isArray(data.priceCache)) {
      for (const c of data.priceCache) {
        if (c && c.key) cacheStore.put(c);
      }
    }
    if (data.settings && typeof data.settings === 'object') {
      settingsStore.put({
        key: 'app_settings',
        value: { ...DEFAULT_SETTINGS, ...data.settings },
      });
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return {
    assetsCount: data.assets.length,
    lotsCount: data.lots.length,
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
