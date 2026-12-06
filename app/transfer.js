import { dateKey, restore, state } from './store.js';
import { esc, icon } from './ui.js';

const copyCache = 'fructose-restore-point-v1';
const copyKey = new URL('../restore-point', import.meta.url);

export function archiveFile() {
  const file = new File([JSON.stringify(state)], `果糖旅行存档-${dateKey()}.json`, { type: 'application/json' });
  if (file.size > 25000000) throw new Error('存档超过 25 MB');
  return file;
}

export async function readRestoreCopy() {
  const cache = await caches.open(copyCache);
  const copy = await cache.match(copyKey);
  return copy ? copy.text() : null;
}

export async function hasRestoreCopy() {
  const cache = await caches.open(copyCache);
  return (await cache.keys(copyKey)).length > 0;
}

let restoring = false;

export async function restoreWithCopy(backup) {
  if (restoring) throw new Error('正在恢复旅行存档');
  restoring = true;
  try {
    const cache = await caches.open(copyCache);
    const previous = await cache.match(copyKey);
    // Repeat if the current draft changes while the browser writes the copy.
    let snapshot;
    do {
      snapshot = JSON.stringify(state);
      await cache.put(copyKey, new Response(snapshot));
    } while (snapshot !== JSON.stringify(state));
    try {
      restore(backup);
    } catch (error) {
      if (previous) await cache.put(copyKey, previous);
      else await cache.delete(copyKey);
      throw error;
    }
  } finally {
    restoring = false;
  }
}

export function transferView(book, hasCopy, backup) {
  const row = (label, hint, action, symbol = 'archive') => `<button type="button" class="transfer-row" data-action="${action}">
    ${icon(symbol, 'transfer-row-symbol')}<span><strong>${label}</strong><small>${hint}</small></span>${icon('chevron-right')}</button>`;
  const last = backup?.last && new Date(backup.last).toLocaleString('zh-CN', { hour12: false });
  return `<div class="transfer-view">
    <header class="check-in-header"><a href="#settings" class="icon-btn" aria-label="返回" title="返回">${icon('arrow-left')}</a>
      <h1>存档备份与转移</h1></header>
    <div class="transfer-content">
      <div class="transfer-summary">${icon('luggage')}<div><h2>${esc(state.settings.name)}的旅行存档</h2>
        <p>${esc(book.label)} · ${Object.keys(state.lights).length} 个已记录词</p></div></div>
      <div class="transfer-sections">
        <section><h2>换设备</h2><div class="transfer-actions">
          ${row('发送到另一台设备', '发送网页和安卓都能恢复的旅行存档。', 'share-backup', 'plane')}
          ${row('从文件恢复', '选择网页或手机应用导出的 JSON 存档。', 'restore', 'download')}
        </div></section>
        <section><h2>备份</h2><div class="transfer-actions">
          ${row('导出旅行存档', '将进度、书签、票根和个人配图存为一份文件。', 'backup')}
          ${row('导出安卓旅行存档', '转到安卓版继续学习，含记录和收藏。', 'backup-android')}
          ${backup?.canChooseFolder ? row(backup.enabled ? '更换备份文件夹' : '选择备份文件夹',
            backup.enabled ? esc(backup.name) : '选择保存位置。导入旧存档请点「从文件恢复」。', 'backup-folder') :
            backup && !backup.enabled ? row('启用浏览器备份', '将最近一份备份保存到此浏览器。', 'backup-folder') : ''}
          ${backup?.enabled ? `<label class="transfer-row transfer-auto"><strong>自动备份</strong>
            <input type="checkbox" name="autoBackup" role="switch" ${backup.auto ? 'checked' : ''}></label>
            ${row('立即备份', esc(backup.error || (last ? `最近备份 · ${last}` : '尚未备份')), 'backup-now')}
            ${last ? row('恢复最近的备份', '预览最近保存的旅行存档。', 'restore-latest', 'download') : ''}` : ''}
          ${hasCopy ? row('找回恢复前的进度', '查看上一次恢复前的本机副本。', 'restore-copy', 'download') : ''}
        </div></section>
      </div>
    </div>
    <input type="file" id="restore-file" accept=".json,application/json" hidden>
  </div>`;
}
