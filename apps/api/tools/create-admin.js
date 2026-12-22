require('dotenv').config();
const bcrypt = require('bcryptjs');

async function createAdmin() {
  const { ADMIN_LOGIN_EMAIL: email, ADMIN_LOGIN_PASSWORD: password, ADMIN_LOGIN_NAME: name = 'Admin' } = process.env;
  if (!email || !password || password.length < 12) {
    console.error('Set ADMIN_LOGIN_EMAIL and ADMIN_LOGIN_PASSWORD (12+ characters) to create or reset an admin login.');
    process.exitCode = 1;
    return;
  }
  // Loaded after the check above because it connects as soon as it loads.
  const pool = require('../src/db/connection');

  try {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    
    if (existing.length > 0) {
      await pool.query('UPDATE users SET password_hash = ?, is_admin = 1 WHERE email = ?', [passwordHash, email]);
      console.log('Admin user updated successfully.');
    } else {
      await pool.query(
        'INSERT INTO users (email, password_hash, name, is_admin) VALUES (?, ?, ?, 1)',
        [email, passwordHash, name]
      );
      console.log('Admin user created successfully.');
    }
  } catch (err) {
    console.error('Error:', err);
  } finally {
    pool.end();
  }
}

createAdmin();
