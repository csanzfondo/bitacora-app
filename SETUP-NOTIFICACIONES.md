# Notificaciones con la app cerrada — gratis, paso a paso

Esto añade lo mismo que ya conoces del proyecto de partes de trabajo: Firebase
como backend gratuito (plan Spark, sin tarjeta) + un pequeño script que revisa
las tareas cada pocos minutos y dispara el aviso aunque el móvil tenga la app
cerrada.

**Cómo funciona:** la app guarda tus tareas en Firestore además de en el móvil.
Un script de Google (Apps Script, gratis, sin servidor que mantener) se
despierta cada 5 minutos, mira si alguna tarea ya ha llegado a su hora, y si es
así envía una notificación push a tu móvil a través de Firebase Cloud
Messaging (FCM).

Es importante que sepas esto de antemano: **la comprobación es cada 5
minutos**, no al segundo exacto. Es la forma de que todo sea gratuito sin
límites de uso — un chequeo por minuto también sería gratis pero al límite de
la cuota diaria de Apps Script, así que 5 minutos es el punto cómodo. Si
programas una tarea a las 10:00, el aviso llegará entre las 10:00 y las 10:05.

---

## 1. Crear el proyecto de Firebase

1. Ve a https://console.firebase.google.com → **Crear proyecto**.
2. Ponle un nombre, por ejemplo `bitacora-tareas`. No hace falta Google
   Analytics, puedes desactivarlo.
3. Cuando esté creado, entra en **Compilación → Firestore Database → Crear
   base de datos**. Elige modo producción y la región más cercana (`eur3` o
   `europe-west1` si estás en España).
4. En **Compilación → Cloud Messaging**, no hay que activar nada extra, ya
   viene incluido.

## 2. Registrar tu app web y obtener la configuración pública

1. En la página principal del proyecto, pulsa el icono `</>` (añadir app
   web). Nombre: `Bitácora`. No hace falta hosting de Firebase.
2. Copia el objeto `firebaseConfig` que te muestra y pégalo en
   `firebase-config.js` (sustituye los valores de ejemplo).
3. Ve a ⚙️ **Configuración del proyecto → Cloud Messaging**. Baja hasta
   "Certificados push web" y pulsa **Generar par de claves**. Copia esa clave
   larga y pégala como `VAPID_KEY` en `firebase-config.js`.

Estos valores no son secretos — es normal que viajen dentro del código de una
app web de Firebase.

## 3. Reglas de Firestore

Por simplicidad (uso personal, un solo dispositivo, sin login), cada
dispositivo solo puede leer y escribir su propio documento. En Firestore →
**Reglas**, pega esto y publica:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /devices/{deviceId} {
      allow read, write: if true;
    }
  }
}
```

Nota honesta, igual que con la otra app: esto es una regla abierta, adecuada
para un prototipo personal. Si algún día quieres cerrarla del todo habría que
añadir autenticación (Firebase Auth anónima, por ejemplo) — se puede hacer
más adelante sin tocar el resto de la app.

## 4. Crear la cuenta de servicio (para que el script pueda hablar con Firestore y FCM)

1. En Firebase, ⚙️ **Configuración del proyecto → Cuentas de servicio**.
2. Pulsa **Generar nueva clave privada**. Se descarga un archivo `.json` —
   guárdalo, no lo subas nunca a GitHub ni lo compartas.
3. Ábrelo. Necesitarás dos campos de ahí: `client_email` y `private_key`.

## 5. Crear el script (Google Apps Script)

1. Ve a https://script.google.com → **Nuevo proyecto**.
2. Borra el contenido de `Código.gs` y pega el contenido de
   `apps-script/Code.gs` (incluido en esta carpeta).
3. Menú ⚙️ **Configuración del proyecto → Propiedades del script → Añadir
   propiedad del script**, y crea tres:
   - `PROJECT_ID` → el `projectId` de tu proyecto (lo ves en `firebase-config.js`)
   - `CLIENT_EMAIL` → el `client_email` del JSON descargado
   - `PRIVATE_KEY` → el `private_key` del JSON descargado (pégalo completo,
     con las líneas `-----BEGIN PRIVATE KEY-----` y `-----END PRIVATE KEY-----`)
4. En el editor, selecciona la función `crearActivador` en el desplegable de
   arriba y pulsa ▶ **Ejecutar** una vez. Te pedirá autorizar permisos la
   primera vez — acéptalos (es tu propio script, sobre tu propio proyecto).
5. Comprueba en el icono de reloj ⏰ ("Activadores") de la barra lateral que
   se ha creado un disparador de `comprobarTareas` cada 5 minutos.

Con eso, el script ya queda funcionando solo, gratis, sin que tengas que
mantener nada encendido.

## 6. Publicar la app actualizada

Sube de nuevo todos los archivos de esta carpeta (ya con `firebase-config.js`
relleno) a tu repositorio de GitHub Pages, igual que hiciste la primera vez.

En el móvil, abre la app, toca la campana 🔔 y concede el permiso de
notificaciones. Desde ese momento tu dispositivo queda registrado en
Firestore y empezará a recibir avisos aunque cierres la app.

## Límites y cosas a tener en cuenta

- **Cuota gratuita de Apps Script**: de sobra para esto (una ejecución cada 5
  minutos tarda menos de un segundo). No hace falta tarjeta ni plan de pago.
- **Firebase Spark (gratis)**: Firestore y Cloud Messaging tienen cuota
  gratuita generosísima para un uso personal — no vas a acercarte al límite.
- **iPhone**: las notificaciones push web funcionan desde iOS 16.4, pero solo
  si la app está **instalada** (añadida a pantalla de inicio), no en Safari
  normal. En Android funciona tanto instalada como en pestaña abierta.
- **Pomodoro**: esto solo cubre los avisos de tareas programadas. El aviso de
  "se acabó el Pomodoro" sigue necesitando la pestaña o la app abierta,
  porque depende del cronómetro en marcha en ese momento, no de una fecha
  fija — es una limitación normal de cualquier temporizador en el navegador.
