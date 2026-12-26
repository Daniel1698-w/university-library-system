const db = require('../config/database');
const {assessFine,FINE_PER_DAY,overdueDays} = require('../services/fineService');

exports.members = (req,res) => res.json({members:db.prepare("SELECT id,full_name,email,role,student_number,created_at FROM users WHERE role='student' ORDER BY full_name").all()});
exports.loans = (req,res) => {
  const own = req.session.user.role === 'student';
  const rows = own ? db.prepare(`SELECT l.*,b.title,b.author,u.full_name FROM loans l JOIN books b ON b.id=l.book_id JOIN users u ON u.id=l.user_id WHERE l.user_id=? ORDER BY l.issued_at DESC`).all(req.session.user.id)
    : db.prepare(`SELECT l.*,b.title,b.author,u.full_name FROM loans l JOIN books b ON b.id=l.book_id JOIN users u ON u.id=l.user_id ORDER BY l.issued_at DESC`).all();
  res.json({loans:rows});
};
exports.issue = (req,res) => {
  const {bookId,userId} = req.body;
  const book = db.prepare('SELECT * FROM books WHERE id=?').get(Number(bookId));
  const member = db.prepare("SELECT * FROM users WHERE id=? AND role='student'").get(Number(userId));
  if (!book || !member) return res.status(404).json({error:'Book or student was not found.'});
  if (book.available_copies < 1) return res.status(409).json({error:'No copies are currently available.'});
  const active = db.prepare("SELECT COUNT(*) AS count FROM loans WHERE user_id=? AND status='borrowed'").get(member.id).count;
  if (active >= 5) return res.status(409).json({error:'This student has reached the borrowing limit of 5 active books.'});
  const issue = db.transaction(() => {
    const issued = new Date(); const due = new Date(issued); due.setDate(due.getDate()+Number(process.env.LOAN_DAYS || 14));
    const dateOnly = d => d.toISOString().slice(0,10);
    const result = db.prepare('INSERT INTO loans(book_id,user_id,issued_at,due_at) VALUES(?,?,?,?)').run(book.id,member.id,dateOnly(issued),dateOnly(due));
    db.prepare('UPDATE books SET available_copies=available_copies-1 WHERE id=?').run(book.id);
    return db.prepare('SELECT * FROM loans WHERE id=?').get(result.lastInsertRowid);
  });
  res.status(201).json({loan:issue()});
};
exports.returnBook = (req,res) => {
  const loan = db.prepare("SELECT * FROM loans WHERE id=? AND status='borrowed'").get(Number(req.params.id));
  if (!loan) return res.status(404).json({error:'Active loan not found.'});
  const today = new Date().toISOString().slice(0,10);
  const complete = db.transaction(() => {
    db.prepare("UPDATE loans SET status='returned',returned_at=? WHERE id=?").run(today,loan.id);
    db.prepare('UPDATE books SET available_copies=available_copies+1 WHERE id=?').run(loan.book_id);
    const fine = assessFine(loan.id,loan.user_id,loan.due_at,new Date(`${today}T00:00:00`));
    return fine;
  });
  const fine = complete(); res.json({message:'Book returned successfully.',fine,overdueDays:overdueDays(loan.due_at,new Date(`${today}T00:00:00`))});
};
exports.reservations = (req,res) => {
  const rows = req.session.user.role === 'student'
    ? db.prepare(`SELECT r.*,b.title,u.full_name FROM reservations r JOIN books b ON b.id=r.book_id JOIN users u ON u.id=r.user_id WHERE r.user_id=? ORDER BY r.reserved_at DESC`).all(req.session.user.id)
    : db.prepare(`SELECT r.*,b.title,u.full_name FROM reservations r JOIN books b ON b.id=r.book_id JOIN users u ON u.id=r.user_id ORDER BY r.reserved_at`).all();
  res.json({reservations:rows});
};
exports.reserve = (req,res) => {
  const book = db.prepare('SELECT * FROM books WHERE id=?').get(Number(req.body.bookId));
  if (!book) return res.status(404).json({error:'Book not found.'});
  if (book.available_copies > 0) return res.status(400).json({error:'This book is available. You can ask a librarian to borrow it.'});
  try { const r = db.prepare("INSERT INTO reservations(book_id,user_id) VALUES(?,?)").run(book.id,req.session.user.id); res.status(201).json({message:'Reservation placed.',id:r.lastInsertRowid}); }
  catch(e) { res.status(409).json({error:'You already have an active reservation for this book.'}); }
};
exports.cancelReservation = (req,res) => {
  const result = db.prepare("UPDATE reservations SET status='cancelled' WHERE id=? AND user_id=? AND status='waiting'").run(Number(req.params.id),req.session.user.id);
  if (!result.changes) return res.status(404).json({error:'Waiting reservation not found.'});
  res.json({message:'Reservation cancelled.'});
};
exports.fines = (req,res) => {
  const rows = req.session.user.role === 'student'
    ? db.prepare(`SELECT f.*,b.title,l.due_at FROM fines f JOIN loans l ON l.id=f.loan_id JOIN books b ON b.id=l.book_id WHERE f.user_id=? ORDER BY f.assessed_at DESC`).all(req.session.user.id)
    : db.prepare(`SELECT f.*,b.title,l.due_at,u.full_name FROM fines f JOIN loans l ON l.id=f.loan_id JOIN books b ON b.id=l.book_id JOIN users u ON u.id=f.user_id ORDER BY f.assessed_at DESC`).all();
  res.json({fines:rows,finePerDay:FINE_PER_DAY});
};
exports.payFine = (req,res) => {
  const fine = db.prepare('SELECT * FROM fines WHERE id=?').get(Number(req.params.id));
  if (!fine) return res.status(404).json({error:'Fine not found.'});
  const amount = Number(req.body.amount);
  const balance = fine.amount-fine.paid_amount;
  if (!Number.isFinite(amount) || amount <= 0 || amount > balance) return res.status(400).json({error:`Enter a payment between 0.01 and ${balance.toFixed(2)}.`});
  const pay = db.transaction(() => {
    db.prepare('INSERT INTO payments(fine_id,amount,method,received_by,note) VALUES(?,?,?,?,?)').run(fine.id,amount,req.body.method || 'cash',req.session.user.id,req.body.note || null);
    const paid = fine.paid_amount+amount; const status = paid >= fine.amount ? 'paid' : 'partial';
    db.prepare('UPDATE fines SET paid_amount=?,status=? WHERE id=?').run(paid,status,fine.id);
  });
  pay(); res.json({message:'Payment recorded.'});
};
exports.reports = (req,res) => res.json({
  totals: db.prepare(`SELECT (SELECT COUNT(*) FROM books) AS books,(SELECT COUNT(*) FROM users WHERE role='student') AS members,(SELECT COUNT(*) FROM loans WHERE status='borrowed') AS activeLoans,(SELECT COUNT(*) FROM loans WHERE status='borrowed' AND due_at < date('now')) AS overdueLoans,(SELECT COALESCE(SUM(amount-paid_amount),0) FROM fines) AS outstandingFines,(SELECT COALESCE(SUM(amount),0) FROM payments) AS totalPayments`).get(),
  popularBooks: db.prepare('SELECT b.title,COUNT(l.id) AS loan_count FROM books b LEFT JOIN loans l ON l.book_id=b.id GROUP BY b.id ORDER BY loan_count DESC LIMIT 5').all()
});
