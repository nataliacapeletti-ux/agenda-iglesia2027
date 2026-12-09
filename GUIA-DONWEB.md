# Subir la agenda a DonWeb (panel Ferozo)

Tiempo estimado: 20 minutos. No hace falta pasarle contraseñas a nadie.

## 1. Elegir dónde va a vivir

Tenés dos opciones:

- **Subcarpeta** de un sitio que ya tenés, por ejemplo `https://tudominio.com.ar/agenda/`. Es lo más simple.
- **Subdominio**, por ejemplo `https://agenda.tudominio.com.ar`. Se crea en **Dominios** del panel y te dice en qué carpeta poner los archivos.

## 2. Revisar la versión de PHP

**Mi Sitio Web → Configuración de PHP**: la agenda funciona desde **PHP 7.4**. Se recomienda **8.2**, porque 7.4
ya no recibe actualizaciones de seguridad, pero ese cambio afecta a todos los sitios del hosting: si lo hacés,
revisá después que tus otras páginas sigan funcionando (y si algo falla, volvé a 7.4).

## 3. Crear la base de datos

**Bases de datos → (crear nueva base MySQL)**. Anotá en un lugar seguro:

- servidor (host), muchas veces `localhost`
- nombre de la base
- usuario
- contraseña

## 4. Preparar los archivos

1. Bajá el código desde GitHub: **Code → Download ZIP** en la rama `php-donweb`, y descomprimilo.
2. Dentro de la carpeta `api`, copiá `config.example.php` como **`config.php`** y completá los 4 datos de la base.
   Revisá también `timezone` (zona horaria de la iglesia).
3. Opcional: en `app.js`, cambiá `CHURCH_NAME` por el nombre de la iglesia.

## 5. Subir los archivos

Con **Mi Sitio Web → Administrador de archivos** (o con FileZilla por FTP), subí **todo el contenido** de la carpeta
(incluidos los archivos `.htaccess`, que empiezan con punto) a la carpeta elegida en el paso 1.

Tiene que quedar así:

```
agenda/
├── .htaccess
├── index.html  app.js  styles.css  icon.svg  manifest.webmanifest
├── instalar.php
└── api/
    ├── .htaccess  index.php  config.php  schema.sql
    ├── lib/
    └── rutas/
```

## 6. Instalar

Abrí `https://tudominio.com.ar/agenda/instalar.php`, creá la cuenta de administración con una contraseña larga
y, cuando diga **¡Lista!**, **borrá `instalar.php`** desde el Administrador de archivos.

## 7. Activar HTTPS

Si el dominio ya tiene certificado SSL (candado), descomentá en el `.htaccess` principal las líneas de
"Fuerza HTTPS" (sacando los `#`). Así nadie usa la agenda sin cifrar.

## 8. Usarla

1. Entrá con la cuenta de administración → **Gestionar → Usuarios**: creá un usuario por cada líder.
2. **Gestionar → Ministerios**: creá cada ministerio y marcá su encargado.
3. Pasá la dirección a la iglesia. Los líderes entran con su usuario; el resto solo mira.

## Respaldos

El panel tiene **Mi Sitio Web → Copias de Seguridad**. Además, desde la app, **Gestionar → Respaldo** descarga
un archivo con todos los datos.

## Actualizar la app más adelante

Volvé a subir los archivos que cambiaron. **Nunca pises `api/config.php`** (tiene tus datos de la base).

## Si algo falla

- **"Falta api/config.php"**: el archivo no se subió o tiene otro nombre.
- **"No se pudo conectar con la base de datos"**: revisá host, nombre, usuario y contraseña en `config.php`.
- **La agenda carga pero no muestra nada / error 500**: mirá el log de errores de PHP en el panel; suele ser la versión de PHP (paso 2).
