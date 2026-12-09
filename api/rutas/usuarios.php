<?php
// Usuarios (solo administración) y respaldo de la base.

function route_users_list(): array
{
    require_admin();
    $users = q('SELECT id, name, username, role, created_at FROM users ORDER BY name')->fetchAll();
    $links = q('SELECT user_id, ministry_id FROM ministry_leaders')->fetchAll();
    foreach ($users as &$u) {
        $u['ministry_ids'] = [];
        foreach ($links as $l) {
            if ($l['user_id'] === $u['id']) $u['ministry_ids'][] = $l['ministry_id'];
        }
    }
    return $users;
}

function user_input(bool $passwordRequired): array
{
    $b = body();
    $u = [
        'name'         => text_field($b['name'] ?? '', 'nombre', true, 80),
        'username'     => mb_strtolower(text_field($b['username'] ?? '', 'usuario', true, 40)),
        'role'         => ($b['role'] ?? '') === 'admin' ? 'admin' : 'leader',
        'password'     => (string) ($b['password'] ?? ''),
        'ministry_ids' => id_list($b['ministry_ids'] ?? []),
    ];
    if (!preg_match('/^[a-z0-9._-]{3,40}$/', $u['username'])) {
        throw new HttpError(400, 'El usuario solo puede tener letras, números, punto, guion o guion bajo (mín. 3).');
    }
    if (($passwordRequired || $u['password'] !== '') && mb_strlen($u['password']) < 8) {
        throw new HttpError(400, 'La contraseña debe tener al menos 8 caracteres.');
    }
    return $u;
}

function set_user_ministries(int $userId, array $ministryIds): void
{
    q('DELETE FROM ministry_leaders WHERE user_id = ?', [$userId]);
    foreach ($ministryIds as $mid) {
        if (!q('SELECT 1 FROM ministries WHERE id = ?', [$mid])->fetch()) throw new HttpError(400, 'Algún ministerio seleccionado no existe.');
        q('INSERT INTO ministry_leaders (ministry_id, user_id) VALUES (?, ?)', [$mid, $userId]);
    }
}

function route_users_create(): array
{
    require_admin();
    $u = user_input(true);
    $id = transaction(function () use ($u) {
        unique_guard(fn () => q('INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?)',
            [$u['name'], $u['username'], password_hash($u['password'], PASSWORD_DEFAULT), $u['role']]),
            'Ese nombre de usuario ya está en uso.');
        $id = (int) db()->lastInsertId();
        set_user_ministries($id, $u['ministry_ids']);
        return $id;
    });
    http_response_code(201);
    return ['id' => $id];
}

function route_users_update(int $id): array
{
    $me = require_admin();
    $u = user_input(false);
    if ($id === $me['id'] && $u['role'] !== 'admin') throw new HttpError(400, 'No podés quitarte tu propio rol de administración.');
    transaction(function () use ($u, $id) {
        if (!q('SELECT 1 FROM users WHERE id = ?', [$id])->fetch()) throw new HttpError(404, 'Usuario no encontrado.');
        unique_guard(fn () => q('UPDATE users SET name = ?, username = ?, role = ? WHERE id = ?',
            [$u['name'], $u['username'], $u['role'], $id]), 'Ese nombre de usuario ya está en uso.');
        if ($u['password'] !== '') {
            q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash($u['password'], PASSWORD_DEFAULT), $id]);
        }
        set_user_ministries($id, $u['ministry_ids']);
        assert_every_ministry_has_leader();
        if ($u['role'] !== 'admin') q('DELETE FROM sessions WHERE user_id = ?', [$id]); // vuelve a entrar con sus permisos nuevos
    });
    return ['ok' => true];
}

function route_users_delete(int $id): array
{
    $me = require_admin();
    if ($id === $me['id']) throw new HttpError(400, 'No podés eliminar tu propio usuario.');
    transaction(function () use ($id) {
        if (q('DELETE FROM users WHERE id = ?', [$id])->rowCount() === 0) throw new HttpError(404, 'Usuario no encontrado.');
        assert_every_ministry_has_leader();
    });
    return ['ok' => true];
}

// Descarga un archivo .json con todos los datos (sin contraseñas ni sesiones).
function route_backup(): void
{
    require_admin();
    $data = [
        'generado'         => date('c'),
        'ministries'       => q('SELECT * FROM ministries')->fetchAll(),
        'users'            => q('SELECT id, name, username, role, created_at FROM users')->fetchAll(),
        'ministry_leaders' => q('SELECT * FROM ministry_leaders')->fetchAll(),
        'events'           => q('SELECT * FROM events')->fetchAll(),
    ];
    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="agenda-respaldo-' . date('Y-m-d') . '.json"');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit;
}
