import { state, dateKey, familiarity, mark, save, wordKey } from './store.js';
import { wordsAt } from './data.js';
import { art, button, empty, esc, icon, iconButton, link, title } from './ui.js';
import { lightPicker, stageKey } from './travel.js';

export function newLesson(book, group, words, mode = 'learn') {
  state.resume = {
    type: mode, book, station: group?.id || null, title: group?.title || '今日重逢',
    ticket: group?.ticket || '', art: group?.art, position: 0, phase: mode === 'learn' ? 'card' : 'quiz',
    queue: words.map(word => ({ ...word, book: word.book || book })), results: {}, attempts: {}
  };
  save();
}

function routeBack(lesson) {
  return lesson.station ? `station/${lesson.book}/${lesson.station}` : 'review';
}

function answerMode(lesson, word) {
  if (lesson.type === 'review') return ['flip', 'spell', 'context'][lesson.position % 3];
  return { listen: 'listen', spell: 'spell', spelling: 'spell', context: 'context' }[word.exercise] || 'meaning';
}

function hash(value) {
  return [...value].reduce((acc, char) => (acc * 31 + char.charCodeAt(0)) | 0, 7) >>> 0;
}

export async function lessonOptions(lesson, word, mode) {
  let candidates = lesson.queue;
  if (lesson.station && lesson.book !== 'custom') {
    const { byId } = await wordsAt(lesson.book, lesson.station);
    const preferred = (word.distractors || []).map(id => byId.get(id)).filter(Boolean);
    candidates = [...preferred, ...candidates, ...byId.values()];
  }
  const value = item => (mode === 'context' ? item.term : item.meaning)?.trim() || '';
  const correct = value(word);
  const values = [...new Set(candidates.map(value).filter(item => item && item !== correct))].slice(0, 3);
  values.push(correct);
  return values.sort((a, b) => hash(word.id + a) - hash(word.id + b));
}

export async function lessonView() {
  const lesson = state.resume;
  if (!lesson) return empty('compass', '当前没有进行中的学习', link('回到地图', 'map', 'map'));
  const word = lesson.queue[lesson.position];
  const total = Object.keys(lesson.results).length;
  if (!word) {
    const correct = Object.values(lesson.results).filter(Boolean).length;
    const ticket = lesson.station && state.tickets[stageKey(lesson.book, lesson.station)];
    return `<section class="lesson-finish">${art(lesson.art || 'guide-mail')}
      <div>${icon('award')}<h1>${lesson.station ? '本站练习结束' : '本轮复习结束'}</h1>
      <p>${correct} / ${total} 词已记住</p>
      ${ticket ? `<span class="tag">${esc(lesson.ticket)} · 已收进集章册</span>` : lesson.station ? '<span class="tag">已盖章</span>' : ''}
      <div class="actions">${button(lesson.station ? '返回地图' : '返回复习', 'finish', 'arrow-right', 'btn primary')}
      ${ticket ? link('打开集章册', 'journal/tickets', 'ticket') : ''}</div></div></section>`;
  }
  const key = wordKey(word.book, word.id);
  const chosen = lesson.answer;
  const mode = answerMode(lesson, word);
  const heading = { meaning: '看单词，选词义', listen: '听一听，选词义', context: '读语境，选单词',
    spell: '把单词拼回来', flip: '翻面猜词' }[mode];
  const quiz = lesson.phase === 'quiz';
  let content;
  if (!quiz) {
    content = `${art(word.art || 'guide-mail', 'lesson-art')}
      <div class="lesson-card-text"><div class="term-head"><h1 lang="en">${esc(word.term)}</h1>
        ${lightPicker(word, word.book)}
        ${iconButton('听单词', 'lesson-audio/term', 'volume-2')}
        ${iconButton('收藏单词', 'lesson-save', 'bookmark', `aria-pressed="${Boolean(state.saved[key])}"`)}</div>
      <p class="meaning"><small>${esc(word.pos)}</small> ${esc(word.meaning)}</p>
      ${word.example ? `<blockquote><p lang="en">${esc(word.example)}</p><small>${esc(word.translation)}</small>
        ${iconButton('听例句', 'lesson-audio/example', 'volume-2')}</blockquote>` : ''}
      <div class="actions">${button('记好了', 'card-next', 'arrow-right', 'btn primary')}
        ${button('试着答题', 'card-quiz', 'zap')}</div></div>`;
  } else {
    const answered = Boolean(chosen);
    const context = word.context || word.example?.replace(new RegExp(`\\b${word.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'), '____');
    const spelling = mode === 'spell';
    const flip = mode === 'flip' || (mode === 'context' && !context);
    const options = !spelling && !flip ? await lessonOptions(lesson, word, mode) : [];
    const optionsView = options.map((option, i) => {
      const answer = mode === 'context' ? word.term : word.meaning;
      const style = !answered ? '' : option === answer.trim() ? 'right' : chosen.value === option ? 'wrong' : '';
      return `<button type="button" data-action="answer/${i}" data-value="${esc(option)}" class="option ${style}" ${answered ? 'disabled' : ''}>
        <span>${String.fromCharCode(65 + i)}</span>${esc(option)}</button>`;
    }).join('');
    content = `<div class="quiz"><span class="eyebrow">${esc(heading)}</span>
      ${mode === 'listen' ? `<h1>${iconButton('再听一次', 'lesson-audio/term', 'volume-2')}</h1>`
      : `<h1 lang="${mode === 'meaning' || mode === 'context' ? 'en' : 'zh-CN'}">${esc(mode === 'context' && context ? context
        : mode === 'meaning' || mode === 'flip' ? word.term : word.meaning)}</h1>`}
      ${spelling ? `<form id="spell-form" class="actions"><input name="answer" autocomplete="off" autocorrect="off" spellcheck="false"
        aria-label="拼写答案" placeholder="拼写答案" ${answered ? `disabled value="${esc(chosen.value)}"` : 'required'}>
        <button class="btn secondary" ${answered ? 'disabled' : ''}>检查</button></form>
        ${answered ? '' : button('听单词', 'lesson-audio/term', 'volume-2', 'text-btn')}` : ''}
      ${flip && !answered ? (lesson.revealed ? `<p class="meaning">${esc(word.meaning)}</p><div class="actions">
        ${button('想不起来', 'remember/no', 'x')}${button('记起来了', 'remember/yes', 'check', 'btn primary')}</div>`
        : button('翻看释义', 'reveal', 'rotate-ccw')) : ''}
      ${optionsView ? `<div class="options">${optionsView}</div>` : ''}
      ${!answered && !flip ? button('想不起来，看看答案', 'remember/no', '', 'text-btn') : ''}
      ${answered ? `<div class="feedback ${chosen.correct ? 'right' : 'wrong'}"><div>${icon(chosen.correct ? 'check-circle' : 'rotate-ccw')}
        <strong>${chosen.correct ? '答对了' : '再练一次'}</strong><span>${esc(word.term)} · ${esc(word.meaning)}</span></div>
        ${button('继续', 'quiz-next', 'arrow-right', 'btn primary')}</div>` : ''}</div>`;
  }
  const actor = /^[GPS]$/.test(word.actor) && !state.settings.reduceMotion ? word.actor : null;
  const pose = chosen ? (chosen.correct ? 'correct' : 'retry') : quiz ? 'listen' : 'idle';
  const motion = actor ? `<picture class="lesson-guide"><source media="(prefers-reduced-motion: reduce)" srcset="assets/Art/guide-mail.webp">
    <img src="assets/Motion/${actor}-${pose}.webp" alt="" width="70" height="70"></picture>` : '';
  return `<div class="lesson-top">${link('暂时离开', routeBack(lesson), 'arrow-left', 'back-link')}
    <span>${esc(lesson.title)} · ${lesson.position + 1} / ${lesson.queue.length}</span></div>
    <progress class="lesson-progress" aria-label="练习进度" max="${lesson.queue.length}" value="${lesson.position}"></progress>
    <div class="lesson-body"><article class="${quiz ? 'quiz-frame' : 'lesson-card'}">${content}</article>${motion}</div>`;
}

export function grade(value, direct) {
  const lesson = state.resume;
  const word = lesson.queue[lesson.position];
  if (lesson.answer || !word) return;
  const mode = answerMode(lesson, word);
  const normalize = input => {
    const clean = String(input || '').normalize('NFC').trim().replace(/\s+/g, ' ').replace(/\u2019/g, "'");
    return mode === 'spell' && word.caseSensitiveSpelling ? clean : clean.toLowerCase();
  };
  const answers = mode === 'context' || mode === 'spell' ? [word.term, ...(word.caseSensitiveSpelling ? [] : word.spellings || word.aliases || [])] : [word.meaning];
  lesson.answer = { value, correct: direct ?? answers.some(answer => normalize(answer) === normalize(value)) };
  save();
}

function advance(lesson, correct) {
  const word = lesson.queue[lesson.position];
  const key = wordKey(word.book, word.id);
  lesson.results[key] = correct;
  const previous = familiarity(word);
  const reviewedToday = previous?.lastPassDay === dateKey();
  const light = !correct || (lesson.type !== 'review' && lesson.attempts[key]) ? 'red'
    : lesson.type === 'review' && (previous?.light === 'red' || reviewedToday) ? 'yellow' : 'blue';
  const record = mark(word, word.book, light, { studied: true });
  if (light === 'yellow' && lesson.type === 'review') record.lastPassDay = dateKey();
  if (!correct && !lesson.attempts[key]) {
    lesson.attempts[key] = 1;
    lesson.queue.push(word);
  }
  lesson.position++;
  lesson.answer = null;
  lesson.revealed = false;
  if (lesson.type === 'learn' && lesson.position >= lesson.recognized) lesson.phase = 'quiz';
  if (lesson.station && lesson.position === lesson.queue.length) {
    const key = stageKey(lesson.book, lesson.station);
    state.stations[key] ||= Date.now();
  }
  save();
}

export function nextCard() {
  const lesson = state.resume;
  lesson.recognized ||= lesson.queue.length;
  lesson.position++;
  if (lesson.position >= lesson.recognized) {
    lesson.phase = 'quiz';
    lesson.position = 0;
  }
  save();
}

export function enterQuiz() {
  const lesson = state.resume;
  lesson.phase = 'quiz';
  lesson.position = 0;
  save();
}

export function nextQuestion() {
  if (state.resume.answer) advance(state.resume, state.resume.answer.correct);
}

export function reviewView(words) {
  const count = Math.min(state.settings.goal, words.length);
  return `${title('今日重逢', `${words.length} 个待复习词`)}
    <section class="station-banner">${art('guide-mail')}<div><span class="eyebrow">手帐复习</span>
    <h2>${count ? `${count} 词待复习` : '今天的复习已收好'}</h2>
    <div class="actions">${count ? button('开始复习', 'review-start', 'play', 'btn primary')
      : link('去学新词', 'map', 'arrow-right', 'btn primary')}
      ${link('学习日历', 'journal', 'calendar-days')}</div></div></section>`;
}
