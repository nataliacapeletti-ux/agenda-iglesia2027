<?php
// Ministerios: cualquiera los puede ver; solo la administración los crea, edita o borra.

function route_ministries_list(): array
{
    $ministries = q("SELECT m.id, m.name, m.description, m.color,
                       (SELECT COUNT(*) FROM events e WHERE e.ministry_id = m.id AND e.start_at >= ?) AS upcoming
                     FROM ministries m ORDER BY m.name", [now_sql()])->fetchAll();
    $leaders = q('SELECT ml.ministry_id, u.id, u.name FROM ministry_leaders ml
                  JOIN users u ON u.id = ml.user_id ORDER BY u.name')->fetchAll();
    foreach ($ministries as &$m) {
        $m['leaders'] = [];
        foreach ($leaders as $l) {
            if ($l['ministry_id'] === $m['id']) $m['leaders'][] = ['id' => $l['id'], 'name' => $l['name']];
        }
    }
    return $ministries;
}

function ministry_input(): array
{
    $b = body();
    $color = text_field($b['color'] ?? '', 'color', false, 7) ?: '#1d4ed8';
    if (!preg_match('/^#[0-9a-fA-F]{6}$/', $color)) throw new HttpError(400, 'Color inválido.');
    return [
        'name'        => text_field($b['name'] ?? '', 'nombre', true, 80),
        'description' => text_field($b['description'] ?? '', 'descripción', false, 500),
        'color'       => $color,
        'leader_ids'  => id_list($b['leader_ids'] ?? []),
    ];
}

// Reemplaza los encargados de un ministerio. Exige al menos uno.
function set_ministry_leaders(int $ministryId, array $leaderIds): void
{
    if (count($leaderIds) === 0) throw new HttpError(400, 'Cada ministerio necesita al menos un encargado.');
    $placeholders = implode(',', array_fill(0, count($leaderIds), '?'));
    $found = q("SELECT COUNT(*) FROM users WHERE id IN ($placeholders)", $leaderIds)->fetchColumn();
    if ((int) $found !== count($leaderIds)) throw new HttpError(400, 'Algún encargado seleccionado no existe.');
    q('DELETE FROM ministry_leaders WHERE ministry_id = ?', [$ministryId]);
    foreach ($leaderIds as $uid) {
        q('INSERT INTO ministry_leaders (ministry_id, user_id) VALUES (?, ?)', [$ministryId, $uid]);
    }
}

function route_ministries_create(): array
{
    require_admin();
    $m = ministry_input();
    $id = transaction(function () use ($m) {
        unique_guard(fn () => q('INSERT INTO ministries (name, description, color) VALUES (?, ?, ?)',
            [$m['name'], $m['description'], $m['color']]), 'Ya existe un ministerio con ese nombre.');
        $id = (int) db()->lastInsertId();
        set_ministry_leaders($id, $m['leader_ids']);
        return $id;
    });
    http_response_code(201);
    return ['id' => $id];
}

function route_ministries_update(int $id): array
{
    require_admin();
    $m = ministry_input();
    transaction(function () use ($m, $id) {
        if (!q('SELECT 1 FROM ministries WHERE id = ?', [$id])->fetch()) throw new HttpError(404, 'Ministerio no encontrado.');
        unique_guard(fn () => q('UPDATE ministries SET name = ?, description = ?, color = ? WHERE id = ?',
            [$m['name'], $m['description'], $m['color'], $id]), 'Ya existe un ministerio con ese nombre.');
        set_ministry_leaders($id, $m['leader_ids']);
    });
    return ['ok' => true];
}

// Borrar un ministerio borra también sus eventos (ON DELETE CASCADE en la base).
function route_ministries_delete(int $id): array
{
    require_admin();
    if (q('DELETE FROM ministries WHERE id = ?', [$id])->rowCount() === 0) throw new HttpError(404, 'Ministerio no encontrado.');
    return ['ok' => true];
}
