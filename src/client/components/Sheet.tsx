import type { CSSProperties, ReactNode } from 'react';
import { INKS, type Stamp } from '../../shared/overprint';

const inkHex = (i: number): string => INKS[i]?.hex ?? '#888';

/** Tiny registration drift per ink, like a real riso: a fraction of a pixel. */
const drift = (ink: number): string => {
  const dx = ((ink * 7) % 3) - 1;
  const dy = ((ink * 5) % 3) - 1;
  return `translate(${dx * 0.6}px, ${dy * 0.6}px)`;
};

type SheetProps = {
  w: number;
  h: number;
  cells: readonly number[];
  size: number;
  label: string;
  slug?: string;
  inks?: readonly number[];
  spotlight?: ReadonlySet<number> | null;
  marks?: readonly boolean[] | null;
  printId?: number;
  fresh?: ReadonlySet<number> | null;
  stale?: boolean;
  shine?: boolean;
  tone?: 'proof' | 'press';
  overlay?: ReactNode;
  onCell?: (i: number) => void;
};

export function Sheet(props: SheetProps) {
  const { w, cells, size, spotlight, marks, fresh } = props;
  const style: CSSProperties & { '--s': string } = { '--s': `${size}px`, gridTemplateColumns: `repeat(${w}, ${size}px)` };
  const cls = ['sheet', props.tone === 'press' ? 'press' : 'proof', props.stale ? 'stale' : '', props.shine ? 'shine' : '', spotlight ? 'spot' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <figure className="sheet-wrap">
      <figcaption className="sheet-label">{props.label}</figcaption>
      <div className="crop">
        <i className="cm tl" />
        <i className="cm tr" />
        <i className="cm bl" />
        <i className="cm br" />
        <div className={cls} style={style}>
          {cells.map((v, i) => {
            const lit = spotlight?.has(i) ?? false;
            const cellCls = ['cell', lit ? 'lit' : '', marks?.[i] ? 'bad' : '', props.onCell ? 'tap' : ''].filter(Boolean).join(' ');
            const ink =
              v >= 0 ? (
                <i
                  key={`${i}-${props.printId ?? 0}-${v}`}
                  className={fresh?.has(i) ? 'ink fresh' : 'ink'}
                  style={{ background: inkHex(v), transform: drift(v) }}
                />
              ) : null;
            return props.onCell ? (
              <button key={i} type="button" className={cellCls} onClick={() => props.onCell?.(i)} aria-label={`square ${(i % w) + 1}, ${Math.floor(i / w) + 1}`}>
                {ink}
              </button>
            ) : (
              <div key={i} className={cellCls}>
                {ink}
              </div>
            );
          })}
          {props.overlay}
        </div>
      </div>
      {(props.slug || props.inks) && (
        <div className="slug">
          {props.inks && (
            <span className="colorbar" aria-hidden="true">
              {props.inks.map((k) => (
                <i key={k} style={{ background: inkHex(k) }} />
              ))}
            </span>
          )}
          {props.slug && <span>{props.slug}</span>}
        </div>
      )}
    </figure>
  );
}

/** Footprint of one stamp on a miniature sheet. */
export function Footprint({ w, h, stamp, px }: { w: number; h: number; stamp: Stamp; px: number }) {
  const on = new Set(stamp.cells);
  const rects: ReactNode[] = [];
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const y = Math.floor(i / w);
    rects.push(
      <rect key={i} x={x + 0.08} y={y + 0.08} width={0.84} height={0.84} rx={0.12} fill={on.has(i) ? inkHex(stamp.ink) : 'rgba(40,30,20,0.09)'} />
    );
  }
  return (
    <svg className="foot" width={w * px} height={h * px} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {rects}
    </svg>
  );
}

/** A small finished print (for the drying line and the feed card). */
export function Thumb({ w, h, cells, px }: { w: number; h: number; cells: readonly number[]; px: number }) {
  return (
    <svg className="thumb" width={w * px} height={h * px} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <rect x={0} y={0} width={w} height={h} fill="#fbf6ea" />
      {cells.map((v, i) =>
        v >= 0 ? <rect key={i} x={i % w} y={Math.floor(i / w)} width={1.02} height={1.02} fill={inkHex(v)} /> : null
      )}
    </svg>
  );
}

/** The rubber stamp coming down onto the press bed. */
export function PressBlock({ w, stamp, size, step }: { w: number; stamp: Stamp; size: number; step: number }) {
  const xs = stamp.cells.map((c) => c % w);
  const ys = stamp.cells.map((c) => Math.floor(c / w));
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const x1 = Math.max(...xs);
  const y1 = Math.max(...ys);
  const style: CSSProperties = {
    left: x0 * size - 6,
    top: y0 * size - 6,
    width: (x1 - x0 + 1) * size + 12,
    height: (y1 - y0 + 1) * size + 12,
  };
  return (
    <div key={step} className="press-block" style={style} aria-hidden="true">
      <div className="block-wood" />
      {stamp.cells.map((c) => (
        <i
          key={c}
          className="rubber"
          style={{
            left: (c % w - x0) * size + 6,
            top: (Math.floor(c / w) - y0) * size + 6,
            width: size,
            height: size,
            background: inkHex(stamp.ink),
          }}
        />
      ))}
    </div>
  );
}

