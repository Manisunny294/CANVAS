import { CanvasApp } from './canvas.js';
import { SocketClient } from './websocket.js';

const canvasEl = document.getElementById('canvas');
const colorEl = document.getElementById('color');
const widthEl = document.getElementById('width');
const undoBtn = document.getElementById('undo');
const redoBtn = document.getElementById('redo');
const statusEl = document.getElementById('status');

const app = new CanvasApp(canvasEl, { color: colorEl.value, width: parseInt(widthEl.value) });

// expose app instance globally for websocket to hook into
window.appInstance = app;

const socketClient = new SocketClient({
  onConnect: ()=> statusEl.textContent = 'Connected',
  onDisconnect: ()=> statusEl.textContent = 'Disconnected',
  onInit: (oplog)=> {
    // set initial log and render
    app.setOpLog(oplog);
  },
  onOpApplied: (op)=> {
    app.pushOp(op);
  },
  onUndoApplied: (opId)=> {
    app.applyUndo(opId);
  },
  onRedoApplied: (opId)=> {
    app.applyRedo(opId);
  },
  onRemoteCursor: (userId, x,y, color)=> {
    app.updateCursor(userId, x,y, color);
  },
  onRemoteChunk: (chunk)=> {
    app.drawRemoteChunk(chunk);
  }
});

// Wire UI controls
colorEl.addEventListener('change', e=> app.setColor(e.target.value));
widthEl.addEventListener('input', e=> app.setWidth(parseInt(e.target.value)));
undoBtn.addEventListener('click', ()=> socketClient.sendUndo());
redoBtn.addEventListener('click', ()=> socketClient.sendRedo());

// connect after setup
socketClient.connect();
