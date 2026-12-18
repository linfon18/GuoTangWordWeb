import { familiarityKey, personalStationLabels, state, wordNotes } from './store.js';

const requests = new Map();
const packRequests = new Map();
const imageSessions = new WeakMap();
const base = new URL('../', import.meta.url);
export const url = path => new URL(path, base).href;

export function json(path) {
  if (!requests.has(path)) {
    const task = fetch(url(path)).then(response => {
      if (!response.ok) throw new Error(path);
      return response.json();
    }).catch(error => {
      requests.delete(path);
      throw error;
    });
    requests.set(path, task);
  }
  return requests.get(path);
}

export const books = () => json('data/books.json');
export const atlas = () => json('data/atlas.json');

export function wordPhonetic(table, word) {
  const term = word.term.trim();
  for (const key of [`${word.sourceId || word.id}|${term}`, term, term.toLowerCase()]) {
    if (Object.hasOwn(table, key)) return table[key];
  }
  return '';
}

export function catalogMeaning(word, meanings) {
  const basic = `${word.pos || ''} ${word.meaning || ''}`.trim();
  const extra = word.id.startsWith('user-') ? '' : meanings[word.term];
  return extra && extra !== basic ? [basic, extra].filter(Boolean).join('\n') : basic;
}

export function groupPath(book, index) {
  return `data/books/${book}/${Math.floor(index / 20)}.json`;
}

export function wordFiles(book, stations) {
  const shards = new Set(stations.flatMap((station, index) => station.shards || [Math.floor(index / 20)]));
  return [...shards].map(shard => `data/books/${book}/${shard}.json`);
}

export const personalWordID = word => `personal-${familiarityKey(word)}`;

function customWords(includeRemoved = false) {
  const words = new Map();
  for (const word of Object.values(state.saved).concat(Object.values(state.custom))) {
    const id = personalWordID(word);
    words.set(id, { ...word, id, sourceId: word.sourceId || word.id,
      sourceBook: word.sourceBook || word.book, book: 'custom' });
  }
  const archive = state.androidCustom;
  if (!archive) return [...words.values()];
  const byNativeID = new Map([...words.values()].map(word => [word.sourceId, word]));
  if (includeRemoved) {
    for (const word of archive.retired) {
      if (!byNativeID.has(word.id)) byNativeID.set(word.id, word);
    }
  }
  const order = new Set([...archive.order, ...byNativeID.keys()]);
  return [...order].map(id => byNativeID.get(id)).filter(Boolean);
}

export function baseGroups(book) {
  return json(`data/books/${book}/index.json`);
}

export function customGroups(words) {
  const result = [];
  for (let start = 0; start < words.length; start += 25) {
    const id = result.length + 1;
    const terms = words.slice(start, start + 25);
    result.push({ id, ...personalStationLabels,
      count: terms.length, words: terms.map(word => word.id), terms: terms.map(word => word.term).join(' '),
      art: 'jacket-custom', shards: [] });
  }
  return result;
}

export function editedGroups(original, changes, { includeRemoved = false } = {}) {
  if (!changes?.extras.length && !changes?.removed.length) return original;
  const result = original.slice();
  const removed = new Set(changes.removed);
  for (let index = 0; index < changes.extras.length;) {
    let group = result.at(-1);
    if (!group || group.words.length >= 25) {
      group = { id: (group?.id || 0) + 1, ...personalStationLabels,
        words: [], terms: '', art: 'jacket-custom', shards: [] };
      result.push(group);
    }
    const batch = changes.extras.slice(index, index + 25 - group.words.length);
    const words = group.words.concat(batch.map(word => word.id));
    result[result.length - 1] = { ...group, words, count: words.length,
      terms: [group.terms, ...batch.map(word => word.term)].filter(Boolean).join(' ') };
    index += batch.length;
  }
  if (includeRemoved) return result;
  return result.map(group => {
    const words = group.words.filter(id => !removed.has(id));
    return words.length === group.words.length ? group : { ...group, words, count: words.length };
  });
}

export async function groups(book, options) {
  const changes = state.bookChanges[book];
  if (book !== 'custom') return editedGroups(await baseGroups(book), changes, options);
  const retired = state.androidCustom?.retired || [];
  return editedGroups(customGroups(customWords(true)), {
    extras: changes?.extras || [], removed: [...(changes?.removed || []), ...retired.map(word => word.id)]
  }, options);
}

export function reviewStation(stations, draft) {
  if (draft.reviewChapter) {
    return stations.find(row => row.id === draft.reviewChapter) || stations[0];
  }
  const first = draft.receiptWords?.[0] || draft.queue[0];
  return stations.find(row => row.words.includes(first?.id)) || stations[0];
}

export async function wordsAt(book, station, stations = null) {
  const collection = stations || await groups(book);
  const index = collection.findIndex(group => String(group.id) === String(station));
  if (index === -1) throw new Error('没有找到这一站');
  const group = collection[index];
  const pages = group.shards
    ? group.shards.map(shard => `data/books/${book}/${shard}.json`)
    : [groupPath(book, index)];
  const words = book === 'custom' ? customWords(true) : (await Promise.all(pages.map(json))).flat();
  words.push(...(state.bookChanges[book]?.extras || []));
  const byId = new Map(words.map(word => [word.id, word]));
  return { group, words: group.words.map(id => byId.get(id)).filter(Boolean), collection, index, byId };
}

async function originalWord(word, book) {
  const source = word.sourceBook || word.book || book;
  const id = word.sourceId || word.id;
  if (!source || source === 'custom' || typeof id !== 'string' || id.startsWith('user-')) return;
  if (!(await books()).some(entry => entry.id === source)) return;
  const stations = await baseGroups(source);
  const station = stations.find(row => row.words.includes(id));
  if (!station) return;
  const { byId } = await wordsAt(source, station.id, stations);
  const original = byId.get(id);
  if (original?.term === word.term) return original;
}

export async function completeWordNotes(word, book) {
  const notes = wordNotes(word);
  if (['page', 'juniorPage', 'caption', 'usage'].some(key => Object.hasOwn(notes, key))) return notes;
  const original = await originalWord(word, book).catch(() => null);
  return original ? { ...wordNotes(original), ...notes } : notes;
}

export async function baseWords(book, { signal } = {}) {
  if (book === 'custom') return customWords();
  const locations = await baseGroups(book);
  const files = wordFiles(book, locations);
  const pages = signal ? [] : await Promise.all(files.map(json));
  if (signal) {
    for (let position = 0; position < files.length; position += 5) {
      const batch = await Promise.all(files.slice(position, position + 5).map(async file => {
        if (requests.has(file)) return requests.get(file);
        const response = await fetch(url(file), { signal });
        if (!response.ok) throw new Error(file);
        return response.json();
      }));
      pages.push(...batch);
    }
  }
  return [...new Map(pages.flat().map(word => [word.id, word])).values()];
}

export async function allWords(book, { includeRemoved = false, signal } = {}) {
  const original = book === 'custom' ? customWords(includeRemoved) : await baseWords(book, { signal });
  const changes = state.bookChanges[book];
  if (!changes) return original;
  const words = original.concat(changes.extras);
  if (includeRemoved) return words;
  const removed = new Set(changes.removed);
  return words.filter(word => !removed.has(word.id));
}

const standaloneArtAliases = {
  'board-01': 'jacket-01',
  'board-cet4': 'jacket-cet4',
  'board-cet6': 'jacket-cet6',
  'board-junior': 'jacket-junior',
  'board-senior': 'jacket-senior',
  'guide-cabin': 'guide-travel-walk',
  'guide-departure': 'guide-travel-walk',
  'guide-flight-pilot': 'guide-travel-walk',
  'guide-mail': 'guide-travel-walk',
  'junior-13': 'junior-13-horns',
  'pin-P-horns': 'portrait-P-upright',
  'post-office': 'journal-counter',
  'terrain-01': 'route-01',
  'terrain-arcade': 'route-cet4',
  'terrain-cet4': 'route-cet4',
  'terrain-cet6': 'route-cet6',
  'terrain-junior': 'route-junior',
  'terrain-marsh': 'route-junior',
  'terrain-observatory': 'route-tem8',
  'terrain-orchard': 'route-primary',
  'terrain-senior': 'route-senior'
};

export function artPath(key) {
  const name = Object.hasOwn(standaloneArtAliases, key) ? standaloneArtAliases[key] : key;
  return /^drawing-[\w-]+$/.test(key) ? state.pictures[key] || 'assets/Art/jacket-custom.webp'
    : `assets/Art/${name}.webp`;
}

export function wordCardArt(word) {
  const key = word.art ?? word.sourceId ?? word.id;
  return key === 'jacket-custom' || key.startsWith('user-') ? '' : key;
}

export async function readLocalPhoto(file, maxSide) {
  if (file.size > 25000000) throw new Error('图片超过 25 MB');
  const source = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d', { alpha: false }).drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', .86);
  } catch {
    throw new Error('无法读取这张图片');
  } finally {
    URL.revokeObjectURL(source);
    canvas.width = canvas.height = 0;
  }
}

export function reviewArtKey(word, picturedWords) {
  if (!word.review || word.review === word.example) return '';
  const id = word.sourceId || word.id;
  return picturedWords.includes(id) ? `review-${id}` : '';
}

export function mediaIndex(folder) {
  return json(`data/${folder}-packs.json`);
}

export async function wordIllustrations(pictures, { allowUnknown = true } = {}) {
  const [standalone, packed, full] = await Promise.all([
    json('data/standalone-art.json').then(keys => new Set(keys)).catch(() => null),
    mediaIndex('Art').then(result => result.index).catch(() => null),
    mediaIndex('ArtFull').then(result => result.index).catch(() => null)
  ]);
  return word => {
    const key = word?.art ?? word?.sourceId ?? word?.id;
    if (!key || !/^[\w/-]+$/.test(key)) return '';
    if (key.startsWith('drawing-')) return Object.hasOwn(pictures, key) ? key : '';
    if (key.includes('/')) {
      if (Object.hasOwn(packed || {}, key) || Object.hasOwn(full || {}, key)) return key;
      return allowUnknown && (!packed || !full) && word.art ? key : '';
    }
    return standalone?.has(key) || (allowUnknown && !standalone && word.art) ? key : '';
  };
}

export function packPath(folder, part) {
  return `assets/packs/${folder}/${part}.bin`;
}

async function openPack(path, priority) {
  if (!packRequests.has(path)) {
    if (packRequests.size >= 10) packRequests.delete(packRequests.keys().next().value);
    const request = fetch(url(path), { priority }).then(response => {
      if (!response.ok) throw new Error(path);
      return response.arrayBuffer();
    }).catch(error => {
      packRequests.delete(path);
      throw error;
    });
    packRequests.set(path, request);
  }
  return packRequests.get(path);
}

async function packedEntry(folder, key) {
  const { index } = await mediaIndex(folder);
  const entry = index[key];
  return Array.isArray(entry) ? entry : null;
}

export async function media(folder, key, priority = 'auto') {
  const entry = await packedEntry(folder, key);
  if (!entry) return null;
  const [part, start, length] = entry;
  const buffer = await openPack(packPath(folder, part), priority);
  return new Blob([new Uint8Array(buffer, start, length)], { type: folder === 'Audio' ? 'audio/mp4' : 'image/webp' });
}

export async function displayArt(key, full, priority) {
  if (full) {
    const original = await media('ArtFull', key, priority).catch(() => null);
    if (original) return { blob: original, original: true };
  }
  return { blob: await media('Art', key, priority), original: false };
}

export async function preloadArt(key, priority = 'low') {
  if (key.includes('/')) {
    const original = await packedEntry('ArtFull', key).catch(() => null);
    if (original) {
      try {
        await openPack(packPath('ArtFull', original[0]), priority);
        return;
      } catch {
        if (priority === 'high') return;
      }
    }
    const entry = await packedEntry('Art', key);
    if (entry) await openPack(packPath('Art', entry[0]), priority);
  } else {
    const image = new Image();
    image.fetchPriority = priority;
    image.src = artPath(key);
    await image.decode();
  }
}

export function releaseImages(root) {
  imageSessions.get(root)?.();
  imageSessions.delete(root);
}

export function decorateImages(root) {
  releaseImages(root);
  const images = root.querySelectorAll('img[data-art]');
  if (!images.length) return;
  const pending = new Set();
  let active = true;
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      observer.unobserve(entry.target);
      load(entry.target);
    });
  }, { rootMargin: '250px' }) : null;
  imageSessions.set(root, () => {
    active = false;
    observer?.disconnect();
    for (const release of pending) release();
  });
  async function load(img) {
    try {
      const priority = img.classList.contains('lesson-art') ? 'high' : 'auto';
      const { blob, original } = await displayArt(img.dataset.art, img.hasAttribute('data-full-art'), priority);
      if (!active || !blob || !img.isConnected) return;
      const source = URL.createObjectURL(blob);
      const release = () => {
        img.removeEventListener('load', loaded);
        img.removeEventListener('error', release);
        URL.revokeObjectURL(source);
        pending.delete(release);
      };
      const loaded = () => {
        release();
        if (original) {
          img.dataset.originalArt = '';
          img.style.setProperty('--original-art-width', `${img.naturalWidth}px`);
        }
      };
      pending.add(release);
      img.addEventListener('load', loaded);
      img.addEventListener('error', release);
      img.src = source;
    } catch {}
  }
  images.forEach(img => {
    if (observer && !img.classList.contains('lesson-art')) observer.observe(img);
    else load(img);
  });
}
