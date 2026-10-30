const express = require('express');
const app = require('./server.js');

module.exports = (req, res) => {
  const realUrl = req.headers['x-forwarded-uri'] || req.headers['x-matched-path'];
  if (realUrl && (req.url === '/index.js' || req.url === '/')) {
    if (realUrl !== '/') {
      req.url = realUrl;
    }
  }
  return app(req, res);
};
