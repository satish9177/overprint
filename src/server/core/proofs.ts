import { context, redis } from '@devvit/web/server';
import {
  dayNumberAt,
  generateProof,
  INKS,
  type Proof,
  type Stamp,
} from '../../shared/overprint';

const cache = new Map<number, Proof>();

export const today = (): number => dayNumberAt(Date.now());

export function dailyProof(day: number): Proof {
  const hit = cache.get(day);
  if (hit) return hit;
  const p = generateProof(day);
  cache.set(day, p);
  if (cache.size > 40) {
    const first = cache.keys().next();
    if (!first.done) cache.delete(first.value);
  }
  return p;
}

export type Current = { key: string; kind: 'daily' | 'player'; day: number; proof: Proof };

const proofKey = (id: string) => `op:proof:${id}`;

function isStamp(v: unknown, cells: number): v is Stamp {
  if (!v || typeof v !== 'object') return false;
  const ink: unknown = Reflect.get(v, 'ink');
  const cs: unknown = Reflect.get(v, 'cells');
  return (
    typeof ink === 'number' &&
    Number.isInteger(ink) &&
    ink >= 0 &&
    ink < INKS.length &&
    Array.isArray(cs) &&
    cs.length > 0 &&
    cs.length <= cells &&
    cs.every((c: unknown) => typeof c === 'number' && Number.isInteger(c) && c >= 0 && c < cells)
  );
}

export function parseStamps(v: unknown, cells: number, max: number): Stamp[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > max) return null;
  const out: Stamp[] = [];
  for (const s of v) {
    if (!isStamp(s, cells)) return null;
    out.push({ ink: s.ink, cells: [...new Set(s.cells)].sort((a, b) => a - b) });
  }
  return out;
}

export async function saveProof(id: string, p: Proof): Promise<void> {
  await redis.set(proofKey(id), JSON.stringify(p));
}

async function loadProof(id: string): Promise<Proof | null> {
  const raw = await redis.get(proofKey(id));
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== 'object') return null;
    const w: unknown = Reflect.get(v, 'w');
    const h: unknown = Reflect.get(v, 'h');
    if (typeof w !== 'number' || typeof h !== 'number') return null;
    const stamps = parseStamps(Reflect.get(v, 'stamps'), w * h, 12);
    const target: unknown = Reflect.get(v, 'target');
    const solution: unknown = Reflect.get(v, 'solution');
    const name: unknown = Reflect.get(v, 'name');
    const by: unknown = Reflect.get(v, 'by');
    const level: unknown = Reflect.get(v, 'level');
    const twins: unknown = Reflect.get(v, 'twins');
    if (!stamps || !Array.isArray(target) || !Array.isArray(solution)) return null;
    const p: Proof = {
      day: 0,
      name: typeof name === 'string' ? name : 'Player proof',
      level: typeof level === 'number' ? level : 3,
      w,
      h,
      stamps,
      target: target.map((x: unknown) => (typeof x === 'number' ? x : -1)),
      decoys: 0,
      twins: twins === true,
      solution: solution.map((x: unknown) => (typeof x === 'number' ? x : 0)),
      ways: 1,
      branch: 0,
    };
    if (typeof by === 'string') p.by = by;
    return p;
  } catch {
    return null;
  }
}

/** Daily posts carry their day, player posts carry a proof id, hub posts show today. */
export async function currentProof(): Promise<Current> {
  const now = today();
  const data = context.postData;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const kind = data['kind'];
    const id = data['id'];
    if (kind === 'player' && typeof id === 'string') {
      const p = await loadProof(id);
      if (p) return { key: `p:${id}`, kind: 'player', day: now, proof: p };
    }
    const d = data['day'];
    if (typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= now) {
      return { key: `d:${d}`, kind: 'daily', day: d, proof: dailyProof(d) };
    }
  }
  const day = Math.max(1, now);
  return { key: `d:${day}`, kind: 'daily', day, proof: dailyProof(day) };
}
