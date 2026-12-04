import { json } from './data.js';
import { currentStationLayout, mapStudyDrafts } from './store.js';

export async function upgradeStationLayout(save) {
  if (save.stationLayout === currentStationLayout) return false;
  const layouts = await json('data/station-layout.json');
  const priorStations = save.stations;
  const stations = {};
  const tickets = {};

  for (const [book, layout] of Object.entries(layouts)) {
    for (const [station, chapters] of Object.entries(layout.sources)) {
      const dates = chapters.map(chapter => priorStations[`${book}/${chapter}`]);
      if (dates.every(Boolean)) stations[`${book}/${station}`] = Math.max(...dates);
    }
  }
  for (const [key, value] of Object.entries(priorStations)) {
    if (key.startsWith('custom/')) stations[key] = value;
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
  const drafts = mapStudyDrafts(save, draft => {
    if (!draft?.station) return draft ?? null;
    const { book, station } = draft;
    if (!layouts[book]) return draft;
    return { ...draft, station: layouts[book].legacy[station] || station, legacyStation: station };
  });
  Object.assign(save, drafts);
  save.stations = stations;
  save.tickets = tickets;
  save.stationLayout = currentStationLayout;
  return true;
}
