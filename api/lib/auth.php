<?php
// Sesiones, usuario actual y permisos.

const COOKIE_NAME = 'agenda_sid';

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

// Guarda en el navegador la cookie de sesión. httponly: el JavaScript no la puede leer.
function set_session_cookie(string $token, int $expires): void
{
    setcookie(COOKIE_NAME, $token, [
        'expires'  => $expires,
        'path'     => '/',
        'secure'   => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function current_token(): ?string
{
    $t = $_COOKIE[COOKIE_NAME] ?? null;
    return (is_string($t) && preg_match('/^[a-f0-9]{64}$/', $t)) ? $t : null;
}

// Usuario que hizo la petición (o null si es un visitante sin sesión).
function current_user(): ?array
{
    static $user = false;
    if ($user !== false) return $user;
    $user = null;
    $token = current_token();
    if ($token) {
        $row = q('SELECT u.id, u.name, u.username, u.role FROM sessions s JOIN users u ON u.id = s.user_id
                  WHERE s.token = ? AND s.expires_at > ?', [$token, now_sql()])->fetch();
        if ($row) {
            $row['ministry_ids'] = array_map('intval',
                q('SELECT ministry_id FROM ministry_leaders WHERE user_id = ?', [$row['id']])->fetchAll(PDO::FETCH_COLUMN));
            $user = $row;
        }
    }
    return $user;
}

function require_user(): array
{
    $u = current_user();
    if (!$u) throw new HttpError(401, 'Tenés que iniciar sesión.');
    return $u;
}

function require_admin(): array
{
    $u = require_user();
    if ($u['role'] !== 'admin') throw new HttpError(403, 'Solo la administración puede hacer esto.');
    return $u;
}

// La administración puede todo; un líder solo sus ministerios.
function can_edit_ministry(array $user, int $ministryId): bool
{
    return $user['role'] === 'admin' || in_array($ministryId, $user['ministry_ids'], true);
}

// Regla de la iglesia: ningún ministerio puede quedar sin encargado.
function assert_every_ministry_has_leader(): void
{
    $orphan = q('SELECT m.name FROM ministries m
                 WHERE NOT EXISTS (SELECT 1 FROM ministry_leaders ml WHERE ml.ministry_id = m.id) LIMIT 1')->fetchColumn();
    if ($orphan !== false) {
        throw new HttpError(409, "El ministerio \"$orphan\" quedaría sin encargado. Asigná otro encargado primero.");
    }
}

// ---------- límite de intentos de login ----------
const LOGIN_MAX_FAILURES = 8;
const LOGIN_WINDOW_MINUTES = 15;

function client_ip(): string
{
    return $_SERVER['REMOTE_ADDR'] ?? 'desconocida';
}

function login_key(string $username): string
{
    return substr(client_ip() . '|' . mb_strtolower($username), 0, 120);
}

function check_login_limit(string $key): void
{
    q('DELETE FROM login_attempts WHERE reset_at < ?', [now_sql()]);
    $failures = q('SELECT failures FROM login_attempts WHERE attempt_key = ?', [$key])->fetchColumn();
    if ($failures !== false && $failures >= LOGIN_MAX_FAILURES) {
        throw new HttpError(429, 'Demasiados intentos. Esperá unos minutos y probá de nuevo.');
    }
}

function register_login_failure(string $key): void
{
    $reset = date('Y-m-d H:i:s', time() + LOGIN_WINDOW_MINUTES * 60);
    q('INSERT INTO login_attempts (attempt_key, failures, reset_at) VALUES (?, 1, ?)
       ON DUPLICATE KEY UPDATE failures = failures + 1', [$key, $reset]);
}
