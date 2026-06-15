const express = require('express');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 8085;

// Middleware
app.use(express.json());
app.use(express.static(__dirname));

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Resurrection Bible API is running' });
});

// Serve index.html for all non-API routes (SPA routing)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Resurrection Bible app running on port ${PORT}`);
});
