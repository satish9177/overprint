import { redis } from '@devvit/web/server';
import type { DayStats, LeaderRow, MyResult, Streak } from '../../shared/api';

const key = {
  me: (u: string, k: string) => `op:u:${u}:${k}`,
  hints: (u: string, k: string) => `op:u:${u}:${k}:hints`,
  streak: (u: string) => `op:u:${u}:streak`,
  tut: (u: string) => `op:u:${u}:tut`,
  posts: (u: string, day: number) => `op:u:${u}:posts:${day}`,
  count: (k: string) => `op:s:${k}:n`,
  hist: (k: string) => `op:s:${k}:hist`,
  line: (k: string) => `op:s:${k}:line`,
  lb: (k: string) => `op:s:${k}:lb`,
  lbMeta: (k: string) => `op:s:${k}:lbmeta`,
  posted: (d: number) => `op:posted:${d}`,
  hub: () => 'op:hub',
};

const num = (v: string | null | undefined): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export async function getStats(k: string): Promise<DayStats> {
  const [count, hist, rows] = await Promise.all([
    redis.get(key.count(k)),
    redis.hGetAll(key.hist(k)),
    redis.zRange(key.line(k), 0, 5, { by: 'rank', reverse: true }),
  ]);
  return {
    players: num(count),
    hist: [num(hist['1']), num(hist['2']), num(hist['3']), num(hist['4'])],
    line: rows.map((r) => r.member).reverse(),
  };
}

export async function getLeaderboard(k: string): Promise<LeaderRow[]> {
  const rows = await redis.zRange(key.lb(k), 0, 4, { by: 'rank' });
  if (rows.length === 0) return [];
  const metas = await redis.hMGet(key.lbMeta(k), rows.map((r) => r.member));
  return rows.map((r, i) => {
    let runs = 0;
    let ms = 0;
    let hints = 0;
    try {
      const m: unknown = JSON.parse(metas[i] ?? '{}');
      if (m && typeof m === 'object') {
        const a: unknown = Reflect.get(m, 'runs');
        const b: unknown = Reflect.get(m, 'ms');
        const c: unknown = Reflect.get(m, 'hints');
        if (typeof a === 'number') runs = a;
        if (typeof b === 'number') ms = b;
        if (typeof c === 'number') hints = c;
      }
    } catch {
      // ignore a malformed row
    }
    return { name: r.member, runs, ms, hints };
  });
}

function parseResult(raw: string | undefined): MyResult | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== 'object') return null;
    const n = (k: string): number => {
      const x: unknown = Reflect.get(v, k);
      return typeof x === 'number' ? x : 0;
    };
    const run: unknown = Reflect.get(v, 'run');
    if (!Array.isArray(run)) return null;
    return {
      runs: n('runs'),
      ms: n('ms'),
      hints: n('hints'),
      rank: n('rank'),
      run: run.filter((x: unknown): x is number => typeof x === 'number'),
    };
  } catch {
    return null;
  }
}

export async function getMyResult(userId: string, k: string): Promise<MyResult | null> {
  return parseResult(await redis.get(key.me(userId, k)));
}

/** Hints are counted per revealed slot, so tapping Hint twice for the same slot costs one. */
export async function getHintCount(userId: string, k: string): Promise<number> {
  return redis.hLen(key.hints(userId, k));
}

export async function addHint(userId: string, k: string, slot: number): Promise<number> {
  await redis.hSet(key.hints(userId, k), { [String(slot)]: '1' });
  return redis.hLen(key.hints(userId, k));
}

export async function getStreak(userId: string, today: number): Promise<Streak> {
  const h = await redis.hGetAll(key.streak(userId));
  const last = num(h.last);
  const cur = num(h.cur);
  const best = num(h.best);
  return { current: last >= today - 1 ? cur : 0, best };
}

async function bumpStreak(userId: string, day: number, today: number): Promise<Streak> {
  const h = await redis.hGetAll(key.streak(userId));
  const last = num(h.last);
  let cur = num(h.cur);
  let best = num(h.best);
  if (day === today && last !== day) {
    cur = last === day - 1 ? cur + 1 : 1;
    best = Math.max(best, cur);
    await redis.hSet(key.streak(userId), { last: String(day), cur: String(cur), best: String(best) });
  }
  return getStreak(userId, today);
}

export async function isTutorialDone(userId: string): Promise<boolean> {
  return (await redis.get(key.tut(userId))) === '1';
}

export async function setTutorialDone(userId: string): Promise<void> {
  await redis.set(key.tut(userId), '1');
}

/** Records the first match for a proof. Returns the stored result if there already was one. */
export async function recordSolve(args: {
  userId: string;
  username: string;
  k: string;
  daily: boolean;
  day: number;
  today: number;
  runs: number;
  ms: number;
  hints: number;
  run: number[];
}): Promise<{ me: MyResult; streak: Streak; fresh: boolean }> {
  const { userId, username, k } = args;
  const existing = await getMyResult(userId, k);
  if (existing) return { me: existing, streak: await getStreak(userId, args.today), fresh: false };
  const claimed = await redis.set(key.me(userId, k), '{}', { nx: true });
  if (!claimed) {
    const again = await getMyResult(userId, k);
    if (again) return { me: again, streak: await getStreak(userId, args.today), fresh: false };
  }
  const rank = await redis.incrBy(key.count(k), 1);
  const me: MyResult = { runs: args.runs, ms: args.ms, hints: args.hints, rank, run: args.run };
  const bucket = String(Math.min(4, Math.max(1, args.runs)));
  const score = args.hints * 1e9 + Math.min(args.runs, 99) * 1e7 + Math.min(args.ms, 9_999_999);
  await Promise.all([
    redis.set(key.me(userId, k), JSON.stringify(me)),
    redis.hIncrBy(key.hist(k), bucket, 1),
    redis.zAdd(key.line(k), { member: username, score: rank }),
    redis.zAdd(key.lb(k), { member: username, score }),
    redis.hSet(key.lbMeta(k), { [username]: JSON.stringify({ runs: args.runs, ms: args.ms, hints: args.hints }) }),
  ]);
  const streak = args.daily ? await bumpStreak(userId, args.day, args.today) : await getStreak(userId, args.today);
  return { me, streak, fresh: true };
}

/** At most a few player-made proofs per person per day. */
export async function takePostSlot(userId: string, day: number, max = 5): Promise<boolean> {
  const n = await redis.incrBy(key.posts(userId, day), 1);
  if (n === 1) await redis.expire(key.posts(userId, day), 60 * 60 * 48);
  return n <= max;
}

export async function claimDailyPost(day: number): Promise<boolean> {
  return Boolean(await redis.set(key.posted(day), 'pending', { nx: true }));
}

export async function markDailyPost(day: number, postId: string): Promise<void> {
  await redis.set(key.posted(day), postId);
}

/** The always-latest post is created once per subreddit. */
export async function claimHubPost(): Promise<boolean> {
  return Boolean(await redis.set(key.hub(), 'pending', { nx: true }));
}

export async function markHubPost(postId: string): Promise<void> {
  await redis.set(key.hub(), postId);
}
