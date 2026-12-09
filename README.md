# Agenda de la Iglesia

App web para publicar la agenda de los ministerios de la iglesia. Pensada para el celular.

- **Visitantes** (sin cuenta): ven la agenda en lista o calendario, filtran por ministerio y agregan eventos a su calendario.
- **Líderes**: crean, modifican y eliminan eventos **solo de los ministerios a su cargo**.
- **Administración**: gestiona ministerios, usuarios y encargados, y puede tocar cualquier evento.
- Regla: todo ministerio tiene **al menos un encargado**.

Funciona en cualquier hosting con **PHP 7.4 o superior** (recomendado 8.2) y **MySQL/MariaDB** (por ejemplo, DonWeb/Ferozo).
Para subirla a tu hosting seguí **[GUIA-DONWEB.md](GUIA-DONWEB.md)**.

---

## Cómo funciona (para entenderla y modificarla)

La app tiene dos partes que se hablan por internet:

```
 Celular / navegador                         Hosting
┌─────────────────────────┐   pide datos   ┌─────────────────────────┐     ┌─────────┐
│ index.html  (estructura)│ ─────────────▶ │ api/index.php  (PHP)    │ ──▶ │  MySQL  │
│ styles.css  (diseño)    │   JSON         │  decide qué hacer y     │     │ (datos) │
│ app.js      (pantallas) │ ◀───────────── │  controla los permisos  │ ◀── │         │
└─────────────────────────┘                └─────────────────────────┘     └─────────┘
```

1. **El frente (frontend)**: `index.html`, `styles.css` y `app.js`. Es una sola página; `app.js` dibuja cada
   pantalla (agenda, evento, formularios) según lo que diga la dirección después de `#` (por ejemplo `#/ministerios`).
2. **La API (backend)**: `api/index.php` recibe pedidos como `GET api/index.php?r=/events` y responde con datos en
   formato JSON. Nunca confía en el navegador: **los permisos se controlan acá**.
3. **La base de datos**: MySQL guarda usuarios, ministerios, encargados y eventos (ver `api/schema.sql`).

### Archivos

| Archivo | Qué hace |
|---|---|
| `index.html` | Esqueleto de la página. |
| `styles.css` | Colores (variables `--blue-...` al principio), tipografía y diseño. |
| `app.js` | Todas las pantallas. Arriba está `CHURCH_NAME` para poner el nombre de la iglesia. |
| `instalar.php` | Crea las tablas y la primera cuenta de administración. Se usa una sola vez. |
| `api/index.php` | Tabla de rutas: qué función atiende cada pedido. |
| `api/lib/base.php` | Conexión a MySQL, respuestas JSON, validación de datos. |
| `api/lib/auth.php` | Sesiones, usuario actual, permisos y límite de intentos de login. |
| `api/rutas/*.php` | Lógica de cada tema: sesión, ministerios, eventos, usuarios. |
| `api/schema.sql` | Estructura de las tablas. |
| `api/config.example.php` | Modelo de configuración. La real (`config.php`) no se sube a GitHub. |

### La API

| Método | Ruta | Quién |
|---|---|---|
| GET | `/events?from=&to=&ministry=` · `/events/{id}` · `/ministries` | todos |
| POST | `/login` · `/logout` | todos |
| GET / PUT | `/me` · `/me/password` | con sesión |
| POST / PUT / DELETE | `/events[/{id}]` | líder de ese ministerio o administración |
| POST / PUT / DELETE | `/ministries[/{id}]` · `/users[/{id}]` | administración |
| GET | `/backup` | administración (descarga un .json) |

### Ejemplo: agregar un campo nuevo a los eventos (p. ej. "responsable")

1. Base: en phpMyAdmin, `ALTER TABLE events ADD responsable VARCHAR(80) NOT NULL DEFAULT '';` (y agregalo en `schema.sql`).
2. API: en `api/rutas/eventos.php`, sumalo a `EVENT_SELECT`, a `event_input()` y a los `INSERT`/`UPDATE`.
3. Pantallas: en `app.js`, agregá el `<input>` en `viewEventForm` y mostralo en `viewEvent`.

## Seguridad

- Contraseñas guardadas con `password_hash` (nunca en texto plano).
- Sesión en cookie `httpOnly` y `SameSite=Lax`; `Secure` cuando el sitio usa HTTPS.
- Máximo 8 intentos fallidos de login por IP y usuario cada 15 minutos.
- Protección CSRF: lo que modifica datos tiene que venir de la misma página.
- Todas las consultas usan parámetros (`?`), así no hay inyección SQL.
- `.htaccess` bloquea el acceso a `config.php`, `schema.sql` y las carpetas internas.

## Probar en tu computadora

Necesitás PHP y MySQL (por ejemplo con [XAMPP](https://www.apachefriends.org/es/)). Copiá la carpeta dentro de
`htdocs`, creá una base vacía en phpMyAdmin, copiá `api/config.example.php` como `api/config.php` con esos datos
y abrí `http://localhost/agenda-iglesia2027/instalar.php`.

Sin XAMPP, con PHP instalado: `php -S localhost:8080` en la carpeta del proyecto.
