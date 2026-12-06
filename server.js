const express = require('express');
const crypto = require('node:crypto');
const path = require('node:path');
const { db, hashPassword, verifyPassword, ensureAdmin } = require('./db');

ensureAdmin();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // detrás del proxy HTTPS del hosting: req.secure y req.ip correctos

// Cabeceras de seguridad
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (process.env.FORCE_HTTPS === '1' && !req.secure && req.path !== '/healthz') return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
  next();
});
app.get('/healthz', (_req, res) => res.send('ok'));

// Protección CSRF: toda petición que modifica datos debe venir de este mismo sitio.
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  let sameSite = true;
  if (origin) { try { sameSite = new URL(origin).host === req.headers.host; } catch { sameSite = false; } }
  if (!sameSite) return res.status(403).json({ error: 'Origen no permitido.' });
  next();
});
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const SESSION_DAYS = 30;
const COOKIE = 'agenda_sid';

// ---------- utilidades ----------
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const wrap = (fn) => (req, res, next) => {
  try { const out = fn(req, res, next); if (out !== undefined) res.json(out); }
  catch (e) { next(e); }
};

function str(v, field, { required = false, max = 200 } = {}) {
  const s = (v ?? '').toString().trim();
  if (required && !s) throw new HttpError(400, `Falta el campo "${field}".`);
  if (s.length > max) throw new HttpError(400, `"${field}" es demasiado largo (máx. ${max}).`);
  return s;
}
const DT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
function dateTime(v, field, required) {
  const s = (v ?? '').toString().trim();
  if (!s) { if (required) throw new HttpError(400, `Falta "${field}".`); return null; }
  if (!DT_RE.test(s)) throw new HttpError(400, `"${field}" debe tener formato AAAA-MM-DDTHH:MM.`);
  return s;
}
function idList(v) {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map(Number).filter(Number.isInteger))];
}
function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}

// ---------- sesión ----------
function loadUser(req, _res, next) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  req.user = null;
  if (token) {
    const row = db.prepare(`SELECT u.id, u.name, u.username, u.role FROM sessions s JOIN users u ON u.id = s.user_id
                            WHERE s.token = ? AND s.expires_at > ?`).get(token, Date.now());
    if (row) {
      row.ministry_ids = db.prepare('SELECT ministry_id FROM ministry_leaders WHERE user_id = ?').all(row.id).map((r) => r.ministry_id);
      req.user = row;
    }
  }
  next();
}
app.use(loadUser);

const requireUser = (req, _res, next) => next(req.user ? undefined : new HttpError(401, 'Tenés que iniciar sesión.'));
const requireAdmin = (req, _res, next) =>
  next(!req.user ? new HttpError(401, 'Tenés que iniciar sesión.') : req.user.role !== 'admin' ? new HttpError(403, 'Solo la administración puede hacer esto.') : undefined);

function canEditMinistry(user, ministryId) {
  return user.role === 'admin' || user.ministry_ids.includes(Number(ministryId));
}

// Regla: todo ministerio debe tener al menos un encargado.
function assertEveryMinistryHasLeader() {
  const orphan = db.prepare(`SELECT m.name FROM ministries m
    WHERE NOT EXISTS (SELECT 1 FROM ministry_leaders ml WHERE ml.ministry_id = m.id)`).get();
  if (orphan) throw new HttpError(409, `El ministerio "${orphan.name}" quedaría sin encargado. Asigná otro encargado primero.`);
}
function inTransaction(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

// ---------- autenticación ----------
// Límite de intentos fallidos: 8 por IP+usuario cada 15 minutos.
const failedLogins = new Map();
const LOGIN_WINDOW = 15 * 60 * 1000, LOGIN_MAX = 8;
function loginKey(req, username) { return `${req.ip}|${username.toLowerCase()}`; }
function checkLoginLimit(key) {
  const now = Date.now();
  for (const [k, v] of failedLogins) if (v.reset < now) failedLogins.delete(k);
  const entry = failedLogins.get(key);
  if (entry && entry.count >= LOGIN_MAX) throw new HttpError(429, 'Demasiados intentos. Esperá unos minutos y probá de nuevo.');
}
function registerFailure(key) {
  const entry = failedLogins.get(key) || { count: 0, reset: Date.now() + LOGIN_WINDOW };
  entry.count++; failedLogins.set(key, entry);
}

app.post('/api/login', wrap((req, res) => {
  const username = str(req.body.username, 'usuario', { required: true });
  const password = (req.body.password ?? '').toString();
  const key = loginKey(req, username);
  checkLoginLimit(key);
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !verifyPassword(password, user.password_hash)) { registerFailure(key); throw new HttpError(401, 'Usuario o contraseña incorrectos.'); }
  failedLogins.delete(key);
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)').run(token, user.id, Date.now() + SESSION_DAYS * 864e5);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/', maxAge: SESSION_DAYS * 864e5 });
  return { ok: true };
}));

app.post('/api/logout', wrap((req, res) => {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.clearCookie(COOKIE);
  return { ok: true };
}));

app.get('/api/me', wrap((req) => ({ user: req.user })));

app.put('/api/me/password', requireUser, wrap((req) => {
  const current = (req.body.current ?? '').toString();
  const next = (req.body.next ?? '').toString();
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!verifyPassword(current, row.password_hash)) throw new HttpError(400, 'La contraseña actual no es correcta.');
  if (next.length < 8) throw new HttpError(400, 'La nueva contraseña debe tener al menos 8 caracteres.');
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(next), req.user.id);
  // Cierra las demás sesiones abiertas de este usuario.
  const token = parseCookies(req.headers.cookie)[COOKIE];
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').run(req.user.id, token);
  return { ok: true };
}));

// ---------- ministerios ----------
function ministriesWithLeaders() {
  const ministries = db.prepare(`SELECT m.*, (SELECT COUNT(*) FROM events e WHERE e.ministry_id = m.id AND e.start_at >= strftime('%Y-%m-%dT%H:%M','now','localtime')) AS upcoming
                                 FROM ministries m ORDER BY m.name`).all();
  const leaders = db.prepare('SELECT ml.ministry_id, u.id, u.name FROM ministry_leaders ml JOIN users u ON u.id = ml.user_id ORDER BY u.name').all();
  for (const m of ministries) m.leaders = leaders.filter((l) => l.ministry_id === m.id).map(({ id, name }) => ({ id, name }));
  return ministries;
}

app.get('/api/ministries', wrap(() => ministriesWithLeaders()));

function ministryInput(body) {
  const color = str(body.color, 'color', { max: 7 }) || '#1d4ed8';
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new HttpError(400, 'Color inválido.');
  return {
    name: str(body.name, 'nombre', { required: true, max: 80 }),
    description: str(body.description, 'descripción', { max: 500 }),
    color,
    leader_ids: idList(body.leader_ids),
  };
}
function setLeaders(ministryId, leaderIds) {
  if (leaderIds.length === 0) throw new HttpError(400, 'Cada ministerio necesita al menos un encargado.');
  const found = db.prepare(`SELECT COUNT(*) AS n FROM users WHERE id IN (${leaderIds.map(() => '?').join(',')})`).get(...leaderIds).n;
  if (found !== leaderIds.length) throw new HttpError(400, 'Algún encargado seleccionado no existe.');
  db.prepare('DELETE FROM ministry_leaders WHERE ministry_id = ?').run(ministryId);
  const ins = db.prepare('INSERT INTO ministry_leaders (ministry_id, user_id) VALUES (?,?)');
  for (const uid of leaderIds) ins.run(ministryId, uid);
}
function uniqueGuard(fn, msg) {
  try { return fn(); } catch (e) { if (/UNIQUE/.test(e.message)) throw new HttpError(409, msg); throw e; }
}

app.post('/api/ministries', requireAdmin, wrap((req, res) => {
  const m = ministryInput(req.body);
  const id = inTransaction(() => {
    const r = uniqueGuard(() => db.prepare('INSERT INTO ministries (name, description, color) VALUES (?,?,?)').run(m.name, m.description, m.color), 'Ya existe un ministerio con ese nombre.');
    setLeaders(r.lastInsertRowid, m.leader_ids);
    return Number(r.lastInsertRowid);
  });
  res.status(201);
  return { id };
}));

app.put('/api/ministries/:id', requireAdmin, wrap((req) => {
  const m = ministryInput(req.body);
  inTransaction(() => {
    const r = uniqueGuard(() => db.prepare('UPDATE ministries SET name=?, description=?, color=? WHERE id=?').run(m.name, m.description, m.color, req.params.id), 'Ya existe un ministerio con ese nombre.');
    if (r.changes === 0) throw new HttpError(404, 'Ministerio no encontrado.');
    setLeaders(Number(req.params.id), m.leader_ids);
  });
  return { ok: true };
}));

// Elimina también sus eventos (ON DELETE CASCADE).
app.delete('/api/ministries/:id', requireAdmin, wrap((req) => {
  const r = db.prepare('DELETE FROM ministries WHERE id = ?').run(req.params.id);
  if (r.changes === 0) throw new HttpError(404, 'Ministerio no encontrado.');
  return { ok: true };
}));

// ---------- eventos ----------
const EVENT_SELECT = `SELECT e.*, m.name AS ministry_name, m.color AS ministry_color
                      FROM events e JOIN ministries m ON m.id = e.ministry_id`;

app.get('/api/events', wrap((req) => {
  const where = [];
  const args = [];
  if (req.query.from) { where.push('COALESCE(e.end_at, e.start_at) >= ?'); args.push(String(req.query.from)); }
  if (req.query.to) { where.push('e.start_at <= ?'); args.push(String(req.query.to)); }
  if (req.query.ministry) { where.push('e.ministry_id = ?'); args.push(Number(req.query.ministry)); }
  const sql = `${EVENT_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY e.start_at LIMIT 500`;
  return db.prepare(sql).all(...args);
}));

app.get('/api/events/:id', wrap((req) => {
  const ev = db.prepare(`${EVENT_SELECT} WHERE e.id = ?`).get(req.params.id);
  if (!ev) throw new HttpError(404, 'Evento no encontrado.');
  return ev;
}));

function eventInput(body) {
  const ev = {
    ministry_id: Number(body.ministry_id),
    title: str(body.title, 'título', { required: true, max: 120 }),
    description: str(body.description, 'descripción', { max: 2000 }),
    location: str(body.location, 'lugar', { max: 160 }),
    start_at: dateTime(body.start_at, 'inicio', true),
    end_at: dateTime(body.end_at, 'fin', false),
  };
  if (!Number.isInteger(ev.ministry_id)) throw new HttpError(400, 'Elegí un ministerio.');
  if (ev.end_at && ev.end_at < ev.start_at) throw new HttpError(400, 'El fin no puede ser anterior al inicio.');
  return ev;
}
function assertCanEdit(user, ministryId) {
  if (!db.prepare('SELECT 1 FROM ministries WHERE id = ?').get(ministryId)) throw new HttpError(400, 'El ministerio no existe.');
  if (!canEditMinistry(user, ministryId)) throw new HttpError(403, 'Solo podés gestionar eventos de tus ministerios.');
}

app.post('/api/events', requireUser, wrap((req, res) => {
  const ev = eventInput(req.body);
  assertCanEdit(req.user, ev.ministry_id);
  const r = db.prepare(`INSERT INTO events (ministry_id, title, description, location, start_at, end_at, created_by)
                        VALUES (?,?,?,?,?,?,?)`).run(ev.ministry_id, ev.title, ev.description, ev.location, ev.start_at, ev.end_at, req.user.id);
  res.status(201);
  return { id: Number(r.lastInsertRowid) };
}));

app.put('/api/events/:id', requireUser, wrap((req) => {
  const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!existing) throw new HttpError(404, 'Evento no encontrado.');
  assertCanEdit(req.user, existing.ministry_id); // debe poder editar el original…
  const ev = eventInput(req.body);
  assertCanEdit(req.user, ev.ministry_id); // …y el ministerio destino
  db.prepare(`UPDATE events SET ministry_id=?, title=?, description=?, location=?, start_at=?, end_at=?, updated_at=datetime('now') WHERE id=?`)
    .run(ev.ministry_id, ev.title, ev.description, ev.location, ev.start_at, ev.end_at, req.params.id);
  return { ok: true };
}));

app.delete('/api/events/:id', requireUser, wrap((req) => {
  const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!existing) throw new HttpError(404, 'Evento no encontrado.');
  assertCanEdit(req.user, existing.ministry_id);
  db.prepare('DELETE FROM events WHERE id = ?').run(req.params.id);
  return { ok: true };
}));

// ---------- usuarios (solo administración) ----------
function listUsers() {
  const users = db.prepare('SELECT id, name, username, role, created_at FROM users ORDER BY name').all();
  const links = db.prepare('SELECT user_id, ministry_id FROM ministry_leaders').all();
  for (const u of users) u.ministry_ids = links.filter((l) => l.user_id === u.id).map((l) => l.ministry_id);
  return users;
}
app.get('/api/users', requireAdmin, wrap(() => listUsers()));

function userInput(body, { passwordRequired }) {
  const u = {
    name: str(body.name, 'nombre', { required: true, max: 80 }),
    username: str(body.username, 'usuario', { required: true, max: 40 }).toLowerCase(),
    role: body.role === 'admin' ? 'admin' : 'leader',
    password: (body.password ?? '').toString(),
    ministry_ids: idList(body.ministry_ids),
  };
  if (!/^[a-z0-9._-]{3,40}$/.test(u.username)) throw new HttpError(400, 'El usuario solo puede tener letras, números, punto, guion o guion bajo (mín. 3).');
  if ((passwordRequired || u.password) && u.password.length < 8) throw new HttpError(400, 'La contraseña debe tener al menos 8 caracteres.');
  return u;
}
function setUserMinistries(userId, ministryIds) {
  db.prepare('DELETE FROM ministry_leaders WHERE user_id = ?').run(userId);
  const ins = db.prepare('INSERT INTO ministry_leaders (ministry_id, user_id) VALUES (?,?)');
  for (const mid of ministryIds) {
    if (!db.prepare('SELECT 1 FROM ministries WHERE id = ?').get(mid)) throw new HttpError(400, 'Algún ministerio seleccionado no existe.');
    ins.run(mid, userId);
  }
}

app.post('/api/users', requireAdmin, wrap((req, res) => {
  const u = userInput(req.body, { passwordRequired: true });
  const id = inTransaction(() => {
    const r = uniqueGuard(() => db.prepare('INSERT INTO users (name, username, password_hash, role) VALUES (?,?,?,?)').run(u.name, u.username, hashPassword(u.password), u.role), 'Ese nombre de usuario ya está en uso.');
    setUserMinistries(r.lastInsertRowid, u.ministry_ids);
    return Number(r.lastInsertRowid);
  });
  res.status(201);
  return { id };
}));

app.put('/api/users/:id', requireAdmin, wrap((req) => {
  const id = Number(req.params.id);
  const u = userInput(req.body, { passwordRequired: false });
  if (id === req.user.id && u.role !== 'admin') throw new HttpError(400, 'No podés quitarte tu propio rol de administración.');
  inTransaction(() => {
    const r = uniqueGuard(() => db.prepare('UPDATE users SET name=?, username=?, role=? WHERE id=?').run(u.name, u.username, u.role, id), 'Ese nombre de usuario ya está en uso.');
    if (r.changes === 0) throw new HttpError(404, 'Usuario no encontrado.');
    if (u.password) db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(u.password), id);
    setUserMinistries(id, u.ministry_ids);
    assertEveryMinistryHasLeader();
    if (u.role !== 'admin') db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id); // fuerza re-login con permisos nuevos
  });
  return { ok: true };
}));

app.delete('/api/users/:id', requireAdmin, wrap((req) => {
  const id = Number(req.params.id);
  if (id === req.user.id) throw new HttpError(400, 'No podés eliminar tu propio usuario.');
  inTransaction(() => {
    const r = db.prepare('DELETE FROM users WHERE id = ?').run(id);
    if (r.changes === 0) throw new HttpError(404, 'Usuario no encontrado.');
    assertEveryMinistryHasLeader();
  });
  return { ok: true };
}));

// ---------- respaldo (solo administración) ----------
app.get('/api/backup', requireAdmin, (req, res, next) => {
  try {
    const os = require('node:os'), fs = require('node:fs');
    const file = path.join(os.tmpdir(), `agenda-respaldo-${Date.now()}.db`);
    db.exec(`VACUUM INTO '${file}'`); // copia consistente aunque la app esté en uso
    const day = new Date().toISOString().slice(0, 10);
    res.download(file, `agenda-respaldo-${day}.db`, () => fs.rm(file, { force: true }, () => {}));
  } catch (e) { next(e); }
});

// ---------- errores y SPA ----------
app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Ruta no encontrada.')));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use((err, _req, res, _next) => {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Error interno del servidor.' : err.message });
});

const PORT = Number(process.env.PORT) || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`Agenda de la iglesia en http://localhost:${PORT}`));
}
module.exports = app;
