const router = require('express').Router();
const ctrl = require('../controllers/publicStoreController');

// No authentication: the website catalog (only exists when enabled in ERP Setting → Website).
router.get('/store/:slug', ctrl.store);

module.exports = router;
