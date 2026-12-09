<?php
// Entrar, salir, "quién soy" y cambio de contraseña.

function route_login(): array
{
    $b = body();
    $username = text_field($b['username'] ?? '', 'usuario', true, 40);
    $password = (string) ($b['password'] ?? '');
    $key = login_key($username);
    check_login_limit($key);

    $user = q('SELECT * FROM users WHERE username = ?', [$username])->fetch();
    if (!$user || !password_verify($password, $user['password_hash'])) {
        register_login_failure($key);
        throw new HttpError(401, 'Usuario o contraseña incorrectos.');
    }
    q('DELETE FROM login_attempts WHERE attempt_key = ?', [$key]);

    // Token aleatorio imposible de adivinar; se guarda en la base y en la cookie.
    $token = bin2hex(random_bytes(32));
    $expires = time() + config('session_days') * 86400;
    q('DELETE FROM sessions WHERE expires_at < ?', [now_sql()]);
    q('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', [$token, $user['id'], date('Y-m-d H:i:s', $expires)]);
    set_session_cookie($token, $expires);
    return ['ok' => true];
}

function route_logout(): array
{
    $token = current_token();
    if ($token) q('DELETE FROM sessions WHERE token = ?', [$token]);
    set_session_cookie('', time() - 3600);
    return ['ok' => true];
}

function route_me(): array
{
    return ['user' => current_user()];
}

function route_change_password(): array
{
    $user = require_user();
    $b = body();
    $hash = q('SELECT password_hash FROM users WHERE id = ?', [$user['id']])->fetchColumn();
    if (!password_verify((string) ($b['current'] ?? ''), $hash)) {
        throw new HttpError(400, 'La contraseña actual no es correcta.');
    }
    $next = (string) ($b['next'] ?? '');
    if (mb_strlen($next) < 8) throw new HttpError(400, 'La nueva contraseña debe tener al menos 8 caracteres.');
    q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash($next, PASSWORD_DEFAULT), $user['id']]);
    // Cierra las otras sesiones abiertas (por ejemplo, en otro celular).
    q('DELETE FROM sessions WHERE user_id = ? AND token <> ?', [$user['id'], current_token()]);
    return ['ok' => true];
}
