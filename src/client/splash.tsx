import '@fontsource-variable/archivo/wdth.css';
import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState, type MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { InitResponse } from '../shared/api';
import { LEVEL_LABEL } from '../shared/overprint';
import { Thumb } from './components/Sheet';
import { api } from './lib/api';
import { plural } from './lib/util';

export const Splash = () => {
  const [data, setData] = useState<InitResponse | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .init()
      .then((d) => {
        if (alive) setData(d);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const open = (e: MouseEvent<HTMLButtonElement>) => {
    try {
      requestExpandedMode(e.nativeEvent, 'game');
    } catch {
      window.location.href = 'game.html';
    }
  };

  const p = data?.proof;
  const solved = data?.me ?? null;
  const players = data?.stats.players ?? 0;
  const px = p ? Math.floor(132 / p.w) : 18;

  return (
    <div className="splash">
      <h1 className="wordmark big" aria-label="Overprint">
        <span className="wm-a" aria-hidden="true">OVERPRINT</span>
        <span className="wm-b" aria-hidden="true">OVERPRINT</span>
      </h1>
      <p className="tagline">Find the order the stamps were pressed.</p>
      <div className="splash-row">
        <div className="splash-proof">
          {p ? <Thumb w={p.w} h={p.h} cells={p.target} px={px} /> : <div className="splash-blank" />}
          <span className="splash-slug">PROOF {p ? `#${p.day}` : ''}</span>
        </div>
        <div className="splash-info">
          {p ? (
            <>
              <p className="splash-day">
                {data?.kind === 'player' ? 'Player proof' : data?.weekday} · <span className="splash-level">{LEVEL_LABEL[p.level] ?? ''}</span>
              </p>
              <p className="splash-name">{p.name}</p>
              <p className="splash-stat">
                {plural(p.stamps.length, 'stamp')}
                {p.decoys > 0 ? ' · 1 decoy' : ''}
                {p.twins ? ' · twin inks' : ''}
              </p>
              <p className="splash-stat">
                {solved
                  ? `You matched it in ${plural(solved.runs, 'print')}.`
                  : players > 0
                    ? `${plural(players, 'printer')} matched it so far`
                    : 'Be the first on the drying line'}
              </p>
            </>
          ) : (
            <p className="splash-day">Inking the rollers…</p>
          )}
        </div>
      </div>
      <button type="button" className="print-btn splash-btn" onClick={open}>
        {solved ? 'See results' : 'Start printing'}
      </button>
    </div>
  );
};

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
}
