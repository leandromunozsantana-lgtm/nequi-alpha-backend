const express = require('express');

module.exports = function registerRoutes(app) {
  app.use(require('./auth'));
  app.use(require('./wallet'));
  app.use(require('./profile'));
  app.use(require('./contacts'));
  app.use(require('./transfers'));
  app.use(require('./movements'));
  app.use(require('./content'));
  app.use(require('./legacy'));
  app.use(require('./recharges'));
  app.use(require('./misc'));
};
