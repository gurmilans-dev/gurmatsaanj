const WINDOW_NAME = 'saanj-kirtan-projector';
const screenId = (screen) => [screen.left ?? screen.availLeft ?? 0, screen.top ?? screen.availTop ?? 0, screen.width, screen.height].join(':');

export const initialProjectorWindowState = {
  windowOpen: false, phase: 'idle', placement: '', screens: [], selectedId: '',
  message: 'Keep the controls on this laptop. Open the output on your projector.',
  viewport: { width: 1280, height: 720 },
};

// Display permission is requested only by Find displays. Opening remains a
// separate synchronous click, so a permission dialog cannot consume its popup
// activation. Reading/navigating never opens or focuses an output window.
export function createProjectorWindowController(host, report) {
  let state = { ...initialProjectorWindowState };
  let output = null;
  let details = null;
  let timer = null;
  let generation = 0;
  const update = (patch) => { state = { ...state, ...patch }; report(state); };
  const restoreOperatorFocus = () => { try { host.focus(); } catch { /* best effort */ } };
  const mobile = () => Boolean(host.navigator?.standalone || host.navigator?.userAgentData?.mobile ||
    ((host.navigator?.maxTouchPoints || 0) > 0 && host.innerWidth <= 768));
  const clearTimer = () => { if (timer != null) clearInterval(timer); timer = null; };
  const stop = () => {
    try { output?.close(); } catch { /* already closed */ }
    output = null;
    clearTimer();
    update({ windowOpen: false, message: 'Output closed. Your reader and preview stay here.' });
  };
  const readViewport = () => {
    try {
      const width = output?.innerWidth;
      const height = output?.innerHeight;
      if (width > 0 && height > 0 && (width !== state.viewport.width || height !== state.viewport.height)) {
        update({ viewport: { width, height } });
      }
      const target = state.screens.find(screen => screen.id === state.selectedId && !screen.current);
      if (target && Number.isFinite(output?.screenX) && Number.isFinite(output?.screenY) && output.outerWidth > 0 && output.outerHeight > 0) {
        const x = output.screenX + output.outerWidth / 2;
        const y = output.screenY + output.outerHeight / 2;
        const placed = x >= target.left && x < target.left + target.width && y >= target.top && y < target.top + target.height;
        const placement = placed ? 'placed' : 'manual';
        if (placement !== state.placement) update({ placement, message: placed ?
          `Output is on ${target.label}. Choose Full screen there; keep using the reader on this laptop.` :
          'The browser left the output on another display. Drag it onto the projector, then choose Full screen there.' });
      }
    } catch { /* window loading or no longer accessible */ }
  };
  const refreshScreens = () => {
    const available = Array.from(details?.screens || []);
    const currentId = details?.currentScreen ? screenId(details.currentScreen) : '';
    const screens = available.map((screen, index) => ({
      id: screenId(screen), label: screen.label || `Display ${index + 1}`,
      current: screenId(screen) === currentId, internal: Boolean(screen.isInternal),
      left: screen.availLeft ?? screen.left ?? 0, top: screen.availTop ?? screen.top ?? 0,
      width: screen.availWidth || screen.width, height: screen.availHeight || screen.height,
    }));
    const disconnected = state.selectedId && !screens.some(screen => screen.id === state.selectedId);
    if (disconnected && output && !output.closed) stop();
    const targets = screens.filter(screen => !screen.current);
    const selectedId = targets.some(screen => screen.id === state.selectedId) ? state.selectedId :
      (targets.find(screen => !screen.internal) || targets[0])?.id || '';
    update({ screens, selectedId,
      phase: disconnected ? 'disconnected' : targets.length ? 'ready' : 'single-screen',
      message: disconnected ? 'Projector disconnected. Reconnect it, then open the output again.' :
        targets.length ? 'Choose the projector display below. Your reader stays on this laptop.' :
          'Only one display is available. Connect the projector and choose Windows + P → Extend, then find displays again.',
    });
  };
  const detachDetails = () => {
    details?.removeEventListener?.('screenschange', refreshScreens);
    details?.removeEventListener?.('currentscreenchange', refreshScreens);
    details = null;
  };

  return {
    async findDisplays() {
      const request = ++generation;
      if (mobile()) {
        update({ phase: 'mobile', message: 'Open Gurmat Saanj on your laptop to connect a projector.' });
        return;
      }
      if (typeof host.getScreenDetails !== 'function') {
        update({ phase: 'manual', message: 'Automatic display selection is unavailable. Open the output, drag it onto the projector, then choose Full screen there.' });
        return;
      }
      update({ phase: 'discovering', message: 'Checking connected displays…' });
      try {
        const next = await host.getScreenDetails();
        if (request !== generation) return;
        detachDetails();
        details = next;
        details.addEventListener?.('screenschange', refreshScreens);
        details.addEventListener?.('currentscreenchange', refreshScreens);
        refreshScreens();
      } catch {
        if (request !== generation) return;
        detachDetails();
        update({ phase: 'manual', screens: [], selectedId: '', message: 'Display access was not granted. You can still open the output and drag it onto the projector manually.' });
      }
    },
    selectDisplay(id) {
      if (state.windowOpen || !state.screens.some(screen => screen.id === id && !screen.current)) return;
      update({ selectedId: id });
    },
    open({ manual = false, fallback = false } = {}) {
      if (output && !output.closed) return output;
      // Legacy callers on search/reader navigation only keep an existing
      // output alive. The operator explicitly starts presentation once.
      if (!manual) return null;
      if (mobile()) {
        update({ phase: 'mobile', message: 'Use the laptop to open the projector output.' });
        return null;
      }
      if (['idle', 'setup'].includes(state.phase) && !fallback) {
        update({ phase: 'setup', message: 'Choose Displays & setup → Find displays, then open on your projector. Manual placement is available there too.' });
        return null;
      }
      if (state.phase === 'single-screen' || state.phase === 'discovering') return null;
      const target = state.screens.find(screen => screen.id === state.selectedId && !screen.current);
      if (details && !target) {
        update({ phase: 'single-screen', message: 'No separate projector display is available. Reconnect it and choose Windows + P → Extend.' });
        return null;
      }
      const current = host.screen || {};
      const width = target?.width || Math.min(960, Math.round((current.availWidth || 1280) * 0.8));
      const height = target?.height || Math.min(640, Math.round((current.availHeight || 800) * 0.8));
      const left = target?.left ?? ((current.availLeft || 0) + Math.round(((current.availWidth || 1280) - width) / 2));
      const top = target?.top ?? ((current.availTop || 0) + Math.round(((current.availHeight || 800) - height) / 2));
      let win = null;
      try {
        win = host.open('/projector', WINDOW_NAME,
          `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=no`);
      } catch { /* treat a browser policy exception like a blocked popup */ }
      if (!win) {
        update({ phase: 'blocked', windowOpen: false, message: 'The output window was blocked. Allow this site to open a popup, then try again.' });
        return null;
      }
      output = win;
      if (target) {
        try { win.moveTo?.(left, top); win.resizeTo?.(width, height); } catch { /* manual placement remains available */ }
      }
      update({ windowOpen: true, phase: target ? 'ready' : 'manual', placement: target ? 'requested' : 'unverified',
        message: target ? `Opening output on ${target.label}. Choose Full screen there, then return to the laptop.` :
          'Drag the output window onto the projector, choose Full screen there, then return to the laptop.',
      });
      try { win.blur(); } catch { /* browser decides focus */ }
      restoreOperatorFocus();
      readViewport();
      clearTimer();
      timer = setInterval(() => {
        if (!output || output.closed) { output = null; clearTimer(); update({ windowOpen: false, message: 'Output window closed. Open it again when ready.' }); }
        else readViewport();
      }, 1000);
      return win;
    },
    focus() { if (output && !output.closed) { try { output.focus(); } catch { /* optional */ } return output; } return null; },
    stop,
    dispose() { generation += 1; detachDetails(); clearTimer(); },
  };
}
