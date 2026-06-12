const express = require('express');
const router  = express.Router();
const jwt     = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User    = require('../models/User');
const { protect } = require('../middleware/authMiddleware');

const makeToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET || 'gsp-secret', { expiresIn: '7d' });

const safeUser = (u) => ({
  id: u._id, username: u.username, email: u.email,
  role: u.role, fullName: u.fullName
});

// POST /api/auth/register
router.post('/register', [
  body('username').trim().isLength({ min: 3 }).withMessage('Kullanıcı adı en az 3 karakter olmalı.'),
  body('email').isEmail().withMessage('Geçerli bir e-posta girin.'),
  body('password').isLength({ min: 6 }).withMessage('Şifre en az 6 karakter olmalı.'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const { username, email, password, fullName, role } = req.body;
    if (await User.findOne({ $or: [{ email }, { username }] })) {
      return res.status(400).json({ message: 'Bu kullanıcı adı veya e-posta zaten kullanılıyor.' });
    }

    const user = await User.create({
      username, email, password, fullName,
      role: role === 'admin' ? 'admin' : 'driver'
    });

    res.status(201).json({ token: makeToken(user._id), user: safeUser(user) });
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// POST /api/auth/login
router.post('/login', [
  body('email').isEmail().withMessage('Geçerli bir e-posta girin.'),
  body('password').notEmpty().withMessage('Şifre gerekli.'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'E-posta veya şifre hatalı.' });
    }
    res.json({ token: makeToken(user._id), user: safeUser(user) });
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// GET /api/auth/me
router.get('/me', protect, (req, res) => {
  res.json({ user: safeUser(req.user) });
});

module.exports = router;
