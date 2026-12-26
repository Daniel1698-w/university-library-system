const router = require('express').Router();
router.use(require('./accountRoutes'));
router.use(require('./catalogueRoutes'));
module.exports = router;
