require('dotenv').config();
const express = require('express');
const path = require('path');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const db = require('./config/database');
const app = express();
const PORT = Number(process.env.PORT || 3000);

// Create demonstration accounts and sample books on the first run only.
const seed = db.transaction(() => {
  const count = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (!count) {
    const addUser = db.prepare('INSERT INTO users(full_name,email,password_hash,role,student_number) VALUES(?,?,?,?,?)');
    addUser.run('Library Administrator','admin@library.local',bcrypt.hashSync('Admin123!',10),'librarian',null);
    addUser.run('Demo Student','student@library.local',bcrypt.hashSync('Student123!',10),'student','STU-001');
  }
  if (!db.prepare('SELECT COUNT(*) AS count FROM books').get().count) {
    const addBook = db.prepare('INSERT INTO books(isbn,title,author,category,publisher,publication_year,total_copies,available_copies) VALUES(?,?,?,?,?,?,?,?)');
    addBook.run('9780132350884','Clean Code','Robert C. Martin','Software Engineering','Prentice Hall',2008,4,4);
    addBook.run('9780131103627','The C Programming Language','Brian W. Kernighan and Dennis M. Ritchie','Programming','Prentice Hall',1988,3,3);
    addBook.run('9780262033848','Introduction to Algorithms','Thomas H. Cormen et al.','Algorithms','MIT Press',2009,2,2);
  }
});
seed();

app.use(helmet({contentSecurityPolicy:false}));
app.use(express.json({limit:'1mb'}));
app.use(express.urlencoded({extended:false}));
app.use(session({
  store:new SQLiteStore({db:'sessions.sqlite',dir:path.resolve('./data')}),
  secret:process.env.SESSION_SECRET || 'development-secret-change-before-deployment',
  resave:false,saveUninitialized:false,
  cookie:{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:1000*60*60*8}
}));
app.use('/api/auth',require('./routes/authRoutes'));
app.use('/api/books',require('./routes/bookRoutes'));
app.use('/api',require('./routes/libraryRoutes'));
app.use(express.static(path.join(__dirname,'../public')));
app.get('/api/health',(req,res)=>res.json({status:'ok',application:'University Library System'}));
app.use((req,res)=>res.status(404).json({error:'The requested resource was not found.'}));
app.use((err,req,res,next)=>{ console.error(err); res.status(500).json({error:'An unexpected server error occurred.'}); });
app.listen(PORT,()=>console.log(`Library system running at http://localhost:${PORT}`));
