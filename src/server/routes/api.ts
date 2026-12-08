import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  ActionResponse,
  ErrorResponse,
  HintResponse,
  InitResponse,
  PublishResponse,
  SolveResponse,
} from '../../shared/api';
import {
  checkDesign,
  makeRng,
  msUntilNextDay,
  printRun,
  publicProof,
  sameSheet,
  shuffled,
  weekdayOfDay,
  type Proof,
} from '../../shared/overprint';
import { createPlayerPost } from '../core/post';
import { currentProof, parseStamps, saveProof, today } from '../core/proofs';
import {
  addHint,
  getHintCount,
  getLeaderboard,
  getMyResult,
  getStats,
  getStreak,
  isTutorialDone,
  recordSolve,
  setTutorialDone,
  takePostSlot,
} from '../core/store';

export const api = new Hono();

const fail = (message: string): ErrorResponse => ({ type: 'error', message });

const clampInt = (v: unknown, lo: number, hi: number, fallback: number): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(hi, Math.max(lo, Math.round(v)));
};

function readRun(v: unknown, stamps: number): number[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > stamps) return null;
  const seen = new Set<number>();
  const out: number[] = [];
  for (const x of v) {
    if (typeof x !== 'number' || !Number.isInteger(x) || x < 0 || x >= stamps || seen.has(x)) return null;
    seen.add(x);
    out.push(x);
  }
  return out;
}

api.get('/init', async (c) => {
  try {
    const cur = await currentProof();
    const now = today();
    const { userId } = context;
    const username = (await reddit.getCurrentUsername()) ?? null;
    const [stats, leaderboard, me, streak, tutorialDone] = await Promise.all([
      getStats(cur.key),
      getLeaderboard(cur.key),
      userId ? getMyResult(userId, cur.key) : Promise.resolve(null),
      userId ? getStreak(userId, now) : Promise.resolve({ current: 0, best: 0 }),
      userId ? isTutorialDone(userId) : Promise.resolve(false),
    ]);
    return c.json<InitResponse>({
      type: 'init',
      proof: publicProof(cur.proof),
      kind: cur.kind,
      today: now,
      weekday: weekdayOfDay(cur.proof.day > 0 ? cur.proof.day : now),
      nextInMs: msUntilNextDay(Date.now()),
      username,
      subreddit: context.subredditName ?? '',
      me,
      streak,
      tutorialDone,
      stats,
      leaderboard,
    });
  } catch (error) {
    console.error('init failed', error);
    return c.json<ErrorResponse>(fail('Could not load the proof.'), 500);
  }
});

api.post('/solve', async (c) => {
  try {
    const body: unknown = await c.req.json();
    const cur = await currentProof();
    const p = cur.proof;
    const run = readRun(body && typeof body === 'object' ? Reflect.get(body, 'run') : null, p.stamps.length);
    if (!run) return c.json<ErrorResponse>(fail('Bad print run.'), 400);
    if (!sameSheet(printRun(p.w, p.h, p.stamps, run), p.target)) {
      return c.json<ErrorResponse>(fail('That run does not match the proof.'), 400);
    }
    const get = (k: string): unknown => (body && typeof body === 'object' ? Reflect.get(body, k) : undefined);
    const runs = clampInt(get('runs'), 1, 999, 1);
    const ms = clampInt(get('ms'), 0, 86_400_000, 0);
    let hints = clampInt(get('hints'), 0, 20, 0);
    const now = today();
    const { userId } = context;
    const username = await reddit.getCurrentUsername();
    if (!userId || !username) {
      const [stats, leaderboard] = await Promise.all([getStats(cur.key), getLeaderboard(cur.key)]);
      return c.json<SolveResponse>({
        type: 'solve',
        ok: true,
        saved: false,
        me: { runs, ms, hints, rank: 0, run },
        streak: { current: 0, best: 0 },
        stats,
        leaderboard,
      });
    }
    hints = Math.max(hints, await getHintCount(userId, cur.key));
    const rec = await recordSolve({
      userId,
      username,
      k: cur.key,
      daily: cur.kind === 'daily',
      day: cur.day,
      today: now,
      runs,
      ms,
      hints,
      run,
    });
    const [stats, leaderboard] = await Promise.all([getStats(cur.key), getLeaderboard(cur.key)]);
    return c.json<SolveResponse>({
      type: 'solve',
      ok: true,
      saved: rec.fresh,
      me: rec.me,
      streak: rec.streak,
      stats,
      leaderboard,
    });
  } catch (error) {
    console.error('solve failed', error);
    return c.json<ErrorResponse>(fail('Could not save your result.'), 500);
  }
});

api.post('/hint', async (c) => {
  try {
    const body: unknown = await c.req.json();
    const cur = await currentProof();
    const sol = cur.proof.solution;
    const raw: unknown = body && typeof body === 'object' ? Reflect.get(body, 'run') : null;
    const run: number[] = Array.isArray(raw) ? raw.map((x: unknown) => (typeof x === 'number' ? x : -1)) : [];
    // Reveal from the last press backwards: that is how the puzzle is read.
    for (let slot = sol.length - 1; slot >= 0; slot--) {
      if (run[slot] !== sol[slot]) {
        if (context.userId) await addHint(context.userId, cur.key, slot);
        return c.json<HintResponse>({ type: 'hint', slot, stamp: sol[slot] ?? 0, total: sol.length });
      }
    }
    return c.json<HintResponse>({ type: 'hint', slot: -1, stamp: -1, total: sol.length });
  } catch (error) {
    console.error('hint failed', error);
    return c.json<ErrorResponse>(fail('No hint right now.'), 500);
  }
});

api.post('/tutorial-done', async (c) => {
  if (context.userId) await setTutorialDone(context.userId);
  return c.json<ActionResponse>({ type: 'action', ok: true, message: 'ok' });
});

const fmtTime = (ms: number): string => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

api.post('/comment', async (c) => {
  try {
    const { userId, postId } = context;
    if (!userId || !postId) {
      return c.json<ActionResponse>({ type: 'action', ok: false, message: 'Log in to comment.' }, 400);
    }
    const cur = await currentProof();
    const me = await getMyResult(userId, cur.key);
    if (!me) return c.json<ActionResponse>({ type: 'action', ok: false, message: 'Match the proof first.' }, 400);
    const label = cur.kind === 'daily' ? `Overprint #${cur.day} · ${cur.proof.name}` : `Overprint · ${cur.proof.name}`;
    const prints = me.runs === 1 ? 'first print' : `${me.runs} prints`;
    const hintBit = me.hints > 0 ? ` · ${me.hints} hint${me.hints === 1 ? '' : 's'}` : '';
    const text = `${label}\n\nMatched the proof on my ${prints} · ${fmtTime(me.ms)}${hintBit}\n\nPrint #${me.rank} on the drying line`;
    await reddit.submitComment({ id: postId, text, runAs: 'USER' });
    return c.json<ActionResponse>({ type: 'action', ok: true, message: 'Comment posted' });
  } catch (error) {
    console.error('comment failed', error);
    return c.json<ActionResponse>({ type: 'action', ok: false, message: 'Could not post the comment.' }, 500);
  }
});

api.post('/subscribe', async (c) => {
  try {
    if (!context.userId) {
      return c.json<ActionResponse>({ type: 'action', ok: false, message: 'Log in to join.' }, 400);
    }
    await reddit.subscribeToCurrentSubreddit();
    return c.json<ActionResponse>({ type: 'action', ok: true, message: `Joined r/${context.subredditName ?? ''}` });
  } catch (error) {
    console.error('subscribe failed', error);
    return c.json<ActionResponse>({ type: 'action', ok: false, message: 'Could not join right now.' }, 500);
  }
});

const cleanTitle = (t: unknown): string => {
  const s = typeof t === 'string' ? t : '';
  const flat = [...s]
    .map((ch) => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? ' ' : ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  return flat.slice(0, 40) || 'Untitled proof';
};

api.post('/publish', async (c) => {
  try {
    const { userId } = context;
    const username = await reddit.getCurrentUsername();
    if (!userId || !username) {
      return c.json<PublishResponse>({ type: 'publish', ok: false, message: 'Log in to post your proof.' }, 400);
    }
    const body: unknown = await c.req.json();
    const get = (k: string): unknown => (body && typeof body === 'object' ? Reflect.get(body, k) : undefined);
    const w = 7;
    const h = 7;
    if (get('w') !== w || get('h') !== h) {
      return c.json<PublishResponse>({ type: 'publish', ok: false, message: 'Unsupported sheet size.' }, 400);
    }
    const pressed = parseStamps(get('pressed'), w * h, 10);
    if (!pressed) return c.json<PublishResponse>({ type: 'publish', ok: false, message: 'Bad design.' }, 400);
    const check = checkDesign(w, h, pressed);
    if (!check.ok) return c.json<PublishResponse>({ type: 'publish', ok: false, message: check.message }, 400);
    if (!(await takePostSlot(userId, today()))) {
      return c.json<PublishResponse>({ type: 'publish', ok: false, message: 'That is 5 proofs today. Come back tomorrow!' }, 429);
    }
    const title = cleanTitle(get('title'));
    const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    const rng = makeRng(`publish:${id}`);
    const rack = shuffled(rng, pressed.map((_, i) => i));
    const proof: Proof = {
      day: 0,
      name: title,
      level: Math.min(6, Math.max(1, pressed.length - 3)),
      w,
      h,
      stamps: rack.map((k) => pressed[k] ?? { ink: 0, cells: [] }),
      target: printRun(w, h, pressed, pressed.map((_, i) => i)),
      decoys: 0,
      twins: new Set(pressed.map((s) => s.ink)).size < pressed.length,
      solution: pressed.map((_, i) => rack.indexOf(i)),
      ways: check.ways,
      branch: 0,
      by: username,
    };
    await saveProof(id, proof);
    const post = await createPlayerPost(id, title, username);
    return c.json<PublishResponse>({
      type: 'publish',
      ok: true,
      message: 'Posted! Your proof is live in the subreddit.',
      url: `https://reddit.com/r/${context.subredditName ?? ''}/comments/${post.id}`,
    });
  } catch (error) {
    console.error('publish failed', error);
    return c.json<PublishResponse>({ type: 'publish', ok: false, message: 'Could not post right now.' }, 500);
  }
});
