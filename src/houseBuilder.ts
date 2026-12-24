import * as THREE from 'three';
import type { HouseDef, RoomDef, StairDef } from './houses';
import type { Rect } from './collision';
import { buildStand, STAND_HEIGHT, type Stand } from './stands';
import { GRASS, RAW, plaster, stoneWall, roofTiles, textureFor, type Covering } from './textures';

export const H = 2.7; // Etagenhöhe
export const T = 0.2; // Wandstärke
const SLAB = 0.1;
const DOOR_H = 2.1, SILL = 0.9, WIN_TOP = 2.1, RAIL_H = 1.0;

export interface Collider { rect: Rect; level: number }

export interface HouseModel {
  def: HouseDef;
  group: THREE.Group;
  levelGroups: THREE.Group[];
  roof: THREE.Group;
  walls: THREE.Mesh[];
  floors: THREE.Mesh[];
  ceilings: THREE.Mesh[];
  ground: THREE.Mesh;
  occluders: THREE.Mesh[];
  colliders: Collider[];
  clipPlanes: THREE.Plane[];
  windows: THREE.Group[];
  decorClip: THREE.Plane;
  decorTop: THREE.Group;
  stands: Stand[];
  levels: number;
  center: THREE.Vector3;
  size: THREE.Vector3;
  roomAt(x: number, z: number, level: number): RoomDef | undefined;
  groundY(x: number, z: number, prevY: number): number | null;
  applyCovering(key: string, cov: Covering | null): void;
  defaultCovering(key: string): Covering;
  dispose(): void;
}

function worldUV(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    if (ny > 0.5) uv.setXY(i, p.getX(i), -p.getZ(i));
    else if (nx > 0.5) uv.setXY(i, p.getZ(i), p.getY(i));
    else uv.setXY(i, p.getX(i), p.getY(i));
  }
  uv.needsUpdate = true;
}

interface Run { horiz: boolean; c: number; a: number; b: number; pos: string; neg: string; extA: boolean; extB: boolean }

const r2 = (v: number) => Math.round(v * 100) / 100;

export function buildHouse(def: HouseDef): HouseModel {
  const group = new THREE.Group();
  const levels = Math.max(...def.rooms.map((r) => r.level)) + 1;
  const levelGroups: THREE.Group[] = [];
  const walls: THREE.Mesh[] = [], floors: THREE.Mesh[] = [], ceilings: THREE.Mesh[] = [];
  const colliders: Collider[] = [];
  const clipPlanes: THREE.Plane[] = [];
  const windows: THREE.Group[] = [];
  const outerRuns: (Run & { out: number })[] = [];
  const disposables: { dispose(): void }[] = [];
  const stairs = def.stairs ?? [];

  // ---------- Materialverwaltung ----------
  const registry = new Map<string, THREE.MeshStandardMaterial[]>();
  const current = new Map<string, Covering>();
  const outside = def.facade === 'stone' ? stoneWall(def.wallColor) : plaster(def.wallColor);
  const defaultCovering = (key: string): Covering => {
    if (key === 'wall:outside') return outside;
    return RAW[key.split(':')[0]] ?? RAW.wall;
  };
  const matCache = new Map<string, THREE.MeshStandardMaterial>();
  const getMat = (key: string, clip: THREE.Plane | null) => {
    const ck = key + '|' + (clip ? clipPlanes.indexOf(clip) : 'n');
    const cached = matCache.get(ck);
    if (cached) return cached;
    const cov = defaultCovering(key);
    const m = new THREE.MeshStandardMaterial({ map: textureFor(cov), roughness: 0.85, side: clip ? THREE.DoubleSide : THREE.FrontSide, shadowSide: THREE.BackSide });
    if (clip) {
      m.clippingPlanes = [clip];
      m.clipShadows = true;
    }
    if (!registry.has(key)) registry.set(key, []);
    registry.get(key)!.push(m);
    disposables.push(m);
    matCache.set(ck, m);
    return m;
  };
  const concrete: THREE.MeshStandardMaterial[] = [];
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.1 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xc98b52, roughness: 0.6 });
  disposables.push(glassMat, frameMat, woodMat);

  const holesOn = (level: number) =>
    stairs.filter((s) => s.level + 1 === level).map((s) => ({ x: s.x, z: s.z, w: s.w, d: s.d }));
  const holesUnder = (level: number) => stairs.filter((s) => s.level === level).map((s) => ({ x: s.x, z: s.z, w: s.w, d: s.d }));

  const roomsOn = (level: number) => def.rooms.filter((r) => r.level === level);
  const roomAt = (x: number, z: number, level: number, eps = 0) =>
    roomsOn(level).find((r) => x >= r.x - eps && x <= r.x + r.w + eps && z >= r.z - eps && z <= r.z + r.d + eps);
  const roomStrict = (x: number, z: number, level: number) =>
    roomsOn(level).find((r) => x > r.x && x < r.x + r.w && z > r.z && z < r.z + r.d);

  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mats: THREE.Material | THREE.Material[], parent: THREE.Object3D) => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    worldUV(g);
    disposables.push(g);
    const m = new THREE.Mesh(g, mats);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  for (let L = 0; L < levels; L++) {
    const lg = new THREE.Group();
    lg.name = 'level' + L;
    levelGroups.push(lg);
    group.add(lg);
    const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
    clipPlanes.push(plane);
    const conc = new THREE.MeshStandardMaterial({ color: 0xcfcbc4, roughness: 0.9, side: THREE.DoubleSide, shadowSide: THREE.BackSide, clippingPlanes: [plane], clipShadows: true });
    concrete.push(conc);
    disposables.push(conc);
    const y0 = L * H, y1 = y0 + H;
    const rooms = roomsOn(L);

    // ---------- Wandlinien sammeln ----------
    const runs: Run[] = [];
    for (const horiz of [true, false]) {
      const lines = new Map<number, { iv: [number, number][]; bps: Set<number> }>();
      for (const r of rooms) {
        const cs = horiz ? [r.z, r.z + r.d] : [r.x, r.x + r.w];
        const a = horiz ? r.x : r.z, b = horiz ? r.x + r.w : r.z + r.d;
        for (const c of cs) {
          const k = r2(c);
          if (!lines.has(k)) lines.set(k, { iv: [], bps: new Set() });
          const l = lines.get(k)!;
          l.iv.push([a, b]);
          l.bps.add(r2(a));
          l.bps.add(r2(b));
        }
      }
      for (const [c, l] of lines) {
        l.iv.sort((p, q) => p[0] - q[0]);
        const unions: [number, number][] = [];
        for (const iv of l.iv) {
          const last = unions[unions.length - 1];
          if (last && iv[0] <= last[1] + 1e-6) last[1] = Math.max(last[1], iv[1]);
          else unions.push([iv[0], iv[1]]);
        }
        for (const [u0, u1] of unions) {
          const pts = [...l.bps].filter((p) => p > u0 + 1e-6 && p < u1 - 1e-6).sort((p, q) => p - q);
          const cuts = [u0, ...pts, u1];
          let cur: Run | null = null;
          for (let i = 0; i < cuts.length - 1; i++) {
            const m = (cuts[i] + cuts[i + 1]) / 2;
            const side = (o: number) => {
              const rr = horiz ? roomStrict(m, c + o, L) : roomStrict(c + o, m, L);
              return rr ? rr.id : 'outside';
            };
            const pos = side(0.15), neg = side(-0.15);
            if (pos === neg) { cur = null; continue; }
            if (cur && cur.pos === pos && cur.neg === neg && Math.abs(cur.b - cuts[i]) < 1e-6) cur.b = cuts[i + 1];
            else {
              cur = { horiz, c, a: cuts[i], b: cuts[i + 1], pos, neg, extA: false, extB: false };
              runs.push(cur);
            }
          }
        }
        for (const run of runs) {
          if (run.horiz !== horiz || run.c !== c) continue;
          run.extA = unions.some((u) => Math.abs(u[0] - run.a) < 1e-6);
          run.extB = unions.some((u) => Math.abs(u[1] - run.b) < 1e-6);
        }
      }
    }

    // ---------- Wände bauen ----------
    if (L === levels - 1) for (const run of runs) if (run.pos === 'outside' || run.neg === 'outside') outerRuns.push({ ...run, out: run.pos === 'outside' ? 1 : -1 });
    for (const run of runs) {
      const keyP = run.pos === 'outside' ? 'wall:outside' : 'wall:' + run.pos;
      const keyN = run.neg === 'outside' ? 'wall:outside' : 'wall:' + run.neg;
      const mP = getMat(keyP, plane), mN = getMat(keyN, plane);
      const s0 = run.a + T / 2, s1 = run.b - T / 2;
      // Material-Indizes: px, nx, py, ny, pz, nz
      const mats = run.horiz ? [conc, conc, conc, conc, mP, mN] : [mP, mN, conc, conc, conc, conc];
      const keys = run.horiz ? ['', '', '', '', keyP, keyN] : [keyP, keyN, '', '', '', ''];
      const ops = def.openings
        .filter((o) => o.level === L && Math.abs((run.horiz ? o.z : o.x) - run.c) < 0.05)
        .map((o) => ({ type: o.type, s: run.horiz ? o.x : o.z, w: o.w ?? (o.type === 'door' ? 0.9 : 1.2) }))
        .filter((o) => o.s > run.a && o.s < run.b)
        .sort((p, q) => p.s - q.s);
      const piece = (a: number, b: number, ya: number, yb: number) => {
        if (b - a < 0.005 || yb - ya < 0.005) return;
        const m = run.horiz
          ? box(a, b, ya, yb, run.c - T / 2, run.c + T / 2, mats, lg)
          : box(run.c - T / 2, run.c + T / 2, ya, yb, a, b, mats, lg);
        m.userData = { kind: 'wall', keys, level: L };
        walls.push(m);
        const rect: Rect = run.horiz
          ? { cx: (a + b) / 2, cz: run.c, hx: (b - a) / 2, hz: T / 2, rot: 0, y0: ya, y1: yb }
          : { cx: run.c, cz: (a + b) / 2, hx: T / 2, hz: (b - a) / 2, rot: 0, y0: ya, y1: yb };
        colliders.push({ rect, level: L });
      };
      let s = s0;
      for (const o of ops) {
        const oa = o.s - o.w / 2, ob = o.s + o.w / 2;
        piece(s, oa, y0, y1);
        if (o.type === 'door') piece(oa, ob, y0 + DOOR_H, y1);
        else if (o.type === 'rail') piece(oa, ob, y0, y0 + RAIL_H);
        else {
          piece(oa, ob, y0, y0 + SILL);
          piece(oa, ob, y0 + WIN_TOP, y1);
          // Fensterscheibe + Rahmen
          const fg = new THREE.Group();
          const len = ob - oa, hh = WIN_TOP - SILL;
          const pane = new THREE.Mesh(new THREE.BoxGeometry(len, hh, 0.02), glassMat);
          disposables.push(pane.geometry);
          fg.add(pane);
          const fr = (w: number, h: number, x: number, y: number) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), frameMat);
            disposables.push(m.geometry);
            m.position.set(x, y, 0);
            m.castShadow = true;
            fg.add(m);
          };
          fr(len, 0.06, 0, hh / 2 - 0.03);
          fr(len, 0.06, 0, -hh / 2 + 0.03);
          fr(0.06, hh, -len / 2 + 0.03, 0);
          fr(0.06, hh, len / 2 - 0.03, 0);
          fr(0.05, hh, 0, 0);
          fg.position.set(run.horiz ? o.s : run.c, y0 + SILL + hh / 2, run.horiz ? run.c : o.s);
          if (!run.horiz) fg.rotation.y = Math.PI / 2;
          fg.userData.noRaycast = true;
          windows.push(fg);
          lg.add(fg);
        }
        s = ob;
      }
      piece(s, s1, y0, y1);
    }

    // ---------- Eckpfeiler an allen Knoten ----------
    const nodes = new Map<string, [number, number]>();
    for (const run of runs)
      for (const s of [run.a, run.b]) {
        const x = run.horiz ? s : run.c, z = run.horiz ? run.c : s;
        nodes.set(r2(x) + ',' + r2(z), [x, z]);
      }
    const attached = (x: number, z: number, horiz: boolean, s: number) =>
      runs.some((r) => r.horiz === horiz && Math.abs(r.c - (horiz ? z : x)) < 1e-6 && s > r.a && s < r.b);
    for (const [x, z] of nodes.values()) {
      const faceKey = (dx: number, dz: number) => {
        const rr = roomStrict(x + dx * 0.15 + dz * 0.05, z + dz * 0.15 + dx * 0.05, L);
        return rr ? 'wall:' + rr.id : 'wall:outside';
      };
      const dirs: [number, number, boolean][] = [[1, 0, attached(x, z, true, x + 0.15)], [-1, 0, attached(x, z, true, x - 0.15)], [0, 0, true], [0, 0, true], [0, 1, attached(x, z, false, z + 0.15)], [0, -1, attached(x, z, false, z - 0.15)]];
      const keys = dirs.map(([dx, dz, att]) => (att ? '' : faceKey(dx, dz)));
      const mats = keys.map((k) => (k ? getMat(k, plane) : conc));
      const m = box(x - T / 2, x + T / 2, y0, y1, z - T / 2, z + T / 2, mats, lg);
      m.userData = { kind: 'wall', keys, level: L };
      walls.push(m);
      colliders.push({ rect: { cx: x, cz: z, hx: T / 2, hz: T / 2, rot: 0, y0, y1 }, level: L });
    }

    // ---------- Böden & Decken ----------
    const sub = (r: { x: number; z: number; w: number; d: number }, holes: { x: number; z: number; w: number; d: number }[]) => {
      let parts = [{ x0: r.x, x1: r.x + r.w, z0: r.z, z1: r.z + r.d }];
      for (const h of holes) {
        const next: typeof parts = [];
        for (const p of parts) {
          const hx0 = Math.max(p.x0, h.x), hx1 = Math.min(p.x1, h.x + h.w);
          const hz0 = Math.max(p.z0, h.z), hz1 = Math.min(p.z1, h.z + h.d);
          if (hx0 >= hx1 || hz0 >= hz1) { next.push(p); continue; }
          if (p.z0 < hz0) next.push({ x0: p.x0, x1: p.x1, z0: p.z0, z1: hz0 });
          if (hz1 < p.z1) next.push({ x0: p.x0, x1: p.x1, z0: hz1, z1: p.z1 });
          if (p.x0 < hx0) next.push({ x0: p.x0, x1: hx0, z0: hz0, z1: hz1 });
          if (hx1 < p.x1) next.push({ x0: hx1, x1: p.x1, z0: hz0, z1: hz1 });
        }
        parts = next;
      }
      return parts;
    };
    for (const r of rooms) {
      const fm = getMat('floor:' + r.id, null);
      for (const p of sub(r, holesOn(L))) {
        const g = new THREE.PlaneGeometry(p.x1 - p.x0, p.z1 - p.z0);
        g.rotateX(-Math.PI / 2);
        g.translate((p.x0 + p.x1) / 2, y0 + (L === 0 ? 0.015 : 0.002), (p.z0 + p.z1) / 2);
        worldUV(g);
        disposables.push(g);
        const m = new THREE.Mesh(g, fm);
        m.receiveShadow = true;
        m.userData = { kind: 'floor', key: 'floor:' + r.id, level: L, room: r.id };
        lg.add(m);
        floors.push(m);
      }
      if (def.stands?.some((s) => s.room === r.id)) continue; // Tribünen sind oben offen
      const cm = getMat('ceil:' + r.id, null);
      for (const p of sub(r, holesUnder(L))) {
        const g = new THREE.PlaneGeometry(p.x1 - p.x0, p.z1 - p.z0);
        g.rotateX(Math.PI / 2);
        g.translate((p.x0 + p.x1) / 2, y1 - SLAB, (p.z0 + p.z1) / 2);
        worldUV(g);
        disposables.push(g);
        const m = new THREE.Mesh(g, cm);
        m.userData = { kind: 'ceil', key: 'ceil:' + r.id, level: L, room: r.id };
        lg.add(m);
        ceilings.push(m);
      }
    }
    // Fundament
    if (L === 0) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const r of rooms) {
        const fm = new THREE.Mesh(new THREE.BoxGeometry(r.w + T, 0.12, r.d + T), concrete[0]);
        disposables.push(fm.geometry);
        fm.position.set(r.x + r.w / 2, -0.05, r.z + r.d / 2);
        fm.receiveShadow = true;
        lg.add(fm);
        minX = Math.min(minX, r.x); maxX = Math.max(maxX, r.x + r.w); minZ = Math.min(minZ, r.z); maxZ = Math.max(maxZ, r.z + r.d);
      }
    }
  }

  // ---------- Tribünen ----------
  const stands: Stand[] = [];
  for (const sd of def.stands ?? []) {
    const r = def.rooms.find((q) => q.id === sd.room)!;
    const st = buildStand(sd, r, r.level * H, T / 2, getMat('floor:' + r.id, null), worldUV);
    st.terrace.userData = { kind: 'floor', key: 'floor:' + r.id, level: r.level, room: r.id };
    floors.push(st.terrace);
    levelGroups[r.level].add(st.terrace, st.seats);
    disposables.push(st.terrace.geometry, st.seats.geometry, st.seats.material as THREE.Material, st.seats);
    for (const rect of st.colliders) colliders.push({ rect, level: r.level });
    stands.push(st);
  }

  // ---------- Treppen ----------
  for (const st of stairs) {
    const lg = levelGroups[st.level];
    const N = 14, y0 = st.level * H;
    const along = st.dir[0] === 'x' ? st.w : st.d;
    const stepLen = along / N;
    for (let i = 0; i < N; i++) {
      const h = ((i + 1) * H) / N;
      // i = 0 ist unterste Stufe (am Startende)
      let x0 = st.x, x1 = st.x + st.w, z0 = st.z, z1 = st.z + st.d;
      if (st.dir === 'z-') { z1 = st.z + st.d - i * stepLen; z0 = z1 - stepLen; }
      if (st.dir === 'z+') { z0 = st.z + i * stepLen; z1 = z0 + stepLen; }
      if (st.dir === 'x-') { x1 = st.x + st.w - i * stepLen; x0 = x1 - stepLen; }
      if (st.dir === 'x+') { x0 = st.x + i * stepLen; x1 = x0 + stepLen; }
      const m = box(x0, x1, y0 + Math.max(0, h - 0.5), y0 + h, z0, z1, woodMat, lg);
      m.userData = { kind: 'stair' };
    }
    // Geländer oben um das Treppenloch (Ausgangsseite offen)
    const up = levelGroups[st.level + 1];
    const yb = (st.level + 1) * H, rt = 0.06, rh = 1.0;
    const sides: { a: [number, number]; b: [number, number]; side: string }[] = [
      { a: [st.x, st.z], b: [st.x + st.w, st.z], side: 'z-' },
      { a: [st.x, st.z + st.d], b: [st.x + st.w, st.z + st.d], side: 'z+' },
      { a: [st.x, st.z], b: [st.x, st.z + st.d], side: 'x-' },
      { a: [st.x + st.w, st.z], b: [st.x + st.w, st.z + st.d], side: 'x+' },
    ];
    for (const sd of sides) {
      if (sd.side === st.dir) continue;
      const hz = sd.a[1] === sd.b[1];
      const x0 = hz ? sd.a[0] : sd.a[0] - rt / 2, x1 = hz ? sd.b[0] : sd.a[0] + rt / 2;
      const z0 = hz ? sd.a[1] - rt / 2 : sd.a[1], z1 = hz ? sd.a[1] + rt / 2 : sd.b[1];
      const m = box(x0, x1, yb + rh - 0.08, yb + rh, z0, z1, woodMat, up);
      m.userData = { kind: 'stair' };
      const len = hz ? x1 - x0 : z1 - z0;
      const n = Math.max(2, Math.round(len / 0.25));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const px = hz ? x0 + (x1 - x0) * t : (x0 + x1) / 2, pz = hz ? (z0 + z1) / 2 : z0 + (z1 - z0) * t;
        const b = box(px - 0.025, px + 0.025, yb, yb + rh - 0.08, pz - 0.025, pz + 0.025, woodMat, up);
        b.userData = { kind: 'stair' };
      }
      colliders.push({ rect: { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, rot: 0, y0: yb, y1: yb + rh }, level: st.level + 1 });
    }
  }

  // ---------- Dach ----------
  const roof = new THREE.Group();
  roof.name = 'roof';
  const roofCov = roofTiles(def.roofColor);
  const roofMat = new THREE.MeshStandardMaterial({ map: textureFor(roofCov), roughness: 0.7 });
  const gableMat = getMat('wall:outside', null);
  disposables.push(roofMat);
  const top = roomsOn(levels - 1);
  // Über Tribünen sitzt das Dach höher, damit auch in der letzten Reihe Platz zum Stehen ist
  const topY = levels * H + (stands.length ? STAND_HEIGHT : 0);
  let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  for (const r of def.rooms) {
    bx0 = Math.min(bx0, r.x); bx1 = Math.max(bx1, r.x + r.w); bz0 = Math.min(bz0, r.z); bz1 = Math.max(bz1, r.z + r.d);
  }
  if (def.roof === 'gable') {
    const ov = 0.45;
    const x0 = bx0 - T / 2, x1 = bx1 + T / 2, z0 = bz0 - T / 2, z1 = bz1 + T / 2;
    const alongX = x1 - x0 >= z1 - z0;
    const span = alongX ? z1 - z0 : x1 - x0;
    const len = (alongX ? x1 - x0 : z1 - z0) + ov * 2;
    const half = span / 2 + ov;
    const rise = (span / 2) * 0.8;
    const ang = Math.atan2(rise, span / 2);
    const slope = half / Math.cos(ang);
    const th = 0.16;
    for (const sgn of [-1, 1]) {
      const sl = alongX ? new THREE.BoxGeometry(len, th, slope) : new THREE.BoxGeometry(slope, th, len);
      worldUV(sl);
      disposables.push(sl);
      const m = new THREE.Mesh(sl, roofMat);
      m.castShadow = true;
      m.receiveShadow = true;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const y = topY + rise - Math.tan(ang) * (half / 2) + th / 2;
      if (alongX) {
        m.position.set(cx, y, cz + sgn * (half / 2));
        m.rotation.x = sgn * ang;
      } else {
        m.position.set(cx + sgn * (half / 2), y, cz);
        m.rotation.z = -sgn * ang;
      }
      roof.add(m);
    }
    // Giebeldreiecke
    const shape = new THREE.Shape();
    shape.moveTo(-span / 2, 0);
    shape.lineTo(span / 2, 0);
    shape.lineTo(0, rise);
    shape.closePath();
    for (const end of [0, 1]) {
      const g = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false });
      g.translate(0, 0, -T / 2);
      if (alongX) g.rotateY(Math.PI / 2);
      const px = alongX ? (end ? x1 - T / 2 : x0 + T / 2) : (x0 + x1) / 2;
      const pz = alongX ? (z0 + z1) / 2 : (end ? z1 - T / 2 : z0 + T / 2);
      g.translate(px, topY, pz);
      g.computeVertexNormals();
      worldUV(g);
      disposables.push(g);
      const m = new THREE.Mesh(g, gableMat);
      m.castShadow = true;
      roof.add(m);
    }
  } else {
    // flaches Dach (auch Schloss)
    for (const r of top) {
      const g = new THREE.BoxGeometry(r.w + T + 0.4, 0.25, r.d + T + 0.4);
      g.translate(r.x + r.w / 2, topY + 0.125, r.z + r.d / 2);
      worldUV(g);
      disposables.push(g);
      const m = new THREE.Mesh(g, roofMat);
      m.castShadow = true;
      m.receiveShadow = true;
      roof.add(m);
      if (!stands.length) continue;
      for (const px of [r.x, r.x + r.w])
        for (const pz of [r.z, r.z + r.d]) {
          const pg = new THREE.BoxGeometry(T, STAND_HEIGHT, T).translate(px, topY - STAND_HEIGHT / 2, pz);
          disposables.push(pg);
          const post = new THREE.Mesh(pg, frameMat);
          post.castShadow = true;
          roof.add(post);
        }
    }
  }
  group.add(roof);

  // ---------- Schloss-Deko: Zinnen, Türme, Erker, Tor ----------
  const decorClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
  const decor = new THREE.Group();
  const decorTop = new THREE.Group();
  group.add(decor, decorTop);
  if (def.roof === 'castle' || def.towers || def.oriels || def.gate) {
    const stoneTex = textureFor(outside);
    const stone = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.9, clippingPlanes: [decorClip], clipShadows: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
    const stoneTop = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.9 });
    const coneMat = new THREE.MeshStandardMaterial({ color: def.towerRoofColor ?? def.roofColor, roughness: 0.55 });
    const glassD = new THREE.MeshStandardMaterial({ color: 0x8fd0f0, roughness: 0.15, emissive: 0x204060, emissiveIntensity: 0.25, clippingPlanes: [decorClip] });
    const darkWin = new THREE.MeshStandardMaterial({ color: 0x4a3d6b, roughness: 0.6, clippingPlanes: [decorClip] });
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, side: THREE.DoubleSide, roughness: 0.6 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 0.4, roughness: 0.35 });
    disposables.push(stone, stoneTop, coneMat, glassD, darkWin, flagMat, gold);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number) => {
      disposables.push(geo);
      const me = new THREE.Mesh(geo, m);
      me.position.set(x, y, z);
      me.castShadow = true;
      me.receiveShadow = true;
      parent.add(me);
      return me;
    };
    // Zinnen auf allen Außenmauern
    if (def.roof === 'castle')
      for (const r of outerRuns) {
        const a = r.a - T / 2, b = r.b + T / 2, len = b - a;
        const off = r.out * 0.0;
        const pg = r.horiz ? new THREE.BoxGeometry(len, 0.45, T) : new THREE.BoxGeometry(T, 0.45, len);
        add(pg, stoneTop, decorTop, r.horiz ? (a + b) / 2 : r.c + off, topY + 0.225, r.horiz ? r.c + off : (a + b) / 2);
        const n = Math.max(2, Math.round(len / 0.9));
        for (let i = 0; i < n; i++) {
          const t = a + (len / n) * (i + 0.5);
          const mg = r.horiz ? new THREE.BoxGeometry(len / n / 2, 0.45, T + 0.02) : new THREE.BoxGeometry(T + 0.02, 0.45, len / n / 2);
          add(mg, stoneTop, decorTop, r.horiz ? t : r.c, topY + 0.675, r.horiz ? r.c : t);
        }
      }
    // Türme
    for (const tw of def.towers ?? []) {
      add(new THREE.CylinderGeometry(tw.r, tw.r * 1.06, tw.h, 28), stone, decor, tw.x, tw.h / 2, tw.z);
      // Fensterchen
      for (let k = 0; k < 3; k++) {
        const y = 1.6 + k * 2.4;
        if (y > tw.h - 1) break;
        for (let j = 0; j < 4; j++) {
          const a = (j / 4) * Math.PI * 2 + Math.PI / 4 + k * 0.4;
          const w = add(new THREE.BoxGeometry(0.32, 0.6, 0.08), darkWin, decor, tw.x + Math.sin(a) * (tw.r + 0.01), y, tw.z + Math.cos(a) * (tw.r + 0.01));
          w.rotation.y = a;
          const top = add(new THREE.CircleGeometry(0.16, 12, 0, Math.PI), darkWin, decor, tw.x + Math.sin(a) * (tw.r + 0.05), y + 0.3, tw.z + Math.cos(a) * (tw.r + 0.05));
          top.rotation.y = a;
        }
      }
      add(new THREE.CylinderGeometry(tw.r + 0.18, tw.r + 0.05, 0.35, 28), stoneTop, decorTop, tw.x, tw.h + 0.1, tw.z);
      for (let j = 0; j < 10; j++) {
        const a = (j / 10) * Math.PI * 2;
        const m = add(new THREE.BoxGeometry(0.32, 0.4, 0.22), stoneTop, decorTop, tw.x + Math.sin(a) * (tw.r + 0.08), tw.h + 0.47, tw.z + Math.cos(a) * (tw.r + 0.08));
        m.rotation.y = a;
      }
      const ch = tw.r * 2.4;
      add(new THREE.ConeGeometry(tw.r + 0.12, ch, 28), coneMat, decorTop, tw.x, tw.h + 0.25 + ch / 2, tw.z);
      const pole = tw.h + 0.25 + ch;
      add(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6), gold, decorTop, tw.x, pole + 0.4, tw.z);
      add(new THREE.SphereGeometry(0.07, 10, 8), gold, decorTop, tw.x, pole + 0.88, tw.z);
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.6, -0.15, 0, 0, -0.32, 0], 3));
      fg.computeVertexNormals();
      add(fg, flagMat, decorTop, tw.x + 0.02, pole + 0.8, tw.z);
      for (let L = 0; L < levels; L++) colliders.push({ rect: { cx: tw.x, cz: tw.z, hx: tw.r * 0.88, hz: tw.r * 0.88, rot: 0, y0: L * H, y1: L * H + H }, level: L });
    }
    // Erker
    for (const o of def.oriels ?? []) {
      const g = new THREE.Group();
      const y0 = o.level * H + 0.5, hh = 1.7, w = 1.6, d = 0.75;
      add(new THREE.BoxGeometry(w, hh, d), stone, g, 0, hh / 2, d / 2);
      for (const sx of [-1, 0, 1]) {
        const gw = sx === 0 ? add(new THREE.BoxGeometry(0.7, 0.9, 0.04), glassD, g, 0, hh / 2 + 0.1, d + 0.01) : add(new THREE.BoxGeometry(0.04, 0.9, 0.4), glassD, g, sx * (w / 2 + 0.01), hh / 2 + 0.1, d / 2);
        void gw;
      }
      const cone = add(new THREE.ConeGeometry(w * 0.72, 1.1, 4), coneMat, g, 0, hh + 0.55, d / 2);
      cone.rotation.y = Math.PI / 4;
      cone.scale.set(1, 1, (d + 0.2) / w * 1.4);
      const cor = add(new THREE.ConeGeometry(w * 0.5, 0.7, 4), stone, g, 0, -0.35, d / 2);
      cor.rotation.set(Math.PI, Math.PI / 4, 0);
      cor.scale.set(1, 1, 0.6);
      const ang = { 'z+': 0, 'x+': Math.PI / 2, 'z-': Math.PI, 'x-': -Math.PI / 2 }[o.side];
      g.rotation.y = ang;
      g.position.set(o.x + Math.sin(ang) * (T / 2), y0, o.z + Math.cos(ang) * (T / 2));
      decor.add(g);
    }
    // Tor mit Bogen
    if (def.gate) {
      const gt = def.gate, gw = gt.w / 2 + 0.25;
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.4, 2.3, 0.5), stone, decor, gt.x + s * gw, 1.15, gt.z + 0.2);
      const arch = add(new THREE.TorusGeometry(gw, 0.2, 10, 24, Math.PI), stone, decor, gt.x, 2.3, gt.z + 0.2);
      arch.scale.z = 1.25;
      add(new THREE.BoxGeometry(0.5, 0.3, 0.08), gold, decor, gt.x, 2.3 + gw + 0.05, gt.z + 0.47);
    }
  }

  // ---------- Boden draußen ----------
  const gGeo = new THREE.PlaneGeometry(90, 90);
  gGeo.rotateX(-Math.PI / 2);
  gGeo.translate((bx0 + bx1) / 2, 0, (bz0 + bz1) / 2);
  worldUV(gGeo);
  disposables.push(gGeo);
  const ground = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ roughness: 1, map: textureFor(GRASS) }));
  ground.receiveShadow = true;
  ground.userData = { kind: 'ground', level: 0 };
  group.add(ground);

  if (def.pitch) buildPitch(def.pitch, bx0, bx1, bz0, bz1, group, disposables, colliders);

  const occluders = [...walls, ...floors, ...ceilings];

  const center = new THREE.Vector3((bx0 + bx1) / 2, 0, (bz0 + bz1) / 2);
  const size = new THREE.Vector3(bx1 - bx0, levels * H, bz1 - bz0);

  const groundY = (x: number, z: number, prevY: number): number | null => {
    const cands = [0];
    for (let L = 1; L < levels; L++) {
      if (!roomAt(x, z, L, 0.12)) continue;
      const inHole = holesOn(L).some((h) => x > h.x && x < h.x + h.w && z > h.z && z < h.z + h.d);
      if (!inHole) cands.push(L * H);
    }
    for (const sd of stands) {
      const y = sd.surfaceY(x, z);
      if (y !== null) cands.push(y);
    }
    for (const st of stairs) {
      if (x < st.x || x > st.x + st.w || z < st.z || z > st.z + st.d) continue;
      let t = 0;
      if (st.dir === 'z-') t = (st.z + st.d - z) / st.d;
      if (st.dir === 'z+') t = (z - st.z) / st.d;
      if (st.dir === 'x-') t = (st.x + st.w - x) / st.w;
      if (st.dir === 'x+') t = (x - st.x) / st.w;
      const y = st.level * H + Math.min(1, Math.max(0, t)) * H;
      if (y > prevY + 0.45 && prevY < y - 0.45 && prevY < st.level * H + H - 0.3) {
        // seitlich gegen die Treppe gelaufen
        if (Math.abs(prevY - st.level * H) < 0.3) return null;
      }
      cands.push(y);
    }
    let best = -Infinity;
    for (const c of cands) if (c <= prevY + 0.45 && c > best) best = c;
    return best === -Infinity ? null : best;
  };

  const model: HouseModel = {
    def, group, levelGroups, roof, windows, decorClip, decorTop, walls, floors, ceilings, ground, occluders, colliders, clipPlanes, stands, levels, center, size,
    roomAt: (x, z, level) => roomAt(x, z, level, 0.1),
    groundY,
    defaultCovering,
    applyCovering(key, cov) {
      const list = registry.get(key);
      if (!list) return;
      const c = cov ?? defaultCovering(key);
      current.set(key, c);
      for (const m of list) {
        m.map = textureFor(c);
        m.needsUpdate = true;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
      ground.material instanceof THREE.Material && ground.material.dispose();
    },
  };
  return model;
}

export type { StairDef };

/** Fußballfeld mit Linien, Toren und Flutlichtmasten */
function buildPitch(
  p: { x: number; z: number; w: number; d: number },
  bx0: number, bx1: number, bz0: number, bz1: number,
  group: THREE.Group, disposables: { dispose(): void }[], colliders: Collider[],
) {
  const PX = 40; // Pixel pro Meter
  const cv = document.createElement('canvas');
  cv.width = Math.round(p.w * PX);
  cv.height = Math.round(p.d * PX);
  const g = cv.getContext('2d')!;
  const W = cv.width, Hh = cv.height, m = 1 * PX;
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? '#4fae4a' : '#5cbf55';
    g.fillRect((i * W) / stripes, 0, W / stripes + 1, Hh);
  }
  g.strokeStyle = '#ffffff';
  g.fillStyle = '#ffffff';
  g.lineWidth = 0.1 * PX;
  const fw = W - 2 * m, fh = Hh - 2 * m;
  g.strokeRect(m, m, fw, fh);
  g.beginPath();
  g.moveTo(W / 2, m);
  g.lineTo(W / 2, Hh - m);
  g.stroke();
  g.beginPath();
  g.arc(W / 2, Hh / 2, 2.5 * PX, 0, Math.PI * 2);
  g.stroke();
  const dot = (x: number, y: number) => {
    g.beginPath();
    g.arc(x, y, 0.15 * PX, 0, Math.PI * 2);
    g.fill();
  };
  dot(W / 2, Hh / 2);
  for (const side of [0, 1]) {
    const x0 = side ? W - m : m, dir = side ? -1 : 1;
    const box = (len: number, h: number) => g.strokeRect(side ? x0 - len * PX : x0, Hh / 2 - (h * PX) / 2, len * PX, h * PX);
    box(4, 9);
    box(1.5, 4.5);
    dot(x0 + dir * 3 * PX, Hh / 2);
    g.beginPath();
    g.arc(x0 + dir * 3 * PX, Hh / 2, 2.5 * PX, side ? Math.PI - 0.93 : -0.93, side ? Math.PI + 0.93 : 0.93);
    g.stroke();
  }
  for (const [cx, cy, a0] of [[m, m, 0], [W - m, m, Math.PI / 2], [W - m, Hh - m, Math.PI], [m, Hh - m, -Math.PI / 2]]) {
    g.beginPath();
    g.arc(cx, cy, 0.5 * PX, a0, a0 + Math.PI / 2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const geo = new THREE.PlaneGeometry(p.w, p.d);
  geo.rotateX(-Math.PI / 2);
  geo.translate(p.x + p.w / 2, 0.012, p.z + p.d / 2);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  disposables.push(geo, mat, tex);
  const field = new THREE.Mesh(geo, mat);
  field.receiveShadow = true;
  field.userData.noRaycast = true;
  group.add(field);

  // Tore
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const net = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, side: THREE.DoubleSide });
  const grey = new THREE.MeshStandardMaterial({ color: 0x8a929c, roughness: 0.5, metalness: 0.3 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6d0, emissiveIntensity: 0.8 });
  disposables.push(white, net, grey, lamp);
  const add = (geom: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number) => {
    disposables.push(geom);
    const me = new THREE.Mesh(geom, mt);
    me.position.set(x, y, z);
    me.castShadow = true;
    group.add(me);
    return me;
  };
  const gw = 3.6, gh = 1.8, gd = 1.0, cz = p.z + p.d / 2;
  for (const side of [0, 1]) {
    const x = side ? p.x + p.w - 1 : p.x + 1, out = side ? 1 : -1;
    for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(0.06, 0.06, gh, 12), white, x, gh / 2, cz + (sz * gw) / 2);
    add(new THREE.CylinderGeometry(0.06, 0.06, gw + 0.12, 12), white, x, gh, cz).rotation.x = Math.PI / 2;
    const back = add(new THREE.PlaneGeometry(gw, Math.hypot(gd, gh)), net, x + (out * gd) / 2, gh / 2, cz);
    back.rotation.set(0, Math.PI / 2, 0);
    back.rotateX(-out * Math.atan2(gd, gh));
    for (const sz of [-1, 1]) {
      const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(gd, 0), new THREE.Vector2(0, gh)]);
      const tri = add(new THREE.ShapeGeometry(sh), net, x, 0, cz + (sz * gw) / 2);
      if (out < 0) tri.rotation.y = Math.PI;
    }
    for (const sz of [-1, 1]) colliders.push({ rect: { cx: x, cz: cz + (sz * gw) / 2, hx: 0.08, hz: 0.08, rot: 0, y0: 0, y1: gh }, level: 0 });
  }

  // Flutlichtmasten an den Ecken
  const mh = 13;
  for (const [x, z] of [[bx0 - 2, bz0 - 2], [bx1 + 2, bz0 - 2], [bx0 - 2, bz1 + 2], [bx1 + 2, bz1 + 2]]) {
    add(new THREE.CylinderGeometry(0.15, 0.3, mh, 12), grey, x, mh / 2, z);
    const head = add(new THREE.BoxGeometry(2.4, 1.4, 0.3), grey, x, mh + 0.5, z);
    head.lookAt(p.x + p.w / 2, 0, cz);
    for (let i = 0; i < 6; i++) {
      const l = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), lamp);
      disposables.push(l.geometry);
      l.position.set(-0.75 + (i % 3) * 0.75, i < 3 ? 0.35 : -0.35, 0.16);
      head.add(l);
    }
    colliders.push({ rect: { cx: x, cz: z, hx: 0.3, hz: 0.3, rot: 0, y0: 0, y1: mh }, level: 0 });
  }
}
