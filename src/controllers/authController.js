const bcrypt = require('bcryptjs');
const users = require('../models/userModel');
exports.register = (req,res) => {
  const {fullName,email,password,studentNumber} = req.body;
  if (!fullName || !email || !password) return res.status(400).json({error:'Full name, email, and password are required.'});
  if (password.length < 8) return res.status(400).json({error:'Password must contain at least 8 characters.'});
  try {
    const user = users.create({full_name:fullName.trim(),email:email.trim().toLowerCase(),password_hash:bcrypt.hashSync(password,12),role:'student',student_number:studentNumber || null});
    req.session.user = user;
    res.status(201).json({user});
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return res.status(409).json({error:'An account with that email or student number already exists.'});
    res.status(500).json({error:'Could not create account.'});
  }
};
exports.login = (req,res) => {
  const {email,password} = req.body;
  const user = users.findByEmail(email || '');
  if (!user || !bcrypt.compareSync(password || '',user.password_hash)) return res.status(401).json({error:'Invalid email or password.'});
  req.session.user = users.findById(user.id);
  res.json({user:req.session.user});
};
exports.logout = (req,res) => req.session.destroy(() => res.json({message:'Signed out successfully.'}));
exports.me = (req,res) => res.json({user:req.session.user || null});
