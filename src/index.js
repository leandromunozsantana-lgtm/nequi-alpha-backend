const express = require('express');
const cors = require('cors');
const { initDb } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

initDb();

// Health check
app.get('/health', (req, res) => res.json({ ok: true }));

// Las rutas se registran en src/routes/index.js conforme se completan
require('./routes')(app);

const server = app.listen(PORT, () => {
  console.log(`Backend NequiAlpha escuchando en http://localhost:${PORT}`);
});

const { setupWebSocket } = require('./ws');
setupWebSocket(server);
