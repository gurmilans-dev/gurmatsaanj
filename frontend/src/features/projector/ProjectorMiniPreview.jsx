import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import ProjectorDisplaySetup from './ProjectorDisplaySetup';
import './ProjectorMiniPreview.css';

export function ProjectorPreviewFrame({ viewport = { width: 1280, height: 720 } }) {
  const ref = useRef(null);
  const [width, setWidth] = useState(292);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () => {
      const next = element.getBoundingClientRect().width;
      if (next > 0) setWidth(next);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="proj-mini-frame" ref={ref} style={{ aspectRatio: `${viewport.width} / ${viewport.height}` }}>
      <iframe src="/projector?preview=1" title="Projector output preview" tabIndex={-1}
        style={{ width: viewport.width, height: viewport.height, transform: `scale(${width / viewport.width})` }} />
    </div>
  );
}

function startsCollapsed() {
  return typeof window !== 'undefined' && (window.innerWidth || 1200) < 769;
}

// One passive preview survives reader/search navigation in Layout. It renders
// the actual output route at the output window's viewport, including images,
// QR, themes and blank/emergency states. Clicking it never steals focus.
export default function ProjectorMiniPreview({ docked = false, onExpandedChange }) {
  const { projectorWindowState, projectorWindowOpen, openProjector, stopProjector, selectedShabad, activeLine } = useApp();
  const [collapsed, setCollapsed] = useState(startsCollapsed);
  const [setupOpen, setSetupOpen] = useState(false);
  useEffect(() => { onExpandedChange?.(!collapsed); }, [collapsed, onExpandedChange]);
  useEffect(() => { if (projectorWindowState?.phase === 'setup') { setCollapsed(false); setSetupOpen(true); } }, [projectorWindowState?.phase]);
  if (collapsed) return (
    <button type="button" className="proj-mini-bubble" onClick={() => setCollapsed(false)} aria-label="Show projector preview" title="Show projector preview">
      <ProjectorGlyph />
      {projectorWindowOpen && <span className="proj-mini-bubble-dot" aria-hidden="true" />}
    </button>
  );
  const count = selectedShabad?.verses?.length || 0;
  return (
    <aside className={`proj-mini${docked ? ' proj-mini-docked' : ''}`} aria-label="Projector preview and output controls">
      <header className="proj-mini-head">
        <span><ProjectorGlyph /> <strong>Projector preview</strong></span>
        <button type="button" className="proj-mini-collapse" onClick={() => setCollapsed(true)} aria-label="Minimize projector preview" title="Minimize preview">−</button>
      </header>
      <ProjectorPreviewFrame viewport={projectorWindowState?.viewport} />
      <div className="proj-mini-foot">
        <span>{projectorWindowOpen ? (projectorWindowState?.placement === 'manual' ? 'Move output to projector' : 'Output window open') : 'Preview · output closed'}</span>
        {count > 0 && <span>Line {Math.max(0, activeLine?.index ?? 0) + 1} / {count}</span>}
      </div>
      <div className="proj-mini-actions">
        <button type="button" className="btn btn-secondary btn-sm" aria-expanded={setupOpen} onClick={() => setSetupOpen(value => !value)}>Displays &amp; setup</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => projectorWindowOpen ? stopProjector?.() : openProjector?.({ manual: true })}>
          {projectorWindowOpen ? 'Close output' : 'Open output'}
        </button>
      </div>
      {setupOpen && <div className="proj-mini-setup"><ProjectorDisplaySetup /></div>}
    </aside>
  );
}

function ProjectorGlyph() {
  return <svg viewBox="0 0 22 16" width="16" height="12" aria-hidden="true"><rect x="1" y="1" width="20" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" /><circle cx="15" cy="6" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M5 15h12M7 12v3m8-3v3" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>;
}
