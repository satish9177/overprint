import type {
  ActionResponse,
  HintResponse,
  InitResponse,
  PublishRequest,
  PublishResponse,
  SolveRequest,
  SolveResponse,
} from '../../shared/api';
import {
  checkDesign,
  dayNumberAt,
  generateProof,
  msUntilNextDay,
  printRun,
  publicProof,
  sameSheet,
  weekdayOfDay,
  type Proof,
} from '../../shared/overprint';

/** Set by the standalone preview build (no Reddit server behind it). */
export const PREVIEW = import.meta.env.VITE_PREVIEW === '1';

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(
    path,
    body === undefined
      ? undefined
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  const data: T = await res.json();
  return data;
}

/* ---------------- preview mode: everything runs in the page ---------------- */

let previewDay = dayNumberAt(Date.now());
let previewProof: Proof | null = null;
const fakeLine = ['inkwell_ivy', 'quietfox', 'misregistered', 'tidalpress', 'paper_moth'];
const fakeStats = { players: 41, hist: [11, 16, 9, 5] as [number, number, number, number], line: fakeLine };
const fakeBoard = [
  { name: 'quietfox', runs: 1, ms: 52000, hints: 0 },
  { name: 'inkwell_ivy', runs: 1, ms: 88000, hints: 0 },
  { name: 'tidalpress', runs: 2, ms: 47000, hints: 0 },
];

export function setPreviewDay(day: number): void {
  previewDay = day;
  previewProof = null;
}

function proofForPreview(): Proof {
  if (!previewProof || previewProof.day !== previewDay) previewProof = generateProof(previewDay);
  return previewProof;
}

const preview = {
  init: async (): Promise<InitResponse> => {
    const p = proofForPreview();
    return {
      type: 'init',
      proof: publicProof(p),
      kind: 'daily',
      today: dayNumberAt(Date.now()),
      weekday: weekdayOfDay(p.day),
      nextInMs: msUntilNextDay(Date.now()),
      username: 'you',
      subreddit: 'OverprintPuzzle',
      me: null,
      streak: { current: 2, best: 5 },
      tutorialDone: false,
      stats: fakeStats,
      leaderboard: fakeBoard,
    };
  },
  solve: async (req: SolveRequest): Promise<SolveResponse> => {
    const p = proofForPreview();
    const ok = sameSheet(printRun(p.w, p.h, p.stamps, req.run), p.target);
    return {
      type: 'solve',
      ok,
      saved: true,
      me: { runs: req.runs, ms: req.ms, hints: req.hints, rank: fakeStats.players + 1, run: req.run },
      streak: { current: 3, best: 5 },
      stats: {
        players: fakeStats.players + 1,
        hist: [
          fakeStats.hist[0] + (req.runs === 1 ? 1 : 0),
          fakeStats.hist[1] + (req.runs === 2 ? 1 : 0),
          fakeStats.hist[2] + (req.runs === 3 ? 1 : 0),
          fakeStats.hist[3] + (req.runs >= 4 ? 1 : 0),
        ],
        line: [...fakeLine.slice(1), 'you'],
      },
      leaderboard: fakeBoard,
    };
  },
  hint: async (req: { run: number[]; hints: number }): Promise<HintResponse> => {
    const p = proofForPreview();
    const total = p.solution.length;
    // Reveal from the last press backwards, skipping slots already right.
    for (let slot = total - 1; slot >= 0; slot--) {
      if (req.run[slot] !== p.solution[slot]) {
        return { type: 'hint', slot, stamp: p.solution[slot] ?? 0, total };
      }
    }
    return { type: 'hint', slot: -1, stamp: -1, total };
  },
  publish: async (req: PublishRequest): Promise<PublishResponse> => {
    const c = checkDesign(req.w, req.h, req.pressed);
    return {
      type: 'publish',
      ok: c.ok,
      message: c.ok ? 'Preview only: in the real game this becomes a post in the subreddit.' : c.message,
    };
  },
  action: async (msg: string): Promise<ActionResponse> => ({ type: 'action', ok: true, message: msg }),
};

export const api = {
  init: () => (PREVIEW ? preview.init() : call<InitResponse>('/api/init')),
  solve: (req: SolveRequest) => (PREVIEW ? preview.solve(req) : call<SolveResponse>('/api/solve', req)),
  hint: (run: number[], hints: number) =>
    PREVIEW ? preview.hint({ run, hints }) : call<HintResponse>('/api/hint', { run, hints }),
  tutorialDone: () =>
    PREVIEW ? preview.action('ok') : call<ActionResponse>('/api/tutorial-done', {}),
  comment: () =>
    PREVIEW ? preview.action('Preview only: this would post your result as a comment.') : call<ActionResponse>('/api/comment', {}),
  subscribe: () =>
    PREVIEW ? preview.action('Preview only: this would join the subreddit.') : call<ActionResponse>('/api/subscribe', {}),
  publish: (req: PublishRequest) =>
    PREVIEW ? preview.publish(req) : call<PublishResponse>('/api/publish', req),
};
