# Bitácora — PWA instalable

## Qué contiene esta carpeta
- `index.html`, `styles.css`, `app.js` — la aplicación (vanilla JS, sin frameworks, sin build).
- `manifest.json` — hace que el navegador pueda instalarla como app.
- `service-worker.js` — cachea los archivos y permite que funcione sin conexión; usa
  estrategia "network-first" para que siempre veas la última versión publicada.
- `icons/` — iconos 192px y 512px, normal y "maskable" (para Android adaptativo).

Los datos (tareas) se guardan con `localStorage`, en el propio dispositivo. No hay
servidor ni base de datos: es 100% local y gratis.

## Publicarla en GitHub Pages (igual que tu app de partes de trabajo)

1. Crea un repositorio nuevo en tu cuenta `csanzfondo`, por ejemplo `bitacora`.
2. Sube todos los archivos de esta carpeta a la raíz del repositorio (o a `/docs` si
   prefieres esa carpeta).
3. En **Settings → Pages**, selecciona la rama y carpeta donde subiste los archivos.
4. En unos minutos estará disponible en:
   `https://csanzfondo.github.io/bitacora/`

## Instalarla en el móvil

- **Android (Chrome):** abre la URL, toca el menú (⋮) → "Añadir a pantalla de inicio"
  o espera al aviso automático de instalación.
- **iPhone (Safari):** abre la URL, toca Compartir → "Añadir a pantalla de inicio".
  (Nota: en iOS las notificaciones push de fondo tienen soporte limitado incluso
  como PWA instalada; en Android funcionan mejor.)

Si además quieres un `.apk` instalable como hiciste con la otra app, puedes pasar
esta misma URL por **PWABuilder** (pwabuilder.com) siguiendo el mismo proceso que
ya conoces: te generará el paquete Android con los Digital Asset Links para quitar
la barra de URL.

## Notificaciones

Al abrir la app, el icono de campana pide permiso de notificaciones al navegador.
Con el permiso concedido:
- Mientras la app está abierta, un sonido + un banner interno te avisan al
  instante cuando llega la hora de una tarea (esto siempre funciona, no
  depende de ninguna configuración extra).
- Con la app **cerrada**, un pequeño backend gratuito (Firebase + Google Apps
  Script) revisa tus tareas cada 5 minutos y dispara una notificación push
  real. Sigue las instrucciones de **`SETUP-NOTIFICACIONES.md`** para
  activarlo — son los mismos servicios gratuitos que usaste en la app de
  partes de trabajo, sin coste ni tarjeta.

El Pomodoro solo avisa mientras el cronómetro está en marcha con la app
abierta: al depender de una cuenta atrás en curso (no de una fecha fija), no
se puede programar como push desde el servidor.

## Personalizar

- Colores y tipografías: todo está definido como variables al principio de
  `styles.css` (`--bg`, `--ink`, `--accent`, etc.).
- Duraciones del Pomodoro: constantes `WORK`, `SHORT`, `LONG` al principio del
  bloque "Pomodoro" en `app.js` (en segundos).
