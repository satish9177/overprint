import { describe, expect, it } from 'vitest';
import {
  checkDesign,
  generateProof,
  levelForDay,
  printRun,
  sameSheet,
  solve,
  tutorialProof,
  type Stamp,
} from '../../shared/overprint';

describe('overprint core', () => {
  it('a later stamp covers an earlier one', () => {
    const a: Stamp = { ink: 0, cells: [0, 1] };
    const b: Stamp = { ink: 1, cells: [1, 2] };
    expect(printRun(3, 1, [a, b], [0, 1])).toEqual([0, 1, 1]);
    expect(printRun(3, 1, [a, b], [1, 0])).toEqual([0, 0, 1]);
  });

  it('the solver finds the only order for an overlap', () => {
    const a: Stamp = { ink: 0, cells: [0, 1] };
    const b: Stamp = { ink: 1, cells: [1, 2] };
    const target = printRun(3, 1, [a, b], [0, 1]);
    const s = solve(3, 1, [a, b], target);
    expect(s.ways).toBe(1);
    expect(s.first).toEqual([0, 1]);
  });

  it('stamps that do not touch can go in any order', () => {
    const a: Stamp = { ink: 0, cells: [0] };
    const b: Stamp = { ink: 1, cells: [2] };
    expect(solve(3, 1, [a, b], printRun(3, 1, [a, b], [0, 1])).ways).toBe(2);
  });

  it('the warm-up has one answer', () => {
    const t = tutorialProof();
    expect(solve(t.w, t.h, t.stamps, t.target).ways).toBe(1);
    expect(sameSheet(printRun(t.w, t.h, t.stamps, t.solution), t.target)).toBe(true);
  });

  it('daily proofs have exactly one correct run and never use the decoy', () => {
    for (let day = 1; day <= 45; day++) {
      const p = generateProof(day);
      expect(sameSheet(printRun(p.w, p.h, p.stamps, p.solution), p.target)).toBe(true);
      expect(solve(p.w, p.h, p.stamps, p.target, 5).ways).toBe(1);
      expect(p.solution.length).toBe(p.stamps.length - p.decoys);
    }
  });

  it('the same day always gives the same proof', () => {
    expect(generateProof(9).target).toEqual(generateProof(9).target);
  });

  it('difficulty follows the week', () => {
    expect(levelForDay(7)).toBe(1); // Monday 14 Dec 2026
    expect(levelForDay(5)).toBe(6); // Saturday 12 Dec 2026
  });

  it('rejects a design with a hidden stamp', () => {
    const big: Stamp = { ink: 0, cells: [0, 1, 2, 3] };
    const small: Stamp = { ink: 1, cells: [1] };
    const res = checkDesign(4, 1, [small, big, { ink: 2, cells: [0] }, { ink: 3, cells: [3] }]);
    expect(res.ok).toBe(false);
    expect(res.hidden).toContain(0);
  });
});
