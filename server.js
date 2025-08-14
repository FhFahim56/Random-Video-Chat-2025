const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.static('public'));

let clients = {};

wss.on('connection', (ws) => {
  const userId = uuidv4();
  clients[userId] = ws;
  ws.send(JSON.stringify({ type: 'init', userId, clients: Object.keys(clients) }));

  Object.keys(clients).forEach(id => {
    if(id !== userId) clients[id].send(JSON.stringify({ type: 'new-user', userId }));
  });

  ws.on('message', (message) => {
    const data = JSON.parse(message);
    if(data.type === 'offer' || data.type === 'answer' || data.type === 'candidate') {
      if(clients[data.target]) clients[data.target].send(JSON.stringify(data));
    } else if(data.type === 'chat') {
      Object.keys(clients).forEach(id => {
        clients[id].send(JSON.stringify(data));
      });
    }
  });

  ws.on('close', () => {
    delete clients[userId];
    Object.keys(clients).forEach(id => {
      clients[id].send(JSON.stringify({ type: 'user-disconnected', userId }));
    });
  });
});

server.listen(process.env.PORT || 3000, () => {
  console.log('Server running on port', process.env.PORT || 3000);
});