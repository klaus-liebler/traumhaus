import { HOUSES, type HouseDef } from './houses';

/** Arbeitsstand eines Hauses (im Browser und in Sicherungsdateien gleich) */
export interface SaveState {
  covers: Record<string, string>;
  /** Sitzfarben je Tribüne (Lauflängen) */
  seats?: Record<string, number[]>;
  items: { t: string; c?: number; col?: number; pat?: string; p: [number, number, number]; r: number }[];
}

const APP = 'traumhaus';
const VERSION = 1;

export function toFile(house: HouseDef, state: SaveState): { name: string; blob: Blob } {
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`;
  const data = { app: APP, version: VERSION, house: house.id, saved: d.toISOString(), state };
  return { name: `traumhaus-${house.id}-${stamp}.json`, blob: new Blob([JSON.stringify(data)], { type: 'application/json' }) };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isColor = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && v >= 0 && v <= 0xffffff;

/** Liest eine Sicherungsdatei. Wirft einen Fehler mit verständlichem Text, wenn sie nicht passt. */
export function parseFile(text: string): { house: HouseDef; state: SaveState } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Das ist keine Traumhaus-Datei.');
  }
  if (!isObj(raw) || raw.app !== APP || !isObj(raw.state)) throw new Error('Das ist keine Traumhaus-Datei.');
  if (!isNum(raw.version) || raw.version > VERSION) throw new Error('Die Datei stammt aus einer neueren Version.');
  const house = HOUSES.find((h) => h.id === raw.house);
  if (!house) throw new Error('Das Haus aus der Datei gibt es hier nicht.');
  const st = raw.state;
  if (!Array.isArray(st.items) || !isObj(st.covers)) throw new Error('Die Datei ist beschädigt.');

  const state: SaveState = { covers: {}, items: [] };
  for (const [k, v] of Object.entries(st.covers)) if (typeof v === 'string') state.covers[k] = v;
  for (const i of st.items as unknown[]) {
    if (!isObj(i) || typeof i.t !== 'string' || !Array.isArray(i.p) || i.p.length !== 3 || !i.p.every(isNum) || !isNum(i.r)) throw new Error('Die Datei ist beschädigt.');
    state.items.push({
      t: i.t, p: i.p as [number, number, number], r: i.r,
      ...(isNum(i.c) && i.c >= 0 && Number.isInteger(i.c) ? { c: i.c } : {}),
      ...(isColor(i.col) ? { col: i.col } : {}),
      ...(typeof i.pat === 'string' ? { pat: i.pat } : {}),
    });
  }
  if (isObj(st.seats)) {
    state.seats = {};
    for (const [k, v] of Object.entries(st.seats))
      if (Array.isArray(v) && v.length % 2 === 0 && v.every((n, i) => (i % 2 ? isNum(n) && n > 0 && n <= 10000 : isColor(n)))) state.seats[k] = v as number[];
  }
  return { house, state };
}
