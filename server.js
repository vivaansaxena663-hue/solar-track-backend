const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 10000;

// Middleware
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// PostgreSQL connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? {
    rejectUnauthorized: false
  } : false
});

// Test database connection
pool.connect((err, client, release) => {
  if (err) {
    console.error('Error connecting to database:', err.stack);
  } else {
    console.log('Successfully connected to PostgreSQL database');
    release();
  }
});

// Initialize database tables
async function initDB() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS solar_panels (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        name VARCHAR(100),
        power DECIMAL(10,2),
        efficiency INTEGER,
        status VARCHAR(50),
        temp INTEGER,
        dirt_level INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('✅ Database tables initialized successfully');
  } catch (err) {
    console.error('❌ Database initialization error:', err);
  } finally {
    client.release();
  }
}

initDB();

// JWT secret
const JWT_SECRET = process.env.JWT_SECRET || 'solar-app-super-secret-key-change-in-production';

// Middleware to verify JWT token
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

// ==================== ROUTES ====================

// Health check
app.get('/', (req, res) => {
  res.json({ 
    message: '🌞 Solar Backend API is running!',
    status: 'online',
    timestamp: new Date().toISOString()
  });
});

// Health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ 
      status: 'healthy',
      database: 'connected',
      timestamp: result.rows[0].now
    });
  } catch (err) {
    res.status(500).json({ 
      status: 'unhealthy',
      database: 'disconnected',
      error: err.message 
    });
  }
});

// Register new user
app.post('/api/register', async (req, res) => {
  const client = await pool.connect();
  try {
    const { email, password } = req.body;

    // Validation
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    // Check if user exists
    const userExists = await client.query(
      'SELECT * FROM users WHERE email = $1', 
      [email.toLowerCase()]
    );
    
    if (userExists.rows.length > 0) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert user
    const result = await client.query(
      'INSERT INTO users (email, password) VALUES ($1, $2) RETURNING id, email, created_at',
      [email.toLowerCase(), hashedPassword]
    );

    console.log(`✅ New user registered: ${email}`);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      user: result.rows[0]
    });
  } catch (err) {
    console.error('❌ Register error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  } finally {
    client.release();
  }
});

// Login
app.post('/api/login', async (req, res) => {
  const client = await pool.connect();
  try {
    const { email, password } = req.body;

    // Validation
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Get user
    const result = await client.query(
      'SELECT * FROM users WHERE email = $1', 
      [email.toLowerCase()]
    );
    
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = result.rows[0];

    // Check password
    const validPassword = await bcrypt.compare(password, user.password);
    
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Generate JWT
    const token = jwt.sign(
      { id: user.id, email: user.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    console.log(`✅ User logged in: ${email}`);

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        created_at: user.created_at
      }
    });
  } catch (err) {
    console.error('❌ Login error:', err);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  } finally {
    client.release();
  }
});

// Get user profile
app.get('/api/user', authenticateToken, async (req, res) => {
  const client = await pool.connect();
  try {
    const result = await client.query(
      'SELECT id, email, created_at FROM users WHERE id = $1',
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ 
      success: true,
      user: result.rows[0] 
    });
  } catch (err) {
    console.error('❌ Get user error:', err);
    res.status(500).json({ error: 'Failed to get user info' });
  } finally {
    client.release();
  }
});

// Get all solar panels for logged-in user
app.get('/api/panels', authenticateToken, async (req, res) => {
  const client = await pool.connect();
  try {
    const result = await client.query(
      'SELECT * FROM solar_panels WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );

    res.json({ 
      success: true,
      count: result.rows.length,
      panels: result.rows 
    });
  } catch (err) {
    console.error('❌ Get panels error:', err);
    res.status(500).json({ error: 'Failed to get panels' });
  } finally {
    client.release();
  }
});

// Save solar panels data
app.post('/api/panels', authenticateToken, async (req, res) => {
  const client = await pool.connect();
  try {
    const { panels } = req.body;

    if (!panels || !Array.isArray(panels)) {
      return res.status(400).json({ error: 'Panels array is required' });
    }

    if (panels.length === 0) {
      return res.status(400).json({ error: 'Panels array cannot be empty' });
    }

    const insertedPanels = [];

    for (const panel of panels) {
      const result = await client.query(
        `INSERT INTO solar_panels 
        (user_id, name, power, efficiency, status, temp, dirt_level) 
        VALUES ($1, $2, $3, $4, $5, $6, $7) 
        RETURNING *`,
        [
          req.user.id, 
          panel.name, 
          panel.power, 
          panel.efficiency, 
          panel.status, 
          panel.temp, 
          panel.dirt_level
        ]
      );
      insertedPanels.push(result.rows[0]);
    }

    console.log(`✅ Saved ${insertedPanels.length} panels for user ${req.user.email}`);

    res.status(201).json({
      success: true,
      message: `${insertedPanels.length} panels saved successfully`,
      panels: insertedPanels
    });
  } catch (err) {
    console.error('❌ Save panels error:', err);
    res.status(500).json({ error: 'Failed to save panels' });
  } finally {
    client.release();
  }
});

// Delete a specific panel
app.delete('/api/panels/:id', authenticateToken, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    const result = await client.query(
      'DELETE FROM solar_panels WHERE id = $1 AND user_id = $2 RETURNING *',
      [id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Panel not found' });
    }

    res.json({ 
      success: true,
      message: 'Panel deleted successfully',
      panel: result.rows[0]
    });
  } catch (err) {
    console.error('❌ Delete panel error:', err);
    res.status(500).json({ error: 'Failed to delete panel' });
  } finally {
    client.release();
  }
});

// Delete all user panels
app.delete('/api/panels', authenticateToken, async (req, res) => {
  const client = await pool.connect();
  try {
    const result = await client.query(
      'DELETE FROM solar_panels WHERE user_id = $1',
      [req.user.id]
    );

    res.json({ 
      success: true,
      message: `${result.rowCount} panels deleted successfully`,
      count: result.rowCount
    });
  } catch (err) {
    console.error('❌ Delete panels error:', err);
    res.status(500).json({ error: 'Failed to delete panels' });
  } finally {
    client.release();
  }
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server is running on port ${PORT}`);
  console.log(`🌐 Environment: ${process.env.NODE_ENV || 'development'}`);
});