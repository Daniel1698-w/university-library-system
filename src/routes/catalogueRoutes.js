const router = require('express').Router();
const catalogue = require('../services/catalogueService');
const members = require('../services/memberService');
const { allow, handle } = require('../middleware/auth');

const id = (req) => Number(req.params.id);

router.get('/books', allow(), handle((req) => catalogue.search({
  search: String(req.query.search || ''), category: String(req.query.category || ''), page: Math.max(1, Number.parseInt(req.query.page, 10) || 1)
})));
router.get('/books/:id', allow(), handle((req) => ({
  book: catalogue.get(id(req)), copies: req.user.role === 'LIBRARIAN' ? catalogue.copies(id(req)) : undefined
})));
router.post('/books', allow('LIBRARIAN'), handle((req) => ({ book: catalogue.create(req.body, req.user.id) })));
router.put('/books/:id', allow('LIBRARIAN'), handle((req) => ({ book: catalogue.update(id(req), req.body, req.user.id) })));
router.delete('/books/:id', allow('LIBRARIAN'), handle((req) => catalogue.remove(id(req), req.user.id)));

router.get('/members', allow('LIBRARIAN'), handle((req) => ({ members: members.list(String(req.query.search || '')) })));
router.post('/members', allow('LIBRARIAN'), handle((req) => ({ member: members.register(req.body, req.user.id) })));
router.put('/members/:id', allow('LIBRARIAN'), handle((req) => ({ member: members.update(id(req), req.body, req.user.id) })));

module.exports = router;
