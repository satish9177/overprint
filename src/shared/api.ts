import type { ProofDef, Stamp } from './overprint';

export type DayStats = {
  /** Players who matched the proof. */
  players: number;
  /** Solves bucketed by print runs used: 1, 2, 3, 4 or more. */
  hist: [number, number, number, number];
  /** Most recent solvers, oldest first (the drying line). */
  line: string[];
};

export type MyResult = {
  runs: number;
  ms: number;
  hints: number;
  rank: number;
  run: number[];
};

export type Streak = { current: number; best: number };

export type LeaderRow = { name: string; runs: number; ms: number; hints: number };

export type InitResponse = {
  type: 'init';
  proof: ProofDef;
  /** 'daily' for the day's proof, 'player' for a proof someone made. */
  kind: 'daily' | 'player';
  today: number;
  weekday: string;
  nextInMs: number;
  username: string | null;
  subreddit: string;
  me: MyResult | null;
  streak: Streak;
  tutorialDone: boolean;
  stats: DayStats;
  leaderboard: LeaderRow[];
};

export type SolveRequest = { run: number[]; runs: number; ms: number; hints: number };

export type SolveResponse = {
  type: 'solve';
  ok: boolean;
  saved: boolean;
  me: MyResult;
  streak: Streak;
  stats: DayStats;
  leaderboard: LeaderRow[];
};

export type HintRequest = { run: number[]; hints: number };
/** Reveals the stamp that belongs in one slot of the run (slots fill from the last press backwards). */
export type HintResponse = { type: 'hint'; slot: number; stamp: number; total: number };

export type PublishRequest = { title: string; w: number; h: number; pressed: Stamp[] };
export type PublishResponse = { type: 'publish'; ok: boolean; message: string; url?: string };

export type ActionResponse = { type: 'action'; ok: boolean; message: string };

export type ErrorResponse = { type: 'error'; message: string };
