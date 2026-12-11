# Sculpt Coach

A personal training plan, workout log, food log and progress tracker. It's an installable web app (PWA).
All data stays on the device (browser localStorage). There's no account and no server.

## Files
- `index.html`: the whole app
- `sw.js`: service worker (offline support and workout reminders)
- `manifest.webmanifest` and `icons/`: what makes it installable

## Updating
After changing any file, bump `VERSION` in `sw.js` (`v1` → `v2` …) so installed copies pick up the change.

## AI features
The coach chat and meal photo estimate are switched off (`const AI=false` in `index.html`).
They need a model API behind a small backend before they can be turned back on.
