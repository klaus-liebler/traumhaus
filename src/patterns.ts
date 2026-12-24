import * as THREE from 'three';
import type { ItemDef } from './catalog';
import { flower, heartPath, shade, starPath } from './textures';

/** Muster für Möbel: werden auf alle Teile gelegt, die die gewählte Möbelfarbe tragen. */
export interface Pattern { id: string; name: string }

export const PATTERNS: Pattern[] = [
  { id: 'uni', name: 'Uni' },
  { id: 'streifen', name: 'Streifen' },
  { id: 'karo', name: 'Karo' },
  { id: 'punkte', name: 'Punkte' },
  { id: 'zickzack', name: 'Zickzack' },
  { id: 'herzen', name: 'Herzen' },
  { id: 'sterne', name: 'Sterne' },
  { id: 'blumen', name: 'Blumen' },
];

/** Farbfelder in der Farbauswahl (zusätzlich zu den Vorschlägen des Möbels) */
export const SWATCHES = [
  0xff5a5a, 0xff9f40, 0xffd23f, 0xa8e05f, 0x4caf6a, 0x7fe0c8, 0x6cc4ff, 0x3a7bd5,
  0x9b6ad8, 0xc9a7f0, 0xff8fb8, 0xff4f9a, 0xf7f4ee, 0xf3e6c8, 0xc98b52, 0x8a5a33,
  0x9aa3ad, 0x3b3f4a, 0x26292f,
];

export const hexStr = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** Breite einer Musterkachel in Metern */
const TILE = 0.3;
const S = 128;

/** Motivfarbe: helle Motive auf kräftigen Farben, dunklere auf sehr hellen */
function accent(c: number) {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.72 ? shade(c, -0.3) : shade(c, 0.75);
}

function draw(g: CanvasRenderingContext2D, s: number, id: string, c: number) {
  const fg = hexStr(accent(c));
  g.fillStyle = hexStr(c);
  g.fillRect(0, 0, s, s);
  g.fillStyle = fg;
  g.strokeStyle = fg;
  switch (id) {
    case 'streifen':
      g.fillRect(0, 0, s / 4, s);
      g.fillRect(s / 2, 0, s / 4, s);
      break;
    case 'karo':
      g.globalAlpha = 0.55;
      g.fillRect(0, 0, s / 2, s);
      g.fillRect(0, 0, s, s / 2);
      g.globalAlpha = 1;
      g.fillRect(0, 0, s / 2, s / 2);
      break;
    case 'punkte':
      for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]]) {
        g.beginPath();
        g.arc(x * s, y * s, s * 0.11, 0, Math.PI * 2);
        g.fill();
      }
      break;
    case 'zickzack':
      g.lineWidth = s * 0.09;
      g.lineJoin = 'miter';
      for (const y0 of [0.15, 0.65]) {
        g.beginPath();
        for (let i = -1; i <= 4; i++) g.lineTo((i * s) / 4, (y0 + (i % 2 ? 0.2 : 0)) * s);
        g.stroke();
      }
      break;
    case 'herzen':
      for (const [x, y] of [[0.25, 0.08], [0.75, 0.58]]) heartPath(g, x * s, y * s, s * 0.3);
      break;
    case 'sterne':
      for (const [x, y] of [[0.25, 0.27], [0.75, 0.77]]) starPath(g, x * s, y * s, s * 0.17);
      break;
    case 'blumen':
      for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]]) flower(g, x * s, y * s, s * 0.075, fg, '#ffd23f');
      break;
  }
}

const canvases = new Map<string, HTMLCanvasElement>();
function patternCanvas(id: string, c: number) {
  const key = id + c;
  let cv = canvases.get(key);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = cv.height = S;
    draw(cv.getContext('2d')!, S, id, c);
    if (canvases.size > 300) canvases.clear();
    canvases.set(key, cv);
  }
  return cv;
}

const thumbs = new Map<string, string>();
/** Vorschaubild eines Musters in einer Farbe (data-URL) */
export function patternThumb(id: string, c: number): string {
  const key = id + c;
  let u = thumbs.get(key);
  if (!u) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d')!;
    for (const x of [0, 32]) for (const y of [0, 32]) g.drawImage(patternCanvas(id, c), x, y, 32, 32);
    u = cv.toDataURL();
    if (thumbs.size > 300) thumbs.clear();
    thumbs.set(key, u);
  }
  return u;
}

// ---------- Welche Teile tragen die Möbelfarbe? ----------
const meshes = (g: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  g.traverse((o) => (o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh));
  return out;
};
const matsOf = (m: THREE.Mesh) => (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[];
const colorKey = (m: THREE.Mesh) => matsOf(m).map((x) => x.color?.getHex() ?? -1).join(',');

const masks = new Map<string, boolean[]>();
/** Je Teil (in Traversierungsreihenfolge): hängt seine Farbe von der Möbelfarbe ab? */
function tintMask(def: ItemDef): boolean[] {
  let m = masks.get(def.id);
  if (!m) {
    const a = def.build(0xe04030), b = def.build(0x3050d0);
    const ma = meshes(a), mb = meshes(b);
    m = ma.map((x, i) => !!mb[i] && colorKey(x) !== colorKey(mb[i]));
    for (const g of [a, b]) for (const x of meshes(g)) { x.geometry.dispose(); matsOf(x).forEach((t) => t.dispose()); }
    masks.set(def.id, m);
  }
  return m;
}

/** Lässt sich die Farbe dieses Gegenstands überhaupt ändern? */
export function isTintable(def: ItemDef) {
  return tintMask(def).some(Boolean);
}

/** Box-Projektion: UV-Koordinaten in Metern, damit das Muster überall gleich groß ist */
function boxUV(geo: THREE.BufferGeometry, scale: number) {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i) * scale, y = p.getY(i) * scale, z = p.getZ(i) * scale;
    if (ay >= ax && ay >= az) uv.set([x, z], i * 2);
    else if (ax >= az) uv.set([z, y], i * 2);
    else uv.set([x, y], i * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Baut den Gegenstand in Farbe c und legt das Muster auf die eingefärbten Teile */
export function buildStyled(def: ItemDef, c: number, pattern: string): THREE.Group {
  const model = def.build(c);
  if (pattern === 'uni' || !PATTERNS.some((p) => p.id === pattern)) return model;
  const mask = tintMask(def);
  model.updateMatrixWorld(true);
  const ws = new THREE.Vector3();
  meshes(model).forEach((m, i) => {
    if (!mask[i]) return;
    m.getWorldScale(ws);
    const scale = Math.max(ws.x, ws.y, ws.z);
    m.geometry = m.geometry.clone(); // Geometrien von GLB-Modellen werden geteilt
    boxUV(m.geometry, scale);
    const conv = (mt: THREE.MeshStandardMaterial) => {
      if (!mt.color || mt.map) return mt;
      const n = mt.clone();
      const t = new THREE.CanvasTexture(patternCanvas(pattern, mt.color.getHex()));
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1 / TILE, 1 / TILE);
      t.anisotropy = 4;
      n.map = t;
      n.color.setHex(0xffffff);
      return n;
    };
    m.material = Array.isArray(m.material) ? (m.material as THREE.MeshStandardMaterial[]).map(conv) : conv(m.material as THREE.MeshStandardMaterial);
  });
  return model;
}
