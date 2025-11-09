# Collaborative Canvas - Minimal Working Repo

## Quick start

Requires Node.js (16+).

```bash
cd collaborative-canvas
npm install
npm start
```

Open two browser windows at `http://localhost:3000` and draw — you'll see real-time strokes and cursors.
Use Undo/Redo buttons (global undo/redo).

## Project structure
- client/: static client files (index.html, style.css, client scripts)
- server/: Node.js server (Express + Socket.io)
- package.json: start script runs `node server/server.js`

## Notes
- This is a minimal demo focusing on real-time strokes, cursor sync, and a basic global undo/redo (last-op undo).
- The server keeps an in-memory operation log (`opLog`) with `alive` flags; undo/redo toggles alive.
- Clients replay the opLog to rebuild canvas when needed (on undo/redo and on initial join).
- Not production hardened (no persistence, no auth).
