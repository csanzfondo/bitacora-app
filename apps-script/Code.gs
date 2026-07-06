/**
 * BITÁCORA — comprobador de tareas programadas (gratuito, Google Apps Script)
 * -----------------------------------------------------------------------
 * Se ejecuta cada pocos minutos (trigger de tiempo) y:
 *   1) Lee todos los documentos de la colección "devices" en Firestore.
 *   2) Por cada dispositivo, mira si alguna tarea de hoy ya ha llegado
 *      a su hora y no se ha avisado todavía.
 *   3) Envía una notificación push (Firebase Cloud Messaging) al token
 *      de ese dispositivo y marca la tarea como "notified" en Firestore.
 *
 * Configuración necesaria (Editor → ⚙️ Configuración del proyecto →
 * Propiedades del script):
 *   PROJECT_ID    → el projectId de tu proyecto de Firebase
 *   CLIENT_EMAIL  → "client_email" del JSON de la cuenta de servicio
 *   PRIVATE_KEY   → "private_key" del JSON de la cuenta de servicio
 *                   (pégala tal cual, con los \n incluidos)
 *
 * Ver SETUP-NOTIFICACIONES.md para el paso a paso completo.
 */

function comprobarTareas() {
  const props = PropertiesService.getScriptProperties();
  const projectId = props.getProperty("PROJECT_ID");
  const clientEmail = props.getProperty("CLIENT_EMAIL");
  const privateKey = props.getProperty("PRIVATE_KEY").replace(/\\n/g, "\n");

  const accessToken = getAccessToken(clientEmail, privateKey);
  const devices = listDevices(projectId, accessToken);

  const now = new Date();
  const todayKey = Utilities.formatDate(now, "Europe/Madrid", "yyyy-MM-dd");
  const nowHM = Utilities.formatDate(now, "Europe/Madrid", "HH:mm");

  devices.forEach((device) => {
    const { docPath, token, tasks } = device;
    if (!token || !Array.isArray(tasks) || tasks.length === 0) return;

    let changed = false;
    tasks.forEach((t) => {
      if (!t.done && !t.notified && t.date === todayKey && t.time <= nowHM) {
        sendPush(projectId, accessToken, token, "Tarea programada", `${t.time} · ${t.title}`);
        t.notified = true;
        changed = true;
      }
    });

    if (changed) {
      updateDeviceTasks(projectId, accessToken, docPath, tasks);
    }
  });
}

// ---------- Autenticación con cuenta de servicio (JWT → access_token) ----------
function getAccessToken(clientEmail, privateKey) {
  const header = { alg: "RS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const claimSet = {
    iss: clientEmail,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };

  const b64 = (obj) =>
    Utilities.base64EncodeWebSafe(JSON.stringify(obj)).replace(/=+$/, "");
  const unsigned = `${b64(header)}.${b64(claimSet)}`;
  const signatureBytes = Utilities.computeRsaSha256Signature(unsigned, privateKey);
  const signature = Utilities.base64EncodeWebSafe(signatureBytes).replace(/=+$/, "");
  const jwt = `${unsigned}.${signature}`;

  const response = UrlFetchApp.fetch("https://oauth2.googleapis.com/token", {
    method: "post",
    payload: {
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    },
    muteHttpExceptions: true,
  });
  const json = JSON.parse(response.getContentText());
  if (!json.access_token) {
    throw new Error("No se pudo obtener el token de acceso: " + response.getContentText());
  }
  return json.access_token;
}

// ---------- Firestore REST: listar dispositivos ----------
function listDevices(projectId, accessToken) {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/devices`;
  const response = UrlFetchApp.fetch(url, {
    headers: { Authorization: "Bearer " + accessToken },
    muteHttpExceptions: true,
  });
  const json = JSON.parse(response.getContentText());
  if (!json.documents) return [];

  return json.documents.map((doc) => {
    const fields = doc.fields || {};
    const tasksJson = fields.tasksJson ? fields.tasksJson.stringValue : "[]";
    const token = fields.token ? fields.token.stringValue : null;
    let tasks = [];
    try { tasks = JSON.parse(tasksJson); } catch (e) { tasks = []; }
    return { docPath: doc.name, token, tasks };
  });
}

// ---------- Firestore REST: actualizar tasksJson de un dispositivo ----------
function updateDeviceTasks(projectId, accessToken, docPath, tasks) {
  const url = `https://firestore.googleapis.com/v1/${docPath}?updateMask.fieldPaths=tasksJson`;
  const body = { fields: { tasksJson: { stringValue: JSON.stringify(tasks) } } };
  UrlFetchApp.fetch(url, {
    method: "patch",
    headers: { Authorization: "Bearer " + accessToken },
    contentType: "application/json",
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
}

// ---------- FCM HTTP v1: enviar notificación push ----------
function sendPush(projectId, accessToken, token, title, body) {
  const url = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;
  const payload = {
    message: {
      token,
      notification: { title, body },
      webpush: {
        notification: { icon: "icons/icon-192.png" },
        fcm_options: { link: "/" },
      },
    },
  };
  UrlFetchApp.fetch(url, {
    method: "post",
    headers: { Authorization: "Bearer " + accessToken },
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
}

/**
 * Ejecuta esta función UNA VEZ manualmente (botón ▶ en el editor) para
 * crear el disparador automático cada 5 minutos. Si ya existe uno, bórralo
 * antes desde el menú "Activadores" (reloj, en la barra lateral).
 */
function crearActivador() {
  ScriptApp.newTrigger("comprobarTareas").timeBased().everyMinutes(5).create();
}
