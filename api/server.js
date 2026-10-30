let app;
let loadError = null;

try {
  app = require('../server.js');
} catch (e) {
  loadError = e;
}

module.exports = (req, res) => {
  if (loadError) {
    return res.status(500).json({
      error: 'Module Load Error',
      message: loadError.message,
      stack: loadError.stack
    });
  }

  try {
    return app(req, res);
  } catch (err) {
    return res.status(500).json({
      error: 'Invocation Error',
      message: err.message,
      stack: err.stack
    });
  }
};
