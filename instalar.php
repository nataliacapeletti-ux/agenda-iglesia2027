<?php
// Instalación: crea las tablas y el primer usuario administrador.
// Solo funciona mientras no exista ningún administrador; después se desactiva sola.
// Podés borrar este archivo del hosting una vez instalada la agenda.

declare(strict_types=1);
require __DIR__ . '/api/lib/base.php';

$error = null;
$done = false;

try {
    date_default_timezone_set(config('timezone') ?: 'America/Argentina/Buenos_Aires');

    // 1) Crea las tablas que falten (si ya existen, no toca nada).
    $schema = file_get_contents(__DIR__ . '/api/schema.sql');
    $schema = preg_replace('/^--.*$/m', '', $schema);
    foreach (array_filter(array_map('trim', explode(';', $schema))) as $statement) {
        db()->exec($statement);
    }

    $hasAdmin = (bool) q("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1")->fetch();

    // 2) Si todavía no hay administración, crea la cuenta con los datos del formulario.
    if (!$hasAdmin && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $name = text_field($_POST['name'] ?? '', 'nombre', true, 80);
        $username = mb_strtolower(text_field($_POST['username'] ?? '', 'usuario', true, 40));
        $password = (string) ($_POST['password'] ?? '');
        if (!preg_match('/^[a-z0-9._-]{3,40}$/', $username)) throw new HttpError(400, 'Usuario inválido: letras, números, punto o guion (mín. 3).');
        if (mb_strlen($password) < 10) throw new HttpError(400, 'La contraseña debe tener al menos 10 caracteres.');
        q("INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, 'admin')",
            [$name, $username, password_hash($password, PASSWORD_DEFAULT)]);
        $done = true;
    } elseif ($hasAdmin) {
        $done = true;
    }
} catch (Throwable $e) {
    $error = $e instanceof HttpError ? $e->getMessage() : 'No se pudo conectar con la base de datos. Revisá api/config.php. (' . $e->getMessage() . ')';
}
?>
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Instalar agenda</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body style="padding-bottom:0">
  <main>
    <h1>Instalar la agenda</h1>
    <?php if ($error): ?>
      <div class="card"><p class="form-error"><?= htmlspecialchars($error) ?></p></div>
    <?php endif; ?>
    <?php if ($done): ?>
      <div class="card">
        <h2>¡Lista!</h2>
        <p>La base de datos está preparada y ya hay un usuario administrador.</p>
        <p class="muted">Por seguridad, podés borrar <strong>instalar.php</strong> del hosting.</p>
        <a class="btn block" href="./#/login">Ir a la agenda</a>
      </div>
    <?php elseif (!$error || $_SERVER['REQUEST_METHOD'] === 'POST'): ?>
      <form class="card" method="post">
        <p>Creá la cuenta de administración. Con ella vas a cargar ministerios y líderes.</p>
        <label for="name">Nombre</label><input id="name" name="name" required value="Administración">
        <label for="username">Usuario</label><input id="username" name="username" required autocapitalize="none" value="admin">
        <label for="password">Contraseña <span class="muted">(mín. 10 caracteres)</span></label>
        <input id="password" name="password" type="password" required minlength="10" autocomplete="new-password">
        <div class="actions"><button class="btn block" type="submit">Crear administración</button></div>
      </form>
    <?php endif; ?>
  </main>
</body>
</html>
