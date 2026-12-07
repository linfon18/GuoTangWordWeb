import { archiveFile } from './transfer.js';

const databaseName = 'fructose-backup-destination-v1';
const automaticFileName = '果糖旅行存档-自动备份.json';
const pickerOptions = { mode: 'readwrite' };
let pending = Promise.resolve();

function backupStore(mode, command) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('backup');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction('backup', mode);
      const result = command(transaction.objectStore('backup'));
      transaction.oncomplete = () => {
        database.close();
        resolve(result.result);
      };
      transaction.onabort = () => {
        database.close();
        reject(transaction.error || new Error('浏览器备份未保存'));
      };
    };
  });
}

const read = () => backupStore('readonly', store => store.get('destination'));
const put = value => backupStore('readwrite', store => store.put(value, 'destination'));

function runBackupOperation(operation) {
  const result = pending.then(operation);
  pending = result.catch(() => {});
  return result;
}

export async function backupStatus() {
  const destination = await read();
  return {
    canChooseFolder: typeof window.showDirectoryPicker === 'function',
    enabled: Boolean(destination),
    name: destination?.folder?.name || '此浏览器',
    auto: destination?.auto ?? true,
    last: destination?.last,
    error: destination?.error
  };
}

export async function chooseBackupDestination() {
  const folder = typeof window.showDirectoryPicker === 'function'
    ? await window.showDirectoryPicker(pickerOptions) : null;
  return runBackupOperation(async () => {
    const previous = await read();
    const sameFolder = folder && previous?.folder && await folder.isSameEntry(previous.folder);
    const destination = sameFolder ? { ...previous, folder } : { folder, auto: true };
    await put(await writeBackup(destination, true));
  });
}

export function setAutomaticBackup(auto) {
  return runBackupOperation(async () => {
    const destination = await read();
    if (destination) await put({ ...destination, auto });
  });
}

async function writeBackup(destination, manual) {
  const file = archiveFile();
  const snapshot = await file.text();
  if (!manual && snapshot === destination.snapshot && !destination.error) return null;
  const { folder } = destination;
  const slot = destination.slot === 0 ? 1 : 0;
  const activeFile = `果糖旅行存档-${slot === 0 ? 'A' : 'B'}.json`;
  if (folder) {
    if (await folder.queryPermission(pickerOptions) !== 'granted') throw new Error('请重新选择备份文件夹');
    const target = await folder.getFileHandle(activeFile, { create: true });
    const writable = await target.createWritable();
    try {
      await writable.write(file);
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => {});
      throw error;
    }
    const written = await target.getFile();
    if (written.size !== file.size || await written.text() !== snapshot) throw new Error('备份写入后校验失败');
  }
  return { ...destination, last: Date.now(), error: '', snapshot, slot, activeFile };
}

export function backupNow(manual) {
  return runBackupOperation(async () => {
    const destination = await read();
    if (!destination || (!manual && !destination.auto)) return;
    try {
      const updated = await writeBackup(destination, manual);
      if (updated) await put(updated);
    } catch (error) {
      if (!manual) await put({ ...destination, error: error.message || '自动备份失败' });
      throw error;
    }
  });
}

export async function readLatestBackup() {
  await pending;
  const destination = await read();
  if (!destination?.last) return null;
  if (!destination.folder) return destination.snapshot;
  const target = await destination.folder.getFileHandle(destination.activeFile || automaticFileName);
  const file = await target.getFile();
  if (file.size > 25000000) throw new Error('存档超过 25 MB');
  return file.text();
}
