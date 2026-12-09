<?php
// Funciones básicas que usan todas las rutas: configuración, base de datos,
// respuestas JSON, errores y validación de datos.

// ---------- configuración ----------
function config(string $key)
{
    static $config = null;
    if ($config === null) {
        $file = __DIR__ . '/../config.php';
        if (!file_exists($file)) {
            throw new HttpError(500, 'Falta api/config.php. Copiá config.example.php y completalo.');
        }
        $config = require $file;
    }
    return $config[$key] ?? null;
}

// ---------- base de datos ----------
// Devuelve siempre la misma conexión (PDO) a MySQL.
function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $dsn = 'mysql:host=' . config('db_host') . ';dbname=' . config('db_name') . ';charset=utf8mb4';
        $pdo = new PDO($dsn, config('db_user'), config('db_pass'), [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION, // los errores de SQL lanzan excepciones
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,       // filas como arrays asociativos
            PDO::ATTR_EMULATE_PREPARES   => false,                  // números llegan como números
        ]);
    }
    return $pdo;
}

// Ejecuta una consulta con parámetros (?), siempre así para evitar inyección SQL.
function q(string $sql, array $params = []): PDOStatement
{
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    return $stmt;
}

// Ejecuta $fn dentro de una transacción: si algo falla, se deshace todo.
function transaction(callable $fn)
{
    db()->beginTransaction();
    try {
        $result = $fn();
        db()->commit();
        return $result;
    } catch (Throwable $e) {
        db()->rollBack();
        throw $e;
    }
}

// Fecha y hora actual en la zona de la iglesia, formato MySQL.
function now_sql(): string
{
    return date('Y-m-d H:i:s');
}

// ---------- errores y respuestas ----------
// Error con código HTTP (400 datos mal, 401 sin sesión, 403 sin permiso, 404 no existe...).
class HttpError extends Exception
{
    public int $status;
    public function __construct(int $status, string $message)
    {
        parent::__construct($message);
        $this->status = $status;
    }
}

function send_json($data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

// Datos JSON que mandó el navegador en el cuerpo de la petición.
function body(): array
{
    static $body = null;
    if ($body === null) {
        $raw = file_get_contents('php://input');
        $body = $raw === '' ? [] : json_decode($raw, true);
        if (!is_array($body)) {
            throw new HttpError(400, 'Los datos enviados no son válidos.');
        }
    }
    return $body;
}

// ---------- validación ----------
function text_field($value, string $field, bool $required = false, int $max = 200): string
{
    $s = trim((string) ($value ?? ''));
    if ($required && $s === '') throw new HttpError(400, "Falta el campo \"$field\".");
    if (mb_strlen($s) > $max) throw new HttpError(400, "\"$field\" es demasiado largo (máx. $max).");
    return $s;
}

// Las fechas viajan como 'AAAA-MM-DDTHH:MM' (lo que usa el navegador) y se guardan como DATETIME.
function datetime_field($value, string $field, bool $required): ?string
{
    $s = trim((string) ($value ?? ''));
    if ($s === '') {
        if ($required) throw new HttpError(400, "Falta \"$field\".");
        return null;
    }
    if (!preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/', $s)) {
        throw new HttpError(400, "\"$field\" debe tener formato AAAA-MM-DDTHH:MM.");
    }
    return str_replace('T', ' ', $s) . ':00';
}

// Lista de ids numéricos sin repetidos.
function id_list($value): array
{
    if (!is_array($value)) return [];
    $ids = array_filter(array_map('intval', $value), fn ($n) => $n > 0);
    return array_values(array_unique($ids));
}

// Si MySQL rechaza un dato repetido (UNIQUE), devuelve un mensaje claro.
function unique_guard(callable $fn, string $message)
{
    try {
        return $fn();
    } catch (PDOException $e) {
        if ($e->getCode() === '23000' && strpos($e->getMessage(), 'Duplicate') !== false) {
            throw new HttpError(409, $message);
        }
        throw $e;
    }
}
