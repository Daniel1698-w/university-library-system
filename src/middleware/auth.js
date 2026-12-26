function requireAuth(req,res,next) {
  if (!req.session.user) return res.status(401).json({error:'Please sign in first.'});
  next();
}
function requireLibrarian(req,res,next) {
  if (!req.session.user || req.session.user.role !== 'librarian') return res.status(403).json({error:'Librarian access is required.'});
  next();
}
module.exports = { requireAuth, requireLibrarian };
