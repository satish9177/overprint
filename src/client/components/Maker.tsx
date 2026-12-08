import { useMemo, useState } from 'react';
import {
  INKS,
  checkDesign,
  makeRng,
  placeShape,
  printRun,
  shapeOffsets,
  shuffled,
  type ProofDef,
  type ShapeKind,
  type Stamp,
} from '../../shared/overprint';
import { api, PREVIEW } from '../lib/api';
import * as sfx from '../lib/audio';
import { toast } from '../lib/util';
import { Footprint, Sheet } from './Sheet';

const W = 7;
const H = 7;

const TOOLS: { kind: ShapeKind; size: number; label: string }[] = [
  { kind: 'block', size: 3, label: 'Block' },
  { kind: 'bar', size: 4, label: 'Bar' },
  { kind: 'thick', size: 3, label: 'Band' },
  { kind: 'ring', size: 4, label: 'Frame' },
  { kind: 'plus', size: 3, label: 'Cross' },
  { kind: 'corner', size: 4, label: 'Corner' },
  { kind: 'tee', size: 3, label: 'Tee' },
  { kind: 'diag', size: 3, label: 'Slash' },
  { kind: 'stairs', size: 3, label: 'Steps' },
  { kind: 'dots', size: 3, label: 'Dots' },
  { kind: 'round', size: 3, label: 'Disc' },
];

export function Maker({ onTest }: { onTest: (p: ProofDef) => void }) {
  const [tool, setTool] = useState(0);
  const [rot, setRot] = useState(0);
  const [ink, setInk] = useState(0);
  const [pressed, setPressed] = useState<Stamp[]>([]);
  const [title, setTitle] = useState('');
  const [freshCells, setFreshCells] = useState<Set<number> | null>(null);
  const [printId, setPrintId] = useState(0);
  const [posting, setPosting] = useState(false);

  const size = Math.max(26, Math.min(44, Math.floor((Math.min(window.innerWidth, 620) - 60) / W)));
  const t = TOOLS[tool] ?? TOOLS[0];
  const offsets = useMemo(() => (t ? shapeOffsets(t.kind, t.size, rot) : []), [t, rot]);
  const sheet = printRun(W, H, pressed, pressed.map((_, i) => i));
  const check = checkDesign(W, H, pressed);

  const stampAt = (i: number) => {
    sfx.unlockAudio();
    const cells = placeShape(W, H, offsets, i % W, Math.floor(i / W));
    setPressed((p) => [...p, { ink, cells }]);
    setFreshCells(new Set(cells));
    setPrintId((n) => n + 1);
    sfx.thunk(pressed.length);
  };

  const proofFrom = (): ProofDef => {
    const rng = makeRng(`maker:${pressed.length}:${title}:${pressed.map((s) => s.cells.join('.')).join('|')}`);
    const rack = shuffled(rng, pressed.map((_, i) => i));
    return {
      day: 0,
      name: title.trim() || 'Your proof',
      level: Math.min(6, Math.max(1, pressed.length - 3)),
      w: W,
      h: H,
      stamps: rack.map((k) => pressed[k] ?? { ink: 0, cells: [] }),
      target: sheet,
      decoys: 0,
      twins: new Set(pressed.map((s) => s.ink)).size < pressed.length,
    };
  };

  const post = () => {
    if (!check.ok || posting) return;
    setPosting(true);
    api
      .publish({ title: title.trim() || 'Untitled proof', w: W, h: H, pressed })
      .then((r) => toast(r.message))
      .catch(() => toast('Could not post right now'))
      .finally(() => setPosting(false));
  };

  return (
    <div className="maker">
      <p className="status">
        Pick a shape and an ink, then tap the sheet to stamp. Your stamps print in the order you press them, and that order becomes the puzzle.
      </p>
      <div className="maker-bench">
        <Sheet
          w={W}
          h={H}
          cells={sheet}
          size={size}
          label="Your design"
          tone="press"
          slug={`${pressed.length} STAMPS`}
          printId={printId}
          fresh={freshCells}
          onCell={stampAt}
        />
      </div>

      <div className="tools" role="group" aria-label="Shapes">
        {TOOLS.map((tl, i) => (
          <button key={tl.kind} type="button" className={i === tool ? 'tool on' : 'tool'} onClick={() => setTool(i)} aria-label={tl.label}>
            <ToolIcon offsets={shapeOffsets(tl.kind, tl.size, i === tool ? rot : 0)} hex={INKS[ink]?.hex ?? '#000'} />
            <span>{tl.label}</span>
          </button>
        ))}
        <button type="button" className="tool rotate" onClick={() => setRot((r) => (r + 1) % 4)} aria-label="Rotate shape">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M20 12a8 8 0 1 1-2.3-5.6" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <path d="M20 4v5h-5" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>Turn</span>
        </button>
      </div>

      <div className="inks" role="group" aria-label="Inks">
        {INKS.map((k, i) => (
          <button key={k.hex} type="button" className={i === ink ? 'inkpot on' : 'inkpot'} style={{ background: k.hex }} onClick={() => setInk(i)} aria-label={k.name} />
        ))}
      </div>

      {pressed.length > 0 && (
        <div className="pressed-list" aria-label="Stamps so far">
          {pressed.map((s, i) => (
            <span key={i} className="pressed-chip">
              <small>{i + 1}</small>
              <Footprint w={W} h={H} stamp={s} px={3} />
            </span>
          ))}
        </div>
      )}

      <p className={check.ok ? (check.ways === 1 ? 'check good' : 'check') : 'check warn'}>{pressed.length === 0 ? 'Start stamping. Overlap your stamps: that is what makes the order hard to find.' : check.message}</p>

      <label className="title-field">
        <span>Title</span>
        <input value={title} maxLength={40} placeholder="e.g. Harbour at Dusk" onChange={(e) => setTitle(e.target.value)} />
      </label>

      <div className="controls">
        <div className="ctl-left">
          <button type="button" className="link-btn" onClick={() => setPressed((p) => p.slice(0, -1))} disabled={pressed.length === 0}>
            Undo
          </button>
          <button type="button" className="link-btn" onClick={() => setPressed([])} disabled={pressed.length === 0}>
            Clear
          </button>
        </div>
        <button type="button" className="btn" onClick={() => onTest(proofFrom())} disabled={!check.ok}>
          Test it
        </button>
        <button type="button" className="print-btn" onClick={post} disabled={!check.ok || posting}>
          Post it
        </button>
      </div>
      {PREVIEW && <p className="hint">Preview: posting is switched off here. On Reddit, "Post it" turns your design into a new post that anyone can solve.</p>}
    </div>
  );
}

function ToolIcon({ offsets, hex }: { offsets: [number, number][]; hex: string }) {
  const w = Math.max(...offsets.map((p) => p[0])) + 1;
  const h = Math.max(...offsets.map((p) => p[1])) + 1;
  const n = Math.max(w, h);
  return (
    <svg width={30} height={30} viewBox={`-0.5 -0.5 ${n + 1} ${n + 1}`} aria-hidden="true">
      {offsets.map(([x, y]) => (
        <rect key={`${x},${y}`} x={x + (n - w) / 2} y={y + (n - h) / 2} width={0.9} height={0.9} rx={0.15} fill={hex} />
      ))}
    </svg>
  );
}
