const router = require('express').Router();
const ctrl = require('../controllers/assistantController');
const { requireAuth, requireCompany } = require('../middleware/auth');

router.use(requireAuth, requireCompany);
router.post('/ask', ctrl.ask);

module.exports = router;
