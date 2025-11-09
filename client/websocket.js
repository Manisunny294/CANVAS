// client/websocket.js - minimal socket.io client wrapper
export class SocketClient {
  constructor(handlers={}) {
    this.handlers = handlers;
    this.socket = null;
    this.userId = 'u-' + Math.random().toString(36).slice(2,8);
    this.color = '#'+Math.floor(Math.random()*16777215).toString(16);
  }

  connect(){
    this.socket = io();

    this.socket.on('connect', ()=> {
      if (this.handlers.onConnect) this.handlers.onConnect();
      // join default room
      this.socket.emit('join', { roomId:'main', userId:this.userId, color:this.color });
    });

    this.socket.on('disconnect', ()=> {
      if (this.handlers.onDisconnect) this.handlers.onDisconnect();
    });

    this.socket.on('init', (oplog)=> {
      if (this.handlers.onInit) this.handlers.onInit(oplog);
    });

    this.socket.on('op_applied', (op)=> {
      if (this.handlers.onOpApplied) this.handlers.onOpApplied(op);
    });

    this.socket.on('undo_applied', ({opId})=> {
      if (this.handlers.onUndoApplied) this.handlers.onUndoApplied(opId);
    });

    this.socket.on('redo_applied', ({opId})=> {
      if (this.handlers.onRedoApplied) this.handlers.onRedoApplied(opId);
    });

    this.socket.on('remote_chunk', (chunk)=> {
      if (this.handlers.onRemoteChunk) this.handlers.onRemoteChunk(chunk);
    });

    this.socket.on('cursor', ({userId,x,y,color})=>{
      if (this.handlers.onRemoteCursor) this.handlers.onRemoteCursor(userId,x,y,color);
    });

    // local hooks will be connected by CanvasApp
    // provide functions for chunk sending and stroke end
    this._setupLocalHooks();
  }

  _setupLocalHooks(){
    // wait for client app to assign sendChunk/sendEnd via global window
    // using a small interval to detect initialization
    const wait = setInterval(()=>{
      if (window.appInstance){
        clearInterval(wait);
        const app = window.appInstance;
        app.sendChunk = (chunk) => {
          this.socket.emit('stroke_chunk', { roomId:'main', userId:this.userId, color:chunk.color, width:chunk.width, strokeId:chunk.strokeId, points:chunk.points });
        };
        app.sendEnd = (msg) => {
          const op = { opId: 'op-' + Math.random().toString(36).slice(2,9), type:'stroke', payload: msg.stroke, userId:this.userId, ts:Date.now(), alive:true };
          this.socket.emit('stroke_end', { roomId:'main', op });
        };
        app.onCursor = (x,y) => {
          this.socket.emit('cursor', { roomId:'main', userId:this.userId, x, y, color:this.color });
        };
      }
    }, 100);
  }

  sendUndo(){
    this.socket.emit('undo', { roomId:'main', userId:this.userId });
  }

  sendRedo(){
    this.socket.emit('redo', { roomId:'main' });
  }
}
