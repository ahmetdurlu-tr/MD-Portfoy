import { Capacitor, registerPlugin } from '@capacitor/core';

export interface BackupSaveResult {
  saved: boolean;
  cancelled?: boolean;
  fileName?: string;
  location?: string;
}

export interface BackupOpenResult {
  cancelled: boolean;
  fileName?: string;
  content?: string;
}

interface NativeBackupFilePlugin {
  downloadBackup(options: { filename: string; content: string }): Promise<BackupSaveResult>;
  saveBackupAs(options: { filename: string; content: string }): Promise<BackupSaveResult>;
  openBackupFile(): Promise<BackupOpenResult>;
}

const BackupFileNative = registerPlugin<NativeBackupFilePlugin>('BackupFile');

interface FilePickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface FileSystemWritable {
  write(data: string | Blob): Promise<void>;
  close(): Promise<void>;
}

interface FileSystemFileHandleLike {
  name?: string;
  createWritable(): Promise<FileSystemWritable>;
  getFile(): Promise<File>;
}

interface WindowWithFilePickers extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: FilePickerAcceptType[];
  }) => Promise<FileSystemFileHandleLike>;
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: FilePickerAcceptType[];
  }) => Promise<FileSystemFileHandleLike[]>;
}

function triggerBrowserDownload(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Direct quick download to the device's Downloads folder.
 */
export async function downloadBackupFile(
  fileName: string,
  content: string,
): Promise<BackupSaveResult> {
  if (Capacitor.isNativePlatform()) {
    try {
      return await BackupFileNative.downloadBackup({ filename: fileName, content });
    } catch {
      // Fall through to Save As or browser download if native plugin is unavailable
    }
  }

  triggerBrowserDownload(fileName, content);
  return {
    saved: true,
    cancelled: false,
    fileName,
    location: `İndirilenler / ${fileName}`,
  };
}

/**
 * Save As: prompts the user to pick a target folder and file name.
 * - On Android APK: opens Android's native Storage Access Framework folder/file picker.
 * - On Desktop browsers: opens the OS "Save As" dialog via showSaveFilePicker.
 * - On mobile browsers without showSaveFilePicker: tries Share sheet, else downloads.
 */
export async function saveBackupFileAs(
  fileName: string,
  content: string,
): Promise<BackupSaveResult> {
  if (Capacitor.isNativePlatform()) {
    try {
      return await BackupFileNative.saveBackupAs({ filename: fileName, content });
    } catch {
      // Fall through below
    }
  }

  const win = window as WindowWithFilePickers;
  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: fileName,
        types: [
          {
            description: 'MD Portföy JSON Yedeği',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      const chosenName = handle.name || fileName;
      return {
        saved: true,
        cancelled: false,
        fileName: chosenName,
        location: chosenName,
      };
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return { saved: false, cancelled: true };
      }
      // Fall through if blocked in iframe/context
    }
  }

  if (typeof navigator.share === 'function') {
    try {
      const shareFile = new File([content], fileName, { type: 'application/json' });
      if (!navigator.canShare || navigator.canShare({ files: [shareFile] })) {
        await navigator.share({
          title: fileName,
          files: [shareFile],
        });
        return {
          saved: true,
          cancelled: false,
          fileName,
          location: fileName,
        };
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return { saved: false, cancelled: true };
      }
    }
  }

  triggerBrowserDownload(fileName, content);
  return {
    saved: true,
    cancelled: false,
    fileName,
    location: `İndirilenler / ${fileName}`,
  };
}

/**
 * Opens a native folder/file picker to select a JSON backup file.
 * Returns null if the environment should fall back to an <input type="file" /> element.
 */
export async function pickBackupFileWithDialog(): Promise<BackupOpenResult | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      return await BackupFileNative.openBackupFile();
    } catch {
      return null;
    }
  }

  const win = window as WindowWithFilePickers;
  if (typeof win.showOpenFilePicker === 'function') {
    try {
      const handles = await win.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'MD Portföy JSON Yedeği',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      const handle = handles?.[0];
      if (!handle) return { cancelled: true };
      const file = await handle.getFile();
      const content = await file.text();
      return {
        cancelled: false,
        fileName: file.name,
        content,
      };
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return { cancelled: true };
      }
      return null;
    }
  }

  return null;
}
