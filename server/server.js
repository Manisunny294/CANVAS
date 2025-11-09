// server/server.js - minimal express + socket.io server
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, '..', 'client')));

const PORT = process.env.PORT || 3000;

// In-memory opLog for room 'main'
// op: { opId, type:'stroke', payload: { id, points[], color, width }, userId, ts, alive }
const opLog = [];

io.on('connection', (socket) => {
  console.log('socket connected', socket.id);

  socket.on('join', ({roomId='main', userId, color})=>{
    socket.join(roomId);
    // send init state
    socket.emit('init', opLog);
  });

  socket.on('stroke_chunk', (msg)=>{
    // Broadcast to others for live preview
    socket.to(msg.roomId).emit('remote_chunk', msg);
  });

  socket.on('stroke_end', ({ roomId='main', op })=>{
    // append op to opLog and broadcast op_applied
    opLog.push(op);
    io.to(roomId).emit('op_applied', op);
  });

  socket.on('cursor', ({ roomId='main', userId, x, y, color })=>{
    socket.to(roomId).emit('cursor', { userId, x, y, color });
  });

  socket.on('undo', ({ roomId='main', userId })=>{
    // find last alive op
    for (let i = opLog.length - 1; i >= 0; i--){
      if (opLog[i].alive){
        opLog[i].alive = false;
        io.to(roomId).emit('undo_applied', { opId: opLog[i].opId });
        break;
      }
    }
  });

  socket.on('redo', ({ roomId='main' })=>{
    // find last not-alive op and revive it
    for (let i = opLog.length - 1; i >= 0; i--){
      if (!opLog[i].alive){
        opLog[i].alive = true;
        io.to(roomId).emit('redo_applied', { opId: opLog[i].opId });
        break;
      }
    }
  });

  socket.on('disconnect', ()=> {
    // nothing
  });
});

server.listen(PORT, ()=> {
  console.log('Server listening on', PORT);
});
