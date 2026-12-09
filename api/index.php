<?php
// Punto de entrada de la API. Todas las peticiones del navegador llegan acá como
//   api/index.php/events/5   (o api/events/5 si el servidor tiene activado .htaccess)
// y este archivo decide qué función atender según el método (GET, POST, PUT, DELETE) y la ruta.

declare(strict_types=1);

require __DIR__ . '/lib/base.php';
require __DIR__ . '/lib/auth.php';
require __DIR__ . '/rutas/sesion.php';
require __DIR__ . '/rutas/ministerios.php';
require __DIR__ . '/rutas/eventos.php';
require __DIR__ . '/rutas/usuarios.php';

// ---------- cabeceras de seguridad ----------
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');
if (is_https()) header('Strict-Transport-Security: max-age=31536000');

// ---------- tabla de rutas ----------
// [método, ruta (expresión regular), función]. Lo que va entre paréntesis (\d+) se pasa como id.
$routes = [
    ['POST',   '#^/login$#',               'route_login'],
    ['POST',   '#^/logout$#',              'route_logout'],
    ['GET',    '#^/me$#',                  'route_me'],
    ['PUT',    '#^/me/password$#',         'route_change_password'],

    ['GET',    '#^/ministries$#',          'route_ministries_list'],
    ['POST',   '#^/ministries$#',          'route_ministries_create'],
    ['PUT',    '#^/ministries/(\d+)$#',    'route_ministries_update'],
    ['DELETE', '#^/ministries/(\d+)$#',    'route_ministries_delete'],

    ['GET',    '#^/events$#',              'route_events_list'],
    ['GET',    '#^/events/(\d+)$#',        'route_events_get'],
    ['POST',   '#^/events$#',              'route_events_create'],
    ['PUT',    '#^/events/(\d+)$#',        'route_events_update'],
    ['DELETE', '#^/events/(\d+)$#',        'route_events_delete'],

    ['GET',    '#^/users$#',               'route_users_list'],
    ['POST',   '#^/users$#',               'route_users_create'],
    ['PUT',    '#^/users/(\d+)$#',         'route_users_update'],
    ['DELETE', '#^/users/(\d+)$#',         'route_users_delete'],

    ['GET',    '#^/backup$#',              'route_backup'],
];

try {
    date_default_timezone_set(config('timezone') ?: 'America/Argentina/Buenos_Aires');

    $method = $_SERVER['REQUEST_METHOD'];
    // La ruta viene en PATH_INFO (index.php/events) o, como alternativa, en ?r=/events
    $path = $_SERVER['PATH_INFO'] ?? ($_GET['r'] ?? '/');
    $path = '/' . trim((string) $path, '/');

    // Protección CSRF: lo que modifica datos tiene que venir desde esta misma página.
    if (!in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? null;
        if ($origin !== null && parse_url($origin, PHP_URL_HOST) !== parse_url('//' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST)) {
            throw new HttpError(403, 'Origen no permitido.');
        }
    }

    foreach ($routes as [$routeMethod, $pattern, $handler]) {
        if ($routeMethod === $method && preg_match($pattern, $path, $m)) {
            $args = array_map('intval', array_slice($m, 1));
            send_json($handler(...$args), http_response_code() ?: 200);
        }
    }
    throw new HttpError(404, 'Ruta no encontrada.');
} catch (HttpError $e) {
    send_json(['error' => $e->getMessage()], $e->status);
} catch (Throwable $e) {
    error_log('[agenda] ' . $e); // queda en el log de errores del hosting
    send_json(['error' => 'Error interno del servidor.'], 500);
}
