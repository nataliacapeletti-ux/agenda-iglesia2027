<?php
// Copiá este archivo como "config.php" (en esta misma carpeta) y completá los datos
// de la base que creaste en el panel de DonWeb (menú "Bases de datos").
// config.php NO se sube a GitHub: tiene contraseñas.

return [
    'db_host'  => 'localhost',
    'db_name'  => 'nombre_de_la_base',
    'db_user'  => 'usuario_de_la_base',
    'db_pass'  => 'contraseña_de_la_base',

    // Zona horaria de la iglesia (afecta qué eventos se consideran "próximos").
    'timezone' => 'America/Argentina/Buenos_Aires',

    // Días que dura una sesión abierta antes de pedir entrar de nuevo.
    'session_days' => 30,
];
