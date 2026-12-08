// node scripts/check-proofs.ts [from] [to] [show]
import { generateProof, levelForDay, printRun, sameSheet, solve, weekdayOfDay, INKS } from '../src/shared/overprint.ts';
const from = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? 14), show = Number(process.argv[4] ?? 3);
let worst = 0;
for (let day = from; day <= to; day++) {
  const t0 = performance.now();
  const p = generateProof(day);
  const ms = performance.now() - t0; worst = Math.max(worst, ms);
  const ok = sameSheet(printRun(p.w, p.h, p.stamps, p.solution), p.target);
  const re = solve(p.w, p.h, p.stamps, p.target, 5);
  console.log(`#${day} ${weekdayOfDay(day).slice(0,3)} L${levelForDay(day)} "${p.name}" ${p.w}x${p.h} stamps=${p.stamps.length} decoys=${p.decoys} twins=${p.twins} ways=${re.ways} branch=${p.branch} ok=${ok} run=${p.solution.length} ${ms.toFixed(0)}ms`);
  if (day - from < show) {
    const ch = 'PBYGOVTRK';
    for (let y = 0; y < p.h; y++) console.log('   ' + p.target.slice(y*p.w, (y+1)*p.w).map(v => v < 0 ? '.' : ch[v]).join(' '));
  }
}
console.log('worst ms', worst.toFixed(0), 'inks', INKS.length);
