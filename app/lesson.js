import { state, dateKey, familiarity, familiarityKey, mark, reviewedToday, save, wordKey } from './store.js';
import { json, wordsAt } from './data.js';
import { art, button, empty, enc, esc, icon, iconButton, link, title } from './ui.js';
import { lightPicker, portraitMap, stageKey } from './travel.js';

export function newLesson(book, group, words, mode = 'learn', returnTo, dailyReview = false) {
  state.resume = {
    type: mode, book, station: group?.id || null, title: group?.title || '今日重逢',
    ticket: group?.ticket || '', art: group?.art, position: 0, phase: mode === 'learn' ? 'card' : 'quiz',
    queue: words.map(word => ({ ...word, book: word.book || book })), results: {}, attempts: {}, returnTo, dailyReview
  };
  save();
}

function routeBack(lesson) {
  return lesson.returnTo || (lesson.station ? `station/${lesson.book}/${lesson.station}` : 'review');
}

export function answerMode(lesson, word) {
  if (lesson.type === 'review') return ['flip', 'spell', 'context'][lesson.position % 3];
  return { listen: 'listen', spell: 'spell', spelling: 'spell', context: 'context', dictation: 'dictation' }[word.exercise] || 'meaning';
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
      ${ticket ? `<span class="tag">${esc(lesson.ticket)} · 已收进集章册</span>` : lesson.station && !lesson.legacyStation ? '<span class="tag">已盖章</span>' : ''}
      <div class="actions">${button(lesson.station ? '返回地图' : '返回复习', 'finish', 'arrow-right', 'btn primary')}
      ${ticket ? link('打开集章册', 'journal/tickets', 'ticket') : ''}</div></div></section>`;
  }
  const key = wordKey(word.book, word.id);
  const chosen = lesson.answer;
  const mode = answerMode(lesson, word);
  const heading = { meaning: '看单词，选词义', listen: '听一听，选词义', context: '读语境，选单词',
    spell: '把单词拼回来', dictation: '听声音，把单词拼出来', flip: '翻面猜词' }[mode];
  const quiz = lesson.phase === 'quiz';
  const portrait = portraitMap.matches;
  const phonetics = portrait && state.settings.phonetics !== false ? await json('data/widget-phonetics.json').catch(() => ({})) : {};
  const ipa = phonetics[`${word.id}|${word.term.trim()}`] || phonetics[word.term.trim().toLowerCase()];
  const pronunciation = ipa ? `<p class="phonetic">/${esc(ipa)}/</p>` : '';
  const actor = /^[GPS]$/.test(word.actor) ? word.actor : 'G';
  const pose = chosen ? (chosen.correct ? 'correct' : 'retry') : quiz ? 'listen' : 'idle';
  const reaction = `<picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/Art/guide-mail.webp">
    <img src="assets/Motion/${actor}-${pose}.webp" alt="" width="70" height="70"></picture>`;
  const portraitReaction = art(`reaction-${chosen ? chosen.correct ? 'good' : 'wrong-matte' : 'ask'}`, 'quiz-reaction');
  let dock = '';
  let content;
  if (!quiz) {
    const controls = `<div class="actions">${button('记好了', 'card-next', 'arrow-right', 'btn primary')}
      ${button(portrait ? '这些词我熟悉，直接测' : '试着答题', 'card-quiz', 'zap')}</div>`;
    if (portrait) dock = controls;
    content = `${word.art || !portrait ? art(word.art || 'guide-mail', 'lesson-art') : ''}
      <div class="lesson-card-text"><div class="term-head"><h1 lang="en">${esc(word.term)}</h1>
        ${lightPicker(word, word.book)}
        ${iconButton('听单词', 'lesson-audio/term', 'volume-2')}
        ${iconButton('收藏单词', 'lesson-save', 'bookmark', `aria-pressed="${Boolean(state.saved[key])}"`)}</div>
      ${pronunciation}
      <p class="meaning"><small>${esc(word.pos)}</small> ${esc(word.meaning)}</p>
      ${word.example ? `<blockquote><p lang="en">${esc(word.example)}</p><small>${esc(word.translation)}</small>
        ${iconButton('听例句', 'lesson-audio/example', 'volume-2')}</blockquote>` : ''}
      ${portrait ? '' : controls}</div>`;
  } else {
    const answered = Boolean(chosen);
    const context = word.context || word.example?.replace(new RegExp(`\\b${word.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'), '____');
    const spelling = mode === 'spell' || mode === 'dictation';
    const listening = mode === 'listen' || mode === 'dictation';
    const flip = mode === 'flip' || (mode === 'context' && !context);
    const options = !spelling && !flip ? await lessonOptions(lesson, word, mode) : [];
    const optionsView = options.map((option, i) => {
      const answer = mode === 'context' ? word.term : word.meaning;
      const style = !answered ? '' : option === answer.trim() ? 'right' : chosen.value === option ? 'wrong' : '';
      const selected = (answered ? chosen.value : lesson.selection) === option;
      const letter = String.fromCharCode(65 + i);
      return `<button type="button" data-action="answer/${i}" data-value="${esc(option)}" class="option ${style}"
        ${portrait ? `aria-pressed="${selected}"` : ''} ${answered ? 'disabled' : ''}>${portrait
          ? `<span class="option-top" aria-hidden="true"><b>${letter}</b><i class="option-mark"></i></span><strong>${esc(option)}</strong>`
          : `<span>${letter}</span>${esc(option)}`}</button>`;
    }).join('');
    const prompt = listening && portrait ? `<div class="quiz-prompt-copy"><div class="actions">
      ${button('再听一次', 'lesson-audio/term', 'audio-lines', 'btn practice-listen')}
      ${mode === 'listen' ? '<button type="button" data-action="show-listen-term" aria-expanded="false" aria-controls="listen-term" class="btn practice-show-term">显示英文</button>' : ''}
      </div>${mode === 'listen' ? `<div id="listen-term" hidden><strong lang="en">${esc(word.term)}</strong>${pronunciation}</div>` : ''}</div>`
      : listening ? `<h1>${iconButton('再听一次', 'lesson-audio/term', 'volume-2')}</h1>`
      : `<div class="quiz-prompt-copy"><h1 lang="${spelling ? 'zh-CN' : 'en'}">${esc(mode === 'context' && context ? context
        : mode === 'meaning' || flip ? word.term : word.meaning)}</h1>
        ${mode === 'meaning' ? pronunciation : ''}
        ${portrait && mode === 'context' && context && word.translation ? `<p>${esc(word.translation)}</p>` : ''}</div>`;
    const next = button(portrait && answered && !chosen.correct ? '待会儿再试' : '继续', 'quiz-next', 'arrow-right', 'btn primary');
    const unknown = portrait
      ? `<button type="button" data-action="remember/no" aria-label="想不起来，看看答案" class="btn secondary">${icon('lightbulb')}想不起来</button>`
      : button('想不起来，看看答案', 'remember/no', '', 'text-btn');
    if (portrait && answered) dock = `<div class="actions turn-dock">${next}</div>`;
    else if (portrait && !flip) dock = `<div class="actions check-dock">${unknown}${spelling
      ? `<button type="submit" form="spell-form" class="btn primary" ${lesson.spelling?.trim() ? '' : 'disabled'}>${icon('check')}检查</button>`
      : `<button type="button" class="btn primary" data-action="check-answer" ${lesson.selection == null ? 'disabled' : ''}>${icon('check')}检查</button>`}</div>`;
    content = `<div class="quiz">
      ${portrait ? `<h2 class="quiz-heading" ${answered ? 'hidden' : ''}>${esc(heading)}</h2>`
        : `<span class="eyebrow">${esc(heading)}</span>`}
      ${!portrait || !answered ? `<div class="quiz-prompt">${portrait ? portraitReaction : ''}${prompt}</div>` : ''}
      ${portrait && !answered && optionsView ? `<div class="quiz-reply${lesson.selection ? ' selected' : ''}" role="status">
        ${icon('inbox')}<span>${esc(lesson.selection || '选一张回给我')}</span></div>` : ''}
      ${spelling && (!portrait || !answered) ? `<form id="spell-form" class="actions"><input name="answer" autocomplete="off" autocorrect="off" spellcheck="false"
        ${portrait ? 'inputmode="none"' : ''} aria-label="拼写答案" placeholder="${portrait ? '点字母拼词' : '拼写答案'}" ${answered ? `disabled value="${esc(chosen.value)}"` : `required value="${esc(lesson.spelling)}"`}>
        ${portrait ? '' : `<button class="btn secondary" ${answered ? 'disabled' : ''}>检查</button>`}</form>
        ${portrait ? letterTiles(word.term, lesson.spelling || '') : answered ? '' : button('听单词', 'lesson-audio/term', 'volume-2', 'text-btn')}` : ''}
      ${flip && !answered ? (lesson.revealed ? `<p class="meaning">${esc(word.meaning)}</p><div class="actions">
        ${button('想不起来', 'remember/no', 'x')}${button('记起来了', 'remember/yes', 'check', 'btn primary')}</div>`
        : button('翻看释义', 'reveal', 'rotate-ccw')) : ''}
      ${optionsView && (!portrait || !answered) ? `<div class="options">${optionsView}</div>` : ''}
      ${!portrait && !answered && !flip ? unknown : ''}
      ${answered ? `<div class="feedback ${chosen.correct ? 'right' : 'wrong'}">
        ${portrait ? portraitReaction : ''}<div>${portrait ? '' : icon(chosen.correct ? 'check-circle' : 'rotate-ccw')}
        <strong class="feedback-result">${portrait ? `${icon(chosen.correct ? 'check' : 'rotate-ccw')}<span>${chosen.correct ? '记起来了！' : '本轮会再练一次'}</span>`
          : chosen.correct ? '答对了' : '再练一次'}</strong>
        ${portrait ? `<h2 lang="en">${esc(word.term)}</h2>${pronunciation}<p class="feedback-meaning">${esc(word.meaning)}</p>
          ${chosen.correct && lesson.streak >= 3 ? `<p>连续答对 ${lesson.streak} 道题</p>` : ''}
          ${!chosen.correct ? `<p class="feedback-given">刚才的回答 · ${esc(chosen.value || '想不起来')}</p>` : ''}
          ${button('听单词', 'lesson-audio/term', 'volume-2', 'btn practice-listen')}`
          : `<span>${esc(word.term)} · ${esc(word.meaning)}</span>`}</div>
        ${portrait ? '' : next}</div>
        ${portrait && word.example ? `<section class="quiz-example">${word.art ? art(word.art, 'lesson-art') : ''}
          <blockquote><p lang="en">${esc(word.example)}</p><small>${esc(word.translation)}</small>
          ${button('听例句', 'lesson-audio/example', 'volume-2', 'btn practice-listen')}</blockquote></section>` : ''}
        ${portrait && !chosen.correct && optionsView ? `<details><summary>查看本题选项</summary><div class="options">${optionsView}</div></details>` : ''}
        ` : ''}</div>`;
  }
  const motion = !portrait && !state.settings.reduceMotion && /^[GPS]$/.test(word.actor) ? `<div class="lesson-guide">${reaction}</div>` : '';
  const count = lesson.queue.length - Object.keys(lesson.attempts).length;
  const progress = quiz ? total : lesson.position;
  const holes = Math.min(5, count);
  const strip = Array.from({ length: holes }, (_, i) =>
    `<i style="--fill:${Math.min(1, Math.max(0, progress * holes / count - i)) * 100}%"></i>`).join('');
  return portrait ? `<div class="portrait-lesson${dock ? ' has-dock' : ''}">
    <header class="practice-header">
      <a class="practice-back" href="#${esc(lesson.returnTo || (lesson.station ? 'map' : 'review'))}" aria-label="${lesson.returnTo ? '返回随身词册' : lesson.station ? '返回地图' : '返回复习'}">
        ${icon('arrow-left')}<strong>${esc(lesson.title)}</strong></a>
      <div class="practice-progress"><span aria-hidden="true">${strip}</span><strong>${quiz ? '回忆' : '认词'} ${quiz ? progress : progress + 1}/${count}</strong></div>
    </header>
    <div class="lesson-body"><article class="${quiz ? 'quiz-frame' : 'lesson-card'}">${content}</article></div>
    ${dock ? `<footer class="practice-dock ${quiz ? '' : 'learn-dock'}">${dock}</footer>` : ''}</div>`
    : `<div class="lesson-top">${link('暂时离开', routeBack(lesson), 'arrow-left', 'back-link')}
    <span>${esc(lesson.title)} · ${lesson.position + 1} / ${lesson.queue.length}</span></div>
    <progress class="lesson-progress" aria-label="练习进度" max="${lesson.queue.length}" value="${lesson.position}"></progress>
    <div class="lesson-body"><article class="${quiz ? 'quiz-frame' : 'lesson-card'}">${content}</article>${motion}</div>`;
}

function letterTiles(term, spelling) {
  const letters = new Set(term);
  const count = letters.size + 2;
  for (const letter of 'etaoinshrdlucmfwypvbgkjqxz') {
    letters.add(letter);
    if (letters.size === count) break;
  }
  return `<div class="letter-header"><strong>${icon('mail')} 字母邮票</strong>
    <button type="button" class="btn practice-show-term" data-action="letter-keyboard" aria-label="使用系统键盘">键盘</button>
    ${iconButton('退格', 'letter-delete', 'delete', spelling ? '' : 'disabled')}</div>
    <div class="letter-tiles">${[...letters].sort().map(letter =>
      `<button type="button" data-action="letter/${enc(letter)}" ${letter === ' ' ? 'aria-label="空格"' : ''}>${letter === ' ' ? '␣' : esc(letter)}</button>`).join('')}</div>`;
}

export function grade(value, direct) {
  const lesson = state.resume;
  const word = lesson.queue[lesson.position];
  if (lesson.answer || !word) return;
  const mode = answerMode(lesson, word);
  const written = mode === 'spell' || mode === 'dictation';
  const normalize = input => {
    const clean = String(input || '').normalize('NFC').trim().replace(/\s+/g, ' ').replace(/\u2019/g, "'");
    return written && word.caseSensitiveSpelling ? clean : clean.toLowerCase();
  };
  const answers = mode === 'context' || written ? [word.term, ...(word.caseSensitiveSpelling ? [] : word.spellings || word.aliases || [])] : [word.meaning];
  lesson.answer = { value, correct: direct ?? answers.some(answer => normalize(answer) === normalize(value)) };
  lesson.streak = lesson.answer.correct ? (lesson.streak || 0) + 1 : 0;
  delete lesson.selection;
  delete lesson.spelling;
  save();
  return lesson.answer;
}

function advance(lesson, correct) {
  const word = lesson.queue[lesson.position];
  const key = wordKey(word.book, word.id);
  lesson.results[key] = correct;
  const previous = familiarity(word);
  const day = dateKey();
  const term = familiarityKey(word);
  const reviewed = reviewedToday();
  const passedToday = reviewed.has(term) || previous?.lastPassDay === day;
  const light = !correct || (lesson.type !== 'review' && lesson.attempts[key]) ? 'red'
    : lesson.type === 'review' && (previous?.light === 'red' || passedToday) ? 'yellow' : 'blue';
  const record = mark(word, word.book, light, { studied: true });
  if (correct && lesson.type === 'review') {
    record.lastPassDay = day;
    reviewed.add(term);
    state.reviewed[day] = [...reviewed];
  }
  if (!correct && !lesson.attempts[key]) {
    lesson.attempts[key] = 1;
    lesson.queue.push(word);
  }
  lesson.position++;
  lesson.answer = null;
  lesson.revealed = false;
  if (lesson.type === 'learn' && lesson.position >= lesson.recognized) lesson.phase = 'quiz';
  if (lesson.position === lesson.queue.length) lesson.finishedOn = dateKey();
  if (lesson.station && !lesson.legacyStation && lesson.position === lesson.queue.length) {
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

export function dailyReviewWords(words) {
  const done = reviewedToday();
  return words.filter(word => !done.has(familiarityKey(word)))
    .slice(0, Math.max(0, state.settings.goal - done.size));
}

export async function reviewView(words, book) {
  if (portraitMap.matches) {
    const done = reviewedToday().size;
    const resume = state.resume?.dailyReview ? state.resume : state.pausedReview;
    const available = resume || dailyReviewWords(words).length > 0;
    const phonetics = words.length && state.settings.phonetics !== false
      ? await json('data/widget-phonetics.json').catch(() => ({})) : {};
    return `<section class="review-paper">
      <header class="check-in-header"><a href="#map" class="icon-btn" aria-label="返回" title="返回">${icon('arrow-left')}</a><h1>复习模式</h1></header>
      <section class="station-paper-banner review-paper-banner">
        ${art(words[0]?.art || `jacket-${book.id}`)}
        <div><h2>今日重逢</h2><p>${words.length} 个待复习词</p></div>
      </section>
      <div class="review-paper-count">${button(`每天 ${state.settings.goal} 词`, 'review-goal', 'chevron-right', 'review-goal')}
        <span>已复习 ${done} 词</span></div>
      ${words.length ? `<div class="review-paper-words">${words.map(word => {
        const id = `${word.book}/${enc(word.id)}`;
        const ipa = phonetics[`${word.id}|${word.term.trim()}`] || phonetics[word.term.trim().toLowerCase()];
        return `<article class="station-paper-word">
          ${lightPicker(word, word.book, word.light, true)}
          <button type="button" class="station-paper-term" data-action="word/${esc(id)}" aria-label="${esc(`查看 ${word.term}`)}">
            <span><strong lang="en">${esc(word.term)}</strong>${ipa ? `<small lang="en">/${esc(ipa)}/</small>` : ''}</span>
            <span>${esc(word.meaning)}</span>
          </button>
          ${iconButton('收藏单词', `save/${id}`, 'bookmark', `aria-pressed="${Boolean(state.saved[wordKey(word.book, word.id)])}"`)}
        </article>`;
      }).join('')}</div>` : '<p class="review-paper-empty">今天的复习已收好</p>'}
      <footer class="station-paper-dock"><button type="button" data-action="review-start" ${available ? '' : 'disabled'}>开始复习</button></footer>
    </section>`;
  }
  const resume = state.resume?.dailyReview || state.pausedReview;
  const count = Math.min(state.settings.goal, words.length);
  return `${title('今日重逢', `${words.length} 个待复习词`)}
    <section class="station-banner">${art('guide-mail')}<div><span class="eyebrow">手帐复习</span>
    <h2>${count ? `${count} 词待复习` : '今天的复习已收好'}</h2>
    <div class="actions">${count || resume ? button('开始复习', 'review-start', 'play', 'btn primary')
      : link('去学新词', 'map', 'arrow-right', 'btn primary')}
      ${link('学习日历', 'journal', 'calendar-days')}</div></div></section>`;
}
