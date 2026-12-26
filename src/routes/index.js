const router = require('express').Router();
router.use(require('./accountRoutes'));
router.use(require('./catalogueRoutes'));
router.use(require('./lendingRoutes'));
module.exports = router;
