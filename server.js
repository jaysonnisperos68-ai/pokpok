const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// Dito mase-save ang chat history habang naka-on ang server
const messageHistory = [];

io.on('connection', (socket) => {
  console.log('Connected:', socket.id);

  // Ipadala agad ang lumang messages sa bagong bukas na device/tab
  socket.emit('chat history', messageHistory);

  socket.on('chat message', (data) => {
    messageHistory.push(data);
    io.emit('chat message', data);
  });
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
