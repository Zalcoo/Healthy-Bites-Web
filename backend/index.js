const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Koneksi Database
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// Middleware Verifikasi Token JWT
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'Akses ditolak, token tidak ditemukan' });

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Token tidak valid atau kadaluwarsa' });
    req.user = user;
    next();
  });
};

// Middleware Khusus Admin
const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Akses ditolak! Khusus Admin.' });
  }
  next();
};

// Test Root Route
app.get('/', (req, res) => {
  res.send('Server HealthyBites Berjalan Normal!');
});

// ==================== AUTH ROUTES ====================

// 1. REGISTER USER
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, role } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Nama, email, dan password wajib diisi!' });
  }

  try {
    const userExist = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (userExist.rows.length > 0) {
      return res.status(400).json({ error: 'Email sudah terdaftar!' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const userRole = role || 'user';

    const newUser = await pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role, created_at',
      [name, email, hashedPassword, userRole]
    );

    res.status(201).json({
      message: 'Registrasi berhasil!',
      user: newUser.rows[0]
    });
  } catch (err) {
    console.error('Error Register:', err.message);
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// 2. LOGIN USER
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email dan password wajib diisi!' });
  }

  try {
    const userResult = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (userResult.rows.length === 0) {
      return res.status(400).json({ error: 'Email atau password salah!' });
    }

    const user = userResult.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(400).json({ error: 'Email atau password salah!' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.json({
      message: 'Login berhasil!',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    console.error('Error Login:', err.message);
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// 3. GET PROFILE
app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    const userResult = await pool.query(
      'SELECT id, name, email, role, created_at FROM users WHERE id = $1',
      [req.user.id]
    );
    res.json(userResult.rows[0]);
  } catch (err) {
    console.error('Error Profile:', err.message);
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// ==================== RECIPE ROUTES ====================

// 1. GET ALL APPROVED RECIPES (Publik - Dengan Filter Kategori)
app.get('/api/recipes', async (req, res) => {
  const { category } = req.query;
  try {
    let queryText = `
      SELECT r.id, r.title, r.description, r.category, r.cooking_time, r.servings, r.image_url, r.created_at,
             n.calories, n.protein, n.carbs, n.fats, n.fiber,
             u.name AS author_name, u.role AS author_role
      FROM recipes r
      JOIN nutritional_info n ON r.id = n.recipe_id
      JOIN users u ON r.user_id = u.id
      WHERE r.status = 'approved'
    `;
    const queryParams = [];

    if (category) {
      queryText += ` AND r.category = $1`;
      queryParams.push(category);
    }

    queryText += ` ORDER BY r.created_at DESC`;

    const result = await pool.query(queryText, queryParams);
    res.json(result.rows);
  } catch (err) {
    console.error('Error Get Recipes:', err.message);
    res.status(500).json({ error: 'Gagal mengambil data resep' });
  }
});

// 2. GET SINGLE RECIPE BY ID (Publik)
app.get('/api/recipes/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(
      `SELECT r.*, n.calories, n.protein, n.carbs, n.fats, n.fiber, u.name AS author_name, u.role AS author_role
       FROM recipes r
       JOIN nutritional_info n ON r.id = n.recipe_id
       JOIN users u ON r.user_id = u.id
       WHERE r.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Resep tidak ditemukan' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error Get Single Recipe:', err.message);
    res.status(500).json({ error: 'Gagal mengambil detail resep' });
  }
});

// 3. SUBMIT / ADD RECIPE (User / Admin)
app.post('/api/recipes', authenticateToken, async (req, res) => {
  const {
    title, description, category, cooking_time, servings,
    ingredients, instructions, image_url,
    calories, protein, carbs, fats, fiber
  } = req.body;

  if (!title || !description || !category || !calories || !protein) {
    return res.status(400).json({ error: 'Judul, deskripsi, kategori, dan nutrisi wajib diisi!' });
  }

  // Jika Admin langsung 'approved', jika User biasa 'pending'
  const initialStatus = req.user.role === 'admin' ? 'approved' : 'pending';

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const recipeResult = await client.query(
      `INSERT INTO recipes 
       (user_id, title, description, category, cooking_time, servings, ingredients, instructions, image_url, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        req.user.id, title, description, category,
        cooking_time || 15, servings || 1,
        ingredients || [], instructions || [], image_url || null,
        initialStatus
      ]
    );

    const newRecipe = recipeResult.rows[0];

    await client.query(
      `INSERT INTO nutritional_info (recipe_id, calories, protein, carbs, fats, fiber)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [newRecipe.id, calories, protein, carbs || 0, fats || 0, fiber || 0]
    );

    await client.query('COMMIT');

    res.status(201).json({
      message: req.user.role === 'admin'
        ? 'Resep Official berhasil ditambahkan dan langsung tayang publik!'
        : 'Pengajuan resep berhasil dikirim! Menunggu persetujuan admin.',
      recipe: newRecipe
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error Submit Recipe:', err.message);
    res.status(500).json({ error: 'Gagal menambahkan resep' });
  } finally {
    client.release();
  }
});

// ==================== ADMIN ROUTES ====================

// 1. GET ALL PENDING RECIPES (Khusus Admin)
app.get('/api/admin/pending-recipes', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT r.*, u.name AS author_name, u.email AS author_email
       FROM recipes r
       JOIN users u ON r.user_id = u.id
       WHERE r.status = 'pending'
       ORDER BY r.created_at ASC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error Admin Pending Recipes:', err.message);
    res.status(500).json({ error: 'Gagal mengambil daftar resep pending' });
  }
});

// 2. APPROVE OR REJECT RECIPE (Khusus Admin)
app.patch('/api/admin/recipes/:id/status', authenticateToken, requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { status, notes } = req.body;

  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status harus approved atau rejected' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const recipeResult = await client.query(
      `UPDATE recipes SET status = $1 WHERE id = $2 RETURNING *`,
      [status, id]
    );

    if (recipeResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Resep tidak ditemukan' });
    }

    await client.query(
      `INSERT INTO recipe_approval_logs (recipe_id, admin_id, action, notes)
       VALUES ($1, $2, $3, $4)`,
      [id, req.user.id, status, notes || null]
    );

    await client.query('COMMIT');

    res.json({
      message: `Resep berhasil di-${status}!`,
      recipe: recipeResult.rows[0]
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error Moderate Recipe:', err.message);
    res.status(500).json({ error: 'Gagal mengubah status resep' });
  } finally {
    client.release();
  }
});

// ==================== COMMENT ROUTES ====================

// 1. GET COMMENTS BY RECIPE ID (Publik)
app.get('/api/recipes/:id/comments', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(
      `SELECT c.id, c.content, c.created_at, u.name AS user_name
       FROM comments c
       JOIN users u ON c.user_id = u.id
       WHERE c.recipe_id = $1
       ORDER BY c.created_at DESC`,
      [id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error Get Comments:', err.message);
    res.status(500).json({ error: 'Gagal mengambil komentar' });
  }
});

// 2. ADD COMMENT (User Terautentikasi)
app.post('/api/recipes/:id/comments', authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { content } = req.body;

  if (!content) {
    return res.status(400).json({ error: 'Komentar tidak boleh kosong!' });
  }

  try {
    const newComment = await pool.query(
      `INSERT INTO comments (recipe_id, user_id, content)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [id, req.user.id, content]
    );

    res.status(201).json({
      message: 'Komentar berhasil ditambahkan!',
      comment: newComment.rows[0]
    });
  } catch (err) {
    console.error('Error Add Comment:', err.message);
    res.status(500).json({ error: 'Gagal menambahkan komentar' });
  }
});

// Jalankan Server
app.listen(PORT, () => {
  console.log(`Server Backend berjalan di http://localhost:${PORT}`);
});