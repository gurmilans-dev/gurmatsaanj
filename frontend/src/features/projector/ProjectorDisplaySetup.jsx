import { useId } from 'react';
import { useApp } from '../../context/AppContext';
import './ProjectorDisplaySetup.css';

export default function ProjectorDisplaySetup() {
  const { projectorWindowState, findProjectorDisplays, selectProjectorDisplay, openProjector, stopProjector } = useApp();
  const id = useId();
  const state = projectorWindowState;
  if (!state) return null;
  const targets = state.screens.filter(screen => !screen.current);
  return (
    <section className="projector-display-setup" aria-label="Laptop and projector setup">
      <div className="projector-display-map" aria-label="Laptop controls and separate projector output">
        <span><strong>This laptop</strong><small>Full reader + small preview</small></span>
        <span aria-hidden="true">→</span>
        <span><strong>Projector</strong><small>Audience output only</small></span>
      </div>
      <p className="projector-extend-help">Keep this window on the laptop. On Windows, press <kbd>Windows</kbd> + <kbd>P</kbd> and choose <strong>Extend</strong>.</p>
      <div className="projector-display-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={findProjectorDisplays} disabled={state.phase === 'discovering' || state.windowOpen}>
          {state.phase === 'discovering' ? 'Finding…' : 'Find displays'}
        </button>
        {targets.length > 0 && <label className="projector-display-select" htmlFor={id}>
          <span>Projector display</span>
          <select id={id} value={state.selectedId} onChange={event => selectProjectorDisplay(event.target.value)} disabled={state.windowOpen}>
            {targets.map(screen => <option key={screen.id} value={screen.id}>{screen.label} · {screen.width} × {screen.height}</option>)}
          </select>
        </label>}
        {state.windowOpen ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={stopProjector}>Close output</button>
        ) : (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openProjector({ manual: true, fallback: !state.selectedId })} disabled={['single-screen', 'discovering', 'mobile'].includes(state.phase)}>
            {state.selectedId ? 'Open on projector' : 'Open output manually'}
          </button>
        )}
      </div>
      <p className="projector-display-message" role="status">{state.message}</p>
    </section>
  );
}
