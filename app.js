// ---------- Utilidades ----------
const pad2 = (n) => String(n).padStart(2, "0");
const toKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayKey = () => toKey(new Date());
const MONTHS_ES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const WEEKDAYS_LONG_ES = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];

function playChime(freqs) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = f;
      const t0 = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.12, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });
  } catch (e) { /* audio no disponible */ }
}

// ---------- Estado ----------
const STORAGE_KEY = "bitacora.tasks";
const DEVICE_KEY = "bitacora.deviceId";
let tasks = [];
try {
  tasks = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
} catch (e) {
  tasks = [];
}

let deviceId = localStorage.getItem(DEVICE_KEY);
if (!deviceId) {
  deviceId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random());
  localStorage.setItem(DEVICE_KEY, deviceId);
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  syncToCloud();
}

// ---------- Sincronización con Firebase (para notificaciones con la app cerrada) ----------
let fbApp = null, db = null, messaging = null, fcmToken = null;
let cloudReady = false;

function cloudConfigured() {
  return typeof firebaseConfig !== "undefined" && firebaseConfig.apiKey && firebaseConfig.apiKey !== "TU_API_KEY";
}

async function initCloud() {
  if (!cloudConfigured()) return; // el usuario aún no ha rellenado firebase-config.js
  try {
    fbApp = firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    cloudReady = true;

    // Antes de empezar a escribir, trae el estado remoto y fusiona los
    // avisos ya enviados por el servidor (evita duplicar notificaciones).
    await mergeFromCloud();

    if ("Notification" in window && Notification.permission === "granted") {
      await enableCloudPush();
    }
  } catch (e) {
    console.warn("No se pudo inicializar Firebase:", e);
  }
}

async function mergeFromCloud() {
  try {
    const doc = await db.collection("devices").doc(deviceId).get();
    if (!doc.exists) return;
    const remoteTasks = JSON.parse(doc.data().tasksJson || "[]");
    const byId = {};
    remoteTasks.forEach((t) => (byId[t.id] = t));
    tasks = tasks.map((t) => (byId[t.id] && byId[t.id].notified ? { ...t, notified: true } : t));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (e) {
    console.warn("No se pudo fusionar el estado remoto:", e);
  }
}

async function enableCloudPush() {
  if (!cloudReady || !("serviceWorker" in navigator)) return;
  try {
    messaging = firebase.messaging();
    const registration = await navigator.serviceWorker.ready;
    fcmToken = await messaging.getToken({
      vapidKey: (typeof VAPID_KEY !== "undefined" ? VAPID_KEY : undefined),
      serviceWorkerRegistration: registration,
    });
    syncToCloud();
  } catch (e) {
    console.warn("No se pudo obtener el token de notificaciones:", e);
  }
}

let syncTimer = null;
function syncToCloud() {
  if (!cloudReady) return;
  clearTimeout(syncTimer);
  // agrupa escrituras rápidas seguidas (añadir varias tareas seguidas, etc.)
  syncTimer = setTimeout(async () => {
    try {
      await db.collection("devices").doc(deviceId).set({
        token: fcmToken || null,
        tasksJson: JSON.stringify(tasks),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
    } catch (e) {
      console.warn("No se pudo sincronizar con la nube:", e);
    }
  }, 600);
}

let viewMonth = (() => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), 1); })();
let selectedDate = todayKey();

// ---------- Notificaciones ----------
const notifBtn = document.getElementById("notifBtn");
const bellIcon = document.getElementById("bellIcon");

function updateNotifIcon() {
  const granted = "Notification" in window && Notification.permission === "granted";
  notifBtn.classList.toggle("on", granted);
  bellIcon.innerHTML = granted
    ? '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'
    : '<path d="M13.73 21a1.94 1.94 0 0 1-3.4 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/>';
}
updateNotifIcon();

notifBtn.addEventListener("click", async () => {
  if (!("Notification" in window)) return;
  try {
    const perm = await Notification.requestPermission();
    if (perm === "granted") await enableCloudPush();
  } catch (e) { /* ignorado */ }
  updateNotifIcon();
});

function notify(title, body) {
  if ("Notification" in window && Notification.permission === "granted") {
    // Se usa el service worker cuando está disponible para que también
    // funcione con la app cerrada o en segundo plano.
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then((reg) => {
        reg.showNotification(title, { body, icon: "icons/icon-192.png", badge: "icons/icon-192.png" });
      });
    } else {
      try { new Notification(title, { body, icon: "icons/icon-192.png" }); } catch (e) {}
    }
  }
}

// ---------- Banner ----------
const banner = document.getElementById("banner");
const bannerTime = document.getElementById("bannerTime");
const bannerTitle = document.getElementById("bannerTitle");
document.getElementById("bannerClose").addEventListener("click", () => banner.classList.add("hidden"));

function showBanner(task) {
  bannerTime.textContent = "Hora de: " + task.time;
  bannerTitle.textContent = task.title;
  banner.classList.remove("hidden");
}

// ---------- Comprobación periódica de tareas ----------
function checkDueTasks() {
  const now = new Date();
  const nowKey = toKey(now);
  const nowHM = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  let changed = false;
  tasks.forEach((t) => {
    if (!t.done && !t.notified && t.date === nowKey && t.time === nowHM) {
      changed = true;
      t.notified = true;
      showBanner(t);
      playChime([740, 988]);
      notify("Tarea programada", `${t.time} · ${t.title}`);
    }
  });
  if (changed) saveTasks();
}
checkDueTasks();
setInterval(checkDueTasks, 15000);

// ---------- Calendario ----------
const calMonth = document.getElementById("calMonth");
const calGrid = document.getElementById("calGrid");
const dayLabel = document.getElementById("dayLabel");
const emptyNote = document.getElementById("emptyNote");
const taskList = document.getElementById("taskList");

document.getElementById("prevMonth").addEventListener("click", () => {
  viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1);
  renderCalendar();
});
document.getElementById("nextMonth").addEventListener("click", () => {
  viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1);
  renderCalendar();
});

function tasksByDate() {
  const map = {};
  tasks.forEach((t) => { (map[t.date] = map[t.date] || []).push(t); });
  return map;
}

function renderCalendar() {
  calMonth.textContent = `${MONTHS_ES[viewMonth.getMonth()]} ${viewMonth.getFullYear()}`;
  const firstOfMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1);
  const startWeekday = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();
  const byDate = tasksByDate();

  calGrid.innerHTML = "";
  for (let i = 0; i < startWeekday; i++) {
    calGrid.appendChild(document.createElement("div"));
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), d);
    const key = toKey(dateObj);
    const btn = document.createElement("button");
    btn.className = "cal-day";
    if (key === todayKey()) btn.classList.add("today");
    if (key === selectedDate) btn.classList.add("selected");
    const hasTasks = (byDate[key] || []).length > 0;
    btn.innerHTML = `<span>${d}</span><span class="dot ${hasTasks ? "show" : ""}"></span>`;
    btn.addEventListener("click", () => {
      selectedDate = key;
      renderCalendar();
      renderTasks();
    });
    calGrid.appendChild(btn);
  }
}

function renderTasks() {
  const dateObj = new Date(selectedDate + "T00:00:00");
  dayLabel.textContent = `${WEEKDAYS_LONG_ES[dateObj.getDay()]}, ${dateObj.getDate()} de ${MONTHS_ES[dateObj.getMonth()]}`;

  const list = tasks.filter((t) => t.date === selectedDate).sort((a, b) => a.time.localeCompare(b.time));
  taskList.innerHTML = "";
  emptyNote.classList.toggle("hidden", list.length > 0);

  list.forEach((t) => {
    const row = document.createElement("div");
    row.className = "task-row";
    row.innerHTML = `
      <button class="check ${t.done ? "done" : ""}" data-id="${t.id}" data-action="toggle">
        ${t.done ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : ""}
      </button>
      <div class="task-info">
        <div class="task-title ${t.done ? "done" : ""}">${escapeHtml(t.title)}</div>
        <div class="task-time">${t.time}</div>
      </div>
      <button class="task-del" data-id="${t.id}" data-action="delete">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg>
      </button>
    `;
    taskList.appendChild(row);
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

taskList.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.action === "toggle") {
    const t = tasks.find((x) => x.id === id);
    if (t) t.done = !t.done;
  } else if (btn.dataset.action === "delete") {
    tasks = tasks.filter((x) => x.id !== id);
  }
  saveTasks();
  renderCalendar();
  renderTasks();
});

document.getElementById("addBtn").addEventListener("click", addTask);
document.getElementById("newTitle").addEventListener("keydown", (e) => {
  if (e.key === "Enter") addTask();
});

function addTask() {
  const timeInput = document.getElementById("newTime");
  const titleInput = document.getElementById("newTitle");
  const title = titleInput.value.trim();
  if (!title) return;
  tasks.push({
    id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random())),
    date: selectedDate,
    time: timeInput.value || "09:00",
    title,
    done: false,
    notified: false,
  });
  saveTasks();
  titleInput.value = "";
  renderCalendar();
  renderTasks();
}

// ---------- Navegación ----------
const viewCalendario = document.getElementById("view-calendario");
const viewPomodoro = document.getElementById("view-pomodoro");
const navCalendario = document.getElementById("navCalendario");
const navPomodoro = document.getElementById("navPomodoro");

navCalendario.addEventListener("click", () => switchTab("calendario"));
navPomodoro.addEventListener("click", () => switchTab("pomodoro"));

function switchTab(tab) {
  viewCalendario.classList.toggle("hidden", tab !== "calendario");
  viewPomodoro.classList.toggle("hidden", tab !== "pomodoro");
  navCalendario.classList.toggle("active", tab === "calendario");
  navPomodoro.classList.toggle("active", tab === "pomodoro");
}

// ---------- Pomodoro ----------
const WORK = 25 * 60, SHORT = 5 * 60, LONG = 15 * 60;
let mode = "work";
let secondsLeft = WORK;
let running = false;
let cycles = 0;
let timerId = null;

const pomoMode = document.getElementById("pomoMode");
const ringTime = document.getElementById("ringTime");
const ringCycle = document.getElementById("ringCycle");
const progressRing = document.getElementById("progressRing");
const dotsEl = document.getElementById("dots").children;
const playBtn = document.getElementById("playBtn");
const playIcon = document.getElementById("playIcon");

const R = 92, C = 2 * Math.PI * R;
progressRing.style.strokeDasharray = C;

function modeTotal() { return mode === "work" ? WORK : mode === "short" ? SHORT : LONG; }

function renderPomodoro() {
  const total = modeTotal();
  const mm = pad2(Math.floor(secondsLeft / 60));
  const ss = pad2(secondsLeft % 60);
  ringTime.textContent = `${mm}:${ss}`;
  ringCycle.textContent = `ciclo ${Math.floor(cycles / 4) + 1}`;
  const progress = 1 - secondsLeft / total;
  progressRing.style.strokeDashoffset = C * (1 - progress);
  progressRing.style.stroke = mode === "work" ? "var(--accent)" : "var(--plum)";
  progressRing.style.transition = "stroke-dashoffset 1s linear";

  pomoMode.textContent = mode === "work" ? "Enfoque" : mode === "short" ? "Descanso breve" : "Descanso largo";
  pomoMode.className = "pomo-mode " + (mode === "work" ? "work" : "rest");

  for (let i = 0; i < 4; i++) {
    const filled = (cycles % 4 === 0 && cycles > 0) ? true : i < (cycles % 4);
    dotsEl[i].classList.toggle("on", filled);
  }

  playIcon.innerHTML = running
    ? '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'
    : '<polygon points="6 3 20 12 6 21 6 3"/>';
  playBtn.style.background = mode === "work" ? "var(--accent)" : "var(--plum)";
}

function tick() {
  secondsLeft -= 1;
  if (secondsLeft <= 0) {
    clearInterval(timerId);
    running = false;
    handleSegmentEnd();
    return;
  }
  renderPomodoro();
}

function handleSegmentEnd() {
  playChime([523, 659, 784]);
  notify("Pomodoro", "Tiempo cumplido — cambia de fase");
  if (mode === "work") {
    cycles += 1;
    mode = (cycles % 4 === 0) ? "long" : "short";
  } else {
    mode = "work";
  }
  secondsLeft = modeTotal();
  renderPomodoro();
}

playBtn.addEventListener("click", () => {
  running = !running;
  if (running) {
    timerId = setInterval(tick, 1000);
  } else {
    clearInterval(timerId);
  }
  renderPomodoro();
});

document.getElementById("resetBtn").addEventListener("click", () => {
  running = false;
  clearInterval(timerId);
  secondsLeft = modeTotal();
  renderPomodoro();
});

document.getElementById("skipBtn").addEventListener("click", () => {
  clearInterval(timerId);
  running = false;
  handleSegmentEnd();
});

// ---------- Inicio ----------
renderCalendar();
renderTasks();
renderPomodoro();
initCloud();

// ---------- Service worker ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  });
}
