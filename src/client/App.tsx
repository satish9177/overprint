import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { InitResponse, SolveResponse } from '../shared/api';
import {
  INKS,
  LEVEL_LABEL,
  levelForDay,
  mismatches,
  printRun,
  sameSheet,
  tutorialProof,
  weekdayOfDay,
  type ProofDef,
} from '../shared/overprint';
import { Help } from './components/Help';
import { Maker } from './components/Maker';
import { Result } from './components/Result';
import { Footprint, PressBlock, Sheet } from './components/Sheet';
import { api, PREVIEW, setPreviewDay } from './lib/api';
import * as sfx from './lib/audio';
import { canRunAsUser } from '@devvit/web/client';
import { askLogin, fmtTime, LETTERS, openUrl, plural, share, storeGet, storeSet, toast } from './lib/util';

const STEP = 560;
const IMPACT = 300;
const TUT_KEY = 'overprint:tutorial';

type Mode = 'tutorial' | 'daily' | 'make';
type Phase = 'plan' | 'printing' | 'checked' | 'won';

export function Game() {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [mode, setMode] = useState<Mode>('daily');
  const [custom, setCustom] = useState<ProofDef | null>(null);
  const [phase, setPhase] = useState<Phase>('plan');
  const [slots, setSlots] = useState<(number | null)[]>([]);
  const [locked, setLocked] = useState<number[]>([]);
  const [sheet, setSheet] = useState<number[]>([]);
  const [fresh, setFresh] = useState<Set<number> | null>(null);
  const [printId, setPrintId] = useState(0);
  const [pressing, setPressing] = useState<{ stamp: number; step: number } | null>(null);
  const [marks, setMarks] = useState<boolean[] | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const [runs, setRuns] = useState(0);
  const [hints, setHints] = useState(0);
  const [result, setResult] = useState<SolveResponse | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [tutorialWon, setTutorialWon] = useState(false);
  const [muted, setMutedState] = useState(() => sfx.isMuted());
  const [note, setNote] = useState<string | null>(null);
  const [startAt, setStartAt] = useState(0);
  const [clock, setClock] = useState(0);
  const [nextAt, setNextAt] = useState(0);
  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [confetti, setConfetti] = useState<Bit[]>([]);
  const [hinting, setHinting] = useState(false);
  const [practice, setPractice] = useState(false);
  const timers = useRef<number[]>([]);

  const proof: ProofDef | null =
    mode === 'tutorial' ? tutorialProof() : custom ?? init?.proof ?? null;

  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const clearTimers = () => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  };

  const size = useMemo(() => {
    if (!proof) return 22;
    const width = Math.min(viewport.w, 620);
    const byWidth = Math.floor((width - 28 - 22 - 34) / 2 / proof.w);
    const perRow = Math.max(4, Math.floor((width - 28 + 8) / 70));
    const rackRows = Math.ceil(proof.stamps.length / perRow);
    const twists = proof.decoys > 0 || proof.twins ? 34 : 0;
    const reserved = 430 + rackRows * 82 + twists;
    const byHeight = Math.floor((viewport.h - reserved) / proof.h);
    return Math.max(14, Math.min(34, byWidth, byHeight));
  }, [proof, viewport]);

  const load = (day?: number) => {
    if (day !== undefined) setPreviewDay(day);
    api
      .init()
      .then((data) => {
        clearTimers();
        setInit(data);
        setCustom(null);
        setNextAt(Date.now() + data.nextInMs);
        setSlots(new Array<number | null>(data.proof.stamps.length - data.proof.decoys).fill(null));
        setLocked([]);
        setSheet(new Array<number>(data.proof.w * data.proof.h).fill(-1));
        setMarks(null);
        setRuns(0);
        setHints(0);
        setPhase('plan');
        setResult(null);
        setShowResult(false);
        if (data.me) {
          setResult({ type: 'solve', ok: true, saved: false, me: data.me, streak: data.streak, stats: data.stats, leaderboard: data.leaderboard });
          setSlots(data.me.run.slice());
          setSheet(data.proof.target.slice());
          setPhase('won');
          setShowResult(true);
          setMode('daily');
          return;
        }
        const tutDone = data.tutorialDone || storeGet(TUT_KEY) === '1';
        if (tutDone || day !== undefined) {
          setMode('daily');
          setStartAt(Date.now());
        } else {
          setMode('tutorial');
          setSlots([null, null]);
          setSheet(new Array<number>(16).fill(-1));
        }
      })
      .catch(() => setLoadError(true));
  };

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    load();
    return () => {
      for (const t of timers.current) window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mode !== 'daily' || (result && !practice) || startAt === 0) return;
    const t = window.setInterval(() => setClock(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [mode, result, startAt, practice]);

  if (loadError) {
    return (
      <div className="app center">
        <p className="status">Couldn't reach the print shop. Check your connection and try again.</p>
        <button type="button" className="btn primary" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  }
  if (!init || !proof) {
    return (
      <div className="app center">
        <div className="loader" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <p className="status">Inking the rollers…</p>
      </div>
    );
  }

  const isDaily = mode === 'daily' && !custom;
  const solved = phase === 'won';
  const inRun = new Set(slots.filter((s): s is number => s !== null));
  const full = slots.every((s) => s !== null);
  const busy = phase === 'printing';
  const spotlight = held !== null ? new Set(proof.stamps[held]?.cells ?? []) : null;
  const inksUsed = [...new Set(proof.target.filter((v) => v >= 0))];

  const resetSheet = () => {
    setSheet(new Array<number>(proof.w * proof.h).fill(-1));
    setMarks(null);
    setFresh(null);
  };

  const edited = () => {
    if (phase === 'checked') {
      setPhase('plan');
      setMarks(null);
    }
    setNote(null);
  };

  const addStamp = (k: number) => {
    if (busy || solved) return;
    sfx.unlockAudio();
    if (inRun.has(k)) {
      const slot = slots.indexOf(k);
      if (locked.includes(slot)) {
        sfx.nope();
        return;
      }
      setSlots((s) => s.map((v) => (v === k ? null : v)));
      sfx.tick(false);
      edited();
      return;
    }
    const empty = slots.indexOf(null);
    if (empty < 0) {
      sfx.nope();
      setNote('The run is full. Tap a slot to take a stamp out first.');
      return;
    }
    setSlots((s) => s.map((v, i) => (i === empty ? k : v)));
    sfx.tick(true);
    edited();
  };

  const clearSlot = (i: number) => {
    if (busy || solved || locked.includes(i)) return;
    if (slots[i] === null) return;
    setSlots((s) => s.map((v, j) => (j === i ? null : v)));
    sfx.tick(false);
    edited();
  };

  const clearRun = () => {
    if (busy || solved) return;
    setSlots((s) => s.map((v, i) => (locked.includes(i) ? v : null)));
    edited();
  };

  const finishDaily = (run: number[], used: number) => {
    const ms = Date.now() - startAt;
    api
      .solve({ run, runs: used, ms, hints })
      .then((r) => {
        setResult(r);
        later(900, () => setShowResult(true));
      })
      .catch(() => {
        setResult({
          type: 'solve',
          ok: true,
          saved: false,
          me: { runs: used, ms, hints, rank: 0, run },
          streak: init.streak,
          stats: init.stats,
          leaderboard: init.leaderboard,
        });
        later(900, () => setShowResult(true));
        toast('Could not save your result');
      });
  };

  const print = () => {
    if (busy || solved || !full) return;
    sfx.unlockAudio();
    const run = slots.filter((s): s is number => s !== null);
    const counted = mode === 'daily' && !result;
    const used = runs + 1;
    if (counted || practice || custom) setRuns(used);
    clearTimers();
    resetSheet();
    setPhase('printing');
    setNote(null);
    setHeld(null);
    sfx.swish();
    setPrintId((n) => n + 1);
    run.forEach((k, step) => {
      later(160 + step * STEP, () => setPressing({ stamp: k, step }));
      later(160 + step * STEP + IMPACT, () => {
        const s = proof.stamps[k];
        if (!s) return;
        setSheet((prev) => {
          const next = prev.slice();
          for (const c of s.cells) next[c] = s.ink;
          return next;
        });
        setFresh(new Set(s.cells));
        sfx.thunk(step);
      });
    });
    later(160 + run.length * STEP + 120, () => {
      setPressing(null);
      setFresh(null);
      const printed = printRun(proof.w, proof.h, proof.stamps, run);
      if (sameSheet(printed, proof.target)) {
        setPhase('won');
        sfx.fanfare();
        setConfetti(burst(proof.target));
        later(1900, () => setConfetti([]));
        if (mode === 'tutorial') {
          later(700, () => setTutorialWon(true));
          storeSet(TUT_KEY, '1');
          api.tutorialDone().catch(() => undefined);
        } else if (counted) {
          finishDaily(run, used);
        } else if (custom) {
          later(400, () => setNote(`Your proof works: solved in ${plural(used, 'print')}.`));
        } else if (practice) {
          later(400, () => setNote(`Matched again in ${plural(used, 'print')}. Practice runs don't change your result.`));
        } else {
          later(900, () => setShowResult(true));
        }
        return;
      }
      const bad = printed.map((v, i) => v !== proof.target[i]);
      setMarks(bad);
      setPhase('checked');
      sfx.nope();
      const wrong = mismatches(printed, proof.target);
      setNote(`${proof.w * proof.h - wrong} of ${proof.w * proof.h} squares match the proof. Rearrange the run and print again.`);
    });
  };

  const askHint = () => {
    if (busy || solved || hinting) return;
    if (mode === 'tutorial') {
      setNote('The pink bar is on top of the blue block, so blue goes first.');
      return;
    }
    const run = slots.map((s) => (s === null ? -1 : s));
    setHinting(true);
    api
      .hint(run, hints)
      .then((r) => {
        setHinting(false);
        if (r.slot < 0) {
          toast('Your run already matches. Print it!');
          return;
        }
        setSlots((s) => {
          const next = s.map((v) => (v === r.stamp ? null : v));
          next[r.slot] = r.stamp;
          return next;
        });
        if (!locked.includes(r.slot)) setHints((n) => n + 1);
        setLocked((l) => (l.includes(r.slot) ? l : [...l, r.slot]));
        edited();
        setNote(`Hint: stamp ${LETTERS[r.stamp] ?? '?'} is press #${r.slot + 1}. It's locked in.`);
      })
      .catch(() => {
        setHinting(false);
        toast('No hint right now');
      });
  };

  const startDaily = () => {
    clearTimers();
    setTutorialWon(false);
    setShowResult(false);
    setPractice(result !== null);
    setMode('daily');
    setCustom(null);
    setSlots(new Array<number | null>(init.proof.stamps.length - init.proof.decoys).fill(null));
    setLocked([]);
    setSheet(new Array<number>(init.proof.w * init.proof.h).fill(-1));
    setMarks(null);
    setPhase('plan');
    setRuns(0);
    setHints(0);
    setStartAt(Date.now());
    setClock(Date.now());
    setNote(null);
  };

  const playAgain = () => {
    startDaily();
    setPractice(true);
    setNote("Practice run: play it again as often as you like. It won't change your result.");
  };

  const replay = () => {
    if (!result) return;
    setShowResult(false);
    setSlots(result.me.run.slice());
    setPhase('plan');
    later(350, () => {
      setPhase('plan');
    });
    later(400, () => {
      const run = result.me.run;
      clearTimers();
      resetSheet();
      setPhase('printing');
      setPrintId((n) => n + 1);
      run.forEach((k, step) => {
        later(160 + step * STEP, () => setPressing({ stamp: k, step }));
        later(160 + step * STEP + IMPACT, () => {
          const s = proof.stamps[k];
          if (!s) return;
          setSheet((prev) => {
            const next = prev.slice();
            for (const c of s.cells) next[c] = s.ink;
            return next;
          });
          setFresh(new Set(s.cells));
          sfx.thunk(step);
        });
      });
      later(160 + run.length * STEP + 120, () => {
        setPressing(null);
        setFresh(null);
        setPhase('won');
        later(600, () => setShowResult(true));
      });
    });
  };

  const playCustom = (p: ProofDef) => {
    clearTimers();
    setCustom(p);
    setMode('daily');
    setSlots(new Array<number | null>(p.stamps.length - p.decoys).fill(null));
    setLocked([]);
    setSheet(new Array<number>(p.w * p.h).fill(-1));
    setMarks(null);
    setPhase('plan');
    setRuns(0);
    setHints(0);
    setNote('Testing your proof. Find the order you pressed them in.');
  };

  const toggleMute = () => {
    const m = !muted;
    sfx.setMuted(m);
    setMutedState(m);
  };

  const shareResult = () => {
    if (!result) return;
    const me = result.me;
    const swatches = inksUsed.map((k) => ['🟪', '🟦', '🟨', '🟩', '🟧', '🟪', '🟦', '🟥', '⬛'][k] ?? '⬜').join('');
    const text =
      `Overprint #${proof.day} · ${proof.name}\n` +
      `${swatches}\n` +
      `${me.runs === 1 ? 'First print!' : `Matched in ${plural(me.runs, 'print')}`} · ${fmtTime(me.ms)}` +
      (me.hints ? ` · ${plural(me.hints, 'hint')}` : '');
    void share(`Overprint #${proof.day}`, text);
  };

  /** Comments and joining act as the player, so Reddit asks for their consent first. */
  const consent = async (ev: MouseEvent): Promise<boolean> => {
    if (PREVIEW) return true;
    try {
      return await canRunAsUser(ev);
    } catch {
      return false;
    }
  };

  const resultText = (): string => {
    if (!result) return '';
    const me = result.me;
    return `Overprint #${proof.day} · ${proof.name}: matched the proof ${me.runs === 1 ? 'on my first print' : `in ${plural(me.runs, 'print')}`} · ${fmtTime(me.ms)}`;
  };

  const copyResult = () => {
    navigator.clipboard
      .writeText(resultText())
      .then(() => toast('Could not post it for you. Your result is copied: paste it in the comments.'))
      .catch(() => toast('Could not post the comment right now'));
  };

  const showMine = result !== null && !practice;
  const elapsed = isDaily && startAt > 0 ? (showMine && result ? result.me.ms : Math.max(0, clock - startAt)) : 0;

  let status: string;
  if (note) status = note;
  else if (busy) status = 'Printing…';
  else if (solved) status = mode === 'tutorial' ? 'Perfect. Later stamps cover earlier ones.' : 'The print matches the proof!';
  else if (mode === 'tutorial') status = 'Two stamps made this proof. Put them in the order they were pressed, then print.';
  else if (!full) {
    const left = slots.filter((s) => s === null).length;
    status = `Fill the run: ${plural(left, 'slot')} left. Hold a stamp to see where it prints.`;
  } else status = 'Run is full. Print it!';

  const twistLine = [
    proof.decoys > 0 ? `One stamp is a decoy: leave it out` : '',
    proof.twins ? 'Twin inks: some stamps share a colour' : '',
  ].filter(Boolean);

  if (mode === 'make') {
    return (
      <div className="app">
        <Header muted={muted} onHelp={() => setShowHelp(true)} onMute={toggleMute} />
        <Tabs mode="make" onDaily={() => (custom ? startDaily() : setMode('daily'))} onMake={() => undefined} />
        <Maker onTest={playCustom} />
        {showHelp && <Help onClose={() => setShowHelp(false)} />}
      </div>
    );
  }

  const level = proof.level;
  return (
    <div className="app">
      <Header muted={muted} onHelp={() => setShowHelp(true)} onMute={toggleMute} />
      {mode !== 'tutorial' && (
        <Tabs
          mode={custom ? 'make' : 'daily'}
          onDaily={startDaily}
          onMake={() => {
            clearTimers();
            setMode('make');
          }}
        />
      )}
      <div className="meta">
        {mode === 'tutorial' ? (
          <span className="meta-name">Warm-up proof</span>
        ) : custom ? (
          <span className="meta-name">Testing your proof</span>
        ) : (
          <>
            <span className="meta-day">#{proof.day}</span>
            <span className="meta-name">{proof.name}</span>
            <span className="level" title={LEVEL_LABEL[level] ?? ''}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <i key={n} className={n <= level ? 'on' : ''} />
              ))}
              <em>{LEVEL_LABEL[level] ?? ''}</em>
            </span>
          </>
        )}
      </div>
      {twistLine.length > 0 && !solved && (
        <div className="twists">
          {twistLine.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      )}

      <div className="bench">
        <Sheet
          w={proof.w}
          h={proof.h}
          cells={proof.target}
          size={size}
          label="Proof"
          tone="proof"
          slug={mode === 'tutorial' ? 'WARM-UP' : `#${proof.day}`}
          inks={inksUsed}
          spotlight={spotlight}
        />
        <Sheet
          w={proof.w}
          h={proof.h}
          cells={sheet}
          size={size}
          label="Your print"
          tone="press"
          slug={phase === 'checked' ? 'REPRINT?' : solved ? 'MATCH' : busy ? 'PRINTING' : 'PRESS BED'}
          marks={marks}
          printId={printId}
          fresh={fresh}
          shine={solved}
          overlay={
            solved && !pressing ? (
              <div className="okstamp" aria-hidden="true">
                <span>OK TO PRINT</span>
              </div>
            ) : pressing && proof.stamps[pressing.stamp] ? (
              <PressBlock key={`${printId}-${pressing.step}`} w={proof.w} stamp={proof.stamps[pressing.stamp] ?? { ink: 0, cells: [] }} size={size} step={pressing.step} />
            ) : null
          }
        />
      </div>

      <p className={phase === 'checked' ? 'status warn' : solved ? 'status good' : 'status'}>{status}</p>

      <div className="run" aria-label="Print run">
        <span className="run-label">Run</span>
        <div className="slots" style={slotStyle(slots.length)}>
          {slots.map((k, i) => {
            const st = k !== null ? proof.stamps[k] : undefined;
            const active = pressing !== null && pressing.step === i;
            return (
              <button
                key={i}
                type="button"
                className={['slot', st ? 'filled' : '', locked.includes(i) ? 'locked' : '', active ? 'active' : ''].filter(Boolean).join(' ')}
                onClick={() => clearSlot(i)}
                disabled={busy || solved}
                aria-label={st ? `Press ${i + 1}: stamp ${LETTERS[k ?? 0]}` : `Press ${i + 1}: empty`}
              >
                <span className="slot-n">{i + 1}</span>
                {st && k !== null ? (
                  <>
                    <Footprint w={proof.w} h={proof.h} stamp={st} px={3} />
                    <span className="slot-letter">{LETTERS[k]}</span>
                  </>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rack" aria-label="Stamp rack">
        {proof.stamps.map((st, k) => {
          const used = inRun.has(k);
          return (
            <button
              key={k}
              type="button"
              className={['stamp', used ? 'used' : '', held === k ? 'held' : ''].filter(Boolean).join(' ')}
              disabled={busy || solved}
              onPointerDown={() => setHeld(k)}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') setHeld(k);
              }}
              onPointerLeave={() => setHeld((h) => (h === k ? null : h))}
              onPointerCancel={() => setHeld(null)}
              onPointerUp={() => setHeld(null)}
              onClick={() => addStamp(k)}
              onContextMenu={(e) => e.preventDefault()}
              aria-label={`Stamp ${LETTERS[k]}, ${INKS[st.ink]?.name ?? ''}${used ? ', in the run' : ''}`}
            >
              <span className="handle">{LETTERS[k]}</span>
              <Footprint w={proof.w} h={proof.h} stamp={st} px={proof.w > 7 ? 5 : 6} />
            </button>
          );
        })}
      </div>

      <div className="controls">
        <div className="ctl-left">
          <button type="button" className="link-btn" onClick={askHint} disabled={busy || solved || hinting}>
            Hint
          </button>
          <button type="button" className="link-btn" onClick={clearRun} disabled={busy || solved || inRun.size === 0}>
            Clear run
          </button>
        </div>
        {solved && isDaily && result ? (
          <button type="button" className="print-btn done" onClick={() => setShowResult(true)}>
            Results
          </button>
        ) : (
          <button type="button" className="print-btn" onClick={print} disabled={!full || busy || solved}>
            {phase === 'checked' ? 'Print again' : 'Print'}
          </button>
        )}
      </div>
      <footer className="foot">
        {mode === 'tutorial' ? (
          <span>Tap a stamp to add it · tap a slot to take it out</span>
        ) : (
          <>
            {practice && <span className="practice-tag">Practice</span>}
            <span>{plural(showMine && result ? result.me.runs : runs, 'print')}</span>
            <span>{fmtTime(elapsed)}</span>
            <span>{plural(showMine && result ? result.me.hints : hints, 'hint')}</span>
          </>
        )}
      </footer>

      {PREVIEW && mode !== 'tutorial' && !custom && <PreviewDays current={proof.day} today={init.today} onPick={(d) => load(d)} />}

      {confetti.length > 0 && (
        <div className="confetti" aria-hidden="true">
          {confetti.map((b) => (
            <i key={b.id} style={bitStyle(b)} />
          ))}
        </div>
      )}

      {tutorialWon && (
        <div className="sheet-backdrop" role="dialog" aria-label="Warm-up done">
          <div className="card compact">
            <p className="eyebrow">Warm-up done</p>
            <h2 className="headline small">That's the whole trick.</h2>
            <p className="body">
              Today's proof is <b>{init.proof.name}</b>: {plural(init.proof.stamps.length, 'stamp')}
              {init.proof.decoys > 0 ? `, and one of them is a decoy` : ''}. Work out the order, then print. Fewer prints is better.
            </p>
            <button type="button" className="btn primary wide" onClick={startDaily}>
              Open today's proof
            </button>
          </div>
        </div>
      )}

      {showHelp && <Help onClose={() => setShowHelp(false)} />}

      {showResult && result && isDaily && (
        <Result
          proof={proof}
          me={result.me}
          streak={result.streak}
          stats={result.stats}
          leaderboard={result.leaderboard}
          username={init.username}
          subreddit={init.subreddit}
          isToday={proof.day === init.today}
          nextAt={nextAt}
          onShare={shareResult}
          onComment={(ev) => {
            void consent(ev).then((ok) => {
              if (!ok) {
                toast('Allow Overprint to comment for you, then tap again');
                return;
              }
              api
                .comment()
                .then((r) => (r.ok ? toast(r.message) : copyResult()))
                .catch(() => copyResult());
            });
          }}
          onJoin={(ev) => {
            const goToSub = () => {
              toast(`Tap Join on r/${init.subreddit}`);
              openUrl(`https://www.reddit.com/r/${init.subreddit}`);
            };
            void consent(ev).then((ok) => {
              if (!ok) {
                goToSub();
                return;
              }
              api
                .subscribe()
                .then((r) => (r.ok ? toast(r.message) : goToSub()))
                .catch(() => goToSub());
            });
          }}
          onReplay={replay}
          onPractice={playAgain}
          onMake={() => {
            setShowResult(false);
            setMode('make');
          }}
          onLogin={askLogin}
          onClose={() => setShowResult(false)}
        />
      )}
    </div>
  );
}

type Bit = { id: number; dx: number; dy: number; r: number; hex: string; delay: number; size: number };

let bitSeq = 0;
function burst(target: readonly number[]): Bit[] {
  const inks = [...new Set(target.filter((v) => v >= 0))];
  const bits: Bit[] = [];
  for (let i = 0; i < 34; i++) {
    const a = Math.random() * Math.PI * 2;
    const dist = 90 + Math.random() * 170;
    bitSeq += 1;
    bits.push({
      id: bitSeq,
      dx: Math.cos(a) * dist,
      dy: Math.sin(a) * dist - 60,
      r: Math.random() * 540 - 270,
      hex: INKS[inks[i % Math.max(1, inks.length)] ?? 0]?.hex ?? '#ff48b0',
      delay: Math.random() * 120,
      size: 6 + Math.random() * 7,
    });
  }
  return bits;
}

const bitStyle = (b: Bit): CSSProperties & { '--dx': string; '--dy': string; '--r': string } => ({
  '--dx': `${b.dx}px`,
  '--dy': `${b.dy}px`,
  '--r': `${b.r}deg`,
  background: b.hex,
  width: b.size,
  height: b.size,
  animationDelay: `${b.delay}ms`,
});

const slotStyle = (n: number): CSSProperties & { '--n': string } => ({ '--n': String(n) });

function Header({ muted, onHelp, onMute }: { muted: boolean; onHelp: () => void; onMute: () => void }) {
  return (
    <header className="top">
      <h1 className="wordmark" aria-label="Overprint">
        <span className="wm-a" aria-hidden="true">OVERPRINT</span>
        <span className="wm-b" aria-hidden="true">OVERPRINT</span>
      </h1>
      <div className="icons">
        <button type="button" className="icon-btn" onClick={onHelp} aria-label="How to play">
          ?
        </button>
        <button type="button" className="icon-btn" onClick={onMute} aria-label={muted ? 'Unmute' : 'Mute'}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
            {muted ? (
              <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            ) : (
              <path d="M16 8.5c1.2 1 1.8 2.2 1.8 3.5s-.6 2.5-1.8 3.5M18.6 6c2 1.6 3 3.6 3 6s-1 4.4-3 6" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>
    </header>
  );
}

function Tabs({ mode, onDaily, onMake }: { mode: 'daily' | 'make'; onDaily: () => void; onMake: () => void }) {
  return (
    <nav className="tabs">
      <button type="button" className={mode === 'daily' ? 'on' : ''} onClick={onDaily}>
        Today's proof
      </button>
      <button type="button" className={mode === 'make' ? 'on' : ''} onClick={onMake}>
        Make a proof
      </button>
    </nav>
  );
}

function PreviewDays({ current, today, onPick }: { current: number; today: number; onPick: (d: number) => void }) {
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => today + i);
  return (
    <div className="preview-days">
      <p>Preview only: try another day's difficulty</p>
      <div>
        {days.map((d) => (
          <button key={d} type="button" className={d === current ? 'on' : ''} onClick={() => onPick(d)}>
            {weekdayOfDay(d).slice(0, 3)}
            <small>{LEVEL_LABEL[levelForDay(d)]}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
