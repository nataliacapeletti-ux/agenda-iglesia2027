'use strict';
/* Agenda de la Iglesia — SPA sin frameworks, mobile-first. */

const CHURCH_NAME = 'Agenda de la Iglesia'; // cambiá esto por el nombre de tu iglesia
const API = 'api/index.php'; // dirección de la API (relativa: funciona en cualquier carpeta o subdominio)
// Arma la URL de la API pasando la ruta en ?r= (funciona en cualquier hosting, sin depender de PATH_INFO).
const apiUrl = (path) => { const [p, qs] = path.split('?'); return `${API}?r=${encodeURIComponent(p)}${qs ? '&' + qs : ''}`; };

// ---------------- utilidades ----------------
const $view = document.getElementById('view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseLocal = (s) => { const [d, t = '00:00'] = s.split('T'); const [y, m, dd] = d.split('-').map(Number); const [h, mi] = t.split(':').map(Number); return new Date(y, m - 1, dd, h, mi); };
const fmtTime = (s) => s.slice(11, 16);
const fmtDay = (d) => d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtLong = (s) => parseLocal(s).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const colorStyle = (c) => (/^#[0-9a-fA-F]{6}$/.test(c || '') ? `--c:${c}` : '');

const icons = {
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  login: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 1 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
};

let toastTimer;
function toast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'show' + (isError ? ' error' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), 2800);
}

async function api(path, opts = {}) {
  const res = await fetch(apiUrl(path), {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Algo salió mal. Probá de nuevo.');
  return data;
}

// ---------------- estado ----------------
const state = {
  me: null,
  ministries: [],
  agenda: { mode: 'list', ministry: null, month: (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })(), day: null },
};
const isAdmin = () => state.me?.role === 'admin';
const canEdit = (ministryId) => isAdmin() || (state.me?.ministry_ids || []).includes(Number(ministryId));
const editableMinistries = () => state.ministries.filter((m) => canEdit(m.id));

async function refreshSession() {
  state.me = (await api('/me')).user;
  document.getElementById('user-badge').textContent = state.me ? `${state.me.name}${isAdmin() ? ' · Administración' : ' · Líder'}` : 'Próximas actividades';
}
async function refreshMinistries() { state.ministries = await api('/ministries'); }

// ---------------- navegación ----------------
function renderNav(active) {
  const items = [
    { href: '#/', key: 'agenda', label: 'Agenda', icon: icons.calendar },
    { href: '#/ministerios', key: 'ministerios', label: 'Ministerios', icon: icons.people },
  ];
  if (state.me && editableMinistries().length) items.push({ href: '#/nuevo', key: 'nuevo', label: 'Nuevo', icon: icons.plus, fab: true });
  if (isAdmin()) items.push({ href: '#/admin', key: 'admin', label: 'Gestionar', icon: icons.gear });
  items.push(state.me ? { href: '#/cuenta', key: 'cuenta', label: 'Mi cuenta', icon: icons.user } : { href: '#/login', key: 'login', label: 'Entrar', icon: icons.login });
  document.getElementById('nav').innerHTML = items.map((i) =>
    `<a href="${i.href}" class="${i.fab ? 'fab' : ''}" ${active === i.key ? 'aria-current="page"' : ''}>
       ${i.fab ? `<span class="circle">${i.icon}</span>` : i.icon}<span>${i.label}</span></a>`).join('');
}

const routes = [
  [/^#?\/?$/, 'agenda', viewAgenda],
  [/^#\/evento\/(\d+)$/, 'agenda', viewEvent],
  [/^#\/evento\/(\d+)\/editar$/, 'agenda', viewEventForm],
  [/^#\/nuevo$/, 'nuevo', viewEventForm],
  [/^#\/ministerios$/, 'ministerios', viewMinistries],
  [/^#\/login$/, 'login', viewLogin],
  [/^#\/cuenta$/, 'cuenta', viewAccount],
  [/^#\/admin$/, 'admin', viewAdmin],
  [/^#\/admin\/ministerio\/(nuevo|\d+)$/, 'admin', viewMinistryForm],
  [/^#\/admin\/usuario\/(nuevo|\d+)$/, 'admin', viewUserForm],
];

async function router() {
  const hash = location.hash || '#/';
  const route = routes.find(([re]) => re.test(hash)) || routes[0];
  const params = hash.match(route[0])?.slice(1) || [];
  renderNav(route[1]);
  $view.innerHTML = '<p class="loading">Cargando…</p>';
  try { await route[2](...params); }
  catch (e) { $view.innerHTML = `<div class="card empty"><p>${esc(e.message)}</p><a class="btn secondary" href="#/">Volver a la agenda</a></div>`; }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', router);

// ---------------- vista: agenda ----------------
function eventCard(e) {
  // Mismo día: "a 21:30". Varios días: "hasta 23/12".
  const multi = endDay(e) !== e.start_at.slice(0, 10);
  const end = !e.end_at ? '' : multi
    ? `<small>hasta ${Number(e.end_at.slice(8, 10))}/${Number(e.end_at.slice(5, 7))}</small>`
    : `<small>a ${fmtTime(e.end_at)}</small>`;
  return `<a class="event" href="#/evento/${e.id}" style="${colorStyle(e.ministry_color)}">
    <div class="time">${fmtTime(e.start_at)}${end}</div>
    <div>
      <h3>${esc(e.title)}</h3>
      <div class="meta"><span class="pill"><span class="dot"></span>${esc(e.ministry_name)}</span>
      ${e.location ? ` · ${esc(e.location)}` : ''}</div>
    </div></a>`;
}

function groupByDay(events) {
  const today = ymd(new Date());
  const groups = new Map();
  for (const e of events) {
    const k = e.start_at.slice(0, 10);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  }
  return [...groups].map(([k, list]) =>
    `<section class="day-group"><h2 class="day-title ${k === today ? 'today' : ''}">${esc(fmtDay(parseLocal(k)))}</h2>${list.map(eventCard).join('')}</section>`).join('');
}

function emptyState(text) {
  return `<div class="card empty">${icons.calendar}<p>${esc(text)}</p>${state.me && editableMinistries().length ? '<a class="btn" href="#/nuevo">Crear un evento</a>' : ''}</div>`;
}

async function viewAgenda() {
  await refreshMinistries();
  const a = state.agenda;
  const chips = [`<button class="chip" data-m="" aria-pressed="${!a.ministry}">Todos</button>`]
    .concat(state.ministries.map((m) => `<button class="chip" data-m="${m.id}" aria-pressed="${a.ministry === m.id}" style="${colorStyle(m.color)}"><span class="dot"></span>${esc(m.name)}</button>`)).join('');

  let events, body;
  const q = a.ministry ? `&ministry=${a.ministry}` : '';
  if (a.mode === 'list') {
    events = await api(`/events?from=${ymd(new Date())}T00:00${q}`);
    body = events.length ? groupByDay(events) : emptyState('No hay eventos próximos.');
  } else {
    const first = a.month, last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    events = await api(`/events?from=${ymd(first)}T00:00&to=${ymd(last)}T23:59${q}`);
    // Al tocar un día se muestran todos los eventos que ocurren ese día (también los de varios días).
    const shown = a.day ? events.filter((e) => e.start_at.slice(0, 10) <= a.day && endDay(e) >= a.day) : events;
    const list = !shown.length ? emptyState(a.day ? 'No hay eventos este día.' : 'No hay eventos este mes.')
      : a.day ? `<section class="day-group"><h2 class="day-title ${a.day === ymd(new Date()) ? 'today' : ''}">${esc(fmtDay(parseLocal(a.day)))}</h2>${shown.map(eventCard).join('')}</section>`
      : groupByDay(shown);
    body = renderMonth(first, events) + list;
  }

  $view.innerHTML = `
    <div class="segmented" role="group" aria-label="Vista">
      <button data-mode="list" aria-pressed="${a.mode === 'list'}">Próximos</button>
      <button data-mode="month" aria-pressed="${a.mode === 'month'}">Calendario</button>
    </div>
    <div class="chips" role="group" aria-label="Filtrar por ministerio">${chips}</div>
    ${body}`;

  $view.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { a.mode = b.dataset.mode; a.day = null; viewAgenda(); });
  $view.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { a.ministry = b.dataset.m ? Number(b.dataset.m) : null; viewAgenda(); });
  $view.querySelectorAll('[data-nav]').forEach((b) => b.onclick = () => {
    a.month = new Date(a.month.getFullYear(), a.month.getMonth() + Number(b.dataset.nav), 1); a.day = null; viewAgenda();
  });
  $view.querySelectorAll('[data-day]').forEach((b) => b.onclick = () => { a.day = a.day === b.dataset.day ? null : b.dataset.day; viewAgenda(); });
}

// Último día de un evento ('AAAA-MM-DD'): el de su fin, o el de inicio si no tiene fin.
function endDay(e) {
  const end = e.end_at ? e.end_at.slice(0, 10) : '';
  return end > e.start_at.slice(0, 10) ? end : e.start_at.slice(0, 10);
}

// Días ('AAAA-MM-DD') que ocupa un evento, del primero al último.
function eventDays(e) {
  const days = [], last = endDay(e);
  for (let d = parseLocal(e.start_at.slice(0, 10)); ymd(d) <= last; d.setDate(d.getDate() + 1)) days.push(ymd(d));
  return days;
}

const MAX_BARS = 3; // cuántas barras entran en cada día del calendario

function renderMonth(first, events) {
  const a = state.agenda, today = ymd(new Date());
  // Cada evento se dibuja como una barra de su color en cada día que ocupa.
  // Para que la barra de un evento de varios días quede "en la misma fila" de un día al otro,
  // a cada evento se le asigna un carril (0, 1, 2…) libre en todos sus días.
  // Primero los que empiezan antes; si empiezan el mismo día, primero los más largos.
  const sorted = events.map((e) => ({ e, days: eventDays(e) }))
    .sort((x, y) => x.days[0].localeCompare(y.days[0]) || y.days.length - x.days.length);
  const lanes = {}; // lanes['2027-03-15'] = [barra del carril 0, barra del carril 1, …]
  const count = {}; // eventos por día (para el texto accesible)
  for (const { e, days } of sorted) {
    let lane = 0;
    while (days.some((k) => lanes[k] && lanes[k][lane])) lane++;
    days.forEach((k, i) => {
      (lanes[k] ||= [])[lane] = {
        color: e.ministry_color,
        title: e.title,
        // Bordes redondeados solo donde la barra empieza o termina.
        startsHere: i === 0,
        endsHere: i === days.length - 1,
      };
      count[k] = (count[k] || 0) + 1;
    });
  }
  const offset = (first.getDay() + 6) % 7; // semana empieza en lunes
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    if (i >= 35 && d.getMonth() !== first.getMonth()) break;
    const k = ymd(d);
    const weekday = (d.getDay() + 6) % 7; // 0 = lunes … 6 = domingo
    const dayLanes = (lanes[k] || []).slice(0, MAX_BARS);
    const bars = Array.from(dayLanes, (b) => {
      if (!b) return '<i class="bar gap"></i>'; // carril vacío: mantiene alineadas las barras
      const cls = ['bar',
        (b.startsHere || weekday === 0) && 'round-l', // también se redondea al cortar en el borde de la semana
        (b.endsHere || weekday === 6) && 'round-r',
        !b.startsHere && 'cont-l', // sigue desde el día anterior: se estira hasta el borde
        !b.endsHere && 'cont-r'].filter(Boolean).join(' ');
      return `<i class="${cls}" style="${colorStyle(b.color)}" title="${esc(b.title)}"></i>`;
    }).join('');
    const more = (lanes[k] || []).filter(Boolean).length > dayLanes.filter(Boolean).length ? '<b class="more">+</b>' : '';
    const cls = [d.getMonth() !== first.getMonth() && 'other', k === today && 'today', k === a.day && 'selected'].filter(Boolean).join(' ');
    cells += `<button class="${cls}" data-day="${k}" aria-label="${esc(fmtDay(d))}${count[k] ? `, ${count[k]} eventos` : ''}"><span class="num">${d.getDate()}${more}</span><span class="bars">${bars}</span></button>`;
  }
  const title = first.toLocaleDateString('es', { month: 'long', year: 'numeric' });
  return `<div class="card month">
    <div class="month-head"><button class="icon-btn" data-nav="-1" aria-label="Mes anterior">‹</button><h2>${esc(title)}</h2><button class="icon-btn" data-nav="1" aria-label="Mes siguiente">›</button></div>
    <div class="grid7">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((w) => `<div class="wd">${w}</div>`).join('')}${cells}</div></div>`;
}

// ---------------- vista: detalle de evento ----------------
async function viewEvent(id) {
  const e = await api(`/events/${id}`);
  const sameDay = e.end_at && e.end_at.slice(0, 10) === e.start_at.slice(0, 10);
  const when = `${esc(fmtLong(e.start_at))}<br>${fmtTime(e.start_at)}${e.end_at ? ` a ${sameDay ? fmtTime(e.end_at) : esc(fmtLong(e.end_at)) + ' ' + fmtTime(e.end_at)}` : ''} hs`;
  const mapUrl = e.location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.location)}` : '';
  $view.innerHTML = `
    <a class="back" href="#/">${icons.back} Agenda</a>
    <div class="hero" style="${colorStyle(e.ministry_color)}">
      <span class="pill">${esc(e.ministry_name)}</span>
      <h1 style="margin-top:.6rem">${esc(e.title)}</h1>
    </div>
    <div class="card">
      <div class="info-line">${icons.clock}<div>${when}</div></div>
      ${e.location ? `<div class="info-line">${icons.pin}<div><a href="${mapUrl}" target="_blank" rel="noopener">${esc(e.location)}</a></div></div>` : ''}
    </div>
    ${e.description ? `<div class="card"><h2>Detalles</h2><p class="description">${esc(e.description)}</p></div>` : ''}
    <div class="actions">
      <button class="btn secondary" id="ics">${icons.calendar.replace('<svg', '<svg width="20" height="20"')} Agregar a mi calendario</button>
      ${navigator.share ? '<button class="btn secondary" id="share">Compartir</button>' : ''}
    </div>
    ${state.me && canEdit(e.ministry_id) ? `
      <div class="actions">
        <a class="btn" href="#/evento/${e.id}/editar">Modificar</a>
        <button class="btn danger" id="del">Eliminar</button>
      </div>` : ''}`;

  document.getElementById('ics').onclick = () => downloadIcs(e);
  const share = document.getElementById('share');
  if (share) share.onclick = () => navigator.share({ title: e.title, text: `${e.title} — ${fmtLong(e.start_at)} ${fmtTime(e.start_at)}`, url: location.href }).catch(() => {});
  const del = document.getElementById('del');
  if (del) del.onclick = async () => {
    if (!confirm(`¿Eliminar "${e.title}"? Esta acción no se puede deshacer.`)) return;
    try { await api(`/events/${e.id}`, { method: 'DELETE' }); toast('Evento eliminado'); location.hash = '#/'; }
    catch (err) { toast(err.message, true); }
  };
}

function downloadIcs(e) {
  const f = (s) => s.replace(/[-:]/g, '') + '00';
  const endAt = e.end_at || (() => { const d = parseLocal(e.start_at); d.setHours(d.getHours() + 1); return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; })();
  const txt = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => '\\' + c);
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Agenda Iglesia//ES', 'BEGIN:VEVENT',
    `UID:evento-${e.id}@agenda-iglesia`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART:${f(e.start_at)}`, `DTEND:${f(endAt)}`, `SUMMARY:${txt(e.title)}`,
    `DESCRIPTION:${txt(`${e.ministry_name}\n${e.description}`)}`, `LOCATION:${txt(e.location)}`,
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `${e.title.replace(/[^\w\-áéíóúñ ]/gi, '').trim() || 'evento'}.ics`;
  a.click();
}

// ---------------- vista: formulario de evento ----------------
async function viewEventForm(id) {
  if (!state.me) { location.hash = '#/login'; return; }
  await refreshMinistries();
  const options = editableMinistries();
  if (!options.length) throw new Error('Todavía no sos encargado/a de ningún ministerio. Pedile a la administración que te asigne uno.');
  let e = { title: '', description: '', location: '', start_at: '', end_at: '', ministry_id: state.agenda.ministry && canEdit(state.agenda.ministry) ? state.agenda.ministry : options[0].id };
  if (id) e = await api(`/events/${id}`);
  if (id && !canEdit(e.ministry_id)) throw new Error('Solo podés modificar eventos de tus ministerios.');

  $view.innerHTML = `
    <a class="back" href="${id ? `#/evento/${id}` : '#/'}">${icons.back} Volver</a>
    <h1>${id ? 'Modificar evento' : 'Nuevo evento'}</h1>
    <form class="card" id="f" novalidate>
      <label for="ministry_id">Ministerio</label>
      <select id="ministry_id" name="ministry_id">${options.map((m) => `<option value="${m.id}" ${m.id === Number(e.ministry_id) ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
      <label for="title">Título</label>
      <input id="title" name="title" required maxlength="120" value="${esc(e.title)}" placeholder="Ej.: Reunión de jóvenes">
      <div class="row">
        <div><label for="start_at">Inicio</label><input id="start_at" name="start_at" type="datetime-local" required value="${esc(e.start_at)}"></div>
        <div><label for="end_at">Fin <span class="muted">(opcional)</span></label><input id="end_at" name="end_at" type="datetime-local" value="${esc(e.end_at || '')}"></div>
      </div>
      <label for="location">Lugar <span class="muted">(opcional)</span></label>
      <input id="location" name="location" maxlength="160" value="${esc(e.location)}" placeholder="Ej.: Salón principal">
      <label for="description">Descripción <span class="muted">(opcional)</span></label>
      <textarea id="description" name="description" maxlength="2000" placeholder="Qué hay que saber, qué traer…">${esc(e.description)}</textarea>
      <p class="form-error" id="err" hidden></p>
      <div class="actions"><button class="btn block" type="submit">${id ? 'Guardar cambios' : 'Crear evento'}</button></div>
    </form>`;

  const form = document.getElementById('f');
  form.start_at.onchange = () => { if (form.end_at.value && form.end_at.value < form.start_at.value) form.end_at.value = ''; };
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const body = Object.fromEntries(new FormData(form));
    await submit(form, async () => {
      const r = await api(id ? `/events/${id}` : '/events', { method: id ? 'PUT' : 'POST', body });
      toast(id ? 'Cambios guardados' : 'Evento creado');
      location.hash = `#/evento/${id || r.id}`;
    });
  };
}

async function submit(form, fn) {
  const btn = form.querySelector('[type=submit]'); const err = form.querySelector('.form-error');
  btn.disabled = true; err.hidden = true;
  try { await fn(); } catch (e) { err.textContent = e.message; err.hidden = false; }
  finally { btn.disabled = false; }
}

// ---------------- vista: ministerios ----------------
async function viewMinistries() {
  await refreshMinistries();
  $view.innerHTML = `
    <div class="page-head"><h1>Ministerios</h1>${isAdmin() ? '<a class="btn" href="#/admin/ministerio/nuevo">+ Nuevo</a>' : ''}</div>
    ${state.ministries.length ? state.ministries.map((m) => `
      <article class="card ministry" style="${colorStyle(m.color)}">
        <header><h2>${esc(m.name)}</h2><span class="count">${m.upcoming} próximo${m.upcoming === 1 ? '' : 's'}</span></header>
        ${m.description ? `<p>${esc(m.description)}</p>` : ''}
        <p class="muted">Encargado/a: ${esc(m.leaders.map((l) => l.name).join(', ') || '—')}</p>
        <div class="actions" style="margin-top:.4rem">
          <button class="btn secondary" data-see="${m.id}">Ver agenda</button>
          ${isAdmin() ? `<a class="btn secondary" href="#/admin/ministerio/${m.id}">Editar</a>` : ''}
        </div>
      </article>`).join('') : '<div class="card empty"><p>Todavía no hay ministerios.</p></div>'}`;
  $view.querySelectorAll('[data-see]').forEach((b) => b.onclick = () => { state.agenda.ministry = Number(b.dataset.see); state.agenda.mode = 'list'; location.hash = '#/'; });
}

// ---------------- vista: login y cuenta ----------------
async function viewLogin() {
  if (state.me) { location.hash = '#/cuenta'; return; }
  $view.innerHTML = `
    <h1>Entrar</h1>
    <p class="muted">Solo para líderes y encargados de ministerios. Para ver la agenda no necesitás cuenta.</p>
    <form class="card" id="f">
      <label for="username">Usuario</label>
      <input id="username" name="username" autocomplete="username" autocapitalize="none" required>
      <label for="password">Contraseña</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required>
      <p class="form-error" hidden></p>
      <div class="actions"><button class="btn block" type="submit">Entrar</button></div>
    </form>`;
  const form = document.getElementById('f');
  form.onsubmit = (ev) => { ev.preventDefault(); submit(form, async () => {
    await api('/login', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
    await refreshSession(); toast(`¡Hola, ${state.me.name}!`); location.hash = '#/';
  }); };
}

async function viewAccount() {
  if (!state.me) { location.hash = '#/login'; return; }
  await refreshMinistries();
  const mine = state.ministries.filter((m) => state.me.ministry_ids.includes(m.id));
  $view.innerHTML = `
    <h1>Mi cuenta</h1>
    <div class="card">
      <h2>${esc(state.me.name)}</h2>
      <p class="muted">Usuario: ${esc(state.me.username)} · ${isAdmin() ? 'Administración' : 'Líder de ministerio'}</p>
      <h3>Mis ministerios</h3>
      ${mine.length ? mine.map((m) => `<p><span class="pill" style="${colorStyle(m.color)}"><span class="dot"></span>${esc(m.name)}</span></p>`).join('') : `<p class="muted">${isAdmin() ? 'Como administración podés gestionar todos los ministerios.' : 'Todavía no tenés ministerios asignados.'}</p>`}
    </div>
    <form class="card" id="pw">
      <h2>Cambiar contraseña</h2>
      <label for="current">Contraseña actual</label><input id="current" name="current" type="password" autocomplete="current-password" required>
      <label for="next">Nueva contraseña <span class="muted">(mín. 8)</span></label><input id="next" name="next" type="password" autocomplete="new-password" minlength="8" required>
      <p class="form-error" hidden></p>
      <div class="actions"><button class="btn secondary block" type="submit">Actualizar contraseña</button></div>
    </form>
    <button class="btn danger block" id="logout">Cerrar sesión</button>`;
  const pw = document.getElementById('pw');
  pw.onsubmit = (ev) => { ev.preventDefault(); submit(pw, async () => {
    await api('/me/password', { method: 'PUT', body: Object.fromEntries(new FormData(pw)) }); pw.reset(); toast('Contraseña actualizada');
  }); };
  document.getElementById('logout').onclick = async () => { await api('/logout', { method: 'POST' }); await refreshSession(); toast('Sesión cerrada'); location.hash = '#/'; };
}

// ---------------- vistas de administración ----------------
let adminTab = 'ministerios';
async function viewAdmin() {
  if (!isAdmin()) throw new Error('Esta sección es solo para la administración.');
  await refreshMinistries();
  const users = await api('/users');
  const roleLabel = (u) => (u.role === 'admin' ? 'Administración' : 'Líder');
  const mName = (id) => state.ministries.find((m) => m.id === id)?.name;
  $view.innerHTML = `
    <h1>Gestionar</h1>
    <div class="segmented" role="group">
      <button data-tab="ministerios" aria-pressed="${adminTab === 'ministerios'}">Ministerios</button>
      <button data-tab="usuarios" aria-pressed="${adminTab === 'usuarios'}">Usuarios</button>
    </div>
    ${adminTab === 'ministerios' ? `
      <a class="btn block" href="#/admin/ministerio/nuevo" style="margin-bottom:.85rem">+ Nuevo ministerio</a>
      ${!users.some((u) => u.role === 'leader') ? '<p class="card muted">Consejo: primero creá los usuarios de los encargados en la pestaña "Usuarios", así podés asignarlos al crear cada ministerio.</p>' : ''}
      <div class="card">${state.ministries.map((m) => `
        <div class="list-item"><div><strong><span class="dot" style="${colorStyle(m.color)}"></span> ${esc(m.name)}</strong><br><span class="muted">${esc(m.leaders.map((l) => l.name).join(', '))}</span></div>
        <a class="btn secondary" href="#/admin/ministerio/${m.id}">Editar</a></div>`).join('') || '<p class="muted">Sin ministerios todavía.</p>'}</div>`
    : `
      <a class="btn block" href="#/admin/usuario/nuevo" style="margin-bottom:.85rem">+ Nuevo usuario</a>
      <div class="card">${users.map((u) => `
        <div class="list-item"><div><strong>${esc(u.name)}</strong> <span class="muted">@${esc(u.username)}</span><br>
          <span class="muted">${roleLabel(u)}${u.ministry_ids.length ? ' · ' + esc(u.ministry_ids.map(mName).join(', ')) : ''}</span></div>
        <a class="btn secondary" href="#/admin/usuario/${u.id}">Editar</a></div>`).join('')}</div>`}
    <div class="card" style="margin-top:1rem"><h2>Respaldo</h2>
      <p class="muted">Descargá una copia de ministerios, usuarios y eventos (sin contraseñas). El hosting además hace sus propias copias de seguridad.</p>
      <a class="btn secondary block" href="${apiUrl('/backup')}" download>Descargar respaldo (.json)</a></div>`;
  $view.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { adminTab = b.dataset.tab; viewAdmin(); });
}

async function viewMinistryForm(id) {
  if (!isAdmin()) throw new Error('Esta sección es solo para la administración.');
  const isNew = id === 'nuevo';
  await refreshMinistries();
  const users = await api('/users');
  const m = isNew ? { name: '', description: '', color: '#2563eb', leaders: [] } : state.ministries.find((x) => x.id === Number(id));
  if (!m) throw new Error('Ministerio no encontrado.');
  const leaderIds = m.leaders.map((l) => l.id);
  $view.innerHTML = `
    <a class="back" href="#/admin">${icons.back} Gestionar</a>
    <h1>${isNew ? 'Nuevo ministerio' : 'Editar ministerio'}</h1>
    <form class="card" id="f">
      <label for="name">Nombre</label><input id="name" name="name" required maxlength="80" value="${esc(m.name)}" placeholder="Ej.: Jóvenes">
      <label for="description">Descripción <span class="muted">(opcional)</span></label><textarea id="description" name="description" maxlength="500">${esc(m.description)}</textarea>
      <label for="color">Color en la agenda</label><input id="color" name="color" type="color" value="${esc(m.color)}">
      <fieldset style="border:0;padding:0;margin:0"><legend class="legend">Encargados <span class="muted">(al menos uno)</span></legend>
        <div class="check-list">${users.map((u) => `<label><input type="checkbox" name="leader_ids" value="${u.id}" ${leaderIds.includes(u.id) ? 'checked' : ''}> ${esc(u.name)} <span class="muted">@${esc(u.username)}</span></label>`).join('')}</div>
      </fieldset>
      <p class="form-error" hidden></p>
      <div class="actions"><button class="btn block" type="submit">${isNew ? 'Crear ministerio' : 'Guardar cambios'}</button></div>
    </form>
    ${isNew ? '' : '<button class="btn danger block" id="del">Eliminar ministerio</button>'}`;
  const form = document.getElementById('f');
  form.onsubmit = (ev) => { ev.preventDefault(); submit(form, async () => {
    const fd = new FormData(form);
    const body = { name: fd.get('name'), description: fd.get('description'), color: fd.get('color'), leader_ids: fd.getAll('leader_ids').map(Number) };
    await api(isNew ? '/ministries' : `/ministries/${id}`, { method: isNew ? 'POST' : 'PUT', body });
    toast(isNew ? 'Ministerio creado' : 'Cambios guardados'); adminTab = 'ministerios'; location.hash = '#/admin';
  }); };
  const del = document.getElementById('del');
  if (del) del.onclick = async () => {
    if (!confirm(`¿Eliminar el ministerio "${m.name}" y todos sus eventos (${m.upcoming} próximos)? No se puede deshacer.`)) return;
    try { await api(`/ministries/${id}`, { method: 'DELETE' }); toast('Ministerio eliminado'); location.hash = '#/admin'; }
    catch (e) { toast(e.message, true); }
  };
}

async function viewUserForm(id) {
  if (!isAdmin()) throw new Error('Esta sección es solo para la administración.');
  const isNew = id === 'nuevo';
  await refreshMinistries();
  const users = await api('/users');
  const u = isNew ? { name: '', username: '', role: 'leader', ministry_ids: [] } : users.find((x) => x.id === Number(id));
  if (!u) throw new Error('Usuario no encontrado.');
  const self = u.id === state.me.id;
  $view.innerHTML = `
    <a class="back" href="#/admin">${icons.back} Gestionar</a>
    <h1>${isNew ? 'Nuevo usuario' : 'Editar usuario'}</h1>
    <form class="card" id="f">
      <label for="name">Nombre y apellido</label><input id="name" name="name" required maxlength="80" value="${esc(u.name)}">
      <label for="username">Usuario <span class="muted">(para entrar)</span></label><input id="username" name="username" required autocapitalize="none" maxlength="40" value="${esc(u.username)}" placeholder="ej.: maria.lopez">
      <label for="password">${isNew ? 'Contraseña inicial' : 'Nueva contraseña'} <span class="muted">(${isNew ? 'mín. 8' : 'dejá vacío para no cambiarla'})</span></label>
      <input id="password" name="password" type="text" autocomplete="new-password" ${isNew ? 'required' : ''}>
      <label for="role">Rol</label>
      <select id="role" name="role" ${self ? 'disabled' : ''}>
        <option value="leader" ${u.role === 'leader' ? 'selected' : ''}>Líder: gestiona eventos de sus ministerios</option>
        <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Administración: gestiona todo</option>
      </select>
      <fieldset style="border:0;padding:0;margin:0"><legend class="legend">Encargado/a de</legend>
        <div class="check-list">${state.ministries.map((m) => `<label><input type="checkbox" name="ministry_ids" value="${m.id}" ${u.ministry_ids.includes(m.id) ? 'checked' : ''}> <span class="dot" style="${colorStyle(m.color)}"></span> ${esc(m.name)}</label>`).join('') || '<p class="muted">Todavía no hay ministerios.</p>'}</div>
      </fieldset>
      <p class="form-error" hidden></p>
      <div class="actions"><button class="btn block" type="submit">${isNew ? 'Crear usuario' : 'Guardar cambios'}</button></div>
    </form>
    ${isNew || self ? '' : '<button class="btn danger block" id="del">Eliminar usuario</button>'}`;
  const form = document.getElementById('f');
  form.onsubmit = (ev) => { ev.preventDefault(); submit(form, async () => {
    const fd = new FormData(form);
    const body = { name: fd.get('name'), username: fd.get('username'), password: fd.get('password'), role: self ? 'admin' : fd.get('role'), ministry_ids: fd.getAll('ministry_ids').map(Number) };
    await api(isNew ? '/users' : `/users/${id}`, { method: isNew ? 'POST' : 'PUT', body });
    if (self) await refreshSession();
    toast(isNew ? 'Usuario creado' : 'Cambios guardados'); adminTab = 'usuarios'; location.hash = '#/admin';
  }); };
  const del = document.getElementById('del');
  if (del) del.onclick = async () => {
    if (!confirm(`¿Eliminar a ${u.name}? Sus eventos se mantienen.`)) return;
    try { await api(`/users/${id}`, { method: 'DELETE' }); toast('Usuario eliminado'); adminTab = 'usuarios'; location.hash = '#/admin'; }
    catch (e) { toast(e.message, true); }
  };
}

// ---------------- inicio ----------------
document.getElementById('church-name').textContent = CHURCH_NAME;
document.title = CHURCH_NAME;
refreshSession().catch(() => {}).finally(router);
