**Laptop presenter view, 7 November 2026.** The operator keeps the complete Shabad, Katha, Ang or Bani reader on the laptop. A separate `/projector` window carries the audience output. A small, collapsible preview remains available across search/reader navigation; desktop reader layouts reserve space beside it rather than placing it over the Pangtis.

Use this setup:

1. Connect the projector and choose **Windows + P → Extend**. Duplicate mode shows the same desktop on both screens; a web app cannot override that OS setting. [Microsoft display guidance](https://support.microsoft.com/en-us/windows/hardware/display-graphics/how-to-use-multiple-monitors-in-windows).
2. Keep the main app on the laptop. Open **Displays & setup** in the preview, then choose **Find displays**. Display discovery requests browser permission only after this explicit action.
3. Select the projector and choose **Open on projector**. The current operator display is excluded from the selector. Screens to the left/above the laptop retain their negative coordinates.
4. Click **Full screen** in the output window. It attempts to return focus to the laptop afterward. The laptop reader and its microphone controls remain available.
5. Use **Close output** when finished. Minimizing the preview only hides the thumbnail; it does not stop the output.

If the browser cannot discover displays or permission is declined, use **Open output manually**, drag the new window onto the projector and choose **Full screen** there. F11 is the fallback if the fullscreen request fails. A single detected display prompts for Extend mode instead of opening an output over the laptop.

Display discovery and output opening are separate clicks so waiting for a permission prompt cannot consume the popup's activation. The existing named output window is reused, with best-effort placement and a geometry check that warns if the browser leaves it elsewhere. Browser/OS focus and placement remain subject to their policies. [Window Management API](https://developer.mozilla.org/en-US/docs/Web/API/Window_Management_API/Using), [display permission](https://developer.mozilla.org/en-US/docs/Web/API/Window/getScreenDetails).

Navigation and automatic Shabad/Ang changes only retain an existing output window; they never create or focus a new one. Explicit output buttons start setup or open the chosen output. Closing or disconnecting the external display is tracked. If the selected display disappears, only the app-owned output window is closed; the main reader remains intact. Desktop installed apps can use this workflow; mobile users retain a collapsed preview and are directed to a laptop for projection.

The thumbnail loads `/projector?preview=1` in a passive iframe outside `AppProvider`, using the same renderer, BroadcastChannel/localStorage synchronization, themes, translations, backgrounds, images, QR and emergency states as the output. It renders at the output window's CSS viewport and scales down. Preview mode requests neither wake lock nor fullscreen, displays no window controls, and never acknowledges an audience-display commit in recognition diagnostics. Only the real output sends those acknowledgements. Projector payload and remote/follow interfaces are unchanged.

Verification:

- Frontend tests: **220 passed**, including 14 window-controller tests, two preview tests, two presenter-layout tests, and three additional output/observability tests.
- Production build: passed, with the existing large-chunk warning.
- Existing recognition, reader-transition, and projector acknowledgement tests pass.
- No backend behavior, matching thresholds, semantic artifacts, Windows display settings, or browser permissions were changed by automation.

**Physical two-display and browser visual verification remain incomplete.** Browser inventory returned `The browser access host is unavailable`. The tests simulate display APIs and React rendering; they cannot prove HDMI placement, fullscreen retention, focus behavior, or mobile/dark-mode appearance on real hardware.

Before a live session, connect the actual projector, follow the steps above, and verify that the projector shows only the output while the laptop retains the full reader and preview. Change Pangtis and readers, test image/blank/emergency output, minimize the preview, then unplug/reconnect the projector. Check the manual-placement fallback if the browser ignores display positioning.
