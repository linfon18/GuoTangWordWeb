const shell = 'fructose-shell-v334';
const library = 'fructose-library-v1';
const scope = self.registration.scope;
const files = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'app/main.js', 'app/ui.js', 'app/store.js', 'app/data.js', 'app/travel.js', 'app/map-glass.js', 'app/station-marker.js', 'app/dock.js', 'app/book-directory.js', 'app/book-turn.js', 'app/book-mesh.js', 'app/book-backdrop.js', 'app/lesson.js', 'app/kitten-voice.js',
  'app/reference.js', 'app/journal.js', 'app/journal-stock.js', 'app/harbor.js', 'app/check-in.js', 'app/tickets.js', 'app/ticket-flight.js', 'app/chapter-celebration.js', 'app/sound.js', 'app/offline.js', 'app/tts-worker.js', 'app/guide.js', 'app/guide-transition.js', 'app/station-layout.js',
  'app/android-backup.js', 'app/android-export.js', 'app/thanks.js', 'app/transfer.js', 'app/word-editor.js', 'app/milestone.js', 'app/backup-folder.js', 'app/arrival.js', 'app/arrival-motion.js', 'app/catalog.js',
  'app/album.js', 'app/album-curl.js', 'app/album-binding.js', 'app/album-mark.js', 'app/album-mark-data.js', 'app/voice-wave.js',
  'data/Art-packs.json', 'data/ArtFull-packs.json', 'data/standalone-art.json', 'data/meanings.json', 'data/review-art.json', 'data/guide-tickets.json',
  'assets/icons.svg', 'assets/icon-192.png', 'assets/icon-512.png',
  'assets/Art/cover.webp', 'assets/Art/route-junior.webp', 'assets/Art/route-primary.webp', 'assets/Art/map-junior.webp', 'assets/Art/jacket-junior.webp',
  'assets/Art/jacket-primary.webp', 'assets/Art/jacket-custom.webp', 'assets/Art/bookmark-guide-G.webp', 'assets/Art/guide-mail.webp', 'assets/Art/guide-ticket.webp',
  'assets/Art/journal-counter.webp', 'assets/Art/portrait-G.webp', 'assets/Art/guide-travel-walk.webp', 'data/books.json', 'data/atlas.json', 'data/review.json', 'data/mastery-index.json', 'data/station-layout.json', 'data/widget-phonetics.json',
  'data/books/junior/0.json', 'data/books/junior/14.json', 'data/books/primary/0.json',
  ...['primary', 'junior', 'senior', 'cet4', 'cet6', 'ielts', 'toefl', 'postgrad', '01', 'tem8'].map(id => `data/books/${id}/index.json`),
  ...['senior', 'cet4', 'cet6', 'ielts', 'toefl', 'postgrad', '01', 'tem8'].map(id => `assets/Art/jacket-${id}.webp`),
  ...['senior', 'cet4', 'cet6', 'ielts', 'toefl', 'postgrad', '01', 'tem8', 'custom'].map(id => `assets/Art/route-${id}.webp`),
  ...['cet4-01', 'cet6-01', 'scene-postgrad', 'senior-01'].map(id => `assets/Art/${id}.webp`),
  ...['01-01', 'exam-0439cc4746fb3ca7', 'exam-4194d1706ed1f408', 'exam-5694d08a2e53ffca', 'exam-8101050d1384eb39',
    'ielts-01', 'junior-01', 'school-2c20a6b064ee', 'school-2cf24dba5fb0', 'school-4d040d3f6466', 'school-9b4ef3e5b7b4',
    'school-ac0b52a2ae6e', 'school-ce213852297e', 'school-cf38d95c9c6b', 'school-d5df61d74243', 'school-d64debd942d7',
    'school-f1f61cc7216e', 'tem8-01', 'toefl-01'].map(id => `assets/Art/guide-pass-${id}.webp`),
  ...['01-07', 'thank-soda', 'thank-coast', 'thank-lamp', 'thank-lighthouse', 'thank-voyage', 'thank-custom',
    'sponsor-postbox', 'sponsor-bindery', 'junior-01', 'junior-13-horns', 'school-greenhouse', 'school-a5ad89565607', 'school-f683740cded6',
    'school-116f54c41d04', 'school-e5d5b971139e', 'school-9e78b43ea00e', 'school-525eca1d5089'].map(id => `assets/Art/${id}.webp`),
  ...['portrait-P', 'portrait-P-upright', 'portrait-S', 'puppet-G', 'puppet-P', 'puppet-S'].map(id => `assets/Art/${id}.webp`),
  ...['ask', 'good', 'wrong-matte'].map(name => `assets/Art/reaction-${name}.webp`),
  ...['A-Heart', 'B-Michael', 'C-Emma', 'Kitten-Jasper', 'Kitten-Bella'].map(name => `assets/VoiceSamples/${name}.m4a`),
  ...['letter-key', 'ticket-glint', 'stamp-press', 'choice-tap', 'paper-open', 'paper-turn',
    'bookmark-in', 'bookmark-out', 'answer-right', 'answer-retry', 'lamp-blue', 'lamp-red',
    'lamp-yellow', 'milestone-25'].map(name => `assets/Audio/${name}.wav`)
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(shell).then(cache => cache.addAll(files.map(file => new URL(file, scope))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('fructose-shell-') && key !== shell).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const path = new URL(request.url);
  if (request.method !== 'GET' || !request.url.startsWith(scope) || request.headers.has('range') || request.cache === 'no-store') return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.open(shell).then(cache => cache.match(new URL('index.html', scope)))));
    return;
  }
  const resource = path.href.slice(scope.length);
  if (!/^(app\/|assets\/|data\/|licenses\/|styles\.css$|manifest\.webmanifest$)/.test(resource)) return;
  event.respondWith((async () => {
    if (files.includes(resource)) {
      const cache = await caches.open(shell);
      return await cache.match(request) || fetch(request);
    }
    const saved = await caches.open(library);
    const cached = await saved.match(request);
    if (cached) return cached;
    return fetch(request);
  })());
});
