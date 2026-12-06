# Agenda de la Iglesia

App web mobile-first para publicar la agenda de los ministerios de la iglesia.

- **Visitantes** (sin cuenta): ven la agenda en lista o calendario, filtran por ministerio, ven el detalle de cada evento y lo agregan a su calendario (.ics).
- **Líderes** (con usuario): crean, modifican y eliminan eventos **solo de los ministerios de los que son encargados**.
- **Administración**: crea, modifica y elimina ministerios y usuarios, asigna encargados y puede gestionar cualquier evento.
- Regla: todo ministerio tiene **al menos un encargado**. No se puede crear un ministerio sin encargado ni dejar uno sin encargado al editar o borrar usuarios.

## Requisitos

Node.js 22.13 o superior (usa el SQLite que viene con Node, sin dependencias nativas). Única dependencia: Express.

## Cómo correrla

```bash
npm install
npm run demo   # opcional: carga 3 ministerios y eventos de ejemplo (líderes ana, pablo, lucia / demo1234)
npm start      # http://localhost:3000
```

En el primer arranque se crea el usuario `admin` y su contraseña aparece en la consola.
Podés fijarla con `ADMIN_PASSWORD=... npm start`. Cambiala luego desde "Mi cuenta".

Variables de entorno: `PORT` (3000), `DB_PATH` (`data/agenda.db`), `ADMIN_USER`, `ADMIN_PASSWORD`, `TZ` (zona horaria del servidor, p. ej. `America/Argentina/Buenos_Aires`).

Para ver la app en el celular dentro de la misma red Wi-Fi: abrí `http://IP-de-tu-compu:3000`.
Se puede "Agregar a pantalla de inicio" (tiene manifest).

## Seguridad

- Contraseñas guardadas con hash `scrypt` y sal aleatoria; nunca en texto plano.
- Sesión en cookie `httpOnly`, `SameSite=Lax` y `Secure` cuando se sirve por HTTPS. Al cambiar la contraseña se cierran las demás sesiones.
- Límite de 8 intentos de login fallidos por IP y usuario cada 15 minutos.
- Protección CSRF: las peticiones que modifican datos se rechazan si vienen de otro sitio.
- Cabeceras de seguridad (CSP, `X-Frame-Options`, `nosniff`, HSTS en HTTPS) y redirección a HTTPS con `FORCE_HTTPS=1`.
- Permisos verificados en el servidor: un líder no puede tocar eventos de otro ministerio aunque arme la petición a mano.
- La base de datos **no** está en el repositorio (`data/` está en `.gitignore`).
- Respaldo: la administración puede descargar una copia completa desde "Gestionar → Respaldo".

## Publicar en Fly.io

Incluye `Dockerfile` y `fly.toml` (una máquina siempre encendida + volumen persistente en `/data` con snapshot diario del volumen, retenido 14 días).

```bash
fly launch --no-deploy            # usa fly.toml; elegí un nombre de app único
fly volumes create agenda_data --size 1 --region gru
fly secrets set ADMIN_PASSWORD='una-contraseña-larga'
fly deploy
```

Restaurar un snapshot: `fly volumes snapshots list <volumen>` y `fly volumes create agenda_data --snapshot-id <id>`.

## Estructura

```
server.js        API REST (Express) + permisos
db.js            esquema SQLite, hash de contraseñas (scrypt), admin inicial
seed-demo.js     datos de ejemplo
public/          SPA sin frameworks: index.html, app.js, styles.css
```

### API

| Método | Ruta | Quién |
|---|---|---|
| GET | `/api/events?from=&to=&ministry=` · `/api/events/:id` · `/api/ministries` | todos |
| POST | `/api/login` · `/api/logout` | todos |
| GET/PUT | `/api/me` · `/api/me/password` | con sesión |
| POST/PUT/DELETE | `/api/events[/:id]` | líder del ministerio o admin |
| POST/PUT/DELETE | `/api/ministries[/:id]` · `/api/users[/:id]` | admin |

## Suposiciones de esta primera versión

- Existe un rol **Administración** que gestiona ministerios y usuarios; los líderes no se registran solos, los da de alta la administración.
- Un usuario puede ser encargado de varios ministerios, y un ministerio puede tener varios encargados.
- Las fechas se guardan como hora local de la iglesia (una sola zona horaria).
- Eliminar un ministerio elimina sus eventos. Eliminar un usuario conserva sus eventos.
- Sin eventos recurrentes, imágenes ni notificaciones todavía.
- Sesión por cookie httpOnly de 30 días. En producción, servila detrás de HTTPS.
