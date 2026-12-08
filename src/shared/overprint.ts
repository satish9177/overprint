/*
 * Overprint: shared game core (client, server, tests).
 * A print is a stack of stamps. Each stamp inks a fixed set of squares, and a
 * later stamp covers an earlier one. Players see the finished proof and must
 * find the order (and, on decoy days, which stamp to leave out).
 */

export type Ink = { hex: string; name: string };

export const INKS: readonly Ink[] = [
  { hex: '#ff48b0', name: 'Fluoro Pink' },
  { hex: '#0078bf', name: 'Blue' },
  { hex: '#ffc700', name: 'Sunflower' },
  { hex: '#00a95c', name: 'Green' },
  { hex: '#ff6c2f', name: 'Orange' },
  { hex: '#765ba7', name: 'Violet' },
  { hex: '#00838a', name: 'Teal' },
  { hex: '#e3322b', name: 'Bright Red' },
  { hex: '#1d1d1b', name: 'Black' },
];

export type Stamp = { ink: number; cells: number[] };

export type ProofDef = {
  day: number;
  name: string;
  level: number;
  w: number;
  h: number;
  /** Stamps in rack order (shuffled; never the print order). */
  stamps: Stamp[];
  /** Ink index per square, -1 for bare paper. */
  target: number[];
  decoys: number;
  twins: boolean;
  by?: string;
};

export type Proof = ProofDef & { solution: number[]; ways: number; branch: number };

/* ------------------------------------------------------------------ */
/* Printing                                                            */
/* ------------------------------------------------------------------ */

export function printRun(w: number, h: number, stamps: readonly Stamp[], run: readonly number[]): number[] {
  const sheet: number[] = new Array<number>(w * h).fill(-1);
  for (const k of run) {
    const s = stamps[k];
    if (!s) continue;
    for (const c of s.cells) sheet[c] = s.ink;
  }
  return sheet;
}

export const sameSheet = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

export function mismatches(a: readonly number[], b: readonly number[]): number {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
}

/* ------------------------------------------------------------------ */
/* Solver: count every run (any subset, any order) that makes the proof */
/* ------------------------------------------------------------------ */

export type Solution = { ways: number; first: number[] | null; branch: number };

/**
 * Peels the print from the top: a stamp can be the last one pressed if every
 * square it covers (and nothing later covers) shows its ink. Memoised over
 * the set of stamps already peeled, so it is instant for up to ~12 stamps.
 */
export function solve(w: number, h: number, stamps: readonly Stamp[], target: readonly number[], cap = 1000): Solution {
  const n = stamps.length;
  const cover: number[][] = [];
  for (let c = 0; c < w * h; c++) cover.push([]);
  stamps.forEach((s, k) => s.cells.forEach((c) => cover[c]?.push(k)));
  const memo = new Map<number, number>();
  let branch = 0;
  const covered = (mask: number, c: number): boolean => (cover[c] ?? []).some((k) => (mask >> k) & 1);
  const canStop = (mask: number): boolean => {
    for (let c = 0; c < w * h; c++) if (!covered(mask, c) && target[c] !== -1) return false;
    return true;
  };
  const valid = (mask: number, k: number): boolean => {
    const s = stamps[k];
    if (!s) return false;
    let shows = false;
    for (const c of s.cells) {
      if (covered(mask, c)) continue;
      if (target[c] !== s.ink) return false;
      shows = true;
    }
    // A stamp that would be completely hidden adds nothing; skip it so runs stay finite and meaningful.
    return shows;
  };
  const count = (mask: number): number => {
    const hit = memo.get(mask);
    if (hit !== undefined) return hit;
    let total = canStop(mask) ? 1 : 0;
    let choices = 0;
    for (let k = 0; k < n && total <= cap; k++) {
      if ((mask >> k) & 1) continue;
      if (!valid(mask, k)) continue;
      choices++;
      total += count(mask | (1 << k));
    }
    if (choices > 1) branch++;
    memo.set(mask, total);
    return total;
  };
  const ways = count(0);
  // Rebuild one solution (print order, earliest first).
  let first: number[] | null = null;
  if (ways > 0) {
    const peeled: number[] = [];
    let mask = 0;
    while (!canStop(mask) || peeled.length === 0) {
      let next = -1;
      for (let k = 0; k < n; k++) {
        if ((mask >> k) & 1) continue;
        if (valid(mask, k) && count(mask | (1 << k)) > 0) {
          next = k;
          break;
        }
      }
      if (next < 0) break;
      peeled.push(next);
      mask |= 1 << next;
      if (canStop(mask)) break;
    }
    first = peeled.reverse();
  }
  return { ways, first, branch };
}

/* ------------------------------------------------------------------ */
/* Randomness and calendar                                             */
/* ------------------------------------------------------------------ */

export type Rng = () => number;

function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function makeRng(seed: string): Rng {
  let a = hashString(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ri = (rng: Rng, lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));

export function shuffled<T>(rng: Rng, arr: readonly T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const x = a[i];
    const y = a[j];
    if (x === undefined || y === undefined) continue;
    a[i] = y;
    a[j] = x;
  }
  return a;
}

/** Day 1 is Tuesday 8 December 2026 (UTC). */
export const EPOCH_MS = Date.UTC(2026, 11, 8);
const DAY_MS = 86400000;
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export const dayNumberAt = (ms: number): number => Math.floor((ms - EPOCH_MS) / DAY_MS) + 1;
export const dateOfDay = (day: number): Date => new Date(EPOCH_MS + (day - 1) * DAY_MS);
export const weekdayOfDay = (day: number): string => WEEKDAYS[dateOfDay(day).getUTCDay()] ?? 'Today';
export const msUntilNextDay = (ms: number): number => EPOCH_MS + dayNumberAt(ms) * DAY_MS - ms;

/** Monday is gentle, Saturday is the hardest press of the week. */
export function levelForDay(day: number): number {
  const byWeekday = [4, 1, 2, 3, 4, 5, 6];
  return byWeekday[dateOfDay(day).getUTCDay()] ?? 3;
}

export const LEVEL_LABEL = ['', 'Gentle', 'Easy', 'Medium', 'Tricky', 'Tough', 'Fiendish'] as const;

/* ------------------------------------------------------------------ */
/* Shapes                                                              */
/* ------------------------------------------------------------------ */

export type ShapeKind = 'block' | 'bar' | 'thick' | 'ring' | 'plus' | 'corner' | 'tee' | 'diag' | 'stairs' | 'dots' | 'round';

export const SHAPE_KINDS: readonly ShapeKind[] = ['block', 'bar', 'thick', 'ring', 'plus', 'corner', 'tee', 'diag', 'stairs', 'dots', 'round'];

/** Shape cells as [x, y] offsets, in one of four rotations. */
export function shapeOffsets(kind: ShapeKind, size: number, rot: number): [number, number][] {
  const pts: [number, number][] = [];
  const s = Math.max(2, size);
  switch (kind) {
    case 'block':
      for (let y = 0; y < Math.max(2, s - 1); y++) for (let x = 0; x < s; x++) pts.push([x, y]);
      break;
    case 'bar':
      for (let x = 0; x < s + 1; x++) pts.push([x, 0]);
      break;
    case 'thick':
      for (let y = 0; y < 2; y++) for (let x = 0; x < s + 1; x++) pts.push([x, y]);
      break;
    case 'ring':
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (x === 0 || y === 0 || x === s - 1 || y === s - 1) pts.push([x, y]);
      break;
    case 'plus': {
      const r = Math.max(1, Math.floor(s / 2));
      for (let d = -r; d <= r; d++) {
        pts.push([r + d, r]);
        if (d !== 0) pts.push([r, r + d]);
      }
      break;
    }
    case 'corner':
      for (let y = 0; y < s; y++) pts.push([0, y]);
      for (let x = 1; x < s; x++) pts.push([x, s - 1]);
      break;
    case 'tee':
      for (let x = 0; x < s + 1; x++) pts.push([x, 0]);
      for (let y = 1; y < s; y++) pts.push([Math.floor((s + 1) / 2), y]);
      break;
    case 'diag':
      for (let d = 0; d < s + 1; d++) pts.push([d, d]);
      break;
    case 'stairs':
      for (let d = 0; d < s; d++) {
        pts.push([d, d]);
        pts.push([d + 1, d]);
      }
      break;
    case 'dots':
      for (let y = 0; y < s + 1; y++) for (let x = 0; x < s + 1; x++) if ((x + y) % 2 === 0) pts.push([x, y]);
      break;
    case 'round':
      for (let y = 0; y < s + 1; y++)
        for (let x = 0; x < s + 1; x++) {
          const corner = (x === 0 || x === s) && (y === 0 || y === s);
          if (!corner) pts.push([x, y]);
        }
      break;
  }
  let out = pts;
  for (let r = 0; r < ((rot % 4) + 4) % 4; r++) out = out.map(([x, y]) => [-y, x]);
  const minX = Math.min(...out.map((p) => p[0]));
  const minY = Math.min(...out.map((p) => p[1]));
  const seen = new Set<string>();
  const norm: [number, number][] = [];
  for (const [x, y] of out) {
    const k = `${x - minX},${y - minY}`;
    if (seen.has(k)) continue;
    seen.add(k);
    norm.push([x - minX, y - minY]);
  }
  return norm;
}

/** Place a shape on the sheet, centred on (cx, cy) but kept inside it. */
export function placeShape(w: number, h: number, offsets: readonly [number, number][], cx: number, cy: number): number[] {
  const sw = Math.max(...offsets.map((p) => p[0])) + 1;
  const sh = Math.max(...offsets.map((p) => p[1])) + 1;
  const x0 = Math.min(Math.max(0, cx - Math.floor((sw - 1) / 2)), Math.max(0, w - sw));
  const y0 = Math.min(Math.max(0, cy - Math.floor((sh - 1) / 2)), Math.max(0, h - sh));
  const cells: number[] = [];
  for (const [x, y] of offsets) {
    const X = x0 + x;
    const Y = y0 + y;
    if (X >= 0 && Y >= 0 && X < w && Y < h) cells.push(Y * w + X);
  }
  return cells.sort((a, b) => a - b);
}

function randomStamp(rng: Rng, w: number, h: number, ink: number): Stamp {
  const kinds: ShapeKind[] = ['block', 'block', 'bar', 'thick', 'ring', 'plus', 'corner', 'tee', 'diag', 'stairs', 'dots', 'round'];
  const kind = kinds[ri(rng, 0, kinds.length - 1)] ?? 'block';
  const max = kind === 'bar' || kind === 'diag' ? Math.min(w, h) - 2 : 4;
  const size = ri(rng, 2, Math.max(2, max));
  const offs = shapeOffsets(kind, size, ri(rng, 0, 3));
  return { ink, cells: placeShape(w, h, offs, ri(rng, 0, w - 1), ri(rng, 0, h - 1)) };
}

/* ------------------------------------------------------------------ */
/* Daily generator                                                     */
/* ------------------------------------------------------------------ */

type Spec = { w: number; h: number; stamps: number; inks: number; decoys: number; maxWays: number; minBranch: number };

const SPECS: Record<number, Spec> = {
  1: { w: 6, h: 6, stamps: 5, inks: 5, decoys: 0, maxWays: 1, minBranch: 0 },
  2: { w: 7, h: 7, stamps: 6, inks: 6, decoys: 0, maxWays: 1, minBranch: 0 },
  3: { w: 7, h: 7, stamps: 6, inks: 4, decoys: 0, maxWays: 1, minBranch: 0 },
  4: { w: 7, h: 7, stamps: 7, inks: 4, decoys: 0, maxWays: 1, minBranch: 0 },
  5: { w: 8, h: 8, stamps: 7, inks: 5, decoys: 1, maxWays: 1, minBranch: 0 },
  6: { w: 8, h: 8, stamps: 8, inks: 5, decoys: 1, maxWays: 1, minBranch: 0 },
};

const NAMES = [
  'Blue Hour', 'Night Bus', 'Corner Store', 'Signal Box', 'Tide Table', 'Paper Moon',
  'Fruit Stall', 'Harbour Lights', 'Last Train', 'Rooftops', 'Laundry Day', 'Sun Trap',
  'Bus Shelter', 'Neon Rain', 'Market Square', 'Kite Season', 'Window Seat', 'Post Office',
  'Lido', 'Greenhouse', 'Ticket Stub', 'Crossing', 'Low Tide', 'Allotment', 'Late Show',
  'Fire Escape', 'Picnic', 'Ferry', 'Garden Gate', 'Matinee',
];

export function generateProof(day: number, salt = 0): Proof {
  const level = levelForDay(day);
  const spec = SPECS[level] ?? SPECS[3];
  if (!spec) throw new Error('missing spec');
  const rng = makeRng(`overprint:v1:${day}:${salt}`);
  const name = NAMES[Math.floor(rng() * NAMES.length)] ?? 'Proof';
  const { w, h } = spec;
  let best: Proof | null = null;
  for (let tries = 0; tries < 4000; tries++) {
    const palette = shuffled(rng, INKS.map((_, i) => i)).slice(0, spec.inks);
    // Ink per print step, never the same ink twice in a row.
    const inkSeq: number[] = [];
    for (let k = 0; k < spec.stamps; k++) {
      const opts = palette.filter((p) => p !== inkSeq[k - 1]);
      const fresh = opts.filter((p) => !inkSeq.includes(p));
      const pool = fresh.length > 0 ? fresh : opts;
      inkSeq.push(pool[ri(rng, 0, pool.length - 1)] ?? 0);
    }
    // Build the stack in print order; each stamp bites into the one before it,
    // which is what makes the order recoverable from the proof.
    const real: Stamp[] = [];
    let built = true;
    for (let k = 0; k < spec.stamps; k++) {
      const ink = inkSeq[k] ?? 0;
      let chosen: Stamp | null = null;
      for (let g = 0; g < 60 && !chosen; g++) {
        const cand = randomStamp(rng, w, h, ink);
        if (cand.cells.length < 3) continue;
        if (k === 0) {
          chosen = cand;
          break;
        }
        const sheet = printRun(w, h, real, real.map((_, i) => i));
        const prev = real[k - 1];
        if (!prev) break;
        const prevVisible = prev.cells.filter((c) => sheet[c] === prev.ink);
        const bite = prevVisible.filter((c) => cand.cells.includes(c)).length;
        if (bite < 1 || bite > prevVisible.length - 2) continue;
        const fresh = cand.cells.filter((c) => sheet[c] === -1).length;
        if (fresh < 1) continue;
        chosen = cand;
      }
      if (!chosen) {
        built = false;
        break;
      }
      real.push(chosen);
    }
    if (!built) continue;
    const order = real.map((_, i) => i);
    const target = printRun(w, h, real, order);

    // Every stamp must still show, and most must be partly covered.
    const visible = real.map((s, k) => s.cells.filter((c) => {
      for (let j = real.length - 1; j >= 0; j--) if ((real[j]?.cells ?? []).includes(c)) return j === k;
      return false;
    }).length);
    if (visible.some((v) => v < 2)) continue;
    const partly = real.filter((s, k) => (visible[k] ?? 0) < s.cells.length).length;
    if (partly < spec.stamps - 1) continue;
    const inked = target.filter((v) => v >= 0).length;
    if (inked < w * h * 0.45 || inked > w * h * 0.92) continue;

    const all = real.slice();
    let ok = true;
    for (let d = 0; d < spec.decoys; d++) {
      // A decoy shares an ink with the print, and has at least one square
      // nothing else covers, so pressing it always spoils the proof.
      let placed = false;
      for (let g = 0; g < 40 && !placed; g++) {
        const ink = palette[ri(rng, 0, palette.length - 1)] ?? 0;
        const s = randomStamp(rng, w, h, ink);
        const lonely = s.cells.filter((c) => target[c] === -1).length;
        const overlap = s.cells.filter((c) => target[c] === ink).length;
        if (lonely >= 1 && lonely <= 2 && overlap >= 2) {
          all.push(s);
          placed = true;
        }
      }
      if (!placed) ok = false;
    }
    if (!ok) continue;

    const sol = solve(w, h, all, target, spec.maxWays + 1);
    if (sol.ways < 1 || sol.ways > spec.maxWays || !sol.first) continue;
    const rack = shuffled(rng, all.map((_, i) => i));
    const stamps = rack.map((k) => all[k] ?? { ink: 0, cells: [] });
    const solution = sol.first.map((k) => rack.indexOf(k));
    const proof: Proof = {
      day,
      name,
      level,
      w,
      h,
      stamps,
      target,
      decoys: spec.decoys,
      twins: spec.inks < spec.stamps + spec.decoys,
      solution,
      ways: sol.ways,
      branch: sol.branch,
    };
    if (sol.branch >= spec.minBranch) return proof;
    if (!best || sol.branch > best.branch) best = proof;
  }
  if (best) return best;
  throw new Error(`no proof for day ${day}`);
}

/** First-visit warm-up: two stamps, one obvious overlap. */
export function tutorialProof(): Proof {
  const w = 4;
  const h = 4;
  const blue: Stamp = { ink: 1, cells: [5, 6, 9, 10, 13, 14] };
  const pink: Stamp = { ink: 0, cells: [8, 9, 10, 11] };
  const stamps = [pink, blue];
  const target = printRun(w, h, stamps, [1, 0]);
  return { day: 0, name: 'Warm-up', level: 0, w, h, stamps, target, decoys: 0, twins: false, solution: [1, 0], ways: 1, branch: 0 };
}

export function publicProof(p: Proof): ProofDef {
  const out: ProofDef = {
    day: p.day,
    name: p.name,
    level: p.level,
    w: p.w,
    h: p.h,
    stamps: p.stamps,
    target: p.target,
    decoys: p.decoys,
    twins: p.twins,
  };
  if (p.by) out.by = p.by;
  return out;
}

/** Validates a player-made design (stamps in the order they were pressed). */
export function checkDesign(w: number, h: number, pressed: readonly Stamp[]): {
  ok: boolean;
  ways: number;
  hidden: number[];
  message: string;
} {
  const order = pressed.map((_, i) => i);
  const target = printRun(w, h, pressed, order);
  const hidden: number[] = [];
  pressed.forEach((s, k) => {
    const shows = s.cells.some((c) => {
      for (let j = pressed.length - 1; j >= 0; j--) {
        if ((pressed[j]?.cells ?? []).includes(c)) return j === k;
      }
      return false;
    });
    if (!shows) hidden.push(k);
  });
  if (pressed.length < 4) return { ok: false, ways: 0, hidden, message: 'Use at least 4 stamps.' };
  if (hidden.length > 0) {
    return { ok: false, ways: 0, hidden, message: `Stamp ${hidden.map((k) => k + 1).join(', ')} is completely covered, so nobody could find it. Undo it or stamp somewhere else.` };
  }
  const sol = solve(w, h, pressed, target, 50);
  if (sol.ways === 1) return { ok: true, ways: 1, hidden, message: 'Only one order works. A proper puzzle!' };
  if (sol.ways <= 3) return { ok: true, ways: sol.ways, hidden, message: `${sol.ways} different orders work. Fine, but more overlap makes it trickier.` };
  return { ok: true, ways: sol.ways, hidden, message: `${sol.ways >= 50 ? 'Lots of' : sol.ways} orders work. Overlap your stamps more to make it a real puzzle.` };
}
