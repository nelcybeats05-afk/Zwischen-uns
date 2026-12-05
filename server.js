const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true }, transports: ['websocket', 'polling'] });
const PORT = process.env.PORT || 3000;
const rooms = new Map();
const questions = require('./questions.json');
app.get('/health', (_req, res) => res.json({ ok: true, service: 'zwischen-uns' }));
app.use(express.static(path.join(__dirname, 'public')));
function makeCode() {
  let code;
  do { code = Math.random().toString(36).slice(2, 6).toUpperCase(); } while (rooms.has(code));
  return code;
}
function state(room, viewerId) {
  const answers = Object.values(room.answers).map(a => ({ name: a.name, answer: a.answer }));
  return {
    current: room.questions[room.index] || null,
    index: room.index + 1,
    total: room.questions.length,
    playerCount: room.players.length,
    answerCount: Object.keys(room.answers).length,
    previewed: room.previewed,
    published: room.published,
    answers: room.published || (room.previewed && room.host === viewerId) ? answers : []
  };
}
function broadcast(code) {
  const room = rooms.get(code);
  if (!room) return;
  io.to(code).emit('state', state(room, room.host));
  for (const player of room.players) io.to(player.id).emit('state', state(room, player.id));
}
io.on('connection', socket => {
  socket.on('create', ({ name } = {}) => {
    const hostName = String(name || 'Host').trim().slice(0, 24) || 'Host';
    const code = makeCode();
    rooms.set(code, { host: socket.id, hostName, players: [], index: 0, questions: [...questions].sort(() => Math.random() - 0.5), answers: {}, previewed: false, published: false });
    socket.join(code); socket.data.room = code; socket.data.role = 'host';
    socket.emit('created', { room: code, name: hostName });
    broadcast(code);
  });
  socket.on('join', ({ room: rawRoom, name } = {}) => {
    const code = String(rawRoom || '').trim().toUpperCase();
    const playerName = String(name || '').trim().slice(0, 24);
    const room = rooms.get(code);
    if (!code || !playerName) return socket.emit('errorMsg', 'Bitte Raumcode und Namen eingeben.');
    if (!room) return socket.emit('errorMsg', 'Raum nicht gefunden. Prüfe den Code oder bitte den Host, einen neuen Raum zu erstellen.');
    if (room.players.length >= 2) return socket.emit('errorMsg', 'In diesem Raum sind bereits zwei Mitspieler.');
    if (room.players.some(p => p.name.toLowerCase() === playerName.toLowerCase())) return socket.emit('errorMsg', 'Dieser Name ist bereits im Raum. Nimm bitte einen anderen.');
    room.players.push({ id: socket.id, name: playerName });
    socket.join(code); socket.data.room = code; socket.data.role = 'player'; socket.data.name = playerName;
    socket.emit('joined', { room: code, name: playerName });
    broadcast(code);
  });
  socket.on('answer', ({ room: code, answer } = {}) => {
    const room = rooms.get(code);
    if (!room || socket.data.role !== 'player' || socket.data.room !== code || room.published) return;
    const value = String(answer || '').trim().slice(0, 1200);
    if (!value) return;
    room.answers[socket.id] = { name: socket.data.name, answer: value };
    room.previewed = false; room.published = false;
    broadcast(code);
    socket.emit('answerSaved');
  });
  socket.on('preview', ({ room: code } = {}) => {
    const room = rooms.get(code);
    if (!room || room.host !== socket.id || !Object.keys(room.answers).length) return;
    room.previewed = true; broadcast(code);
  });
  socket.on('publish', ({ room: code } = {}) => {
    const room = rooms.get(code);
    if (!room || room.host !== socket.id || !room.previewed) return;
    room.published = true; broadcast(code);
  });
  socket.on('category', ({ room: code, category } = {}) => {
    const room = rooms.get(code);
    if (!room || room.host !== socket.id) return;
    const pool = category === 'Alle' ? questions : questions.filter(q => q.category === category);
    if (!pool.length) return socket.emit('errorMsg', 'Für diese Kategorie wurden keine Fragen gefunden.');
    room.questions = [...pool].sort(() => Math.random() - 0.5);
    room.index = 0; room.answers = {}; room.previewed = false; room.published = false;
    broadcast(code);
  });
  socket.on('next', ({ room: code } = {}) => {
    const room = rooms.get(code);
    if (!room || room.host !== socket.id || !room.published) return;
    room.index = (room.index + 1) % room.questions.length;
    room.answers = {}; room.previewed = false; room.published = false;
    broadcast(code);
  });
  socket.on('disconnect', () => {
    const code = socket.data.room;
    const room = rooms.get(code);
    if (!room) return;
    if (room.host === socket.id) {
      io.to(code).emit('errorMsg', 'Der Host hat den Raum verlassen. Bitte erstellt einen neuen Raum.');
      rooms.delete(code);
    } else {
      room.players = room.players.filter(p => p.id !== socket.id);
      delete room.answers[socket.id];
      broadcast(code);
    }
  });
});
server.listen(PORT, () => console.log(`Zwischen uns läuft auf Port ${PORT}`));
