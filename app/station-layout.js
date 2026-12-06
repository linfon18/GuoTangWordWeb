import { json } from './data.js';
import { currentStationLayout, mapStudyDrafts } from './store.js';

export async function upgradeStationLayout(save, { migrateDrafts = true } = {}) {
  if (save.stationLayout === currentStationLayout) return false;
  const layouts = await json('data/station-layout.json');
  const priorStations = save.stations;
  const priorActors = save.stampActors || {};
  const priorPictures = save.albumPictures || {};
  const stations = {};
  const stampActors = {};
  const albumPictures = {};
  const tickets = {};

  for (const [book, layout] of Object.entries(layouts)) {
    for (const [station, chapters] of Object.entries(layout.sources)) {
      const dates = chapters.map(chapter => priorStations[`${book}/${chapter}`]);
      if (dates.every(Boolean)) stations[`${book}/${station}`] = Math.max(...dates);
      const actor = chapters.map(chapter => priorActors[`${book}/${chapter}`]).find(Boolean);
      if (actor) stampActors[`${book}/${station}`] = actor;
      const picture = chapters.map(chapter => priorPictures[`${book}/${chapter}`]).find(Boolean);
      if (picture) albumPictures[`${book}/${station}`] = picture;
    }
  }
  for (const [key, value] of Object.entries(priorStations)) {
    if (key.startsWith('custom/')) stations[key] = value;
  }
  for (const [key, actor] of Object.entries(priorActors)) {
    if (key.startsWith('custom/')) stampActors[key] = actor;
  }
  for (const [key, picture] of Object.entries(priorPictures)) {
    if (key.startsWith('custom/')) albumPictures[key] = picture;
  }
  for (const [key, ticket] of Object.entries(save.tickets)) {
    const layout = layouts[ticket.book];
    if (!layout || key.startsWith('android/')) tickets[key] = ticket;
    else {
      const destination = layout.legacy[ticket.id];
      const direct = layout.sources[destination]?.length === 1 &&
        Object.values(layout.sources).filter(chapters => chapters.includes(Number(ticket.id))).length === 1;
      const id = direct ? `${ticket.book}/${destination}` : `previous/${key}`;
      tickets[id] = { ...ticket, id: direct ? destination : ticket.id, destination };
    }
  }
  if (migrateDrafts) {
    const drafts = mapStudyDrafts(save, draft => {
      if (!draft?.station) return draft ?? null;
      const { book, station } = draft;
      if (!layouts[book]) return draft;
      return { ...draft, station: layouts[book].legacy[station] || station, legacyStation: station };
    });
    Object.assign(save, drafts);
  }
  save.stations = stations;
  save.stampActors = stampActors;
  save.albumPictures = albumPictures;
  save.tickets = tickets;
  save.stationLayout = currentStationLayout;
  return true;
}
