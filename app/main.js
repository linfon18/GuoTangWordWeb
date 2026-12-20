import { state, dateKey, decodeBackup, familiarityForKey, familiarityKey, mapStudyDrafts,
  markFamiliarity, playerAvatar, readingRates, removeBookmark, restore, reviewWords, save, selectBook, stationDraft,
  studyDayCount, switchStationDraft, takeNextStationDraft, toggleSaved, wordKey } from './store.js';
import { allWords, atlas, books, decorateImages, groups, json, preloadArt, readLocalPhoto, releaseImages, reviewStation, wordsAt, wordCardArt } from './data.js';
import { art, bookmarkLabel, button, dialog, download, empty, enc, esc, glassBackButton, icon, iconButton, layoutPhoneticTitle, link, main, showDialog, toast } from './ui.js';
import { bookView, collectTickets, lightPicker, mapStudyTarget, mapView, portraitMap, setupMap, shelfView, stageKey,
  stationFinished, stationLookup, stationProgress, stationStudyWords, stationTerms, stationView } from './travel.js';
import { setupDock } from './dock.js';
import { setupJournalStock } from './journal-stock.js';
import { setupBookDirectory } from './book-directory.js';
import { captureBookPassage, captureSurface, turnBook } from './book-turn.js';
import { answerMode, dailyReviewWords, enterQuiz, grade, hasSpelling, layoutLetterStamps, lessonSentence, lessonView, newLesson, nextCard, nextQuestion, prepareLessonOptions, reconcileLesson, revealListenTerm, reviewView } from './lesson.js';
import { addWord, referenceView, saveNewWord, setupReference, widgetsView, wordDetail } from './reference.js';
import { captureCalendarPage, drawCalendarRings, feedbackEmail, journalHome, journalView, releaseCalendarPage, settingsView, tearCalendarPage } from './journal.js';
import { changeHarbor, drawHarbor } from './harbor.js';
import { albumView, setupAlbum } from './album.js';
import { checkInDay, checkInView, setupCheckIn } from './check-in.js';
import { clearOffline, completeLibrary, downloadBook, missingOfflineVoice, offlineBooks, requiredFiles, startOffline } from './offline.js';
import { playCue, speak, stopAudio, stopCues, tapFeedback, voiceSample } from './sound.js';
import { captureGuideDeparture, captureGuideStep, guideView, loadGuideCollection, loadGuideWord, setupGuide } from './guide.js';
import { upgradeStationLayout } from './station-layout.js';
import { androidArchiveFormat, decodeAndroidBackup } from './android-backup.js';
import { androidArchiveFile } from './android-export.js';
import { archiveFile, hasRestoreCopy, readRestoreCopy, restoreWithCopy, transferView } from './transfer.js';
import { backupNow, backupStatus, chooseBackupDestination, readLatestBackup, setAutomaticBackup } from './backup-folder.js';
import { drawTicketMark, featuredTickets, fileLegacyTicket, layoutTicketPaper, printTicket, setupTicketList, setupTicketPocket, showTicketPicker, ticketList,
  ticketListRoute, ticketPocket, ticketView } from './tickets.js';
import { captureTicketScene, flyTickets, restorePocketScroll } from './ticket-flight.js';
import { clearMilestone, showMilestone } from './milestone.js';
import { clearArrival, showArrivals } from './arrival.js';
import { editorActions, editorAdd, editorConfirm, editorPicture, editorRemove, editorSave, setupWordEditor, wordEditorView } from './word-editor.js';
import { catalogView, setupCatalog } from './catalog.js';
import { setupVoiceWave } from './voice-wave.js';

let lookup = new Map();
let lookupBook;
const pendingAwards = new Map();
let refreshWordEditor;
let readings = [];
let renderVersion = 0;
let calendarTurn;
let stopCalendarTurn;
let offlineTask;
const guideSessionKey = 'fructose-guide';
let guideSession = readGuideSession();
let stopGuide;
let guideDeparture;
let updateStationProgress;
let wordShelf;
let wordCatalog;
let openTicket;
let stopAlbum;
let albumReturn;
let stopTicketList;
let stopTicketPaper;
let ticketListScroll;
let stopTicketPocket;
let stopTicketFlight;
let stopMap;
let stopJournalStock;
let stopBookDirectory;
let stopBookTurn;
let stopWidgetGallery;
let settingsOrigin = '#map';
let settingsPosition = 0;
let shelfReturn;
let pocketScroll;
let voicedLesson;
let voicedStep;
let lessonVoiceTimer;
let stopLessonTitle;
let stopLessonStamps;
let stopListenReveal;
let lessonWave;
let pendingArtPreload;
let cancelArtSchedule;
let turningWord;
let cancelWordTurn;
let closingWordCard;
const navigation = document.querySelector('#navigation');
const topbar = document.querySelector('#topbar');
const sidebar = document.querySelector('#sidebar-bottom');
let upgrade;
const nav = [
  ['books', '词书', 'travel-books', ['books', 'book', 'words', 'catalog', 'tools', 'custom', 'dictionary', 'curriculum']],
  ['map', '地图', 'travel-map', ['map', 'station', 'study', 'review']],
  ['journal', '手帐', 'travel-journal', ['journal', 'check-in', 'settings', 'transfer', 'word-editor', 'widgets']]
];
navigation.innerHTML = nav.map(([path, label, name]) => `
  <a href="#${path}">${icon(name)}<span>${label}</span></a>`).join('');
const updateDock = setupDock(navigation, portraitMap);
const reviewGoals = [5, 10, 15, 25, 50];
const voiceSamples = [
  ['A-Heart', 'Heart', '美音女声 · 课程用声'],
  ['B-Michael', 'Michael', '美音男声'],
  ['C-Emma', 'Emma', '英音女声'],
  ['Kitten-Jasper', 'Jasper', '美音男声'],
  ['Kitten-Bella', 'Bella', '美音女声']
];

const route = () => (location.hash.slice(1) || (state.guideComplete ? 'map' : 'guide')).split('/').map(value => {
  try { return decodeURIComponent(value); } catch { return value; }
});

function readGuideSession() {
  try { return JSON.parse(sessionStorage.getItem(guideSessionKey)); }
  catch { return null; }
}

function saveGuideSession(session) {
  guideSession = session;
  try {
    if (session) sessionStorage.setItem(guideSessionKey, JSON.stringify(session));
    else sessionStorage.removeItem(guideSessionKey);
  } catch {}
}

const systemTheme = matchMedia('(prefers-color-scheme: dark)');

function updateThemeColor() {
  const theme = state.settings.theme;
  const night = route()[0] !== 'guide' && (theme === 'dark' || (theme === 'system' && systemTheme.matches));
  document.querySelector('meta[name="theme-color"]').content = night ? '#000000' : '#ffffff';
}

systemTheme.addEventListener('change', updateThemeColor);

function setTheme() {
  document.documentElement.dataset.theme = state.settings.theme;
  document.documentElement.dataset.motion = state.settings.reduceMotion ? 'reduce' : 'normal';
  updateThemeColor();
}

let appearanceTransition;
let appearanceRequest = 0;

async function selectAppearance(theme) {
  const request = ++appearanceRequest;
  appearanceTransition?.skipTransition();
  const scene = main.querySelector('.settings-harbor');
  if (!scene || theme === state.settings.theme) return;
  const motion = !state.settings.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const update = () => {
    if (request !== appearanceRequest || !scene.isConnected || route()[0] !== 'settings') return;
    restore({ ...state, settings: { ...state.settings, theme } });
    setTheme();
    changeHarbor(scene, theme, motion);
    for (const button of main.querySelectorAll('[data-action^="settings-theme/"]')) {
      button.setAttribute('aria-pressed', String(button.dataset.action === `settings-theme/${theme}`));
    }
  };
  if (!motion || !document.startViewTransition) {
    update();
    return;
  }
  const root = document.documentElement;
  root.setAttribute('data-appearance-transition', '');
  const transition = document.startViewTransition(() => {
    if (appearanceTransition === transition) update();
  });
  appearanceTransition = transition;
  const cleanup = () => {
    if (appearanceTransition !== transition) return;
    appearanceTransition = undefined;
    root.removeAttribute('data-appearance-transition');
  };
  transition.ready.catch(() => {});
  transition.finished.then(cleanup, cleanup);
  await transition.updateCallbackDone;
}

function showSidebarBook(book) {
  sidebar.innerHTML = `<a class="active-book" href="#book/${book.id}">
    ${art(`jacket-${book.id}`)}<span><small>当前词书</small><strong>${esc(book.label)}</strong></span>
    ${icon('chevron-right')}</a>`;
}

function syncArtworkDensity() {
  document.documentElement.style.setProperty('--art-pixel-ratio', window.devicePixelRatio || 1);
}

async function render(keepScroll = false, previousWord = null, monthDirection = 0) {
  stopListenReveal?.();
  stopListenReveal = undefined;
  stopLessonTitle?.();
  stopLessonTitle = undefined;
  stopLessonStamps?.();
  stopLessonStamps = undefined;
  lessonWave?.stop();
  lessonWave = undefined;
  stopGuide?.();
  stopGuide = undefined;
  stopBookTurn?.();
  stopMap?.();
  stopMap = undefined;
  stopBookDirectory?.();
  stopBookDirectory = undefined;
  cancelWordTurn?.();
  stopCalendarTurn?.();
  stopCalendarTurn = undefined;
  stopTicketFlight?.();
  stopTicketFlight = undefined;
  const [page, arg, extra, category] = route();
  const departingGuide = page === 'map' && document.body.dataset.page === 'guide' ? guideDeparture : null;
  if (!departingGuide) guideDeparture?.stop();
  if (page !== 'guide' && guideSession) saveGuideSession(null);
  const displayed = document.body.dataset.page;
  if (displayed === 'settings') settingsPosition = window.scrollY;
  if (!arg && nav.some(([tab]) => tab === page)) settingsPosition = 0;
  const jacketFor = id => main.querySelector(`.book[href="#book/${CSS.escape(id)}"] .book-art`);
  const bookMotion = portraitMap.matches && !state.settings.reduceMotion &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches && typeof Element.prototype.animate === 'function';
  let openingBook;
  let returningBook;
  let bookSurface;
  if (page === 'book' && displayed === 'books') {
    const jacket = jacketFor(arg || '');
    shelfReturn = jacket ? { id: arg, y: window.scrollY, portrait: portraitMap.matches } : undefined;
    if (jacket && bookMotion) {
      openingBook = captureBookPassage(jacket);
      if (openingBook) bookSurface = captureSurface(main, jacket);
    }
  } else if (page === 'books' && displayed === 'book' && shelfReturn) {
    returningBook = shelfReturn;
    shelfReturn = undefined;
    if (bookMotion && returningBook.portrait) bookSurface = captureSurface(main);
  } else if (page !== 'book') shelfReturn = undefined;
  let previousMonth = page === 'journal' && arg === 'days' && monthDirection &&
    !state.settings.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches
    ? captureCalendarPage(main.querySelector('.month-pages > .month-grid')) : null;
  const albumRoute = page === 'journal' && arg === 'album';
  const returningAlbum = page === 'journal' && !arg && main.querySelector('.album-view') ? albumReturn : undefined;
  const albumCoverFor = id => main.querySelector(`.journal-album[data-cover-book="${CSS.escape(id)}"]`);
  let openingAlbum;
  let albumSurface;
  if (albumRoute) {
    const rail = main.querySelector('.journal-albums');
    if (rail) {
      albumReturn = { id: extra, left: rail.scrollLeft, top: window.scrollY, portrait: portraitMap.matches };
      const cover = albumCoverFor(extra || '');
      if (bookMotion && cover) {
        openingAlbum = captureBookPassage(cover);
        if (openingAlbum) albumSurface = captureSurface(main, cover);
      }
    }
  } else {
    albumReturn = undefined;
    if (returningAlbum?.portrait && bookMotion) albumSurface = captureSurface(main);
  }
  const openingPocket = page === 'journal' && arg === 'tickets' && !extra && Boolean(main.querySelector('.journal-pocket'));
  const closingPocket = page === 'journal' && !arg && Boolean(main.querySelector('.ticket-cabinet'));
  if (openingPocket) pocketScroll = window.scrollY;
  const ticketScene = !state.settings.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches
    && (openingPocket || closingPocket) ? captureTicketScene(main, openingPocket, true) : null;
  stopJournalStock?.();
  stopJournalStock = undefined;
  stopTicketPocket?.();
  stopTicketPocket = undefined;
  stopAlbum?.();
  stopAlbum = undefined;
  stopTicketList?.();
  stopTicketList = undefined;
  stopTicketPaper?.();
  stopTicketPaper = undefined;
  wordCatalog?.stop();
  wordCatalog = null;
  wordShelf?.stop();
  for (const animation of main.querySelector('.word-editor-list')?.getAnimations({ subtree: true }) || []) animation.cancel();
  cancelArtSchedule?.();
  cancelArtSchedule = null;
  const version = ++renderVersion;
  if (page !== 'journal' || !['tickets', 'ticket'].includes(arg)) {
    ticketListScroll = undefined;
    if (!closingPocket) pocketScroll = undefined;
  }
  if (page !== 'map') clearArrival();
  const apply = () => Promise.resolve().then(async () => {
    upgrade ||= upgradeStationLayout(state).then(changed => { if (changed) save(); }).catch(error => {
      upgrade = null;
      throw error;
    });
    await upgrade;
    if (version !== renderVersion) return;
    if (['map', 'station', 'review', 'study'].includes(page)) {
      reconcileActiveDraft();
    }
    if (keepScroll !== true && !openingPocket && !closingPocket) window.scrollTo(0, 0);
    lookup = new Map();
    readings = [];
    const catalog = await books();
    const active = catalog.find(book => book.id === state.book) || catalog[1];
    const selected = catalog.find(book => book.id === arg) || active;
    let markup;
    let setup;
    let revealTicketList;
    let guideStep;
    let previousGuide;
    if (page === 'guide') {
      const step = /^[0-7]$/.test(arg) ? Number(arg) : 0;
      guideStep = step;
      const choice = catalog.find(book => book.id === guideSession?.book)?.id || active.id;
      const replay = guideSession?.replay === true;
      const currentDeparture = step === 7 && state.guideComplete && choice === active.id;
      const [design, ticket, stations, terms, collection] = await Promise.all([
        atlas(),
        [3, 4].includes(step) ? loadGuideWord(step === 3) : null,
        step === 7 ? groups(choice).catch(() => []) : [],
        currentDeparture ? stationTerms(choice) : null,
        step === 5 ? loadGuideCollection(choice) : null
      ]);
      const station = currentDeparture ? mapStudyTarget(choice, stations, terms).focus : stations[0];
      markup = guideView(catalog, design.books, step, choice, replay, ticket, station?.title, collection);
      setup = () => {
        stopGuide = setupGuide(main, catalog, step, choice, ticket, previousGuide, collection);
      };
    } else if (page === 'book') {
      const [stations, design] = await Promise.all([groups(selected.id), atlas()]);
      markup = bookView(selected, stations, design);
      setup = () => { stopBookDirectory = setupBookDirectory(main, selected.id, stations, rememberWords); };
    } else if (page === 'map') {
      const book = active;
      const stations = await groups(book.id);
      const terms = await stationTerms(book.id);
      if (version !== renderVersion) return;
      queueAwards(book.id, recoverMapTickets(book.id, stations, terms));
      const target = mapStudyTarget(book.id, stations, terms);
      markup = mapView(book, stations, arg, terms, catalog, target);
      setup = () => {
        stopMap = setupMap(book, stations, target);
        if (showArrivals(pendingAwards.get(book.id) || [], catalog)) pendingAwards.delete(book.id);
      };
    } else if (page === 'books') markup = shelfView(catalog, await atlas());
    else if (page === 'station') {
      const [data, terms, phonetics] = await Promise.all([stationLookup(selected, extra),
        stationTerms(selected.id), state.settings.phonetics !== false ? json('data/widget-phonetics.json').catch(() => ({})) : {}]);
      markup = stationView(selected, data, terms, phonetics);
      setup = () => {
        rememberWords(data.byId, selected.id);
        updateStationProgress = async () => {
          const currentTerms = await stationTerms(selected.id);
          if (version !== renderVersion) return;
          const progress = stationProgress(selected.id, data, currentTerms);
          main.querySelector('.station-paper').dataset.locked = String(!progress.open);
          main.querySelector('#station-known').textContent = `已记住 ${progress.known}/${data.words.length}`;
          main.querySelector('#station-ticket').textContent = `${progress.collected ? '已收藏' : '通关票根'} · ${data.group.ticket}`;
          const start = main.querySelector('#station-start');
          start.disabled = progress.disabled;
          start.dataset.mastered = String(progress.mastered);
          start.textContent = progress.label;
        };
      };
    } else if (page === 'study') {
      const lesson = state.resume;
      if (lesson?.finishedOn) {
        if (lesson.station && !lesson.dailyReview && !lesson.legacyStation && !lesson.legacyTicket && !lesson.impressed) {
          const { book, stations, terms } = await awardStations(lesson.book);
          if (version !== renderVersion) return;
          if (state.resume === lesson && stationFinished(book, stations.find(row => row.id === lesson.station), terms)) {
            lesson.impressed = true;
            save();
          }
        }
        const checkIn = checkInView(checkInDay(lesson.finishedOn), true);
        markup = checkIn.markup;
        setup = () => setupCheckIn(checkIn);
      } else {
        const [sentence, chapter] = await Promise.all([
          lessonSentence(lesson),
          lesson?.dailyReview && (!lesson.reviewChapter || !lesson.title)
            ? groups(lesson.book).then(rows => reviewStation(rows, lesson)).catch(() => null)
            : null
        ]);
        if (version !== renderVersion) return;
        if (chapter && state.resume === lesson) {
          lesson.reviewChapter = chapter.id;
          lesson.title = chapter.title;
          save();
        }
        const cardWord = lesson?.phase === 'card' && lesson.queue[lesson.position];
        const key = cardWord ? wordCardArt(cardWord) : '';
        if (key.includes('/')) preloadArt(key, 'high').catch(() => {});
        const view = await lessonView(lesson, sentence);
        markup = view.markup;
        setup = () => {
          view.setupMeaning?.(main);
          stopLessonTitle = layoutPhoneticTitle(main.querySelector('.practice-term, .feedback-term'));
          stopLessonStamps = layoutLetterStamps(main.querySelector('.letter-tiles'));
          const field = main.querySelector('#spell-form input');
          if (field) field.setSelectionRange(field.value.length, field.value.length);
          lessonWave = setupVoiceWave(main.querySelector('.study-voice-wave canvas'));
          lessonWave?.setActive(main.hasAttribute('data-prompt-playing'));
          scheduleLessonVoice(lesson, sentence);
          scheduleNextLessonArt(lesson, version);
        };
      }
    } else if (page === 'check-in') {
      const checkIn = checkInView(checkInDay(arg), false, extra);
      markup = checkIn.markup;
      setup = () => setupCheckIn(checkIn);
    } else if (page === 'review') markup = await reviewView(reviewWords(catalog), active);
    else if (page === 'journal' && !arg) {
      const pocket = ticketPocket(catalog);
      markup = journalHome(catalog, await atlas(), pocket.markup);
      setup = () => {
        stopJournalStock = setupJournalStock(main);
        if (returningAlbum) {
          main.querySelector('.journal-albums').scrollLeft = returningAlbum.left;
          window.scrollTo({ top: returningAlbum.top, behavior: 'instant' });
        }
        stopTicketPocket = setupTicketPocket(main, pocket.faces);
        if (closingPocket) {
          restorePocketScroll(main, pocketScroll);
          pocketScroll = undefined;
        }
      };
    }
    else if (page === 'journal' && arg === 'album') {
      const book = catalog.find(item => item.id === extra) || active;
      const [stations, design] = await Promise.all([groups(book.id, { includeRemoved: true }), atlas()]);
      const spec = design.books[book.id];
      markup = albumView(book, spec, stations);
      setup = () => { stopAlbum = setupAlbum(main, book, spec, stations); };
    } else if (page === 'journal' && arg === 'tickets') {
      const list = await ticketList(catalog, extra);
      markup = list.markup;
      setup = () => {
        const view = setupTicketList(main, list.faces, {
          pocketPreview: openingPocket && Boolean(ticketScene),
          rememberScroll: () => { ticketListScroll = { category: extra, y: window.scrollY }; }
        });
        stopTicketList = view.stop;
        revealTicketList = view.reveal;
        if (ticketListScroll && ticketListScroll.category === extra) {
          window.scrollTo({ top: ticketListScroll.y, behavior: 'instant' });
        }
        ticketListScroll = undefined;
      };
    } else if (page === 'journal' && arg === 'ticket') {
      const detail = await ticketView(extra, catalog, ticketListRoute(catalog.some(book => book.id === category) || category === 'thanks' ? category : ''));
      markup = detail.markup;
      setup = () => {
        if (!detail.ticket) return;
        openTicket = detail;
        drawTicketMark(main, detail.glyph);
        if (detail.byId) rememberWords(detail.byId, detail.ticket.book);
      };
    } else if (page === 'journal') {
      markup = await journalView(arg, extra);
      if (arg === 'days') setup = () => {
        drawCalendarRings(main);
        stopJournalStock = setupJournalStock(main);
      };
    }
    else if (page === 'settings') {
      const savedBooks = await offlineBooks().catch(() => []);
      const needsVoice = savedBooks.length > 0 && (await missingOfflineVoice().catch(() => [])).length > 0;
      markup = settingsView(savedBooks, active, needsVoice, settingsOrigin);
      setup = () => drawHarbor(main.querySelector('.settings-harbor canvas'), state.settings.theme);
    }
    else if (page === 'transfer') {
      const [copy, backup] = await Promise.all([hasRestoreCopy().catch(() => false), backupStatus().catch(() => null)]);
      markup = transferView(active, copy, backup);
    }
    else if (page === 'word-editor') {
      markup = wordEditorView(active);
      setup = async () => {
        const refresh = await setupWordEditor(active, rememberWords);
        if (version === renderVersion) refreshWordEditor = refresh;
      };
    }
    else if (page === 'widgets') {
      const widget = await widgetsView(arg, extra, selected);
      markup = widget.markup;
      setup = () => {
        readings = widget.readings || [];
        stopWidgetGallery = widget.setup?.(main);
      };
    } else if (page === 'catalog') {
      markup = catalogView();
      setup = () => { wordCatalog = setupCatalog(main, catalog); };
    } else if (['words', 'custom', 'dictionary', 'curriculum', 'tools'].includes(page)) {
      markup = await referenceView(page, selected, extra);
      setup = async () => {
        if (page === 'tools') return;
        const shelf = await setupReference(page, selected, rememberWords);
        if (version === renderVersion) wordShelf = shelf;
      };
    } else markup = empty('compass', '没有找到这个页面', link('回到地图', 'map', 'map'));
    if (version !== renderVersion) return;
    updateStationProgress = null;
    openTicket = null;
    wordShelf = null;
    refreshWordEditor = null;
    stopWidgetGallery?.();
    stopWidgetGallery = null;
    setTheme();
    document.body.dataset.page = page;
    document.body.dataset.view = page === 'journal'
      ? ({ ticket: 'ticket-detail', tickets: 'ticket-cabinet', album: 'album', days: 'calendar' })[arg] || '' : '';
    updateDock(nav.findIndex(([, , , pages]) => pages.includes(page)),
      page === 'map' || page === 'books' || (page === 'journal' && !arg));
    showSidebarBook(active);
    topbar.innerHTML = `<div><span class="top-icon">${icon('compass')}</span><span>果糖单词</span><span class="breadcrumb">/</span>
      <strong>${esc(nav.find(([, , , pages]) => pages.includes(page))?.[1] || '果糖单词')}</strong></div>
      <div><a href="#tools" title="旅行手册" aria-label="旅行手册" class="icon-btn">${icon('compass')}</a>
      <a href="#dictionary" title="图解词典" aria-label="图解词典" class="icon-btn">${icon('search')}</a>
      <a href="#settings" data-settings-entry title="设置" aria-label="设置" class="icon-btn">${icon('settings')}</a>
      <a href="#journal" class="profile" aria-label="学习手帐"><span>${esc(Array.from(state.settings.name || '果')[0])}</span><strong>${esc(state.settings.name)}</strong></a></div>`;
    if (guideStep != null) previousGuide = captureGuideStep(main, guideStep);
    releaseImages(main);
    main.innerHTML = markup;
    stopTicketPaper = layoutTicketPaper(main);
    if (page === 'books' || page === 'book') stopJournalStock = setupJournalStock(main);
    if (page === 'settings') window.scrollTo({ top: settingsPosition, behavior: 'instant' });
    if (returningBook) {
      window.scrollTo({ top: returningBook.y, behavior: 'instant' });
      const jacket = jacketFor(returningBook.id);
      if (jacket && bookSurface) {
        await jacket.querySelector('img')?.decode().catch(() => {});
        if (version !== renderVersion) {
          for (const canvas of bookSurface.copy.querySelectorAll('canvas')) canvas.width = canvas.height = 0;
          return;
        }
        const passage = portraitMap.matches && !state.settings.reduceMotion &&
          !matchMedia('(prefers-reduced-motion: reduce)').matches && captureBookPassage(jacket);
        if (passage) stopBookTurn = turnBook(passage, bookSurface, false, jacket, () => { stopBookTurn = undefined; });
        else for (const canvas of bookSurface.copy.querySelectorAll('canvas')) canvas.width = canvas.height = 0;
      }
    } else if (openingBook && page === 'book') {
      stopBookTurn = turnBook(openingBook, bookSurface, true, null, () => { stopBookTurn = undefined; });
    }
    if (previousMonth) {
      stopCalendarTurn = tearCalendarPage(main.querySelector('.month-pages'), previousMonth, monthDirection,
        () => { stopCalendarTurn = undefined; });
      previousMonth = null;
    }
    if (keepScroll !== true && (openingPocket || closingPocket)) window.scrollTo({ top: 0, behavior: 'instant' });
    syncStudyKeyboard();
    decorateImages(main);
    if (page === 'study') showMilestone(state.resume);
    else clearMilestone();
    const motion = previousWord && animateWordTurn(previousWord);
    await setup?.();
    if (version === renderVersion) {
      departingGuide?.play(main.querySelector('.atlas-art'));
      if (openingAlbum && albumSurface) {
        stopBookTurn = turnBook(openingAlbum, albumSurface, true, null, () => { stopBookTurn = undefined; });
      } else if (returningAlbum && albumSurface) {
        const cover = albumCoverFor(returningAlbum.id || '');
        const passage = cover && captureBookPassage(cover);
        if (passage) stopBookTurn = turnBook(passage, albumSurface, false, cover, () => { stopBookTurn = undefined; });
      }
      if (ticketScene) {
        stopTicketFlight = flyTickets(main, ticketScene, openingPocket, () => {
          stopTicketFlight = undefined;
          if (version === renderVersion) revealTicketList?.(true);
        });
      }
      if (!stopTicketFlight) revealTicketList?.();
    }
    if (['map', 'station', 'review', 'study'].includes(page) && version === renderVersion && state.resume) {
      const lesson = state.resume;
      prepareLessonOptions(lesson, {
        start: page === 'study' ? lesson.position + 1 : lesson.position,
        isCurrent: () => version === renderVersion && state.resume === lesson
      }).then(changed => { if (changed) save(); }).catch(console.error);
    }
    if (motion) await motion;
  });
  try {
    await apply();
  } catch (error) {
    if (version !== renderVersion) return;
    departingGuide?.stop();
    releaseImages(main);
    main.innerHTML = empty('wifi-off', navigator.onLine ? '暂时打不开这个页面' : '此页尚未下载到设备',
      `${button('重试', 'reload', 'rotate-ccw')}${link('回到地图', 'map', 'map')}`);
    syncStudyKeyboard();
    console.error(error);
  } finally {
    releaseCalendarPage(previousMonth);
  }
}

function rememberWords(words, book) {
  lookup = words;
  lookupBook = book;
}

async function findWord(book, id) {
  const catalogWord = wordCatalog?.lookup(book, id);
  if (catalogWord) return catalogWord;
  const extra = state.bookChanges[book]?.extras.find(word => word.id === id);
  if (extra) return extra;
  const current = state.resume?.queue[state.resume.position];
  if (current?.id === id && current.book === book) return current;
  return (lookupBook === book && lookup.get(id)) || state.saved[wordKey(book, id)] || state.records[wordKey(book, id)]
    || (['dictionary', 'curriculum'].includes(book) ? null : (await allWords(book)).find(word => word.id === id));
}

function queueAwards(book, awards) {
  if (!awards.length) return;
  save();
  pendingAwards.set(book, [...(pendingAwards.get(book) || []), ...awards]);
}

async function awardStations(book) {
  const [stations, terms] = await Promise.all([groups(book), stationTerms(book)]);
  return { book, stations, terms };
}

function recoverMapTickets(book, stations, terms) {
  if (state.resume?.finishedOn) return [];
  const available = stations.filter(row => !stationDraft(book, row.id)?.finishedOn);
  return collectTickets(book, available, terms);
}

async function awardForWord(word) {
  if (!(await books()).some(book => book.id === word.book)) return;
  const { book, stations, terms } = await awardStations(word.book);
  const row = stations.find(row => row.words.includes(word.id));
  if (row) queueAwards(state.book, collectTickets(book, [row], terms));
}

async function receiptStations(lesson) {
  if (lesson.legacyTicket) return [];
  if (lesson.station && !lesson.legacyStation) {
    const { book, stations, terms } = await awardStations(lesson.book);
    return [{ book, stations: stations.filter(row => row.id === lesson.station), terms }];
  }
  if (!lesson.dailyReview) return [];
  const byBook = new Map();
  for (const { book, id } of lesson.receiptWords || lesson.queue) {
    if (!byBook.has(book)) byBook.set(book, new Set());
    byBook.get(book).add(id);
  }
  const catalog = await books();
  return Promise.all([...byBook].filter(([book]) => catalog.some(item => item.id === book)).map(async ([book, ids]) => {
    const { stations, terms } = await awardStations(book);
    return { book, stations: stations.filter(row => row.words.some(id => ids.has(id))), terms };
  }));
}

function go(page) {
  if (location.hash === `#${page}`) render();
  else location.hash = page;
}

function pickLocalPhoto(parent, onPick) {
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = 'image/*';
  picker.hidden = true;
  picker.addEventListener('change', async () => {
    const [file] = picker.files;
    picker.remove();
    if (!file) return;
    try { await onPick(file); }
    catch (error) { toast(error.message); }
  }, { once: true });
  picker.addEventListener('cancel', () => picker.remove(), { once: true });
  parent.append(picker);
  picker.click();
}

function stopLessonVoice() {
  clearTimeout(lessonVoiceTimer);
  stopAudio();
}

function scheduleNextLessonArt(lesson, version) {
  if (lesson?.phase !== 'card') return;
  const next = lesson.queue[lesson.position + 1];
  if (!next || (next.questionKind && next.questionKind !== 'learn')) return;
  const key = wordCardArt(next);
  if (!key) return;

  function warmNextArt() {
    const start = () => {
      cancelArtSchedule = null;
      const connection = navigator.connection;
      if (version !== renderVersion || document.hidden || pendingArtPreload ||
          connection?.saveData || /2g$/.test(connection?.effectiveType)) return;
      pendingArtPreload = preloadArt(key).catch(() => {}).finally(() => { pendingArtPreload = null; });
    };
    if (window.requestIdleCallback) {
      const idle = window.requestIdleCallback(start, { timeout: 1000 });
      cancelArtSchedule = () => window.cancelIdleCallback(idle);
    } else {
      const timer = setTimeout(start, 120);
      cancelArtSchedule = () => clearTimeout(timer);
    }
  }

  const current = main.querySelector('.lesson-card .lesson-art');
  if (!current || (current.complete && current.naturalWidth)) warmNextArt();
  else {
    current.addEventListener('load', warmNextArt, { once: true });
    cancelArtSchedule = () => current.removeEventListener('load', warmNextArt);
  }
}

function playLessonPrompt(word, automatic = false) {
  speak(word, 'term', automatic, null, playing => {
    main.toggleAttribute('data-prompt-playing', playing);
    lessonWave?.setActive(playing);
  });
}

function scheduleLessonVoice(lesson, sentence) {
  const word = lesson?.queue[lesson.position];
  if (!word) return;
  const { phase, answer, position } = lesson;
  const step = `${phase}/${position}/${Boolean(answer)}`;
  if (voicedLesson === lesson && voicedStep === step) return;
  voicedLesson = lesson;
  voicedStep = step;
  stopLessonVoice();
  const isCurrent = () => !document.hidden && route()[0] === 'study' && state.resume === lesson &&
    lesson.position === position && lesson.phase === phase && lesson.answer === answer;
  const example = () => {
    if (isCurrent() && state.settings.sentences && sentence) speak(word, sentence.type, true);
  };
  if (phase === 'card') {
    lessonVoiceTimer = setTimeout(() => {
      if (!isCurrent()) return;
      if (state.settings.autoplay) speak(word, 'term', true, example);
      else example();
    }, 230);
  } else if (answer) {
    lessonVoiceTimer = setTimeout(example, 430);
  } else if (['listen', 'dictation'].includes(answerMode(lesson, word))) {
    lessonVoiceTimer = setTimeout(() => { if (isCurrent()) playLessonPrompt(word, true); }, 150);
  }
}

function animateWordTurn({ article, bounds, viewport }) {
  const body = main.querySelector('.portrait-lesson .lesson-body');
  const incoming = body?.firstElementChild;
  if (!incoming?.animate || viewport.width !== innerWidth || viewport.screenHeight !== innerHeight) return;
  const dock = main.querySelector('.portrait-lesson .practice-dock');
  incoming.inert = true;
  if (dock) dock.inert = true;
  article.classList.add('turning-word');
  article.setAttribute('inert', '');
  article.setAttribute('aria-hidden', 'true');
  const overlay = document.createElement('div');
  overlay.className = 'word-turn-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.top = `${viewport.top}px`;
  overlay.style.height = `${viewport.height}px`;
  article.style.top = `${bounds.top - viewport.top}px`;
  article.style.left = `${bounds.left}px`;
  article.style.width = `${bounds.width}px`;
  article.style.margin = '0';
  overlay.append(article);
  body.append(overlay);
  const timing = { duration: 365, easing: 'cubic-bezier(.28,.04,.17,1)' };
  const distance = bounds.width;
  const exiting = article.animate([{ transform: 'translateX(0)', opacity: 1 },
    { transform: `translateX(${-distance}px)`, opacity: .32 }], timing);
  const entering = incoming.animate([{ transform: `translateX(${distance}px)`, opacity: .32 },
    { transform: 'translateX(0)', opacity: 1 }], timing);
  const finish = () => {
    if (cancelWordTurn !== finish) return;
    cancelWordTurn = null;
    exiting.cancel();
    entering.cancel();
    overlay.remove();
    incoming.inert = false;
    if (dock) dock.inert = false;
  };
  cancelWordTurn = finish;
  return Promise.allSettled([exiting.finished, entering.finished]).then(finish);
}

async function turnWord(advance) {
  if (turningWord) return;
  const origin = location.hash;
  const version = renderVersion;
  const turn = {};
  turningWord = turn;
  const article = main.querySelector('.portrait-lesson .lesson-body > article');
  const motion = article && !state.settings.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let previous = null;
  if (motion) {
    const top = main.querySelector('.practice-header').getBoundingClientRect().bottom;
    const bottom = main.querySelector('.practice-dock').getBoundingClientRect().top;
    previous = { article, bounds: article.getBoundingClientRect(), viewport: {
      top, height: Math.max(0, bottom - top), width: innerWidth, screenHeight: innerHeight
    } };
  }
  try {
    stopLessonVoice();
    playCue('paper-turn');
    await advance();
    if (turningWord !== turn || location.hash !== origin || renderVersion !== version) return;
    await render(false, previous);
  } finally {
    if (turningWord === turn) turningWord = null;
  }
}

function submitLesson(value, direct) {
  if (!state.resume || turningWord) return;
  const answer = grade(value, direct);
  if (!answer) return;
  stopLessonVoice();
  playCue(answer.correct ? 'answer-right' : 'answer-retry');
  render(true);
}

let spellingSegmenter;

function syncStudyKeyboard() {
  const viewport = window.visualViewport;
  const field = main.querySelector('#spell-form input');
  const open = field?.inputMode === 'text' && viewport?.scale === 1 && innerHeight - viewport.height > 60;
  main.toggleAttribute('data-study-keyboard', open);
  if (open) {
    const inset = Math.max(0, innerHeight - (viewport.height + viewport.offsetTop));
    main.style.setProperty('--study-keyboard-inset', `${inset}px`);
  } else {
    main.style.removeProperty('--study-keyboard-inset');
  }
}

function editSpelling(field, insert) {
  const { value } = field;
  let start = field.selectionStart ?? value.length;
  let end = field.selectionEnd ?? start;
  if (!insert && start === end && start > 0) start--;
  if (/[^\x00-\x7f]/.test(value) && typeof Intl.Segmenter === 'function') {
    spellingSegmenter ||= new Intl.Segmenter('en', { granularity: 'grapheme' });
    const segments = spellingSegmenter.segment(value);
    const first = segments.containing(start);
    const last = segments.containing(end);
    if (first && start > first.index) start = first.index;
    if (last && end > last.index) end = last.index + last.segment.length;
  }
  field.setRangeText(insert, start, end, 'end');
  if (field.value !== value) field.dispatchEvent(new Event('input', { bubbles: true }));
  else playCue('choice-tap');
}

function closeWordCard() {
  if (closingWordCard) return closingWordCard;
  if (!dialog.open || dialog.dataset.view !== 'word-card') return;
  const close = () => {
    if (dialog.dataset.view === 'word-card') dialog.close();
    closingWordCard = null;
  };
  if (!dialog.animate || state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    close();
    return;
  }
  const { opacity, transform } = getComputedStyle(dialog);
  for (const animation of dialog.getAnimations()) animation.cancel();
  const animation = dialog.animate([
    { opacity, transform },
    { opacity: 0, transform: 'translateY(20px) scale(.96)' }
  ], { duration: 170, easing: 'cubic-bezier(.4,0,.72,.5)', fill: 'forwards' });
  closingWordCard = animation.finished.catch(() => {}).then(() => {
    close();
    animation.cancel();
  });
  return closingWordCard;
}

function popPaperMark(control, face = false) {
  const glyph = control?.querySelector('svg');
  if (!glyph?.animate) return;
  for (const animation of glyph.getAnimations()) animation.cancel();
  if (state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  return glyph.animate([.84, 1.23, .97, 1].map(scale => ({
    transform: face ? `scale(${scale}) rotate(${(scale - 1) * 28}deg)`
      : `scale(${scale}) translateY(${(1 - scale) * 8}px)`
  })), { duration: 325, easing: 'cubic-bezier(.333333,.666667,.666667,1)' });
}

function syncReviewStart(panel, catalog) {
  const start = panel.querySelector('[data-action="review-start"]');
  start.disabled = !state.resume?.dailyReview && !state.pausedReview && !dailyReviewWords(reviewWords(catalog)).length;
}

function openTravelSheet({ title, view, content, beforeTitle = '', pinnedTitle = false, choose }) {
  const sheet = document.createElement('dialog');
  sheet.className = 'travel-sheet';
  sheet.dataset.view = view;
  sheet.setAttribute('aria-labelledby', 'travel-sheet-title');
  const heading = `<h2 id="travel-sheet-title">${esc(title)}</h2>`;
  sheet.innerHTML = `<div class="travel-sheet-panel">
    <button type="button" class="travel-sheet-handle" aria-label="关闭"></button>
    ${pinnedTitle ? heading : ''}
    <div class="travel-sheet-body">${beforeTitle}${pinnedTitle ? '' : heading}${content}</div>
  </div>`;
  const panel = sheet.querySelector('.travel-sheet-panel');
  const handle = sheet.querySelector('.travel-sheet-handle');
  const motion = panel.animate && !state.settings.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const address = location.hash;
  const progress = state;
  let closing = false;
  let drag;
  let slide;
  let fade;

  async function dismiss(value) {
    if (closing || !sheet.open) return;
    closing = true;
    if (sheet.contains(document.activeElement) && document.activeElement.matches('input')) document.activeElement.blur();
    if (motion) {
      const { transform, opacity } = getComputedStyle(panel);
      slide?.cancel();
      fade?.cancel();
      const easing = 'cubic-bezier(.42,0,.63,1)';
      const offset = `${transform === 'none' ? '' : transform} translateY(64px)`;
      slide = panel.animate([{ transform }, { transform: offset }], { duration: 190, easing, fill: 'forwards' });
      fade = panel.animate([{ opacity }, { opacity: 0 }], { duration: 190, easing, fill: 'forwards' });
      await fade.finished.catch(() => {});
    }
    if (!sheet.open) return;
    sheet.close();
    if (value && state === progress && location.hash === address) await choose(value);
  }

  sheet.addEventListener('click', event => {
    const option = event.target.closest('[data-sheet-choice]');
    if (event.target === sheet || event.target.closest('[data-sheet-cancel]')) dismiss();
    else if (option) dismiss(option.dataset.sheetChoice).catch(error => toast(error.message));
  });
  sheet.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  sheet.addEventListener('close', () => {
    slide?.cancel();
    fade?.cancel();
    sheet.remove();
  }, { once: true });
  handle.addEventListener('click', event => {
    event.stopPropagation();
    if (event.detail === 0) dismiss();
  });
  handle.addEventListener('pointerdown', event => {
    if (closing || !event.isPrimary || event.button !== 0) return;
    slide?.cancel();
    panel.style.transform = '';
    drag = { id: event.pointerId, y: event.clientY };
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId || closing) return;
    panel.style.transform = `translateY(${Math.max(0, event.clientY - drag.y)}px)`;
  });
  const endDrag = event => {
    if (drag?.id !== event.pointerId) return;
    const distance = event.clientY - drag.y;
    drag = null;
    if (closing) return;
    if (event.type === 'pointerup' && (distance > 44 || Math.abs(distance) < 6)) {
      dismiss();
      return;
    }
    const transform = panel.style.transform;
    panel.style.transform = '';
    if (motion && transform) slide = panel.animate([{ transform }, { transform: 'none' }], 180);
  };
  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('lostpointercapture', endDrag);

  document.body.append(sheet);
  sheet.showModal();
  if (motion) {
    const easing = 'cubic-bezier(.19,.81,.21,1)';
    slide = panel.animate([{ transform: 'translateY(72px)' }, { transform: 'none' }], { duration: 330, easing });
    fade = panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing });
  }
  return { sheet, dismiss };
}

function openReviewGoalSheet() {
  openTravelSheet({
    view: 'review-goal',
    title: '每日复习目标',
    content: `<div class="review-goal-options">${reviewGoals.map(goal =>
      `<button type="button" data-sheet-choice="${goal}" aria-pressed="${goal === state.settings.goal}"
        ${goal === state.settings.goal ? 'autofocus' : ''}>
        ${goal} 个词${goal === state.settings.goal ? icon('paper-check') : ''}</button>`).join('')}</div>`,
    async choose(value) {
      const goal = Number(value);
      if (goal === state.settings.goal) return;
      state.settings.goal = goal;
      reconcileActiveDraft();
      save();
      for (const value of main.querySelectorAll('[data-review-goal-value]')) value.textContent = `${goal} 个词`;
      const review = main.querySelector('.review-paper');
      if (!review) return;
      review.querySelector('.review-goal span').textContent = `每天 ${goal} 词`;
      const catalog = await books();
      if (review.isConnected) syncReviewStart(review, catalog);
    }
  });
}

function openBookSheet(catalog) {
  const { sheet } = openTravelSheet({
    view: 'settings-books',
    title: '当前词书',
    pinnedTitle: true,
    content: `<div class="settings-book-picker">${catalog.map(book => {
      const selected = book.id === state.book;
      return `<button type="button" data-sheet-choice="${esc(book.id)}" aria-pressed="${selected}" ${selected ? 'autofocus' : ''}>
        ${art(`jacket-${book.id}`)}<span>${esc(book.label)}</span>
        ${selected ? `<svg class="settings-book-selected" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="50"/><path d="M26 50 L43 66 L74 34"/></svg>` : ''}</button>`;
    }).join('')}</div>`,
    choose(id) {
      if (id === state.book) return;
      const book = catalog.find(book => book.id === id);
      if (!book) return;
      selectBook(id);
      reconcileActiveDraft();
      const row = main.querySelector('[data-action="settings-books"] [data-setting-value]');
      if (row) row.textContent = book.label;
      showSidebarBook(book);
    }
  });
  const list = sheet.querySelector('.travel-sheet-body');
  const selected = list.querySelector('[aria-pressed="true"]');
  if (selected) {
    const bounds = selected.getBoundingClientRect();
    const listBounds = list.getBoundingClientRect();
    list.scrollTop += bounds.top - listBounds.top - (list.clientHeight - bounds.height) / 2;
  }
  const syncFades = () => {
    list.style.setProperty('--sheet-fade-top', `${Math.min(14, list.scrollTop)}px`);
    list.style.setProperty('--sheet-fade-bottom', `${Math.max(0, Math.min(14, list.scrollHeight - list.clientHeight - list.scrollTop))}px`);
  };
  list.addEventListener('scroll', syncFades, { passive: true });
  const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncFades) : null;
  resize?.observe(list);
  sheet.addEventListener('close', () => resize?.disconnect(), { once: true });
  syncFades();
}

const trimPassportName = name => name.replace(/^[\t-\r\p{Z}]+|[\t-\r\p{Z}]+$/gu, '');

function openPassportNameSheet() {
  const name = state.settings.name || '小旅人';
  const { sheet, dismiss } = openTravelSheet({
    title: '旅人名称',
    view: 'passport-name',
    beforeTitle: art(playerAvatar(), 'passport-name-picture'),
    content: `<form class="passport-name-form">
      <input name="name" aria-label="旅人名称" enterkeyhint="done" autocomplete="off" autofocus
        placeholder="输入旅人名称" value="${esc(name)}" required>
      <div class="passport-name-actions">
        <button type="button" data-sheet-cancel>取消</button><button type="submit">保存</button>
      </div></form>`,
    choose(name) {
      restore({ ...state, settings: { ...state.settings, name } });
      const passport = main.querySelector('.passport-name strong');
      if (passport) passport.textContent = name;
      topbar.querySelector('.profile strong').textContent = name;
      topbar.querySelector('.profile span').textContent = Array.from(name)[0];
    }
  });
  const form = sheet.querySelector('form');
  const field = form.elements.name;
  const submit = form.querySelector('[type="submit"]');
  const updateSubmit = () => { submit.disabled = !trimPassportName(field.value); };
  form.addEventListener('input', updateSubmit);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const value = trimPassportName(field.value);
    if (value) dismiss(value).catch(error => toast(error.message));
  });
  field.select();
  updateSubmit();

  const viewport = window.visualViewport;
  if (!viewport) return;
  const fitKeyboard = () => {
    const keyboard = viewport.scale === 1 && innerHeight - viewport.height > 60;
    sheet.style.setProperty('--passport-viewport-height', keyboard ? `${viewport.height}px` : '100%');
    sheet.style.setProperty('--passport-viewport-top', keyboard ? `${viewport.offsetTop}px` : '0px');
  };
  const listeners = new AbortController();
  viewport.addEventListener('resize', fitKeyboard, { signal: listeners.signal });
  viewport.addEventListener('scroll', fitKeyboard, { signal: listeners.signal });
  sheet.addEventListener('close', () => listeners.abort(), { once: true });
  fitKeyboard();
}

async function updateReviewMark(row, element, word, book, color) {
  const panel = row.closest('.review-paper');
  const address = location.hash;
  const holder = document.createElement('template');
  holder.innerHTML = lightPicker(word, book, color, true);
  const marker = holder.content.firstElementChild;
  const focused = document.activeElement === element;
  for (const animation of element.querySelector('svg')?.getAnimations() || []) animation.cancel();
  element.replaceWith(marker);
  if (focused) marker.focus({ preventScroll: true });
  const animation = popPaperMark(marker, true);
  const catalog = await books();
  if (!panel.isConnected || location.hash !== address) return;
  syncReviewStart(panel, catalog);
  if (color !== 'blue') return;
  try {
    await animation?.finished;
  } catch {
    return;
  }
  if (!marker.isConnected || location.hash !== address || familiarityForKey(familiarityKey(word))?.light !== 'blue') return;
  const list = row.parentElement;
  const nextFocus = (row.nextElementSibling || row.previousElementSibling)?.querySelector('.word-light');
  const restoreFocus = document.activeElement === marker;
  row.remove();
  const count = list.childElementCount;
  panel.querySelector('.review-paper-banner p').textContent = `${count} 个待复习词`;
  panel.querySelector('.review-paper-empty').hidden = count !== 0;
  if (restoreFocus) (nextFocus || panel.querySelector('.review-goal')).focus({ preventScroll: true });
}

function reconcileActiveDraft() {
  let draft = state.resume;
  while (draft) {
    const active = reconcileLesson(draft);
    if (active) {
      draft = active;
      break;
    }
    const interrupted = draft.dailyReview ? state.pausedStation : null;
    if (draft.dailyReview) state.pausedStation = null;
    draft = interrupted || takeNextStationDraft();
  }
  if (draft !== state.resume) {
    state.resume = draft;
    save();
  }
}

function pauseDailyReview() {
  if (!state.resume?.dailyReview) return;
  state.pausedReview = state.resume;
  state.resume = state.pausedStation;
  state.pausedStation = null;
  save();
}

async function startStation(book, chapter, isCurrent = () => true) {
  const address = location.hash;
  let data = stationDraft(book, chapter) ? null : await stationLookup({ id: book }, chapter);
  if (location.hash !== address || !isCurrent()) return;
  selectBook(book);
  pauseDailyReview();
  reconcileActiveDraft();
  if (state.resume?.dailyReview || state.resume?.station !== chapter) {
    switchStationDraft(chapter);
    pauseDailyReview();
    reconcileActiveDraft();
  }
  if (state.resume) {
    go('study');
    return;
  }
  data ||= await stationLookup({ id: book }, chapter);
  if (state.book !== book || state.resume || location.hash !== address || !isCurrent()) return;
  if (!data.words.length) return toast('本站暂无单词');
  const words = stationStudyWords(data.words, book);
  if (!words.length) return toast('本站已通关');
  newLesson(book, data.group, words);
  go('study');
}

async function openMapToday(element, bookId) {
  if (document.querySelector('.travel-sheet[open]')) return;
  const day = dateKey();
  playCue('paper-open');
  if (studyDayCount(day)) {
    go(`check-in/${day}/map`);
    return;
  }
  const [catalog, stations, terms] = await Promise.all([books(), groups(bookId), stationTerms(bookId)]);
  if (!element.isConnected || route()[0] !== 'map' || document.querySelector('.travel-sheet[open]')) return;
  const book = catalog.find(book => book.id === bookId);
  const { station, active, label } = mapStudyTarget(bookId, stations, terms);
  const fallback = stations.length ? 'review' : 'books';
  const caption = station ? `第 ${station.id} 站  ·  ${station.title}` : book?.label;
  const captionAction = station ? label : stations.length ? '去复习' : '去书架找单词';
  const glyph = station ? 'travel-plane' : stations.length ? 'travel-review' : 'travel-books';
  openTravelSheet({
    view: 'map-today',
    title: '今日还未学习',
    beforeTitle: art('portrait-G', 'map-today-portrait'),
    content: `<p class="map-today-caption">${esc(caption)}</p>
      <button type="button" class="map-today-action" data-sheet-choice="continue">${icon(glyph)} ${captionAction}</button>`,
    choose() {
      if (active && station) return go('study');
      if (station) return startStation(bookId, station.id);
      go(fallback);
    }
  });
}

async function startDailyReview(candidates, individual = false) {
  const pending = state.pausedReview;
  if (!state.resume?.dailyReview && pending) {
    state.pausedStation = state.resume;
    state.pausedReview = null;
    state.resume = pending;
    reconcileActiveDraft();
    save();
  }
  if (!state.resume?.dailyReview) {
    const words = dailyReviewWords(candidates);
    if (!words.length) {
      if (individual && state.resume) return go('study');
      if (pending) return render(true);
      if (individual) return;
      return toast('今天的复习已收好');
    }
    const progress = state;
    const resume = state.resume;
    const version = renderVersion;
    const address = location.hash;
    let book = state.book;
    let stations = await groups(book);
    for (const word of words) {
      if (stations.length) break;
      if (word.book === book) continue;
      book = word.book;
      stations = await groups(book);
    }
    if (state !== progress || state.resume !== resume || renderVersion !== version || location.hash !== address) return;
    if (book !== state.book) {
      selectBook(book);
      reconcileActiveDraft();
    }
    state.pausedStation = state.resume;
    newLesson(book, null, words, 'review', undefined, true, reviewStation(stations, { queue: words }));
  }
  if (dialog.open) dialog.close();
  go('study');
}

async function prepareOffline(book) {
  if (offlineTask) return toast('已有词书正在下载');
  const pending = new AbortController();
  const job = { pending, files: null };
  offlineTask = job;
  const name = book === 'voice' ? '离线朗读' : book === 'all' ? '完整词库' :
    (await books()).find(item => item.id === book)?.title || '离线词书';
  showDialog(name, '<p role="status" id="offline-status">正在列出离线资源…</p>');
  try {
    let resources;
    if (book === 'voice') resources = await completeLibrary(await missingOfflineVoice());
    else if (book === 'all') resources = await completeLibrary();
    else resources = { files: await requiredFiles(book) };
    const { files, bytes } = resources;
    if (!dialog.open || pending.signal.aborted || offlineTask !== job) return;
    showDialog(name, `<p role="status" id="offline-status">${bytes ? `完整下载约 ${Math.ceil(bytes / 1000000)} MB` : '准备下载'}</p>
      <progress id="offline-progress" max="${files.length}" value="0" aria-label="下载进度"></progress>
      <div class="actions">${button('开始下载', `confirm-offline/${book}`, 'download', 'btn primary')}</div>`);
    job.files = files;
  } catch {
    if (offlineTask === job && dialog.open) showDialog(name, '<p>词书资源暂时无法读取。</p>');
    if (offlineTask === job) offlineTask = null;
  }
}

async function runOffline(book) {
  const job = offlineTask;
  if (!job?.files) return;
  dialog.querySelector('button[data-action^="confirm-offline"]').disabled = true;
  const progress = dialog.querySelector('#offline-progress');
  const status = dialog.querySelector('#offline-status');
  try {
    await downloadBook(book, (done, total) => {
      progress.value = done;
      status.textContent = `已下载 ${done} / ${total} 个资源`;
    }, job.pending.signal, job.files);
    dialog.close();
    toast(book === 'voice' ? '离线朗读已更新' :
      book === 'all' ? '完整词库已下载，可断网学习' : '词书已下载，可断网学习');
    if (route()[0] === 'settings') render(true);
  } catch (error) {
    if (!job.pending.signal.aborted && dialog.open) {
      showDialog('离线下载中断', `<p>${esc(error.message)}</p>${button('重试', `offline/${book}`, 'rotate-ccw')}`);
    }
  } finally {
    if (offlineTask === job) offlineTask = null;
  }
}

async function act(element) {
  const [action, encoded, third, kind] = element.dataset.action.split('/');
  if (turningWord && element.closest?.('.portrait-lesson')) return;
  const id = decodeURIComponent(encoded || '');
  const sub = decodeURIComponent(third || '');
  const current = state.resume?.queue[state.resume.position];
  if (action === 'close') {
    if (dialog.dataset.view === 'word-card') await closeWordCard();
    else dialog.close();
  }
  else if (action === 'reload') await render();
  else if (action === 'guide-step') go(`guide/${id}`);
  else if (action === 'guide-book') {
    saveGuideSession({ book: id, replay: guideSession?.replay === true });
    for (const cover of main.querySelectorAll('.guide-covers button')) {
      const selected = cover === element;
      cover.setAttribute('aria-pressed', String(selected));
      cover.querySelector('.book-ribbon').hidden = !selected;
    }
  } else if (action === 'guide-open') {
    saveGuideSession({ book: state.book, replay: true });
    go('guide');
  } else if (action === 'guide-close' || action === 'guide-finish') {
    if (action === 'guide-finish') {
      selectBook(guideSession?.book || state.book);
      state.guideComplete = true;
      save();
      guideDeparture = captureGuideDeparture(main, element.classList.contains('guide-next'), () => { guideDeparture = undefined; });
    }
    saveGuideSession(null);
    go(action === 'guide-close' ? 'settings' : 'map');
  } else if (action === 'switch') {
    playCue('paper-turn');
    selectBook(id);
    go('map');
  } else if (action === 'settings-theme' && ['system', 'light', 'dark'].includes(id)) {
    await selectAppearance(id);
  } else if (action === 'settings-books') {
    const catalog = await books();
    if (element.isConnected && route()[0] === 'settings' && !document.querySelector('.travel-sheet[open]')) openBookSheet(catalog);
  } else if (action === 'settings-avatar') {
    const address = location.hash;
    pickLocalPhoto(main, async file => {
      const picture = await readLocalPhoto(file, 384);
      if (location.hash !== address) return;
      const avatar = 'drawing-passport';
      restore({ ...state, settings: { ...state.settings, avatar }, pictures: { ...state.pictures, [avatar]: picture } });
      const control = main.querySelector('.passport-avatar');
      if (control) control.innerHTML = art(avatar);
    });
  } else if (action === 'settings-name') {
    openPassportNameSheet();
  } else if (action === 'settings-feedback') {
    showDialog('发送问题反馈', `<p>请用常用的邮件应用联系 <span data-feedback-email>${feedbackEmail}</span></p>
      <div class="actions">${button('复制邮箱', 'settings-copy-email', 'copy')}${button('完成', 'close', '', 'btn primary')}</div>`);
  } else if (action === 'settings-copy-email') {
    try {
      await navigator.clipboard.writeText(feedbackEmail);
      if (element.isConnected && dialog.open) dialog.close();
      toast('已复制反馈邮箱');
    } catch {
      if (!element.isConnected || !dialog.open) return;
      const range = document.createRange();
      range.selectNodeContents(dialog.querySelector('[data-feedback-email]'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      toast('邮箱已选中，可手动复制');
    }
  } else if (action === 'settings-rate') {
    showDialog('朗读速度', `<div class="settings-rate-options">${readingRates.map(rate =>
      `<button type="button" data-action="settings-set-rate/${rate}">${rate}</button>`).join('')}</div>`);
    dialog.dataset.view = 'settings-rate';
    dialog.setAttribute('aria-labelledby', 'settings-rate-title');
    dialog.querySelector('h2').id = 'settings-rate-title';
  } else if (action === 'settings-set-rate' && readingRates.includes(id)) {
    restore({ ...state, settings: { ...state.settings, rate: Number(id) } });
    dialog.close();
    main.querySelector('[data-action="settings-rate"] [data-setting-value]').textContent = `${id}×`;
  } else if (action === 'voice-samples') {
    releaseImages(dialog);
    dialog.dataset.view = 'voice-samples';
    dialog.setAttribute('aria-labelledby', 'voice-samples-title');
    dialog.innerHTML = `<header class="voice-samples-header">${glassBackButton('close')}
      <h2 id="voice-samples-title">声线试听</h2></header>
      <div class="voice-samples">${voiceSamples.map(([file, name, description]) =>
      `<button type="button" data-action="voice-sample/${file}" aria-pressed="false">
        <span class="voice-sample-wave" aria-hidden="true">≋</span>
        <span><strong lang="en">${name}</strong><small>${description}</small></span>
        <span class="voice-sample-play" aria-hidden="true">▶</span><span class="voice-sample-stop" aria-hidden="true">■</span>
      </button>`).join('')}</div>`;
    if (!dialog.open) dialog.showModal();
  } else if (action === 'voice-sample' && voiceSamples.some(([file]) => file === id)) {
    if (element.getAttribute('aria-pressed') === 'true') stopAudio();
    else voiceSample(id, playing => element.setAttribute('aria-pressed', String(playing)));
  } else if (action === 'map-today') {
    await openMapToday(element, id);
  } else if (action === 'start') {
    if (!element.disabled) await startStation(id, Number(sub), () => element.isConnected);
  } else if (action === 'card-next') {
    await turnWord(nextCard);
  } else if (action === 'card-quiz') {
    await turnWord(enterQuiz);
  } else if (action === 'quiz-next') {
    const lesson = state.resume;
    if (!lesson?.answer) return;
    await turnWord(async () => {
      const key = wordKey(current.book, current.id);
      const alreadyResolved = Object.hasOwn(lesson.results, key);
      await nextQuestion();
      if (lesson.finishedOn && lesson.station && !lesson.legacyStation) {
        const { book, stations, terms } = await awardStations(lesson.book);
        const row = stations.find(row => row.id === lesson.station);
        if (state.resume === lesson && stationFinished(book, row, terms)) {
          const station = stageKey(book, row.id);
          lesson.earnedStamp = !state.stations[station] && !state.tickets[station];
          lesson.impressed = true;
          state.stations[station] ||= new Date(`${lesson.finishedOn}T00:00:00`).getTime();
          save();
        }
      } else if (!lesson.finishedOn && lesson.dailyReview && !alreadyResolved &&
        Object.hasOwn(lesson.results, key) && state.records[key]?.light === 'blue') {
        await awardForWord(current).catch(console.error);
      }
    });
  } else if (action === 'check-answer') {
    if (!state.resume || state.resume.selection == null) return;
    submitLesson(state.resume.selection);
  } else if (action === 'answer') {
    if (!current || state.resume.answer) return;
    playCue('choice-tap');
    const optionIndex = Number(id);
    state.resume.selection = current.questionOptions?.[optionIndex] ?? element.dataset.value;
    const optionID = current.questionOptionRefs?.[optionIndex]?.id;
    if (optionID != null) state.resume.selectionID = optionID;
    else delete state.resume.selectionID;
    for (const option of main.querySelectorAll('.option')) option.setAttribute('aria-pressed', String(option === element));
    const reply = main.querySelector('.quiz-reply');
    if (reply) {
      reply.classList.add('selected');
      reply.querySelector('span').textContent = state.resume.selection;
    }
    const check = main.querySelector('[data-action="check-answer"]');
    if (check) check.disabled = false;
    save();
  } else if (action === 'letter' || action === 'letter-delete') {
    const field = main.querySelector('#spell-form input');
    if (!field || !current) return;
    const letter = element.dataset.letterUnit == null ? id : String.fromCharCode(Number(element.dataset.letterUnit));
    editSpelling(field, action === 'letter-delete' ? '' : letter);
  } else if (action === 'letter-keyboard') {
    const field = main.querySelector('#spell-form input');
    if (field) {
      field.inputMode = 'text';
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      syncStudyKeyboard();
    }
  } else if (action === 'show-listen-term') {
    const term = main.querySelector('#listen-term');
    if (term) {
      stopListenReveal?.();
      stopListenReveal = undefined;
      term.hidden = !term.hidden;
      element.setAttribute('aria-expanded', String(!term.hidden));
      element.textContent = term.hidden ? '显示英文' : '隐藏英文';
      if (!term.hidden) stopListenReveal = revealListenTerm(term);
    }
  } else if (action === 'remember') {
    submitLesson(id === 'yes' ? '' : '想不起来', id === 'yes');
  } else if (action === 'reveal') {
    state.resume.revealed = true;
    save();
    render(true);
  } else if (action === 'lesson-audio' && current) {
    clearTimeout(lessonVoiceTimer);
    if (element.classList.contains('practice-replay')) playLessonPrompt(current);
    else speak(current, id);
  }
  else if (action === 'widget-audio' && readings[id]) speak(readings[id], 'example');
  else if (action === 'review-start') {
    return startDailyReview(reviewWords(await books()));
  } else if (action === 'review-goal') {
    openReviewGoalSheet();
  } else if (action === 'shelf-tier' && wordShelf) {
    wordShelf.setTier(id);
    dialog.close();
  } else if (action === 'shelf-practice' && wordShelf) {
    const shelf = wordShelf;
    const book = shelf.book;
    const address = location.hash;
    const stations = await groups(book);
    if (wordShelf !== shelf || location.hash !== address) return;
    selectBook(book);
    reconcileActiveDraft();
    if (!state.resume) {
      // The shelf sets the initial queue before reconciliation drops today's words.
      const words = dailyReviewWords(shelf.practiceWords(), book, { includeReviewed: true });
      if (words.length) {
        newLesson(book, null, words, 'review', undefined, true, reviewStation(stations, { queue: words }));
        reconcileActiveDraft();
      }
    }
    go(state.resume ? 'study' : 'map');
  } else if (action === 'finish') {
    const lesson = state.resume;
    if (!lesson?.finishedOn) return;
    const mapBook = state.book;
    const [editions, map] = await Promise.all([receiptStations(lesson), awardStations(mapBook)]);
    if (state.resume !== lesson || state.book !== mapBook || route()[0] !== 'study') return;
    if (lesson.legacyTicket) fileLegacyTicket(lesson.legacyTicket);
    const awards = editions.flatMap(({ book, stations, terms }) => collectTickets(book, stations, terms, lesson));
    const interrupted = lesson.dailyReview ? state.pausedStation : null;
    if (lesson.dailyReview) state.pausedStation = null;
    state.resume = interrupted || takeNextStationDraft();
    const mapAwards = recoverMapTickets(map.book, map.stations, map.terms);
    if (mapAwards.length || awards.length) queueAwards(mapBook, [...mapAwards, ...awards]);
    else save();
    go('map');
  } else if (action === 'light') {
    if (!['red', 'yellow', 'blue'].includes(kind)) return;
    const [page, section] = route();
    if (wordCatalog && page === 'catalog') {
      const word = wordCatalog.markLight(id, sub, kind, element);
      if (word && kind === 'blue') await awardForWord(word).catch(console.error);
      return;
    }
    const stationOpen = !element.closest('.station-paper[data-locked="true"]');
    const encountered = (main.contains(element) && (page === 'words' || (page === 'station' && stationOpen))) ||
      (page === 'journal' && section === 'days');
    const currentAction = element.dataset.action;
    const word = await findWord(id, sub);
    if (!element.isConnected || element.dataset.action !== currentAction) return;
    if (!word) throw new Error('找不到这个词条');
    markFamiliarity(word, id, kind, encountered);
    save();
    playCue(`lamp-${kind}`);
    const reviewRow = element.closest('.review-paper-words .station-paper-word');
    if (reviewRow) {
      const updated = updateReviewMark(reviewRow, element, word, id, kind);
      if (kind === 'blue') await awardForWord({ ...word, book: id }).catch(console.error);
      await updated;
      return;
    }
    if (wordShelf) {
      const holder = document.createElement('template');
      holder.innerHTML = lightPicker(word, id, kind, true);
      const marker = holder.content.firstElementChild;
      const focused = document.activeElement === element;
      for (const animation of element.querySelector('svg')?.getAnimations() || []) animation.cancel();
      element.replaceWith(marker);
      if (focused) marker.focus({ preventScroll: true });
      const updated = wordShelf.afterMark(word, marker, popPaperMark(marker, true));
      if (kind === 'blue') await awardForWord({ ...word, book: id }).catch(console.error);
      await updated;
      return;
    }
    if (refreshWordEditor) {
      if (!refreshWordEditor(word)) {
        const holder = document.createElement('template');
        holder.innerHTML = lightPicker(word, id, kind, true);
        const marker = holder.content.firstElementChild;
        const focused = document.activeElement === element;
        for (const animation of element.querySelector('svg')?.getAnimations() || []) animation.cancel();
        element.replaceWith(marker);
        if (focused) marker.focus({ preventScroll: true });
        popPaperMark(marker, true);
      }
      if (kind === 'blue') await awardForWord({ ...word, book: id }).catch(console.error);
      return;
    }
    if (kind === 'blue') await awardForWord({ ...word, book: id }).catch(console.error);
    if (dialog.open && dialog.querySelector('.detail-card')) await wordDetail(word, id, page === 'review');
    else if (main.querySelector('#familiarity')?.value) main.querySelector('#familiarity').dispatchEvent(new Event('change'));
    else if (element.isConnected) {
      const restoreFocus = document.activeElement === element;
      const holder = document.createElement('template');
      holder.innerHTML = lightPicker(word, id, undefined, element.classList.contains('station-light'));
      const marker = holder.content.firstElementChild;
      element.replaceWith(marker);
      if (restoreFocus) marker.focus({ preventScroll: true });
      if (marker.closest('.station-paper, .calendar-word')) popPaperMark(marker, true);
    }
    if (updateStationProgress) await updateStationProgress();
  } else if (action === 'catalog-save') {
    if (route()[0] === 'catalog') wordCatalog?.bookmark(id, sub, element);
  } else if (['word', 'speak', 'save', 'review-word', 'remove'].includes(action)) {
    if (action === 'review-word' && route()[0] !== 'review') return;
    const page = route()[0];
    const paper = ['station', 'word-editor', 'words'].includes(page) || Boolean(element.closest('.calendar-word'));
    if (action === 'word') {
      playCue(portraitMap.matches || paper || ['book', 'review'].includes(page) ? 'paper-open' : 'choice-tap');
    }
    const word = await findWord(id, sub);
    if (!word) throw new Error('找不到这个词条');
    if (action === 'word') {
      await wordDetail(word, id, page === 'review', { paper });
    }
    else if (action === 'speak') speak(word, kind || 'term');
    else if (action === 'save') {
      const saved = toggleSaved(word, id);
      playCue(saved ? 'bookmark-in' : 'bookmark-out');
      for (const control of document.querySelectorAll('button[aria-pressed]')) {
        if (control.dataset.action !== element.dataset.action) continue;
        control.setAttribute('aria-pressed', String(saved));
        const label = bookmarkLabel(saved);
        control.setAttribute('aria-label', label);
        control.title = label;
      }
      const animation = element.hasAttribute('data-paper-bookmark') ? popPaperMark(element) : null;
      if (wordShelf) {
        const shelf = wordShelf;
        if (id === 'custom' && !saved) {
          try {
            await animation?.finished;
          } catch {
            return;
          }
          if (wordShelf === shelf && element.isConnected) await render(true);
        } else await shelf.afterMark(word, element, animation);
        return;
      }
      if (dialog.open) await wordDetail(word, id);
      if (!element.closest('.station-paper-word, .ticket-recovered-row, .word-editor-row')) {
        toast(saved ? '已收进采词簿' : '已移除书签');
      }
    } else if (action === 'review-word') {
      const candidate = reviewWords(await books()).find(entry => familiarityKey(entry) === familiarityKey(word));
      await closeWordCard();
      return startDailyReview(candidate ? [candidate] : [], true);
    } else {
      removeBookmark(word);
      save();
      render(true);
    }
  } else if (action === 'editor-add' && route()[0] === 'word-editor' && state.book !== 'custom') {
    editorAdd(state.book);
  } else if (action.startsWith('editor-') && route()[0] === 'word-editor' && id === state.book) {
    const word = await findWord(id, sub);
    if (!word || route()[0] !== 'word-editor' || id !== state.book) return;
    if (action === 'editor-actions') editorActions(id, word);
    else if (action === 'editor-confirm') editorConfirm(id, word);
    else if (action === 'editor-remove') {
      editorRemove(id, word);
      dialog.close();
      refreshWordEditor?.();
    } else if (action === 'editor-picture') {
      const menu = dialog.querySelector('.word-editor-menu');
      pickLocalPhoto(dialog, async file => {
        if (await editorPicture(id, sub, file)) {
          if (menu?.isConnected) dialog.close();
          if (route()[0] === 'word-editor') await render(true);
        }
      });
    }
  } else if (action === 'add-word') addWord();
  else if (action === 'journal-shop') {
    showDialog('果糖杂货铺', `${art('01-07', 'detail-art')}<p>购物入口需联网，离线版可浏览店铺插画。</p>`);
  } else if (action === 'journal-thanks') {
    const thanks = [['橘子汽水', 'soda'], ['海岸邮戳', 'coast'], ['星灯小站', 'lamp'], ['潮汐灯塔', 'lighthouse'], ['月亮邮航', 'voyage']];
    showDialog('赞助果糖单词', `<div class="journal-thanks-grid">${thanks.map(([label, key]) =>
      `<figure>${art(`thank-${key}`)}<figcaption>${label}</figcaption></figure>`).join('')}</div><p>离线版仅展示感谢票。</p>`);
  } else if (action === 'ticket-picker' && openTicket) {
    showTicketPicker(openTicket);
  } else if (action === 'ticket-art' && openTicket) {
    const word = openTicket.illustrations.find(word => word.id === id);
    if (!word) return;
    openTicket.ticket.pictureWord = word.id;
    openTicket.ticket.art = word.art;
    save();
    dialog.close();
    await render(true);
  } else if (action === 'save-ticket' && openTicket) {
    const detail = openTicket;
    const face = element.closest('.ticket-detail-view').querySelector('.ticket-face');
    const blob = await printTicket(detail, face);
    if (blob) download(`${detail.name.replace(/[<>:"/\\|?*]/g, '_')}.png`, blob);
  } else if (action === 'pin-ticket' && openTicket) {
    if (!openTicket.ticket.pinned && Object.values(state.tickets).filter(ticket => ticket.pinned).length >= 3) {
      showDialog('替换哪张首页票根？', `<div class="ticket-pin-options">${featuredTickets().map(([key, ticket]) =>
        button(ticket.name || ticket.title || '旅行票根', `replace-ticket-pin/${enc(key)}`, '', 'btn')).join('')}</div>`);
      playCue('choice-tap');
      return;
    }
    if (openTicket.ticket.pinned) {
      delete openTicket.ticket.pinned;
      playCue('bookmark-out');
    } else {
      openTicket.ticket.pinned = nextTicketPin();
      playCue('bookmark-in');
    }
    save();
    await render(true);
  } else if (action === 'replace-ticket-pin' && openTicket) {
    if (openTicket.ticket.pinned || !featuredTickets().some(([key]) => key === id)) return;
    const replaced = state.tickets[id];
    openTicket.ticket.pinned = replaced.pinned || nextTicketPin();
    if (replaced !== openTicket.ticket) delete replaced.pinned;
    playCue('bookmark-in');
    save();
    dialog.close();
    await render(true);
  } else if (action === 'calendar-pick') {
    showDialog('选择日期', `<form id="calendar-date" class="calendar-date-form">
      <input name="day" type="date" aria-label="日期" value="${esc(id)}" min="0001-01-01" max="9999-12-31" required>
      <button class="btn primary" type="submit">确定</button></form>`);
  } else if (action === 'check-in') {
    if (dialog.open) dialog.close();
    go(`check-in/${checkInDay(id)}${['journal', 'calendar'].includes(sub) ? `/${sub}` : ''}`);
  } else if (action === 'save-check-in' || action === 'share-check-in') {
    const file = main.querySelector('.check-in-print canvas')?.printFile;
    if (!file) return;
    if (action === 'share-check-in') {
      const share = { title: '分享签到卡', files: [file] };
      try {
        if (navigator.share && navigator.canShare?.(share)) {
          await navigator.share(share);
          return;
        }
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    download(file.name, file);
  } else if (action === 'backup') {
    const file = archiveFile();
    download(file.name, file);
    toast('已导出旅行存档');
  } else if (action === 'backup-android' || action === 'share-backup') {
    element.disabled = true;
    try {
      const { file, omittedDrafts } = await androidArchiveFile(state, (await books()).map(book => book.id));
      if (!element.isConnected || route()[0] !== 'transfer') return;
      const sending = action === 'share-backup';
      const share = sending && navigator.share && navigator.canShare?.({ files: [file] });
      if (omittedDrafts || (share && navigator.userActivation?.isActive === false)) {
        androidExportPending = { file, share };
        const message = omittedDrafts
          ? `有 ${omittedDrafts} 份练习或结算只能通过网页旅行存档保留。`
          : '旅行存档已准备好。';
        const label = share ? '发送存档' : '导出安卓存档';
        showDialog(sending ? '发送旅行存档？' : '导出安卓旅行存档？', `<p>${message}</p>
          <div class="actions">${button('取消', 'close', '')}${button(label, 'confirm-backup-android', share ? 'share-2' : 'download', 'btn primary')}</div>`);
        dialog.dataset.view = 'android-export';
        dialog.querySelector('h2').id = 'android-export-title';
        dialog.setAttribute('aria-labelledby', 'android-export-title');
        return;
      }
      await deliverAndroidExport(file, share);
    } finally {
      element.disabled = false;
    }
  } else if (action === 'confirm-backup-android' && androidExportPending) {
    const { file, share } = androidExportPending;
    androidExportPending = null;
    dialog.close();
    await deliverAndroidExport(file, share);
  } else if (action === 'restore') {
    if (dialog.open) dialog.close();
    document.querySelector('#restore-file')?.click();
  } else if (action === 'restore-copy') {
    await previewRestore(readRestoreCopy);
  } else if (action === 'restore-latest') {
    await previewRestore(readLatestBackup);
  } else if (action === 'backup-folder' || action === 'backup-now') {
    element.disabled = true;
    try {
      if (action === 'backup-folder') await chooseBackupDestination();
      else await backupNow(true);
      toast('已备份');
      if (route()[0] === 'transfer') await render(true);
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    } finally {
      element.disabled = false;
    }
  } else if (action === 'confirm-restore' && restorePending) {
    const fromGuide = route()[0] === 'guide';
    const pending = restorePending;
    restorePending = null;
    if (fromGuide) pending.guideComplete = true;
    element.disabled = true;
    try {
      await restoreWithCopy(pending);
    } catch (error) {
      if (element.isConnected && dialog.open) {
        element.disabled = false;
        restorePending = pending;
      }
      throw error;
    }
    if (!element.isConnected || !dialog.open) {
      await render(true);
      return toast('已恢复旅行存档');
    }
    dialog.close();
    if (fromGuide) go('map');
    else await render(true);
    toast('已恢复旅行存档');
  } else if (action === 'offline') await prepareOffline(id);
  else if (action === 'confirm-offline') await runOffline(id);
  else if (action === 'clear-offline') {
    await clearOffline();
    render(true);
    toast('已清除离线下载');
  }
}

let restorePending;
let androidExportPending;
let restoreRead = 0;

async function deliverAndroidExport(file, share) {
  if (share) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  download(file.name, file);
  toast('已导出安卓旅行存档');
}

async function previewRestore(read) {
  const request = ++restoreRead;
  const origin = location.hash;
  restorePending = null;
  try {
    const text = await read();
    if (!text) throw new Error('本机没有可恢复的副本');
    const envelope = JSON.parse(text);
    const android = envelope?.format === androidArchiveFormat ||
      (typeof envelope?.payload === 'string' && typeof envelope?.sha256 === 'string');
    const imported = android ? await decodeAndroidBackup(envelope) : null;
    const backup = decodeBackup(imported ? JSON.stringify(imported.data) : text);
    if (android && backup.settings.phonetics === undefined && state.settings.phonetics !== undefined) {
      backup.settings.phonetics = state.settings.phonetics;
    }
    await upgradeStationLayout(backup);
    if (request !== restoreRead || location.hash !== origin) return;
    restorePending = backup;
    let inProgress = false;
    let settlement = false;
    mapStudyDrafts(backup, draft => {
      inProgress ||= Boolean(draft?.queue[draft.position]);
      settlement ||= Boolean(draft?.finishedOn);
      return draft;
    });
    const unsupported = imported?.notices.length ? `<p>此文件还包括暂不能恢复的内容：${esc(imported.notices.join('、'))}。</p>` : '';
    showDialog(android ? '恢复安卓旅行存档？' : '恢复这份旅行存档？',
      `<p>${esc(backup.settings.name)} · ${Object.keys(backup.records).length} 个已记录词 · ${Object.keys(backup.tickets).length} 张票根${inProgress ? ' · 含未完成的练习' : ''}${settlement ? ' · 含待查看的结算' : ''}</p>
      <p>当前进度会先备份到本机，再用这份存档替换。</p>${unsupported}
      <div class="actions">${button('取消', 'close', '')}${button('确认恢复', 'confirm-restore', 'upload', 'btn primary')}</div>`);
    dialog.dataset.view = 'restore-preview';
  } catch (error) {
    if (request !== restoreRead || location.hash !== origin) return;
    restorePending = null;
    toast(error.message);
  }
}

document.addEventListener('change', async event => {
  const control = event.target;
  if (control.name === 'autoBackup' && control.closest('.transfer-view')) {
    control.disabled = true;
    try {
      await setAutomaticBackup(control.checked);
    } catch (error) {
      control.checked = !control.checked;
      toast(error.message);
    } finally {
      control.disabled = false;
    }
    return;
  }
  if (control.closest('.settings-paper')) {
    if (['phonetics', 'autoplay', 'sentences', 'effects', 'haptics', 'reduceMotion'].includes(control.name)) {
      state.settings[control.name] = control.checked;
      setTheme();
    } else return;
    save();
    return;
  }
  if (event.target.id !== 'restore-file') return;
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  await previewRestore(() => {
    if (file.size > 25000000) throw new Error('存档超过 25 MB');
    return file.text();
  });
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  stopListenReveal?.();
  stopListenReveal = undefined;
  stopCues();
  stopLessonVoice();
  backupNow(false).catch(() => {});
});

function nextTicketPin() {
  return Math.max(0, ...Object.values(state.tickets).map(ticket => Number(ticket.pinned) || 0)) + 1;
}

const dedicatedFeedback = new Set(['card-next', 'card-quiz', 'quiz-next', 'check-answer', 'answer', 'letter',
  'letter-delete', 'remember', 'lesson-audio', 'widget-audio', 'light', 'speak',
  'save', 'word', 'voice-sample', 'pin-ticket', 'replace-ticket-pin', 'map-today', 'switch']);
document.addEventListener('click', event => {
  const element = event.target.closest('[data-action]');
  const control = element || event.target.closest('button, a[href^="#"], .quiz-options-review > summary');
  if (control?.parentElement === navigation) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const [page, arg] = route();
    if (!arg && control.hash === `#${page}`) {
      event.preventDefault();
      return;
    }
    tapFeedback();
    playCue('choice-tap');
    return;
  }
  if (control && !control.disabled) {
    if (control.hasAttribute('data-settings-entry') && location.hash !== '#settings' &&
        event.button === 0 && !event.defaultPrevented && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      settingsOrigin = location.hash || '#map';
    }
    if (control.dataset.monthTurn && event.button === 0 && !event.defaultPrevented &&
        !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      calendarTurn = { target: control.hash, direction: Number(control.dataset.monthTurn) };
    }
    tapFeedback();
    const action = element?.dataset.action.split('/')[0];
    if (!control.matches('.book-leaf-toggle, [data-guide-beat], [data-guide-audio]') &&
        !dedicatedFeedback.has(action) && control.form?.id !== 'spell-form') {
      const target = control.getAttribute('href');
      const calendarStay = target?.startsWith('#journal/days/') && control.closest('.journal-calendar');
      if (action === 'finish') {
        playCue(control.classList.contains('check-in-return') ? 'paper-turn' : 'paper-open');
      } else if (action === 'review-start' || (action === 'start' && control.id === 'station-start')) {
        playCue('paper-turn');
      } else {
        playCue(control.matches('.map-today-action, .atlas-continue') ||
          (target && target !== location.hash && !calendarStay) ? 'paper-open' : 'choice-tap');
      }
    }
  }
  if (element) act(element).catch(error => toast(error.message || '操作没有完成'));
});

main.addEventListener('mousedown', event => {
  if (event.button !== 0 || !event.target.closest('.letter-header button, .letter-tiles button')) return;
  if (document.activeElement === main.querySelector('#spell-form input')) event.preventDefault();
});

document.addEventListener('submit', async event => {
  const form = event.target;
  if (!['new-word', 'editor-add', 'spell-form', 'calendar-date'].includes(form.id)) return;
  event.preventDefault();
  try {
    if (form.id === 'calendar-date') {
      dialog.close();
      go(`journal/days/${checkInDay(form.elements.day.value)}`);
    } else if (form.id === 'editor-add') {
      const submit = form.querySelector('button[type="submit"], button:not([type])');
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        if (await editorSave(form)) {
          dialog.close();
          await render(true);
        }
      } finally {
        submit.disabled = false;
      }
    } else if (form.id === 'new-word') {
      saveNewWord(form);
      dialog.close();
      render(true);
      toast('已收进采词簿');
    } else {
      const answer = new FormData(form).get('answer');
      if (hasSpelling(answer)) submitLesson(answer);
    }
  } catch (error) { toast(error.message); }
});

document.addEventListener('input', event => {
  if (event.target.form?.id !== 'spell-form' || !state.resume || state.resume.answer ||
    (state.resume.spelling ?? '') === event.target.value) return;
  playCue('letter-key');
  state.resume.spelling = event.target.value;
  const remove = main.querySelector('[data-action="letter-delete"]');
  if (remove) remove.disabled = !event.target.value;
  const check = main.querySelector('button[form="spell-form"]');
  if (check) check.disabled = !hasSpelling(event.target.value);
  save();
});

dialog.addEventListener('click', event => {
  if (event.target === dialog && ['word-card', 'check-in-picker', 'ticket-picker', 'album-picture', 'album-picker', 'album-pages',
    'settings-rate', 'voice-samples'].includes(dialog.dataset.view)) {
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) {
      if (dialog.dataset.view === 'word-card') closeWordCard();
      else dialog.close();
    }
  }
});
dialog.addEventListener('cancel', event => {
  if (dialog.dataset.view !== 'word-card') return;
  event.preventDefault();
  closeWordCard();
});
dialog.addEventListener('close', () => {
  if (!dialog.open) releaseImages(dialog);
  if (!dialog.open && ['word-card', 'voice-samples'].includes(dialog.dataset.view)) stopAudio();
  offlineTask?.pending?.abort();
  offlineTask = null;
  if (!dialog.open) {
    restorePending = null;
    androidExportPending = null;
  }
});
window.addEventListener('pagehide', () => {
  stopListenReveal?.();
  stopListenReveal = undefined;
  stopJournalStock?.();
  stopJournalStock = undefined;
  stopLessonTitle?.();
  stopLessonTitle = undefined;
  stopLessonStamps?.();
  stopLessonStamps = undefined;
  lessonWave?.stop();
  lessonWave = undefined;
  stopBookTurn?.();
  clearMilestone();
  stopTicketFlight?.();
  stopTicketFlight = undefined;
  stopTicketPocket?.();
  stopTicketPocket = undefined;
  stopAlbum?.();
  stopAlbum = undefined;
  stopTicketList?.();
  stopTicketList = undefined;
  stopTicketPaper?.();
  stopTicketPaper = undefined;
  stopCues();
  turningWord = null;
  cancelWordTurn?.();
  wordCatalog?.stop();
  wordCatalog = null;
  cancelArtSchedule?.();
  cancelArtSchedule = null;
  stopLessonVoice();
});
window.addEventListener('pageshow', event => {
  const [page, view] = route();
  if (event.persisted && page === 'study') {
    stopLessonTitle?.();
    stopLessonTitle = layoutPhoneticTitle(main.querySelector('.practice-term, .feedback-term'));
    stopLessonStamps?.();
    stopLessonStamps = layoutLetterStamps(main.querySelector('.letter-tiles'));
    lessonWave?.stop();
    lessonWave = setupVoiceWave(main.querySelector('.study-voice-wave canvas'));
    lessonWave?.setActive(main.hasAttribute('data-prompt-playing'));
  }
  if (event.persisted && (['catalog', 'guide', 'books', 'book'].includes(page) || (page === 'journal' && (!view || ['album', 'tickets', 'ticket', 'days'].includes(view))))) render(true);
});
window.addEventListener('resize', () => {
  syncArtworkDensity();
  cancelWordTurn?.();
});
window.visualViewport?.addEventListener('resize', syncStudyKeyboard);
window.visualViewport?.addEventListener('scroll', syncStudyKeyboard);
window.addEventListener('hashchange', () => {
  restoreRead++;
  appearanceTransition?.skipTransition();
  turningWord = null;
  document.querySelector('.travel-sheet[open]')?.close();
  if (dialog.open && (['word-card', 'voice-samples', 'settings-rate', 'restore-preview', 'android-export', 'check-in-picker', 'ticket-picker'].includes(dialog.dataset.view) || document.body.dataset.page === 'word-editor')) dialog.close();
  voicedLesson = null;
  stopLessonVoice();
  const monthDirection = calendarTurn?.target === location.hash ? calendarTurn.direction : 0;
  calendarTurn = undefined;
  render(false, null, monthDirection);
});
window.addEventListener('pagehide', clearArrival);
window.addEventListener('pagehide', () => guideDeparture?.stop());
window.addEventListener('pagehide', () => stopCalendarTurn?.());
window.addEventListener('pagehide', event => {
  if (!event.persisted) stopBookDirectory?.();
});
portraitMap.addEventListener('change', () => {
  const [page] = route();
  if (['map', 'review', 'settings'].includes(page)) {
    render();
  }
});
window.addEventListener('storage-full', () => toast('浏览器储存空间不足，进度未保存'));
setTheme();
syncArtworkDensity();
startOffline();
render();
