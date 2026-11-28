const os = require('os');
const router = require('express').Router();
const multer = require('multer');
const ctrl = require('../controllers/erpSettingsController');
const backup = require('../controllers/backupController');
const { requireAuth, requireCompany, requireRole } = require('../middleware/auth');

const zipUpload = multer({ dest: os.tmpdir(), limits: { fileSize: 2 * 1024 * 1024 * 1024 } });

router.use(requireAuth);

// Backup & restore: super admin only, no company context needed.
router.get('/backup/download', requireRole('super_admin'), backup.download);
router.post('/backup/restore', requireRole('super_admin'), zipUpload.single('file'), backup.restore);

// Company settings.
router.use(requireCompany);
router.get('/quick-access', ctrl.getQuickAccess);
router.put('/quick-access', ctrl.putQuickAccess);
router.get('/pos-types', ctrl.getPosTypes);
router.put('/pos-types', ctrl.putPosTypes);
router.get('/website', ctrl.getWebsite);
router.put('/website', ctrl.putWebsite);

module.exports = router;
