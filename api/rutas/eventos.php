<?php
// Eventos: cualquiera los puede ver; los líderes gestionan solo los de sus ministerios.

// Las fechas salen con el formato que usa el navegador: 'AAAA-MM-DDTHH:MM'.
const EVENT_SELECT = "SELECT e.id, e.ministry_id, e.title, e.description, e.location,
        DATE_FORMAT(e.start_at, '%Y-%m-%dT%H:%i') AS start_at,
        DATE_FORMAT(e.end_at,   '%Y-%m-%dT%H:%i') AS end_at,
        m.name AS ministry_name, m.color AS ministry_color
    FROM events e JOIN ministries m ON m.id = e.ministry_id";

// Filtros opcionales: ?from=...&to=...&ministry=...
function route_events_list(): array
{
    $where = [];
    $params = [];
    if (!empty($_GET['from'])) {
        $where[] = 'COALESCE(e.end_at, e.start_at) >= ?';
        $params[] = datetime_field($_GET['from'], 'desde', true);
    }
    if (!empty($_GET['to'])) {
        $where[] = 'e.start_at <= ?';
        $params[] = datetime_field($_GET['to'], 'hasta', true);
    }
    if (!empty($_GET['ministry'])) {
        $where[] = 'e.ministry_id = ?';
        $params[] = (int) $_GET['ministry'];
    }
    $sql = EVENT_SELECT . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY e.start_at LIMIT 500';
    return q($sql, $params)->fetchAll();
}

function find_event(int $id): array
{
    $ev = q(EVENT_SELECT . ' WHERE e.id = ?', [$id])->fetch();
    if (!$ev) throw new HttpError(404, 'Evento no encontrado.');
    return $ev;
}

function route_events_get(int $id): array
{
    return find_event($id);
}

function event_input(): array
{
    $b = body();
    $ev = [
        'ministry_id' => (int) ($b['ministry_id'] ?? 0),
        'title'       => text_field($b['title'] ?? '', 'título', true, 120),
        'description' => text_field($b['description'] ?? '', 'descripción', false, 2000),
        'location'    => text_field($b['location'] ?? '', 'lugar', false, 160),
        'start_at'    => datetime_field($b['start_at'] ?? '', 'inicio', true),
        'end_at'      => datetime_field($b['end_at'] ?? '', 'fin', false),
    ];
    if ($ev['ministry_id'] <= 0) throw new HttpError(400, 'Elegí un ministerio.');
    if ($ev['end_at'] && $ev['end_at'] < $ev['start_at']) throw new HttpError(400, 'El fin no puede ser anterior al inicio.');
    return $ev;
}

// Verifica que el ministerio exista y que el usuario pueda gestionarlo.
function assert_can_edit(array $user, int $ministryId): void
{
    if (!q('SELECT 1 FROM ministries WHERE id = ?', [$ministryId])->fetch()) throw new HttpError(400, 'El ministerio no existe.');
    if (!can_edit_ministry($user, $ministryId)) throw new HttpError(403, 'Solo podés gestionar eventos de tus ministerios.');
}

function route_events_create(): array
{
    $user = require_user();
    $ev = event_input();
    assert_can_edit($user, $ev['ministry_id']);
    q('INSERT INTO events (ministry_id, title, description, location, start_at, end_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$ev['ministry_id'], $ev['title'], $ev['description'], $ev['location'], $ev['start_at'], $ev['end_at'], $user['id']]);
    http_response_code(201);
    return ['id' => (int) db()->lastInsertId()];
}

function route_events_update(int $id): array
{
    $user = require_user();
    $existing = find_event($id);
    assert_can_edit($user, $existing['ministry_id']); // tiene que poder editar el evento original...
    $ev = event_input();
    assert_can_edit($user, $ev['ministry_id']);       // ...y el ministerio al que lo mueve
    q('UPDATE events SET ministry_id = ?, title = ?, description = ?, location = ?, start_at = ?, end_at = ? WHERE id = ?',
        [$ev['ministry_id'], $ev['title'], $ev['description'], $ev['location'], $ev['start_at'], $ev['end_at'], $id]);
    return ['ok' => true];
}

function route_events_delete(int $id): array
{
    $user = require_user();
    $existing = find_event($id);
    assert_can_edit($user, $existing['ministry_id']);
    q('DELETE FROM events WHERE id = ?', [$id]);
    return ['ok' => true];
}
