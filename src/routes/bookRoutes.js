const router = require('express').Router();
const c = require('../controllers/bookController');
const {requireAuth,requireLibrarian} = require('../middleware/auth');
router.use(requireAuth); router.get('/',c.list); router.post('/',requireLibrarian,c.create); router.put('/:id',requireLibrarian,c.update); router.delete('/:id',requireLibrarian,c.remove);
module.exports = router;
