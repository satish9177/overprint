import { tutorialProof } from '../../shared/overprint';
import { Thumb } from './Sheet';

export function Help({ onClose }: { onClose: () => void }) {
  const t = tutorialProof();
  return (
    <div className="sheet-backdrop" role="dialog" aria-label="How to play">
      <div className="card help">
        <button type="button" className="card-x" onClick={onClose} aria-label="Close">
          ×
        </button>
        <h2 className="headline small">How to play</h2>
        <ol className="rules">
          <li>
            <b>The proof</b> is a finished print. Every stamp in the rack prints in one fixed spot, and a later stamp covers whatever is under it.
          </li>
          <li>
            <b>Plan the run.</b> Tap stamps to fill the run slots in press order. Hold a stamp to light up where it prints on the proof.
          </li>
          <li>
            <b>Print.</b> The stamps come down one after another. If your print doesn't match the proof, rearrange and print again. Fewer prints is better.
          </li>
          <li>
            <b>Work backwards.</b> A stamp you can see all of was pressed late. Take it away in your head and look again.
          </li>
        </ol>
        <div className="help-example">
          <Thumb w={t.w} h={t.h} cells={t.target} px={14} />
          <p>Here the pink bar covers the blue block, so blue was pressed first.</p>
        </div>
        <p className="fineprint">
          From Wednesday, <b>twin inks</b> mean two stamps share a colour. On Friday and Saturday one stamp is a <b>decoy</b> that is not in the proof at all. A new proof every day at midnight UTC.
        </p>
        <button type="button" className="btn primary wide" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}
