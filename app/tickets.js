import { defaultMark, drawStamp, stampGlyph } from './album-mark.js';
import { allWords, wordsAt, json, wordPhonetic } from './data.js';
import { dateKey, state } from './store.js';
import { art, button, drawArt, empty, enc, esc, icon, link, loadArt } from './ui.js';

export function pocketTickets() {
  const tickets = Object.values(state.tickets);
  const pinned = tickets.filter(ticket => ticket.pinned).sort((a, b) => a.pinned - b.pinned);
  return (pinned.length ? pinned : tickets.reverse()).slice(0, 3);
}

const ticketInk = [34, 87, 106];

export function drawTicketMark(root, glyph) {
  const canvas = root.querySelector('.ticket-face-stamp canvas');
  if (canvas && glyph) {
    drawStamp(canvas, glyph, { size: Math.round(31 * Math.min(devicePixelRatio || 1, 3)), ink: ticketInk });
  }
}

export function ticketFace({ source, label, name, serial, mark, glyph }) {
  return `<div class="ticket-face">${art(source)}
    <span class="ticket-face-label">${icon('ticket')} ${esc(label)}</span>
    <div class="ticket-face-name"><h2>${esc(name)}</h2><small>${esc(serial)}</small></div>
    <div class="ticket-face-stamp" aria-hidden="true">${glyph ? '<canvas></canvas>' : icon('award')}<small>${esc(mark)}</small></div>
  </div>`;
}

export async function ticketView(key, books) {
  const ticket = Object.hasOwn(state.tickets, key) ? state.tickets[key] : null;
  if (!ticket) return { markup: empty('ticket', '没有找到这张票根', link('返回票根收藏', 'journal/tickets', 'arrow-left')) };
  const book = books.find(book => book.id === ticket.book);
  const station = ticket.destination || ticket.id;
  const [details, phonetics, archiveWords] = await Promise.all([
    book ? wordsAt(book.id, station).catch(() => null) : null,
    state.settings.phonetics !== false ? json('data/widget-phonetics.json').catch(() => ({})) : {},
    book && (ticket.wordIDs?.length || ticket.pictureWord) ? allWords(book.id).catch(() => []) : []
  ]);
  const byId = archiveWords.length ? new Map(archiveWords.map(word => [word.id, word])) : details?.byId;
  const words = ticket.wordIDs?.length && archiveWords.length
    ? ticket.wordIDs.map(id => byId.get(id)).filter(Boolean)
    : details?.words || [];
  const word = byId?.get(ticket.pictureWord) || words[0];
  const illustrations = words.filter(word => word.art);
  const source = (ticket.pictureWord && word?.art || ticket.art || word?.art) || 'guide-mail';
  const label = book?.label || '旅行票根';
  const name = ticket.name || ticket.title || label;
  const date = new Date(ticket.date);
  const serial = `№ ${String(ticket.id).padStart(3, '0')}${Number.isFinite(date.valueOf()) ? ` · ${dateKey(date).replaceAll('-', '/')}` : ''}`;
  const mark = `${String(ticket.book).toUpperCase()} · ${String(ticket.id).padStart(2, '0')}`;
  const chapter = details?.group;
  const glyph = chapter && ticket.book !== 'thanks' && Number(ticket.id) > 0
    ? stampGlyph(chapter, byId?.get(chapter.words[0]) || details.byId.get(chapter.words[0])) || defaultMark
    : '';
  const ipa = word && wordPhonetic(phonetics, word);
  return {
    key, ticket, label, name, serial, mark, glyph, source, illustrations, byId,
    markup: `<section class="ticket-detail-view">
      <header class="check-in-header"><a class="icon-btn" href="#journal/tickets" aria-label="返回" title="返回">${icon('arrow-left')}</a><h1>票根详情</h1></header>
      ${ticketFace({ source, label, name, serial, mark, glyph })}
      <div class="ticket-detail-actions">
        ${illustrations.length ? button('换票面', 'ticket-picker', 'image') : ''}
        ${button('保存票根', 'save-ticket', 'download', 'btn primary')}
      </div>
      ${word ? `<section class="ticket-note">
        <header><h2>${icon('ticket')} 票背词记</h2>
          ${word.example ? button('听例句', `speak/${book.id}/${enc(word.id)}/example`, 'volume-2', 'text-btn') : ''}</header>
        <h3 lang="en">${esc(word.term)} ${ipa ? `<small>/${esc(ipa)}/</small>` : ''}</h3>
        <p>${esc([word.pos, word.meaning].filter(Boolean).join(' '))}</p>
        ${word.example ? `<div class="ticket-example"><strong lang="en">${esc(word.example)}</strong><p>${esc(word.translation)}</p></div>` : ''}
      </section>` : ''}
      <div class="ticket-detail-actions">
        ${button(ticket.pinned ? '取消首页固定' : '设为首页票根', 'pin-ticket', 'bookmark')}
        ${book && details ? link('查看原站点', `station/${book.id}/${station}`, 'map-pin', 'text-btn') : ''}
      </div>
    </section>`
  };
}

export async function printTicket(ticket) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 548;
  const context = canvas.getContext('2d');
  context.scale(3, 3);
  context.fillStyle = '#213a40';
  context.fillRect(0, 0, 360, 183);
  drawArt(context, await loadArt(ticket.source).catch(() => null), 0, 0, 360, 183);
  const shade = context.createLinearGradient(0, 0, 0, 183);
  shade.addColorStop(0, '#0002');
  shade.addColorStop(.45, '#0001');
  shade.addColorStop(1, '#000c');
  context.fillStyle = shade;
  context.fillRect(0, 0, 360, 183);
  context.fillStyle = '#000a';
  context.font = '700 13px sans-serif';
  context.fillRect(17, 12, Math.min(295, context.measureText(ticket.label).width + 22), 24);
  context.fillStyle = '#fff';
  context.fillText(ticket.label, 28, 29, 270);
  context.font = '700 24px sans-serif';
  context.fillText(ticket.name, 17, 151, 260);
  context.font = '700 10px monospace';
  context.fillText(ticket.serial, 17, 166, 260);
  context.translate(314, 144);
  context.rotate(-8 * Math.PI / 180);
  context.textAlign = 'center';
  if (ticket.glyph) {
    const stamp = document.createElement('canvas');
    drawStamp(stamp, ticket.glyph, { size: 93, ink: ticketInk });
    context.fillStyle = '#fff4d8';
    context.beginPath();
    if (context.roundRect) context.roundRect(-29, -24, 58, 48, 7);
    else context.rect(-29, -24, 58, 48);
    context.fill();
    context.drawImage(stamp, -15.5, -20, 31, 31);
    context.fillStyle = '#22576a';
    context.font = '700 8px monospace';
    context.fillText(ticket.mark, 0, 18, 53);
  } else {
    context.fillStyle = '#fff3d8';
    context.fillRect(-29, -24, 58, 48);
    context.strokeStyle = '#23406a';
    context.strokeRect(-25, -20, 50, 40);
    context.fillStyle = '#23406a';
    context.font = '700 12px sans-serif';
    context.fillText('旅行', 0, -2, 42);
    context.font = '700 8px monospace';
    context.fillText(ticket.mark, 0, 13, 45);
  }
  return new Promise(resolve => canvas.toBlob(resolve));
}
