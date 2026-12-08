import { useEffect, useState } from 'react';
import type { DayStats, LeaderRow, MyResult, Streak } from '../../shared/api';
import type { ProofDef } from '../../shared/overprint';
import { fmtCountdown, fmtTime, plural } from '../lib/util';
import { Thumb } from './Sheet';

type Props = {
  proof: ProofDef;
  me: MyResult;
  streak: Streak;
  stats: DayStats;
  leaderboard: LeaderRow[];
  username: string | null;
  subreddit: string;
  isToday: boolean;
  nextAt: number;
  onShare: () => void;
  onComment: (ev: MouseEvent) => void;
  onJoin: (ev: MouseEvent) => void;
  onReplay: () => void;
  onPractice: () => void;
  onMake: () => void;
  onLogin: () => void;
  onClose: () => void;
};

const BUCKETS = ['1 print', '2 prints', '3 prints', '4+'];

export function Result(props: Props) {
  const { me, stats, streak, username, proof } = props;
  const first = me.runs === 1 && me.hints === 0;
  const headline = first ? 'First print!' : me.runs <= 2 ? 'Pulled a match!' : 'Matched at last!';
  const myBucket = Math.min(4, Math.max(1, me.runs)) - 1;
  const max = Math.max(1, ...stats.hist);
  const line = stats.line.filter((n) => n !== username).slice(-4);
  const [left, setLeft] = useState(() => Math.max(0, props.nextAt - Date.now()));

  useEffect(() => {
    const t = window.setInterval(() => setLeft(Math.max(0, props.nextAt - Date.now())), 1000);
    return () => window.clearInterval(t);
  }, [props.nextAt]);

  return (
    <div className="sheet-backdrop" role="dialog" aria-label="Your result">
      <div className="card">
        <button type="button" className="card-x" onClick={props.onClose} aria-label="Close">
          ×
        </button>
        <p className="eyebrow">
          Overprint #{proof.day} · {proof.name}
        </p>
        <h2 className="headline">{headline}</h2>
        <div className="stat-row">
          <Stat value={String(me.runs)} label={me.runs === 1 ? 'print' : 'prints'} />
          <Stat value={fmtTime(me.ms)} label="time" />
          <Stat value={String(proof.stamps.length - proof.decoys)} label="stamps" />
          <Stat value={String(me.hints)} label={me.hints === 1 ? 'hint' : 'hints'} />
        </div>

        {me.rank > 0 ? (
          <div className="dry">
            <p className="dry-title">
              Print <b>#{me.rank}</b> on today's drying line
            </p>
            <div className="line" aria-hidden="true">
              <i className="wire" />
              {line.map((n, i) => (
                <div key={`${n}-${i}`} className="hang" style={{ animationDelay: `${i * 90}ms`, rotate: `${(i % 2 ? 1 : -1) * (2 + (i % 3))}deg` }}>
                  <span className="peg" />
                  <Thumb w={proof.w} h={proof.h} cells={proof.target} px={4} />
                  <span className="who">{n}</span>
                </div>
              ))}
              <div className="hang mine" style={{ animationDelay: `${line.length * 90 + 200}ms` }}>
                <span className="peg" />
                <Thumb w={proof.w} h={proof.h} cells={proof.target} px={4} />
                <span className="who">you</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="dry">
            <p className="dry-title">Log in to hang your print on today's drying line and keep a streak.</p>
            <button type="button" className="btn ghost-light" onClick={props.onLogin}>
              Log in
            </button>
          </div>
        )}

        <div className="hist">
          <p className="section-title">
            {stats.players > 0
              ? `How ${plural(stats.players, 'printer')} did${props.subreddit ? ` in r/${props.subreddit}` : ''}`
              : 'How everyone did'}
          </p>
          {stats.hist.map((n, idx) => (
            <div key={idx} className={idx === myBucket ? 'hist-row mine' : 'hist-row'}>
              <span className="hist-label">{BUCKETS[idx]}</span>
              <span className="hist-bar">
                <span style={{ width: `${Math.max(4, (n / max) * 100)}%` }} />
              </span>
              <span className="hist-n">{n}</span>
            </div>
          ))}
        </div>

        {props.leaderboard.length > 0 && (
          <div className="lb">
            <p className="section-title">Cleanest runs</p>
            {props.leaderboard.map((r, idx) => (
              <div key={r.name} className={r.name === username ? 'lb-row mine' : 'lb-row'}>
                <span className="lb-rank">{idx + 1}</span>
                <span className="lb-name">u/{r.name}</span>
                <span className="lb-val">
                  {plural(r.runs, 'print')} · {fmtTime(r.ms)}
                  {r.hints > 0 ? ` · ${plural(r.hints, 'hint')}` : ''}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="streak-row">
          <span className="flame" aria-hidden="true" />
          <span>
            <b>{streak.current}</b>-day streak{streak.best > streak.current ? ` · best ${streak.best}` : ''}
          </span>
          <span className="next">{props.isToday ? `Next proof in ${fmtCountdown(left)}` : 'From the archive'}</span>
        </div>

        <div className="actions">
          <button type="button" className="btn primary" onClick={props.onShare}>
            Share result
          </button>
          <button type="button" className="btn" onClick={props.onPractice}>
            Play again
          </button>
          <button type="button" className="btn" onClick={props.onReplay}>
            Watch my run
          </button>
          {me.rank > 0 && (
            <button type="button" className="btn" onClick={(e) => props.onComment(e.nativeEvent)}>
              Comment my result
            </button>
          )}
          <button type="button" className="btn" onClick={props.onMake}>
            Make your own proof
          </button>
          {props.subreddit && (
            <button type="button" className={me.rank > 0 ? 'btn' : 'btn wide-cell'} onClick={(e) => props.onJoin(e.nativeEvent)}>
              Join r/{props.subreddit}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="stat">
      <span className="stat-v">{value}</span>
      <span className="stat-l">{label}</span>
    </div>
  );
}
