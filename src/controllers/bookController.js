const books = require('../models/bookModel');
exports.list = (req,res) => res.json({books:books.list(req.query.search || '')});
exports.create = (req,res) => {
  const {title,author} = req.body;
  if (!title || !author) return res.status(400).json({error:'Title and author are required.'});
  const copies = Math.max(1,Number(req.body.totalCopies || 1));
  try { res.status(201).json({book:books.create({isbn:req.body.isbn || null,title:title.trim(),author:author.trim(),category:req.body.category || null,publisher:req.body.publisher || null,publication_year:req.body.publicationYear ? Number(req.body.publicationYear) : null,total_copies:copies})}); }
  catch(e) { res.status(400).json({error:'Could not add book. Check that the ISBN is unique.'}); }
};
exports.update = (req,res) => {
  const current = books.find(Number(req.params.id));
  if (!current) return res.status(404).json({error:'Book not found.'});
  const total = Math.max(0,Number(req.body.totalCopies ?? current.total_copies));
  if (total < current.total_copies-current.available_copies) return res.status(400).json({error:'Total copies cannot be lower than copies currently on loan.'});
  try { res.json({book:books.update(current.id,{isbn:req.body.isbn ?? current.isbn,title:req.body.title || current.title,author:req.body.author || current.author,category:req.body.category ?? current.category,publisher:req.body.publisher ?? current.publisher,publication_year:req.body.publicationYear ?? current.publication_year,total_copies:total})}); }
  catch(e) { res.status(400).json({error:'Could not update book.'}); }
};
exports.remove = (req,res) => {
  try { books.delete(Number(req.params.id)); res.json({message:'Book deleted.'}); }
  catch(e) { res.status(400).json({error:'This book cannot be deleted because it has lending or reservation records.'}); }
};
