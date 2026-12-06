// Base de datos SQLite (módulo nativo de Node 22, sin dependencias).
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'agenda.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('admin','leader')) DEFAULT 'leader',
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS ministries (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
    description TEXT NOT NULL DEFAULT '',
    color       TEXT NOT NULL DEFAULT '#1d4ed8',
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Encargados: relación usuario <-> ministerio (un líder puede tener varios ministerios)
  CREATE TABLE IF NOT EXISTS ministry_leaders (
    ministry_id INTEGER NOT NULL REFERENCES ministries(id) ON DELETE CASCADE,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (ministry_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS events (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    ministry_id INTEGER NOT NULL REFERENCES ministries(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    location    TEXT NOT NULL DEFAULT '',
    start_at    TEXT NOT NULL,   -- 'YYYY-MM-DDTHH:MM' hora local de la iglesia
    end_at      TEXT,
    created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_events_start ON events(start_at);

  CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
`);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}

// Primer arranque: crea un administrador si no existe ninguno.
function ensureAdmin() {
  const count = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='admin'").get().n;
  if (count > 0) return;
  const username = process.env.ADMIN_USER || 'admin';
  const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(6).toString('base64url');
  db.prepare('INSERT INTO users (name, username, password_hash, role) VALUES (?,?,?,?)')
    .run('Admin', username, hashPassword(password), 'admin');
  console.log('\n==============================================');
  console.log(' Usuario administrador creado');
  console.log(`   usuario:    ${username}`);
  console.log(`   contraseña: ${password}`);
  console.log(' Cambiala desde "Mi cuenta" después de entrar.');
  console.log('==============================================\n');
}

module.exports = { db, hashPassword, verifyPassword, ensureAdmin };
