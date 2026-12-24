import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RoomDef, StandDef } from './houses';
import type { Rect } from './collision';

/** Fest bestuhlte Tribüne. Die Sitze sind ein Raster, dessen Farben sich wie Pixel bemalen lassen. */
export const SEAT_ROWS = 16;
const SEAT_W = 0.5;
const RISE = 0.28;
/** Umlauf vorne und Treppengang an den Seiten */
const WALKWAY = 1.2, AISLE = 0.9;
const PARAPET = 0.9;
/** So hoch steigt die Tribüne über ihren Boden */
export const STAND_HEIGHT = SEAT_ROWS * RISE;

export interface Stand {
  id: string;
  cols: number;
  rows: number;
  /** Farbe je Sitz, Reihe für Reihe (Reihe 0 = vorne) */
  colors: number[];
  defaultColor: number;
  seats: THREE.InstancedMesh;
  terrace: THREE.Mesh;
  colliders: Rect[];
  /** Oberkante der Stufe an (x,z), null = nicht auf den Stufen */
  surfaceY(x: number, z: number): number | null;
  /** Sitz an (x,z), null = kein Sitz */
  seatAt(x: number, z: number): { col: number; row: number } | null;
  paint(index: number, color: number): void;
}

function seatGeometry(depth: number) {
  const seat = new THREE.BoxGeometry(0.45, 0.06, depth * 0.72).translate(0, 0.2, depth * 0.08);
  const back = new THREE.BoxGeometry(0.45, 0.34, 0.05).rotateX(-0.12).translate(0, 0.36, -depth * 0.32);
  const foot = new THREE.BoxGeometry(0.1, 0.18, 0.1).translate(0, 0.09, 0);
  return mergeGeometries([seat, back, foot])!;
}

/** Baut Stufen und Sitze in den Raum `room`; `t` = halbe Wandstärke, `y0` = Fußboden */
export function buildStand(def: StandDef, room: RoomDef, y0: number, t: number, terraceMat: THREE.Material, uv: (g: THREE.BufferGeometry) => void): Stand {
  const x0 = room.x + t, x1 = room.x + room.w - t;
  // dir = Richtung, in die die Reihen ansteigen
  const dir = def.front === 'z-' ? 1 : -1;
  const zBack = dir > 0 ? room.z + room.d - t : room.z + t;
  const zFront = (dir > 0 ? room.z + t : room.z + room.d - t) + dir * WALKWAY;
  const depth = Math.abs(zBack - zFront) / SEAT_ROWS;
  const cols = Math.floor((x1 - x0 - 2 * AISLE + 1e-6) / SEAT_W), rows = SEAT_ROWS;
  const sx0 = (x0 + x1) / 2 - (cols * SEAT_W) / 2;

  const parts: THREE.BufferGeometry[] = [];
  const colliders: Rect[] = [];
  const box = (xa: number, xb: number, ya: number, yb: number, za: number, zb: number) =>
    parts.push(new THREE.BoxGeometry(xb - xa, yb - ya, Math.abs(zb - za)).translate((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2));
  const block = (xa: number, xb: number, ya: number, yb: number, za: number, zb: number) =>
    colliders.push({ cx: (xa + xb) / 2, cz: (za + zb) / 2, hx: (xb - xa) / 2, hz: Math.abs(zb - za) / 2, rot: 0, y0: ya, y1: yb });
  const P = 0.08;
  for (let r = 0; r < rows; r++) {
    const za = zFront + dir * r * depth, zb = za + dir * depth, top = y0 + (r + 1) * RISE;
    box(x0, x1, y0, top, za, zb);
    block(x0, x1, y0, top, za, zb);
    // Seitenbrüstung steigt mit
    for (const x of [x0, x1 - P]) {
      box(x, x + P, top, top + PARAPET, za, zb);
      block(x, x + P, top, top + PARAPET, za, zb);
    }
  }
  const yTop = y0 + STAND_HEIGHT;
  box(x0 + P, x1 - P, yTop, yTop + PARAPET, zBack - dir * P, zBack);
  block(x0, x1, yTop, yTop + PARAPET, zBack - dir * P, zBack);
  const tg = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  uv(tg);
  const terrace = new THREE.Mesh(tg, terraceMat);
  terrace.castShadow = terrace.receiveShadow = true;

  const seats = new THREE.InstancedMesh(seatGeometry(depth), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 }), cols * rows);
  seats.castShadow = seats.receiveShadow = true;
  seats.userData = { kind: 'seats', stand: def.room };
  const m = new THREE.Matrix4(), c = new THREE.Color();
  const colors: number[] = [];
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols; k++) {
      // Rückenlehne zeigt nach hinten (vom Spielfeld weg)
      m.makeRotationY(dir > 0 ? Math.PI : 0);
      m.setPosition(sx0 + (k + 0.5) * SEAT_W, y0 + (r + 1) * RISE, zFront + dir * (r + 0.5) * depth);
      const i = r * cols + k;
      seats.setMatrixAt(i, m);
      seats.setColorAt(i, c.setHex(def.color));
      colors.push(def.color);
    }
  seats.computeBoundingSphere();

  const rowAt = (z: number) => {
    const r = Math.floor(((z - zFront) * dir) / depth + 1e-4);
    return r >= 0 && r < rows ? r : -1;
  };
  return {
    id: def.room, cols, rows, colors, defaultColor: def.color, seats, terrace, colliders,
    surfaceY(x, z) {
      const r = rowAt(z);
      return r < 0 || x < x0 || x > x1 ? null : y0 + (r + 1) * RISE;
    },
    seatAt(x, z) {
      const row = rowAt(z), col = Math.floor((x - sx0) / SEAT_W);
      return row < 0 || col < 0 || col >= cols ? null : { col, row };
    },
    paint(i, color) {
      if (colors[i] === color) return;
      colors[i] = color;
      seats.setColorAt(i, c.setHex(color));
      seats.instanceColor!.needsUpdate = true;
    },
  };
}

/** Farben als Lauflängen [Farbe, Anzahl, Farbe, Anzahl, …] – spart Platz beim Speichern */
export function packColors(colors: number[]): number[] {
  const out: number[] = [];
  for (const c of colors) {
    if (out.length && out[out.length - 2] === c) out[out.length - 1]++;
    else out.push(c, 1);
  }
  return out;
}

export function unpackColors(packed: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < packed.length; i += 2) for (let n = 0; n < packed[i + 1]; n++) out.push(packed[i]);
  return out;
}
