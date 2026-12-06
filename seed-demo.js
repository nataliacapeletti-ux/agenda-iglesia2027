// Carga datos de ejemplo: node seed-demo.js  (contraseña de los líderes: demo1234)
const { db, hashPassword, ensureAdmin } = require('./db');
ensureAdmin();
const pad = (n) => String(n).padStart(2, '0');
const at = (days, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(h)}:${pad(m)}`; };
const leaders = [['Ana Gómez', 'ana'], ['Pablo Díaz', 'pablo'], ['Lucía Ríos', 'lucia']];
const ministries = [
  ['Jóvenes', 'Encuentros y actividades para jóvenes de 15 a 25 años.', '#2563eb', 'ana'],
  ['Alabanza', 'Equipo de música y adoración.', '#0891b2', 'pablo'],
  ['Niños', 'Escuela dominical y actividades para los más chicos.', '#7c3aed', 'lucia'],
];
const ids = {};
for (const [name, username] of leaders) {
  const ex = db.prepare('SELECT id FROM users WHERE username=?').get(username);
  ids[username] = ex ? ex.id : Number(db.prepare("INSERT INTO users (name, username, password_hash, role) VALUES (?,?,?, 'leader')").run(name, username, hashPassword('demo1234')).lastInsertRowid);
}
for (const [name, desc, color, leader] of ministries) {
  if (db.prepare('SELECT 1 FROM ministries WHERE name=?').get(name)) continue;
  const mid = Number(db.prepare('INSERT INTO ministries (name, description, color) VALUES (?,?,?)').run(name, desc, color).lastInsertRowid);
  db.prepare('INSERT INTO ministry_leaders (ministry_id, user_id) VALUES (?,?)').run(mid, ids[leader]);
  const ev = db.prepare('INSERT INTO events (ministry_id, title, description, location, start_at, end_at, created_by) VALUES (?,?,?,?,?,?,?)');
  if (name === 'Jóvenes') { ev.run(mid, 'Reunión de jóvenes', 'Traé tu Biblia y un amigo.', 'Salón principal', at(1, 20), at(1, 22), ids[leader]); ev.run(mid, 'Retiro de verano', 'Inscripciones con Ana.', 'Campamento Las Lomas', at(9, 9), at(11, 18), ids[leader]); }
  if (name === 'Alabanza') { ev.run(mid, 'Ensayo general', '', 'Templo', at(0, 19, 30), at(0, 21, 30), ids[leader]); ev.run(mid, 'Culto de adoración', 'Noche especial de alabanza.', 'Templo', at(3, 19), at(3, 21), ids[leader]); }
  if (name === 'Niños') { ev.run(mid, 'Escuela dominical', 'Clases por edades.', 'Aulas 1 a 4', at(2, 10), at(2, 11, 30), ids[leader]); }
}
console.log('Datos de ejemplo cargados. Líderes: ana, pablo, lucia (contraseña: demo1234)');
