const express = require('express');

let app;
try {
  app = require('./server.js');
} catch (err) {
  console.error('[CRITICAL INIT ERROR]', err);
  const fallback = express();
  fallback.all('*', (req, res) => {
    res.status(500).type('text/plain').send('Server Initialization Error:\n\n' + (err.stack || err.message));
  });
  module.exports = fallback;
  return;
}

module.exports = app;
