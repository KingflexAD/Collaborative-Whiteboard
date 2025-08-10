// server/index.js
require('dotenv').config();
const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const cors = require('cors');
const { Server } = require('socket.io');

const MONGO = process.env.MONGO_URI || 'mongodb://localhost:27017/whiteboard';
const PORT = process.env.PORT || 4000;

mongoose.connect(MONGO, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(()=> console.log('Mongo connected'))
  .catch(err => console.error('Mongo error', err));

const point = new mongoose.Schema({ x: Number, y: Number }, { _id: false });
const strokeSchema = new mongoose.Schema({
  points: [point],
  color: String,
  width: Number,
  user: String,
  createdAt: { type: Date, default: Date.now }
}, { _id: true });

const roomSchema = new mongoose.Schema({
  roomId: { type: String, required: true, unique: true },
  strokes: [strokeSchema]
}, { timestamps: true });

const Room = mongoose.model('Room', roomSchema);

const app = express();
app.use(cors());
app.use(express.json());
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: '*', methods: ['GET','POST'] },
});

app.get('/health', (req, res) => res.json({ ok: true }));

// create room (optional)
app.post('/rooms', async (req, res) => {
  const { roomId } = req.body;
  if (!roomId) return res.status(400).json({ error: 'roomId required' });
  let room = await Room.findOne({ roomId });
  if (!room) room = await Room.create({ roomId, strokes: [] });
  res.json(room);
});

io.on('connection', socket => {
  console.log('socket connected', socket.id);

  socket.on('join-room', async ({ roomId, username }) => {
    socket.join(roomId);
    socket.data.username = username;
    socket.data.roomId = roomId;

    let room = await Room.findOne({ roomId });
    if (!room) room = await Room.create({ roomId, strokes: [] });

    // send initial strokes
    socket.emit('init', { strokes: room.strokes });

    // notify others
    socket.to(roomId).emit('user-joined', { socketId: socket.id, username });
  });

  socket.on('stroke', async ({ roomId, stroke }) => {
    try {
      // lightweight validation
      if (!roomId || !stroke || !stroke.points) return;
      await Room.updateOne({ roomId }, { $push: { strokes: stroke } }, { upsert: true });
      socket.to(roomId).emit('stroke', { stroke });
    } catch (err) {
      console.error('save stroke error', err);
    }
  });

  socket.on('cursor', ({ roomId, x, y }) => {
    socket.to(roomId).emit('cursor', { socketId: socket.id, x, y, username: socket.data.username });
  });

  socket.on('clear', async ({ roomId }) => {
    await Room.updateOne({ roomId }, { $set: { strokes: [] } });
    io.to(roomId).emit('clear');
  });

  socket.on('undo', async ({ roomId, count = 1 }) => {
    const room = await Room.findOne({ roomId });
    if (!room) return;
    room.strokes.splice(-count, count);
    await room.save();
    io.to(roomId).emit('room-state', { strokes: room.strokes });
  });

  socket.on('disconnect', () => {
    const { roomId, username } = socket.data || {};
    if (roomId) socket.to(roomId).emit('user-left', { socketId: socket.id, username });
    console.log('socket disconnected', socket.id);
  });
});

server.listen(PORT, () => console.log(`Server listening on ${PORT}`));
