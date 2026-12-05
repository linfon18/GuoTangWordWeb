import { artPath, baseGroups, baseWords, json, mediaIndex, packPath, reviewArtKey, url, wordCardArt, wordFiles } from './data.js';
import { terrain } from './travel.js';
import { kittenVoiceFiles } from './kitten-voice.js';

const library = 'fructose-library-v1';
const common = [
  ...kittenVoiceFiles,
  'app/tts-worker.js', 'assets/tts/flite.wasm', 'assets/tts/wasi/debug.js', 'assets/tts/wasi/fd.js',
  'assets/tts/wasi/fs_mem.js', 'assets/tts/wasi/fs_opfs.js', 'assets/tts/wasi/index.js',
  'assets/tts/wasi/strace.js', 'assets/tts/wasi/wasi.js', 'assets/tts/wasi/wasi_defs.js',
  'data/meanings.json', 'data/word-art.json', 'data/widget-phonetics.json', 'data/widget-lessons.json',
  'data/Curriculum/2025.json', 'data/Curriculum/appendices.json', 'data/Curriculum/exam-sources.json',
  'data/Audio-packs.json', 'data/Art-packs.json', 'data/ArtFull-packs.json', 'data/review-art.json',
  'assets/Art/guide-mail.webp', 'assets/Art/journal-counter.webp'
];

export function startOffline() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(url('sw.js')).catch(console.error);
}

export async function offlineBooks() {
  if (!('caches' in window)) return [];
  const cache = await caches.open(library);
  const marker = await cache.match(url('data/offline-books'));
  return marker ? marker.json() : [];
}

export async function missingOfflineVoice() {
  const cache = await caches.open(library);
  const present = await Promise.all(kittenVoiceFiles.map(name => cache.match(url(name))));
  return kittenVoiceFiles.filter((_, index) => !present[index]);
}

export async function requiredFiles(book) {
  const [locations, words, illustrations, originals, recordings, reviewPictures] = await Promise.all([
    baseGroups(book), baseWords(book), mediaIndex('Art'), mediaIndex('ArtFull'), mediaIndex('Audio'), json('data/review-art.json')
  ]);
  const files = new Set([...common, `data/books/${book}/index.json`, artPath(`jacket-${book}`)]);
  function addArt(key) {
    if (!key) return;
    if (key.includes('/')) {
      if (illustrations.index[key]) files.add(packPath('Art', illustrations.index[key][0]));
      if (originals.index[key]) files.add(packPath('ArtFull', originals.index[key][0]));
    } else {
      files.add(artPath(key));
    }
  }
  const map = { primary: 'board-01', junior: 'map-junior', senior: 'board-senior', cet4: 'map-cet4',
    cet6: 'map-cet6', '01': 'cover', ielts: 'scene-ielts', toefl: 'scene-toefl', postgrad: 'scene-postgrad',
    tem8: 'cet6-22' };
  addArt(map[book]);
  for (let sheet = 0; sheet < Math.ceil(locations.length / 5); sheet++) addArt(terrain(book, sheet));
  wordFiles(book, locations).forEach(file => files.add(file));
  locations.forEach(group => addArt(group.art));
  words.forEach(word => {
    addArt(wordCardArt(word));
    addArt(reviewArtKey(word, reviewPictures));
    for (const type of ['term', 'example', 'review']) {
      const recorded = recordings.index[`${word.sourceId || word.id}-${type}`];
      if (recorded) files.add(packPath('Audio', recorded[0]));
    }
  });
  for (const actor of new Set(['G', ...words.map(word => word.actor).filter(actor => /^[GPS]$/.test(actor))])) {
    for (const pose of ['idle', 'listen', 'correct', 'retry']) files.add(`assets/Motion/${actor}-${pose}.webp`);
  }
  if (book === '01') {
    for (let index = 1; index <= 25; index += 5) addArt(`01-${String(index).padStart(2, '0')}`);
  }
  return [...files];
}

export async function completeLibrary(only = null) {
  const manifest = await json('data/offline-all.json');
  const files = only ? manifest.filter(file => only.includes(file.name)) : manifest;
  return { files: files.map(file => file.name), bytes: files.reduce((sum, file) => sum + file.bytes, 0) };
}

async function cacheForOffline(cache, address, path, signal) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let response;
    try {
      response = await fetch(address, { signal, cache: 'no-store' });
      if (response.ok) {
        await cache.put(address, response);
        return;
      }
    } catch (error) {
      if (signal.aborted || !(error instanceof TypeError)) throw error;
    }
    if (response && !response.ok && response.status < 500 && response.status !== 429) {
      throw new Error(`下载失败（${response.status}）：${path}`);
    }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
  }
  throw new Error(`多次下载失败：${path}`);
}

export async function downloadBook(book, onProgress, signal, files = null) {
  if (!('serviceWorker' in navigator) || !('caches' in window)) throw new Error('此地址不支持离线下载，请使用 HTTPS');
  if (!(await navigator.serviceWorker.getRegistration(url('./')))?.active) throw new Error('离线服务正在启动，请重试');
  const paths = files || await requiredFiles(book);
  const cache = await caches.open(library);
  let completed = 0;
  let cursor = 0;
  let failure;
  const run = async () => {
    while (cursor < paths.length && !failure && !signal.aborted) {
      const path = paths[cursor++];
      try {
        const file = url(path);
        if (!await cache.match(file)) {
          await cacheForOffline(cache, file, path, signal);
        }
        onProgress(++completed, paths.length);
      } catch (error) {
        failure ||= error;
      }
    }
  };
  await Promise.all(Array.from({ length: 2 }, run));
  if (failure || signal.aborted) throw failure || new Error('下载已取消');
  if (book === 'voice') return;
  const books = book === 'all' ? ['all'] : [...new Set([...(await offlineBooks()), book])];
  await cache.put(url('data/offline-books'), new Response(JSON.stringify(books),
    { headers: { 'Content-Type': 'application/json' } }));
}

export async function clearOffline() {
  await caches.delete(library);
}
