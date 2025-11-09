// client/canvas.js - minimal canvas app & opLog management
export class CanvasApp {
  constructor(canvasEl, opts={ color:'#000', width:4 }) {
    this.canvas = canvasEl;
    this.ctx = this.canvas.getContext('2d');
    this.off = document.createElement('canvas');
    this.offCtx = this.off.getContext('2d');
    this.resize();
    window.addEventListener('resize', ()=> this.resize());

    this.color = opts.color || '#000';
    this.width = opts.width || 4;

    // drawing state
    this.isDrawing = false;
    this.currentPoints = [];
    this.currentId = null;

    // opLog: {opId, type:'stroke', payload:stroke, alive:true}
    this.opLog = [];

    // cursors DOM
    this.cursors = new Map();

    // pointer handlers
    this.bindEvents();

    // for sending chunks (will be injected by websocket client)
    this.sendChunk = null;
    this.sendEnd = null;
  }

  resize(){
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    this.canvas.width = w;
    this.canvas.height = h;
    this.off.width = w;
    this.off.height = h;
    // redraw from opLog
    this.replay();
  }

  bindEvents(){
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', this._onDown.bind(this));
    canvas.addEventListener('pointermove', this._onMove.bind(this));
    window.addEventListener('pointerup', this._onUp.bind(this));
    canvas.addEventListener('pointercancel', this._onUp.bind(this));
  }

  _onDown(e){
    this.isDrawing = true;
    this.currentPoints = [{x:e.offsetX, y:e.offsetY}];
    this.currentId = this._uid();
    // draw immediate
    this._drawLineSegment(this.currentPoints);
    if (this.sendChunk) this.sendChunk({ strokeId:this.currentId, points:[...this.currentPoints], color:this.color, width:this.width, tool:'brush' });
  }

  _onMove(e){
    if (this.isDrawing){
      this.currentPoints.push({x:e.offsetX, y:e.offsetY});
      // draw last segment
      this._drawLineSegment(this.currentPoints);
      if (this.sendChunk) this.sendChunk({ strokeId:this.currentId, points:[this.currentPoints[this.currentPoints.length-1]], color:this.color, width:this.width, tool:'brush' });
    }
    // also update our cursor broadcast (if hooked)
    if (this.onCursor) this.onCursor(e.offsetX, e.offsetY);
  }

  _onUp(e){
    if (!this.isDrawing) return;
    this.isDrawing = false;
    const stroke = { id:this.currentId, points:this.currentPoints.slice(), color:this.color, width:this.width, tool:'brush' };
    // commit op locally (will also come from server as op_applied)
    // pushOp will handle duplication by checking opId
    if (this.sendEnd) this.sendEnd({ stroke });
    this.currentPoints = [];
    this.currentId = null;
  }

  _drawLineSegment(points){
    if (points.length < 2) return;
    const p0 = points[points.length-2];
    const p1 = points[points.length-1];
    const ctx = this.offCtx;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = this.color;
    ctx.lineWidth = this.width;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    // blit
    this.ctx.clearRect(0,0,this.canvas.width, this.canvas.height);
    this.ctx.drawImage(this.off,0,0);
  }

  // redraw entire canvas by replaying alive ops
  replay(){
    const ctx = this.offCtx;
    ctx.clearRect(0,0,this.off.width, this.off.height);
    for (const op of this.opLog){
      if (!op.alive) continue;
      if (op.type === 'stroke'){
        this._drawStrokeToContext(op.payload, ctx);
      }
    }
    // copy to onscreen
    this.ctx.clearRect(0,0,this.canvas.width, this.canvas.height);
    this.ctx.drawImage(this.off,0,0);
  }

  _drawStrokeToContext(stroke, ctx){
    if (!stroke.points || stroke.points.length < 1) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke.color || '#000';
    ctx.lineWidth = stroke.width || 4;
    ctx.beginPath();
    const p0 = stroke.points[0];
    ctx.moveTo(p0.x, p0.y);
    for (let i=1;i<stroke.points.length;i++){
      const p = stroke.points[i];
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  // opLog management called by websocket handlers
  setOpLog(oplog){
    // replace entire log
    this.opLog = oplog.slice();
    this.replay();
  }

  pushOp(op){
    // avoid duplicates
    if (this.opLog.find(o=>o.opId===op.opId)) return;
    this.opLog.push(op);
    if (op.alive){
      // draw incrementally (draw op.payload)
      this._drawStrokeToContext(op.payload, this.offCtx);
      this.ctx.clearRect(0,0,this.canvas.width, this.canvas.height);
      this.ctx.drawImage(this.off,0,0);
    }
  }

  applyUndo(opId){
    const op = this.opLog.find(o=>o.opId===opId);
    if (op) op.alive = false;
    this.replay();
  }

  applyRedo(opId){
    const op = this.opLog.find(o=>o.opId===opId);
    if (op) op.alive = true;
    this.replay();
  }

  // remote chunk drawing (temporary incremental)
  drawRemoteChunk(chunk){
    // chunk: {strokeId, points[], color, width, tool, userId}
    // Find if we have an op with this strokeId -> append points else create transient op
    let op = this.opLog.find(o=> o.type==='stroke' && o.payload.id === chunk.strokeId);
    if (!op){
      // add a transient op (alive true)
      op = { opId: 'pending-'+chunk.strokeId, type:'stroke', payload:{ id:chunk.strokeId, points:[], color:chunk.color, width:chunk.width }, alive:true };
      this.opLog.push(op);
    }
    // append points to payload
    op.payload.points = op.payload.points.concat(chunk.points);
    // draw the new segment on offCtx
    this._drawStrokeToContext({ points: chunk.points, color:chunk.color, width:chunk.width }, this.offCtx);
    this.ctx.clearRect(0,0,this.canvas.width, this.canvas.height);
    this.ctx.drawImage(this.off,0,0);
  }

  // cursor UI
  updateCursor(userId, x,y, color='#f00'){
    let el = this.cursors.get(userId);
    if (!el){
      el = document.createElement('div');
      el.className = 'cursor-dot';
      el.style.background = color;
      el.style.position = 'absolute';
      el.style.pointerEvents = 'none';
      document.getElementById('canvas-wrap').appendChild(el);
      this.cursors.set(userId, el);
    }
    el.style.left = x + 'px';
    el.style.top = y + 'px';
  }

  // setters
  setColor(c){ this.color = c; this.offCtx.strokeStyle = c; }
  setWidth(w){ this.width = w; this.offCtx.lineWidth = w; }

  // UID helper
  _uid(){ return 's-' + Math.random().toString(36).slice(2,9); }

}
