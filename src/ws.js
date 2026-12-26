const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');
const { URL } = require('url');
const { JWT_SECRET } = require('./auth');

// Réplica de /v1/ws?token=...&platform=...&device_id=...&app_version=...
// Mantiene la conexión viva (ping) y reenvía notificaciones locales.
function setupWebSocket(server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname !== '/v1/ws') return socket.destroy();
    const token = url.searchParams.get('token') || '';
    try {
      jwt.verify(token, JWT_SECRET);
    } catch {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      return socket.destroy();
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.send(JSON.stringify({ type: 'connected', success: true }));
  });

  const interval = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000);

  wss.on('close', () => clearInterval(interval));

  // Permite emitir eventos a todos los clientes: setupWebSocket.broadcast(obj)
  wss.broadcast = (data) => {
    const payload = typeof data === 'string' ? data : JSON.stringify(data);
    for (const ws of wss.clients) {
      if (ws.readyState === 1) ws.send(payload);
    }
  };

  return wss;
}

module.exports = { setupWebSocket };
