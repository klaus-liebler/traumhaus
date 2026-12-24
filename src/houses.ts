export interface RoomDef { id: string; name: string; level: number; x: number; z: number; w: number; d: number }
/** rail = offene Brüstung (z. B. Tribüne zum Spielfeld) */
export interface OpeningDef { type: 'door' | 'window' | 'rail'; level: number; x: number; z: number; w?: number }
/** Treppe: Rechteck auf `level`, steigt in Richtung `dir` an und endet auf level+1 */
export interface StairDef { level: number; x: number; z: number; w: number; d: number; dir: 'x+' | 'x-' | 'z+' | 'z-' }

/** Fest bestuhlte Tribüne, füllt den Raum `room`; `front` zeigt zum Spielfeld */
export interface StandDef { room: string; front: 'z-' | 'z+'; color: number }

export interface HouseDef {
  id: string;
  name: string;
  description: string;
  emoji: string;
  roof: 'gable' | 'flat' | 'castle';
  facade?: 'stone';
  towers?: { x: number; z: number; r: number; h: number }[];
  oriels?: { level: number; x: number; z: number; side: 'x-' | 'x+' | 'z-' | 'z+' }[];
  gate?: { x: number; z: number; w: number };
  towerRoofColor?: number;
  wallColor: number;
  roofColor: number;
  rooms: RoomDef[];
  openings: OpeningDef[];
  stairs?: StairDef[];
  /** Fußballfeld (Deko auf dem Rasen) */
  pitch?: { x: number; z: number; w: number; d: number };
  stands?: StandDef[];
  spawn: { x: number; z: number; yaw: number };
}

const R = (id: string, name: string, level: number, x: number, z: number, w: number, d: number): RoomDef => ({ id, name, level, x, z, w, d });
const door = (level: number, x: number, z: number, w = 0.9): OpeningDef => ({ type: 'door', level, x, z, w });
const rail = (level: number, x: number, z: number, w: number): OpeningDef => ({ type: 'rail', level, x, z, w });
const win = (level: number, x: number, z: number, w = 1.2): OpeningDef => ({ type: 'window', level, x, z, w });

export const HOUSES: HouseDef[] = [
  {
    id: 'sonnenhaus',
    name: 'Sonnenhaus',
    description: 'Gemütliches Einfamilienhaus mit sechs Räumen auf einer Etage.',
    emoji: '🌞',
    roof: 'gable',
    wallColor: 0xfff0cf,
    roofColor: 0xd9534f,
    rooms: [
      R('wohnen', 'Wohnzimmer', 0, 0, 3, 4, 5),
      R('schlafen', 'Schlafzimmer', 0, 0, 0, 4, 3),
      R('flur', 'Flur', 0, 4, 2, 2, 6),
      R('bad', 'Bad', 0, 4, 0, 2, 2),
      R('kueche', 'Küche', 0, 6, 4, 5, 4),
      R('kinder', 'Kinderzimmer', 0, 6, 0, 5, 4),
    ],
    openings: [
      door(0, 5, 8, 1.0), door(0, 4, 5.5), door(0, 4, 2.5, 0.8), door(0, 5, 2, 0.8), door(0, 6, 6), door(0, 6, 3),
      win(0, 2, 8, 1.6), win(0, 0, 5.5), win(0, 0, 1.5), win(0, 2, 0), win(0, 5, 0, 0.7),
      win(0, 8.5, 8, 1.6), win(0, 11, 6), win(0, 8.5, 0, 1.6), win(0, 11, 2),
    ],
    spawn: { x: 5, z: 10.5, yaw: Math.PI },
  },
  {
    id: 'villa',
    name: 'Villa Sternschnuppe',
    description: 'Großes Haus mit zwei Etagen, Treppe und vielen Kinderzimmern.',
    emoji: '⭐',
    roof: 'gable',
    wallColor: 0xdff0ff,
    roofColor: 0x4a6fa5,
    rooms: [
      R('flur', 'Flur', 0, 4, 0, 3, 8),
      R('wohnen', 'Wohnzimmer', 0, 0, 3, 4, 5),
      R('kueche', 'Küche', 0, 0, 0, 4, 3),
      R('essen', 'Esszimmer', 0, 7, 3, 5, 5),
      R('wc', 'Gäste-WC', 0, 7, 0, 2, 3),
      R('wasch', 'Waschküche', 0, 9, 0, 3, 3),
      R('flur1', 'Flur oben', 1, 4, 0, 3, 8),
      R('eltern', 'Elternzimmer', 1, 0, 3, 4, 5),
      R('bad1', 'Badezimmer', 1, 0, 0, 4, 3),
      R('kind1', 'Kinderzimmer', 1, 7, 3, 5, 5),
      R('spiel', 'Spielzimmer', 1, 7, 0, 5, 3),
    ],
    openings: [
      door(0, 5.2, 8, 1.0), door(0, 4, 6), door(0, 4, 1.5), door(0, 7, 6.5), door(0, 7, 0.5, 0.8), door(0, 10.5, 3), door(0, 2, 3),
      win(0, 2, 8, 1.6), win(0, 0, 5.5), win(0, 2, 0), win(0, 0, 1.5), win(0, 9.5, 8, 1.6), win(0, 12, 5.5), win(0, 8, 0, 0.6), win(0, 10.5, 0),
      door(1, 4, 6), door(1, 4, 1.5), door(1, 7, 6.5), door(1, 7, 0.5, 0.8),
      win(1, 2, 8, 1.6), win(1, 0, 5.5), win(1, 2, 0), win(1, 9.5, 8, 1.6), win(1, 12, 5.5), win(1, 9.5, 0), win(1, 12, 1.5), win(1, 5.5, 8),
    ],
    stairs: [{ level: 0, x: 6, z: 1, w: 1, d: 4, dir: 'z-' }],
    spawn: { x: 5.2, z: 10.5, yaw: Math.PI },
  },
  {
    id: 'strandhaus',
    name: 'Strandhaus Muschel',
    description: 'Flacher Bungalow in L-Form mit großer Wohnküche und Terrassentür.',
    emoji: '🐚',
    roof: 'flat',
    wallColor: 0xffffff,
    roofColor: 0x7fc8c8,
    rooms: [
      R('wohnkueche', 'Wohnküche', 0, 0, 0, 6, 5),
      R('schlafen', 'Schlafzimmer', 0, 6, 0, 4, 3),
      R('bad', 'Bad', 0, 6, 3, 4, 2),
      R('flur', 'Flur', 0, 0, 5, 4, 2),
      R('kinder', 'Kinderzimmer', 0, 0, 7, 4, 4),
    ],
    openings: [
      door(0, 4, 6, 1.0), door(0, 2, 5), door(0, 2, 7), door(0, 6, 1.5), door(0, 6, 4, 0.8), door(0, 5, 5, 1.2),
      win(0, 1.5, 0), win(0, 4.5, 0), win(0, 0, 2.5, 1.6), win(0, 8, 0, 1.6), win(0, 10, 1.5), win(0, 10, 4, 0.8),
      win(0, 0, 9), win(0, 2, 11, 1.6), win(0, 4, 9),
    ],
    spawn: { x: 6.5, z: 6.5, yaw: -Math.PI / 2 },
  },
  {
    id: 'schloss',
    name: 'Märchenschloss',
    description: 'Schloss mit vier Türmchen, Zinnen, Erkern, Thronsaal und Prinzessinnenzimmer.',
    emoji: '🏰',
    roof: 'castle',
    facade: 'stone',
    wallColor: 0xf6e3ee,
    roofColor: 0xd9cfe0,
    towerRoofColor: 0xe0609c,
    rooms: [
      R('halle', 'Thronsaal', 0, 4, 3, 6, 7),
      R('galerie', 'Galerie', 0, 4, 0, 6, 3),
      R('kueche', 'Schlossküche', 0, 0, 0, 4, 5),
      R('speise', 'Speisesaal', 0, 0, 5, 4, 5),
      R('bibliothek', 'Bibliothek', 0, 10, 0, 4, 5),
      R('musik', 'Musikzimmer', 0, 10, 5, 4, 5),
      R('galerie1', 'Galerie oben', 1, 4, 0, 6, 3),
      R('prinz', 'Prinzessinnenzimmer', 1, 4, 3, 6, 7),
      R('ankleide', 'Ankleidezimmer', 1, 0, 5, 4, 5),
      R('bad1', 'Königliches Bad', 1, 0, 0, 4, 5),
      R('gast', 'Gästezimmer', 1, 10, 0, 4, 5),
      R('spiel', 'Spielzimmer', 1, 10, 5, 4, 5),
    ],
    openings: [
      door(0, 7, 10, 1.6), door(0, 6.5, 3, 1.2), door(0, 4, 7.5), door(0, 2, 5), door(0, 4, 1.5), door(0, 10, 7.5), door(0, 10, 1.5), door(0, 12, 5),
      win(0, 2, 0), win(0, 0, 2.5), win(0, 0, 7.5), win(0, 2, 10), win(0, 12, 0), win(0, 14, 2.5), win(0, 14, 7.5), win(0, 12, 10),
      win(0, 5, 10, 1.0), win(0, 9, 10, 1.0),
      door(1, 6.5, 3, 1.2), door(1, 4, 7.5), door(1, 2, 5), door(1, 4, 1.5), door(1, 10, 1.5), door(1, 10, 7.5), door(1, 12, 5),
      win(1, 2, 0), win(1, 0, 7.5), win(1, 2, 10), win(1, 12, 0), win(1, 14, 7.5), win(1, 12, 10),
      win(1, 5.5, 10), win(1, 8.5, 10),
    ],
    stairs: [{ level: 0, x: 5, z: 1, w: 4, d: 1, dir: 'x+' }],
    towers: [
      { x: -0.9, z: -0.9, r: 1.25, h: 7.6 },
      { x: 14.9, z: -0.9, r: 1.25, h: 7.6 },
      { x: -0.9, z: 10.9, r: 1.25, h: 7.6 },
      { x: 14.9, z: 10.9, r: 1.25, h: 7.6 },
      { x: 7, z: -1.2, r: 1.0, h: 9.2 },
    ],
    oriels: [
      { level: 1, x: 0, z: 2.5, side: 'x-' },
      { level: 1, x: 14, z: 2.5, side: 'x+' },
    ],
    gate: { x: 7, z: 10, w: 1.6 },
    spawn: { x: 7, z: 13, yaw: Math.PI },
  },
  {
    id: 'stadion',
    name: 'Fußballstadion',
    description: 'Arena mit Spielfeld und zwei voll bestuhlten Tribünen, deren Sitze du mit dem Pinsel bemalen kannst. Unten Umkleiden, Duschen & WCs und Spieler-Lounges.',
    emoji: '⚽',
    roof: 'flat',
    wallColor: 0xe9eef5,
    roofColor: 0xd9534f,
    rooms: [
      // Erdgeschoss Süd: Kabinentrakt
      R('tunnel', 'Spielertunnel', 0, 0, 26, 30, 2),
      R('kabine-heim', 'Umkleide Heim', 0, 0, 28, 8, 6),
      R('dusche-heim', 'Duschen & WC Heim', 0, 8, 28, 4, 6),
      R('foyer', 'Foyer', 0, 12, 28, 6, 6),
      R('dusche-gast', 'Duschen & WC Gast', 0, 18, 28, 4, 6),
      R('kabine-gast', 'Umkleide Gast', 0, 22, 28, 8, 6),
      // Erdgeschoss Nord: Lounges
      R('lounge-heim', 'Chill-Out-Lounge Heim', 0, 0, 0, 12, 6),
      R('foyer-nord', 'Foyer Nord', 0, 12, 0, 6, 6),
      R('lounge-gast', 'Chill-Out-Lounge Gast', 0, 18, 0, 12, 6),
      R('gang-nord', 'Gang Nord', 0, 0, 6, 30, 2),
      // Obergeschoss: Tribünen
      R('haupttribuene', 'Haupttribüne', 1, 0, 26, 30, 8),
      R('gegentribuene', 'Gegentribüne', 1, 0, 0, 30, 8),
    ],
    openings: [
      // Süd
      door(0, 15, 26, 2.4), win(0, 5, 26, 2.4), win(0, 25, 26, 2.4),
      door(0, 4, 28, 1.2), door(0, 8, 31), door(0, 15, 28, 1.6), door(0, 22, 31), door(0, 26, 28, 1.2),
      door(0, 15, 34, 1.6), win(0, 4, 34, 2.4), win(0, 10, 34, 0.8), win(0, 20, 34, 0.8), win(0, 26, 34, 2.4),
      win(0, 0, 31, 1.6), win(0, 30, 31, 1.6),
      // Nord
      door(0, 15, 8, 2.4), win(0, 5, 8, 2.4), win(0, 25, 8, 2.4),
      door(0, 6, 6, 1.4), door(0, 13.2, 6, 1.2), door(0, 16.8, 6, 1.2), door(0, 24, 6, 1.4),
      door(0, 16.8, 0, 1.2), door(0, 12, 3), door(0, 18, 3), win(0, 3, 0, 2.4), win(0, 9, 0, 2.4), win(0, 21, 0, 2.4), win(0, 27, 0, 2.4),
      win(0, 0, 3, 1.6), win(0, 30, 3, 1.6),
      // Tribünen: offen zum Spielfeld
      rail(1, 15, 26, 29.6), rail(1, 15, 8, 29.6),
    ],
    stairs: [
      // enden im Umlauf vor der ersten Sitzreihe
      { level: 0, x: 1, z: 26.1, w: 4, d: 1, dir: 'x+' },
      { level: 0, x: 1, z: 6.9, w: 4, d: 1, dir: 'x+' },
    ],
    stands: [
      { room: 'haupttribuene', front: 'z-', color: 0xff5a5a },
      { room: 'gegentribuene', front: 'z+', color: 0x3a7bd5 },
    ],
    pitch: { x: 1, z: 9.5, w: 28, d: 15 },
    spawn: { x: 15, z: 37, yaw: Math.PI },
  },
];
