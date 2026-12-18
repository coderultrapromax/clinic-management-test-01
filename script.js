// ClinicDesk prototype: browser-only demo. Do not enter real patient data.
const DEMO_USERNAME = "admin";
const DEMO_PASSWORD = "pass";
const SUPERADMIN_USERNAME = "superadmin";
const SUPERADMIN_PASSWORD = "superpass";

const $ = (id) => document.getElementById(id);
const loginForm = $("loginForm");
const loginView = $("loginView");
const workspaceView = $("workspaceView");
const doctorWorkspace = $("doctorWorkspace");
const formMessage = $("formMessage");
const appointmentForm = $("appointmentForm");
const newAppointmentSection = $("newAppointmentSection");
const appointmentSection = $("appointmentSection");
const confirmationSection = $("confirmationSection");
const appointmentsTable = $("appointmentsTable");
const toast = $("toast");

// Suppress browser autocomplete/history suggestions on operational text-entry fields.
document.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]):not([type="date"]):not([type="time"]):not([type="number"]), textarea').forEach(field => {
  if (field.id !== "password") field.setAttribute("autocomplete", "off");
  field.setAttribute("spellcheck", "false");
  field.setAttribute("autocorrect", "off");
});

const STORAGE_KEY = "clinicdeskDemoState";
const savedState = (() => {
  try {
    const current = localStorage.getItem(STORAGE_KEY);
    if (current) return JSON.parse(current);
    const legacy = sessionStorage.getItem(STORAGE_KEY);
    if (legacy) { localStorage.setItem(STORAGE_KEY, legacy); return JSON.parse(legacy); }
    return {};
  } catch { return {}; }
})();
let appointments = Array.isArray(savedState.appointments) ? savedState.appointments : [];
let currentAppointment = null;
let appointmentSequence = Number(savedState.appointmentSequence || (appointments.length + 1));
let notifications = Array.isArray(savedState.notifications) ? savedState.notifications : [];
const DEFAULT_CONSULTATION_MINUTES = 5;
let doctors = Array.isArray(savedState.doctors) ? savedState.doctors : [
  { id: "doc-1", name: "Dr. A", speciality: "General Physician", fee: 500, phone: "", active: true },
  { id: "doc-2", name: "Dr. B", speciality: "Dermatologist", fee: 600, phone: "", active: true },
  { id: "doc-3", name: "Dr. C", speciality: "Cardiologist", fee: 800, phone: "", active: true, username: "drc", password: "drc123" }
];
doctors.forEach((doctor, index) => {
  if (!doctor.username) doctor.username = ["dra", "drb", "drc"][index] || `doctor${index + 1}`;
  if (!doctor.password) doctor.password = ["dra123", "drb123", "drc123"][index] || "clinic123";
  if (!doctor.settings) doctor.settings = { medicineSectionEnabled: true, medicineFrequencyOptions: ["Once daily", "Twice daily", "Thrice daily", "Every 6 hours", "As needed"] };
  if (!doctor.availability) doctor.availability = { clockStatus: "out", clockInAt: null, clockOutAt: null, attendanceLog: [], weeklySchedule: [], leaveRequests: [] };
  if (!Array.isArray(doctor.availability.attendanceLog)) doctor.availability.attendanceLog = [];
  if (!Array.isArray(doctor.availability.weeklySchedule)) doctor.availability.weeklySchedule = [];
  if (!Array.isArray(doctor.availability.leaveRequests)) doctor.availability.leaveRequests = [];
  if (!Array.isArray(doctor.settings.medicineFrequencyOptions) || !doctor.settings.medicineFrequencyOptions.length) doctor.settings.medicineFrequencyOptions = ["Once daily", "Twice daily", "Thrice daily", "As needed"];
});
function saveDemoState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ appointments, doctors, appointmentSequence, notifications }));
  if (typeof renderNotifications === "function") renderNotifications();
}
function currentPage() {
  const route = (location.hash || "#overview").slice(1).toLowerCase();
  return ["overview", "new-appointment", "appointments", "follow-ups", "settings", "fees"].includes(route) ? route : "overview";
}
function setActivePageNavigation(page) {
  document.querySelectorAll("[data-page]").forEach(link => link.classList.toggle("active", link.dataset.page === page));
  $("navSettings").classList.toggle("active", page === "settings");
}
function configurePageView() {
  const role = sessionStorage.getItem("clinicdeskDemoRole");
  if (role === "doctor") {
    loginView.hidden = true;
    workspaceView.hidden = true;
    doctorWorkspace.hidden = false;
    document.body.classList.add("authenticated");
    const doctorId = sessionStorage.getItem("clinicdeskDoctorId");
    const doctor = doctors.find(d => d.id === doctorId);
    if (!doctor) { sessionStorage.removeItem("clinicdeskDemoRole"); doctorWorkspace.hidden = true; loginView.hidden = false; return; }
    $("doctorSignedInName").textContent = doctor.name;
    $("doctorAvatar").textContent = doctor.name.replace(/^Dr\.?\s*/i, "").charAt(0).toUpperCase() || "D";
    $("doctorWelcome").textContent = `Welcome, ${doctor.name}`;
    $("doctorDateLabel").textContent = formatLongLocalDate();
    renderDoctorPortal();
    return;
  }
  doctorWorkspace.hidden = true;
  const loggedIn = role === "receptionist";
  if (!loggedIn) {
    loginView.hidden = false;
    workspaceView.hidden = true;
    document.body.classList.remove("authenticated");
    return;
  }
  if (!location.hash) history.replaceState(null, "", `${location.pathname}#overview`);
  const page = currentPage();
  loginView.hidden = true;
  workspaceView.hidden = false;
  document.body.classList.add("authenticated");
  const overview = page === "overview";
  const newAppt = page === "new-appointment";
  const appts = page === "appointments";
  const settings = page === "settings";
  const followups = page === "follow-ups";
  const fees = page === "fees";
  const heading = document.querySelector(".topbar h1");
  if (heading) heading.textContent = overview ? "Reception overview" : newAppt ? "New appointment" : appts ? "Appointments" : followups ? "Follow-up management" : fees ? "Fee Summary Dashboard" : "Clinic settings";
  document.querySelector(".welcome-row").hidden = !overview;
  document.querySelector(".stats-grid").hidden = !overview;
  $("doctorQueueSection").hidden = !overview;
  $("appointmentSection").hidden = !appts;
  $("followUpsSection").hidden = !followups;
  newAppointmentSection.hidden = !newAppt;
  confirmationSection.hidden = true;
  $("settingsSection").hidden = !settings;
  $("feeDashboardSection").hidden = !fees;
  $("topNewAppointment").hidden = !overview;
  setActivePageNavigation(page);
  updateCurrentDateLabel();
  renderDoctors();
  renderAppointments();
  if (newAppt) { setLocalAppointmentDate(false); updateConsultationTimeControl(); }
  if (settings) renderDoctors();
  if (followups) renderFollowUps();
  if (fees) { populateFeeDoctorFilter(); renderFeeDashboard(); }
}
loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const username = $("username").value.trim();
  const password = $("password").value;
  if (username === SUPERADMIN_USERNAME && password === SUPERADMIN_PASSWORD) {
    sessionStorage.setItem("clinicdeskDemoRole", "superadmin");
    window.location.href = "super-admin.html";
    return;
  }
  if (username === DEMO_USERNAME && password === DEMO_PASSWORD) {
    sessionStorage.setItem("clinicdeskDemoRole", "receptionist");
    sessionStorage.removeItem("clinicdeskDoctorId");
    formMessage.textContent = "";
    location.hash = "overview";
    configurePageView();
    return;
  }
  const doctor = doctors.find(d => d.active && d.username === username && d.password === password);
  if (doctor) {
    sessionStorage.setItem("clinicdeskDemoRole", "doctor");
    sessionStorage.setItem("clinicdeskDoctorId", doctor.id);
    formMessage.textContent = "";
    location.hash = "";
    configurePageView();
    return;
  }
  formMessage.textContent = "Incorrect username or password. Please try again.";
});

$("showPassword").addEventListener("change", event => {
  $("password").type = event.target.checked ? "text" : "password";
});

$("logoutButton").addEventListener("click", () => {
  sessionStorage.removeItem("clinicdeskDemoRole");
  sessionStorage.removeItem("clinicdeskDoctorId");
  location.hash = "";
  configurePageView();
});
$("doctorLogoutButton").addEventListener("click", () => {
  sessionStorage.removeItem("clinicdeskDemoRole");
  sessionStorage.removeItem("clinicdeskDoctorId");
  configurePageView();
});

function localDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function setLocalAppointmentDate(force = false) {
  if (force || !$("appointmentDate").value) $("appointmentDate").value = localDateInputValue();
  // Every fresh visit to the appointment form starts with automatic registration time enabled.
  $("autoRegistrationTime").checked = true;
  updateRegistrationTimeControl();
  updateRegistrationClock();
}
function formatLongLocalDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(date).toUpperCase();
}
function updateCurrentDateLabel() {
  $("currentDateLabel").textContent = formatLongLocalDate();
}
function updateRegistrationClock() {
  if ($("autoRegistrationTime").checked) {
    const now = new Date();
    $("registrationTime").value = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  }
}
function updateRegistrationTimeControl() {
  const automatic = $("autoRegistrationTime").checked;
  const input = $("registrationTime");
  const manualEntry = $("registrationTimeEntry");
  // Keep the checkbox visible at all times; reveal the time field only for manual entry.
  manualEntry.hidden = automatic;
  input.disabled = automatic;
  input.required = !automatic;
  if (automatic) updateRegistrationClock();
  else if (!input.value || input.value === "--:--") {
    const now = new Date();
    input.value = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  }
}
function showAppointmentForm() { if (currentPage() === "new-appointment") configurePageView(); else location.hash = "new-appointment"; window.scrollTo({ top: 0, behavior: "smooth" }); }
function showOverview() { if (currentPage() === "overview") configurePageView(); else location.hash = "overview"; window.scrollTo({ top: 0, behavior: "smooth" }); }
// Explicit receptionist navigation handlers. Keep navigation reliable for both
// anchor links and buttons, including when the current hash is already selected.
function navigateReceptionistPage(page) {
  if (!["overview", "new-appointment", "appointments", "follow-ups", "settings", "fees"].includes(page)) return;
  if (location.hash !== `#${page}`) location.hash = page;
  configurePageView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
document.querySelectorAll("[data-page]").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();
    navigateReceptionistPage(link.dataset.page);
  });
});
["topNewAppointment", "panelNewAppointment"].forEach(id => {
  const link = $(id);
  if (link) link.addEventListener("click", event => {
    event.preventDefault();
    navigateReceptionistPage("new-appointment");
  });
});
const backOverview = $("backToOverview");
if (backOverview) backOverview.addEventListener("click", event => {
  event.preventDefault();
  navigateReceptionistPage("overview");
});
const cancelAppointmentButton = $("cancelAppointment");
if (cancelAppointmentButton) cancelAppointmentButton.addEventListener("click", showOverview);

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2800);
}
function addNotification(title, message, type = "general", relatedId = "") {
  const item = { id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2,7)}`, title, message, type, relatedId, createdAt: new Date().toISOString(), read: false, remindAt: null };
  notifications.unshift(item);
  notifications = notifications.slice(0, 100);
  saveDemoState();
  return item;
}
function visibleNotifications() {
  const now = Date.now();
  return notifications.filter(item => !item.remindAt || new Date(item.remindAt).getTime() <= now);
}
function renderNotifications() {
  const list = $("notificationList"), count = $("notificationCount"), summary = $("notificationSummary");
  if (!list || !count || !summary) return;
  const visible = visibleNotifications();
  const unread = visible.filter(item => !item.read).length;
  count.textContent = unread > 99 ? "99+" : String(unread);
  count.hidden = unread === 0;
  $("notificationBell").classList.toggle("has-unread", unread > 0);
  summary.textContent = unread ? `${unread} unread notification${unread === 1 ? "" : "s"}` : "You're all caught up.";
  if (!visible.length) { list.innerHTML = '<p class="notification-empty">No notifications right now. New doctor updates and follow-up reminders will appear here.</p>'; return; }
  list.innerHTML = visible.map(item => `
    <article class="notification-item ${item.read ? "is-read" : "is-unread"}" data-notification-id="${escapeHtml(item.id)}">
      <div class="notification-item-main"><span class="notification-dot" aria-hidden="true"></span><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.message)}</p><small>${escapeHtml(formatDateTime(item.createdAt))}${item.remindAt ? ` · Reminded ${escapeHtml(formatDateTime(item.remindAt))}` : ""}</small></div></div>
      <div class="notification-actions"><button class="notification-kebab" type="button" aria-label="Notification options" data-notification-menu="${escapeHtml(item.id)}">⋮</button>
        <div class="notification-menu" data-notification-menu-panel="${escapeHtml(item.id)}" hidden>
          <button type="button" data-notification-action="${item.read ? "unread" : "read"}" data-notification-id="${escapeHtml(item.id)}">Mark as ${item.read ? "unread" : "read"}</button>
          <label class="remind-label">Remind me later<select data-reminder-select="${escapeHtml(item.id)}"><option value="">Choose reminder…</option><option value="30">In 30 minutes</option><option value="60">In 1 hour</option><option value="120">In 2 hours</option><option value="240">In 4 hours</option><option value="custom">Custom…</option></select></label>
          <input class="custom-reminder-time" type="datetime-local" data-custom-reminder="${escapeHtml(item.id)}" hidden />
        </div>
      </div>
    </article>`).join("");
}
function ensureWeeklyFollowupNotification() {
  if (typeof getFollowUpItems !== "function") return;
  const now = new Date();
  const weekStart = new Date(now); weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const weekKey = localDateInputValue(weekStart);
  if (notifications.some(n => n.type === "weekly-followup" && n.relatedId === weekKey)) return;
  const today = localDateInputValue(now), endDate = new Date(now); endDate.setDate(now.getDate() + 7);
  const end = localDateInputValue(endDate);
  const due = getFollowUpItems().filter(x => x.status !== "Completed" && x.date <= end);
  if (!due.length) return;
  const overdue = due.filter(x => x.date < today).length;
  const upcoming = due.length - overdue;
  addNotification("Weekly follow-up reminder", `${due.length} patient follow-up${due.length === 1 ? "" : "s"} need attention this week (${upcoming} upcoming, ${overdue} overdue). Review the Follow-ups page.`, "weekly-followup", weekKey);
}
$("notificationBell")?.addEventListener("click", () => {
  const panel = $("notificationsPanel"), opening = panel.hidden;
  panel.hidden = !opening; $("notificationBell").setAttribute("aria-expanded", String(opening));
  if (opening) renderNotifications();
});
$("markAllNotificationsRead")?.addEventListener("click", () => { visibleNotifications().forEach(item => item.read = true); saveDemoState(); });
$("notificationList")?.addEventListener("click", event => {
  const menuButton = event.target.closest("[data-notification-menu]");
  if (menuButton) {
    const id = menuButton.dataset.notificationMenu;
    const panel = document.querySelector(`[data-notification-menu-panel="${CSS.escape(id)}"]`);
    document.querySelectorAll(".notification-menu").forEach(menu => { if (menu !== panel) menu.hidden = true; });
    if (panel) panel.hidden = !panel.hidden;
    return;
  }
  const action = event.target.closest("[data-notification-action]");
  if (action) {
    const item = notifications.find(n => n.id === action.dataset.notificationId); if (!item) return;
    item.read = action.dataset.notificationAction === "read"; saveDemoState(); return;
  }
});
$("notificationList")?.addEventListener("change", event => {
  const select = event.target.closest("[data-reminder-select]"); if (!select) return;
  const item = notifications.find(n => n.id === select.dataset.reminderSelect); if (!item) return;
  if (select.value === "custom") {
    const input = document.querySelector(`[data-custom-reminder="${CSS.escape(item.id)}"]`);
    if (input) { input.hidden = false; input.min = new Date(Date.now() + 60000).toISOString().slice(0,16); input.focus(); }
    return;
  }
  if (select.value) { item.remindAt = new Date(Date.now() + Number(select.value) * 60000).toISOString(); item.read = true; saveDemoState(); showToast("Reminder scheduled."); }
});
$("notificationList")?.addEventListener("change", event => {
  const input = event.target.closest("[data-custom-reminder]"); if (!input || !input.value) return;
  const item = notifications.find(n => n.id === input.dataset.customReminder); if (!item) return;
  const when = new Date(input.value);
  if (when <= new Date()) { showToast("Choose a future reminder time."); input.value = ""; return; }
  item.remindAt = when.toISOString(); item.read = true; saveDemoState(); showToast("Custom reminder scheduled.");
});
document.addEventListener("click", event => {
  if (!event.target.closest(".notifications-wrap")) { const panel = $("notificationsPanel"); if (panel) panel.hidden = true; $("notificationBell")?.setAttribute("aria-expanded", "false"); }
});
function money(value) {
  return "₹" + (Number(value || 0)).toLocaleString("en-IN");
}
function makeAppointmentId(createdAt = new Date()) {
  const stamp = `${createdAt.getFullYear()}${String(createdAt.getMonth()+1).padStart(2,"0")}${String(createdAt.getDate()).padStart(2,"0")}`;
  return `CD-${stamp}-${String(appointmentSequence++).padStart(3,"0")}`;
}
function localDateTimeValue(dateString, timeString) {
  const [year, month, day] = dateString.split("-").map(Number);
  const [hour, minute] = timeString.split(":").map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}
function getAppointmentQueueTime(appointment) {
  if (appointment.consultationTime) {
    return localDateTimeValue(appointment.appointmentDate, appointment.consultationTime).getTime();
  }
  if (appointment.registrationTime) {
    return localDateTimeValue(appointment.appointmentDate, appointment.registrationTime).getTime();
  }
  return new Date(appointment.createdAt).getTime();
}
function getRegistrationTimeLabel(appointment) {
  return appointment.registrationTime || formatTime(appointment.createdAt);
}
function refreshScheduledAppointments() {
  const now = Date.now();
  appointments.forEach(a => {
    if (a.queueStatus === "scheduled" && a.appointmentDate === localDateInputValue() &&
        getAppointmentQueueTime(a) <= now) {
      a.queueStatus = "waiting";
      a.queueUpdatedAt = new Date().toISOString();
    }
  });
}
function formData() {
  const data = Object.fromEntries(new FormData(appointmentForm).entries());
  data.doctorId = data.doctor;
  const assignedDoctor = doctors.find(d => d.id === data.doctorId);
  data.doctor = assignedDoctor ? `${assignedDoctor.name} — ${assignedDoctor.speciality}` : data.doctor;
  const createdAt = new Date();
  data.id = makeAppointmentId(createdAt);
  data.createdAt = createdAt.toISOString();
  data.registrationTime = $("registrationTime").value || formatTime(createdAt);
  data.consultationTime = $("useConsultationTime").checked ? $("consultationTime").value : "";
  data.consultationDuration = Math.max(1, Number(data.consultationDuration || DEFAULT_CONSULTATION_MINUTES));
  const queueTime = data.consultationTime
    ? localDateTimeValue(data.appointmentDate, data.consultationTime)
    : createdAt;
  data.queueStatus = data.appointmentDate !== localDateInputValue(createdAt) || queueTime.getTime() > createdAt.getTime()
    ? "scheduled" : "waiting";
  data.consultationStartedAt = null;
  data.consultationCompletedAt = null;
  data.queueUpdatedAt = createdAt.toISOString();
  return data;
}

appointmentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if ($("autoRegistrationTime").checked) updateRegistrationClock();
  if (!appointmentForm.reportValidity()) return;
  if ($("useConsultationTime").checked) {
    const selected = localDateTimeValue($("appointmentDate").value, $("consultationTime").value);
    if (selected.getTime() < Date.now()) {
      showToast("Consultation time must be now or later.");
      $("consultationTime").focus();
      return;
    }
  }
  currentAppointment = formData();
  appointments.unshift(currentAppointment);
  saveDemoState();
  renderAppointments();
  $("createdAppointmentId").textContent = currentAppointment.id;
  $("createdPatientName").textContent = currentAppointment.patientName;
  $("createdDoctor").textContent = currentAppointment.doctor;
  $("createdDate").textContent = formatDate(currentAppointment.appointmentDate);
  $("createdTime").textContent = getRegistrationTimeLabel(currentAppointment);
  if ($("createdConsultationTime")) $("createdConsultationTime").textContent = currentAppointment.consultationTime || "Based on registration time";
  if ($("createdDuration")) $("createdDuration").textContent = `${Number(currentAppointment.consultationDuration || DEFAULT_CONSULTATION_MINUTES)} minutes`;
  renderReceptionClinicalFeedback(currentAppointment);
  newAppointmentSection.hidden = true;
  appointmentSection.hidden = true;
  confirmationSection.hidden = false;
  $("whatsappBox").hidden = true;
  $("whatsappStatus").textContent = "Demo button only — WhatsApp delivery will be connected later.";
  $("whatsappStatus").style.color = "";
  appointmentForm.reset();
  window.scrollTo({ top: 0, behavior: "smooth" });
});


function getDoctorAppointments(doctorId) {
  refreshScheduledAppointments();
  return appointments
    .filter(a => a.doctorId === doctorId && a.appointmentDate === localDateInputValue() &&
      ["waiting", "scheduled", "consulting"].includes(a.queueStatus))
    .sort((a, b) => {
      if (a.queueStatus === "consulting" && b.queueStatus !== "consulting") return -1;
      if (b.queueStatus === "consulting" && a.queueStatus !== "consulting") return 1;
      return getAppointmentQueueTime(a) - getAppointmentQueueTime(b) ||
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
}
function getDoctorQueueStats(doctorId) {
  const todays = appointments.filter(a => a.doctorId === doctorId &&
    a.appointmentDate === localDateInputValue() &&
    ["waiting", "scheduled", "consulting"].includes(a.queueStatus));
  return {
    consulting: todays.some(a => a.queueStatus === "consulting"),
    queued: todays.filter(a => ["waiting", "scheduled"].includes(a.queueStatus)).length
  };
}
function renderDoctorQueues() {
  refreshScheduledAppointments();
  const today = localDateInputValue();
  const todays = appointments.filter(a => a.appointmentDate === today);
  const waiting = todays.filter(a => a.queueStatus === "waiting");
  const scheduled = todays.filter(a => a.queueStatus === "scheduled");
  const consulting = todays.filter(a => a.queueStatus === "consulting");
  const completed = todays.filter(a => a.queueStatus === "completed");
  $("queueWaitingCount").textContent = waiting.length + scheduled.length;
  $("queueConsultingCount").textContent = consulting.length;
  $("queueCompletedCount").textContent = completed.length;
  $("queueUpdatedAt").textContent = `UPDATED ${formatTime(new Date())}`;

  const activeDoctors = doctors.filter(d => d.active);
  if (!activeDoctors.length) {
    $("doctorQueues").innerHTML = '<p class="queue-empty">No active doctors configured. Add a doctor in Clinic settings.</p>';
    renderDoctorOptions();
    return;
  }
  $("doctorQueues").innerHTML = activeDoctors.map(doctor => {
    const queue = getDoctorAppointments(doctor.id);
    const current = queue.find(a => a.queueStatus === "consulting");
    const waitingList = queue.filter(a => a.queueStatus !== "consulting");
    const duty = doctor.availability?.clockStatus === "in" ? "Clocked in" : "Off duty";
    const state = current ? "In consultation" : (waitingList.length ? `Patients queued · ${duty}` : duty);
    const rows = queue.length ? queue.map((a) => {
      const isConsulting = a.queueStatus === "consulting";
      const isScheduled = a.queueStatus === "scheduled";
      const start = a.consultationStartedAt ? new Date(a.consultationStartedAt) : null;
      const elapsed = start ? Math.max(0, Math.floor((Date.now() - start.getTime()) / 60000)) : 0;
      const duration = Math.max(1, Number(a.consultationDuration || DEFAULT_CONSULTATION_MINUTES));
      const remaining = Math.max(0, duration - elapsed);
      const queueIndex = waitingList.findIndex(w => w.id === a.id);
      const aheadCount = Math.max(0, queueIndex);
      const ahead = (current ? remaining : 0) + waitingList.slice(0, aheadCount).reduce((sum, patient) => sum + Math.max(1, Number(patient.consultationDuration || DEFAULT_CONSULTATION_MINUTES)), 0);
      const scheduledLabel = a.consultationTime ? `Scheduled ${escapeHtml(a.consultationTime)}` : `Registered ${escapeHtml(getRegistrationTimeLabel(a))}`;
      const earlierPatientAhead = waitingList.some(other => other.id !== a.id &&
        (getAppointmentQueueTime(other) < getAppointmentQueueTime(a) ||
          (getAppointmentQueueTime(other) === getAppointmentQueueTime(a) && new Date(other.createdAt).getTime() < new Date(a.createdAt).getTime())));
      const canAdmitEarly = isScheduled && !current && !earlierPatientAhead;
      const admitDisabledReason = current ? "Doctor is currently consulting" : "Another patient is ahead in the queue";
      return `<div class="queue-patient ${isScheduled ? "is-scheduled" : ""}">
        <div class="queue-patient-top">
          <span class="queue-patient-name">${escapeHtml(a.patientName)}</span>
          <span class="queue-position">${isConsulting ? "NOW" : isScheduled ? "SCHEDULED" : `#${queueIndex + 1} IN QUEUE`}</span>
        </div>
        <div class="queue-patient-meta">${escapeHtml(a.id)} · ${scheduledLabel} · Entered ${escapeHtml(formatTime(a.createdAt))}</div>
        ${isConsulting
          ? `<div class="queue-estimate">Started ${escapeHtml(formatTime(a.consultationStartedAt))} · Approx. ${remaining} min remaining</div>`
          : isScheduled
            ? `<div class="queue-estimate scheduled-estimate">Waiting for scheduled time · ${escapeHtml(a.consultationTime || "")}</div>`
            : `<div class="queue-estimate">Estimated wait: ${ahead} min</div>`}
        <div class="queue-actions">
          ${isConsulting
            ? `<button class="queue-action primary" data-queue-action="complete" data-id="${escapeHtml(a.id)}">Complete</button>`
            : isScheduled
              ? (canAdmitEarly
                ? `<button class="queue-action primary" data-queue-action="admit" data-id="${escapeHtml(a.id)}">Admit now</button>`
                : `<button class="queue-action" type="button" disabled title="${admitDisabledReason}">Scheduled</button>`)
              : `<button class="queue-action primary" data-queue-action="start" data-id="${escapeHtml(a.id)}">Start consultation</button>`}
          <button class="queue-action" data-queue-action="noshow" data-id="${escapeHtml(a.id)}">No-show</button>
        </div>
      </div>`;
    }).join("") : '<p class="queue-empty">No patients in this queue.</p>';
    const queueCount = queue.filter(a => ["waiting", "scheduled"].includes(a.queueStatus)).length;
    return `<article class="doctor-queue-card">
      <div class="doctor-queue-head">
        <div><h3>${escapeHtml(doctor.name)}</h3><p>${escapeHtml(doctor.speciality)} · ${queueCount} in queue</p></div>
        <span class="queue-doctor-state ${current ? "busy" : (doctor.availability?.clockStatus === "in" ? "" : "off-duty")}">${escapeHtml(state)}</span>
      </div>
      <div class="queue-patient-list">${rows}</div>
    </article>`;
  }).join("");

  renderDoctorOptions();
  document.querySelectorAll("[data-queue-action]").forEach(button => {
    button.addEventListener("click", () => handleQueueAction(button.dataset.queueAction, button.dataset.id));
  });
}
function handleQueueAction(action, appointmentId) {
  const appointment = appointments.find(a => a.id === appointmentId);
  if (!appointment) return;
  const now = new Date().toISOString();
  if (action === "start" || action === "admit") {
    const doctorBusy = appointments.some(a => a.doctorId === appointment.doctorId && a.appointmentDate === localDateInputValue() && a.queueStatus === "consulting" && a.id !== appointment.id);
    if (doctorBusy) { showToast("This doctor already has a consultation in progress."); return; }
    if (action === "admit") {
      const earlierPatientAhead = appointments.some(other => other.id !== appointment.id &&
        other.doctorId === appointment.doctorId && other.appointmentDate === appointment.appointmentDate &&
        ["waiting", "scheduled"].includes(other.queueStatus) &&
        (getAppointmentQueueTime(other) < getAppointmentQueueTime(appointment) ||
          (getAppointmentQueueTime(other) === getAppointmentQueueTime(appointment) && new Date(other.createdAt).getTime() < new Date(appointment.createdAt).getTime())));
      if (appointment.queueStatus !== "scheduled" || earlierPatientAhead) {
        showToast("An earlier patient is ahead in this doctor's queue.");
        return;
      }
    }
    appointment.queueStatus = "consulting";
    appointment.consultationStartedAt = now;
  } else if (action === "complete") {
    appointment.queueStatus = "completed";
    appointment.consultationCompletedAt = now;
  } else if (action === "noshow") {
    appointment.queueStatus = "no-show";
  }
  appointment.queueUpdatedAt = now;
  saveDemoState();
  renderDoctorQueues();
  renderAppointments();
  showToast(action === "admit" ? "Patient admitted early. Scheduled time retained." : action === "start" ? "Consultation started." : action === "complete" ? "Consultation completed." : "Patient marked as no-show.");
}


// Fee Summary Dashboard: all figures are derived from verified appointment payments.
const FEE_CLINIC_NAME = localStorage.getItem("clinicdeskClinicName") || "ClinicDesk"; // Uses the clinic profile name when one is saved.
const feePeriod = $("feePeriod");
function feePaymentDate(a) {
  const stamp = a.paymentVerifiedAt || a.createdAt;
  if (!stamp) return "";
  const d = new Date(stamp);
  return Number.isNaN(d.getTime()) ? "" : localDateInputValue(d);
}
function getVerifiedPayments() {
  return appointments.filter(a => a.paymentStatus === "Verified" && Number(a.fee || 0) > 0 && feePaymentDate(a));
}
function feeDateLabel(value, mode) {
  if (mode === "year") return value;
  if (mode === "quarter") return `Q${value.slice(-1)} ${value.slice(0,4)}`;
  if (mode === "month") return new Date(`${value}-01T00:00:00`).toLocaleDateString("en-IN", {month:"long", year:"numeric"});
  if (mode === "week") return `Week of ${formatDate(value)}`;
  return formatDate(value);
}
function getFeePeriodSelection() {
  const mode = feePeriod.value;
  const now = new Date();
  const year = Number($("feeYear").value || now.getFullYear());
  if (mode === "lifetime") return {mode, start:"", end:"", label:"Lifetime"};
  if (mode === "year") return {mode, start:`${year}-01-01`, end:`${year}-12-31`, label:`Calendar year ${year}`};
  if (mode === "quarter") {
    const q = Number($("feeQuarter").value || Math.floor(now.getMonth()/3)+1);
    const firstMonth = (q-1)*3;
    const start = new Date(year, firstMonth, 1), end = new Date(year, firstMonth+3, 0);
    return {mode:"month", groupMode:"month", start:localDateInputValue(start), end:localDateInputValue(end), label:`Q${q} ${year}`, quarter:true};
  }
  if (mode === "month") {
    const value = $("feeMonth").value || `${year}-${String(now.getMonth()+1).padStart(2,"0")}`;
    const [y,m] = value.split("-").map(Number);
    return {mode:"day", groupMode:"day", start:`${value}-01`, end:localDateInputValue(new Date(y,m,0)), label:feeDateLabel(value,"month")};
  }
  if (mode === "week") {
    const chosen = $("feeDate").value || localDateInputValue();
    const d = new Date(`${chosen}T00:00:00`); const weekday = (d.getDay()+6)%7;
    d.setDate(d.getDate()-weekday); const end = new Date(d); end.setDate(end.getDate()+6);
    return {mode:"day", groupMode:"day", start:localDateInputValue(d), end:localDateInputValue(end), label:`Week ${formatDate(localDateInputValue(d))} – ${formatDate(localDateInputValue(end))}`};
  }
  if (mode === "day") { const d = $("feeDate").value || localDateInputValue(); return {mode, start:d, end:d, label:formatDate(d)}; }
  const start = $("feeStartDate").value, end = $("feeEndDate").value;
  return {mode, start, end, label:start && end ? `${formatDate(start)} – ${formatDate(end)}` : "Choose a start and end date"};
}
function feeGroupKey(date, mode) {
  if (mode === "year") return date.slice(0,4);
  if (mode === "quarter") return `${date.slice(0,4)}-Q${Math.floor((Number(date.slice(5,7))-1)/3)+1}`;
  if (mode === "month") return date.slice(0,7);
  return date;
}
function feeGroupLabel(key, mode) {
  if (mode === "year") return key;
  if (mode === "quarter") return `${key.slice(0,4)} ${key.slice(5)}`;
  if (mode === "month") return feeDateLabel(key,"month");
  return formatDate(key);
}
function renderFeeDashboard() {
  if (!$ ("feeDashboardSection")) return;
  const selectedDoctorId = $("feeDoctor").value || "all";
  const doctorScoped = paymentsForSelectedDoctor(getVerifiedPayments(), selectedDoctorId);
  const all = doctorScoped;
  const selection = getFeePeriodSelection();
  const inRange = all.filter(a => !selection.start || (feePaymentDate(a) >= selection.start && feePaymentDate(a) <= selection.end));
  const total = rows => rows.reduce((sum,a) => sum + Number(a.fee || 0), 0);
  const lifetime = total(all), selected = total(inRange);
  $("feeLifetimeTotal").textContent = money(lifetime);
  $("feeSelectedTotal").textContent = money(selected);
  $("feePaidCount").textContent = inRange.length.toLocaleString("en-IN");
  $("feeAverage").textContent = money(inRange.length ? Math.round(selected/inRange.length) : 0);
  $("feeSelectedLabel").textContent = selection.label;
  const doctorLabel = selectedDoctorId === "all" ? "all doctors" : (doctors.find(d => d.id === selectedDoctorId)?.name || "selected doctor");
  $("feePeriodCaption").textContent = `Showing ${selection.label.toLowerCase()} for ${doctorLabel} · ${inRange.length} verified payment${inRange.length===1?"":"s"}.`;
  const mode = feePeriod.value === "lifetime" ? "month" : feePeriod.value === "quarter" ? "month" : ["month","week"].includes(feePeriod.value) ? "day" : feePeriod.value;
  const grouped = new Map();
  inRange.forEach(a => {
    const date = feePaymentDate(a), key = feeGroupKey(date, mode);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(a);
  });
  const groups = [...grouped.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  $("feeChartTitle").textContent = feePeriod.value === "lifetime" ? "Collection by month" : `Collection by ${feePeriod.value}`;
  const max = Math.max(1, ...groups.map(([,rows])=>total(rows)));
  $("feeChart").innerHTML = groups.length ? groups.map(([key,rows]) => `<div class="fee-bar-row"><span>${escapeHtml(feeGroupLabel(key,mode))}</span><div class="fee-bar-track"><div class="fee-bar-fill" style="width:${Math.max(2,total(rows)/max*100)}%"></div></div><strong>${money(total(rows))}</strong></div>`).join("") : '<p class="fee-empty">No verified collections for this period.</p>';
  $("feeBreakdownSubtitle").textContent = `Grouped by ${mode} · ${selection.label}`;
  $("feeBreakdownTable").innerHTML = groups.length ? groups.map(([key,rows]) => {
    const sumMode = name => total(rows.filter(a => String(a.paymentMode||"").toLowerCase()===name));
    const other = total(rows.filter(a => !["upi","cash"].includes(String(a.paymentMode||"").toLowerCase())));
    return `<tr><td><strong>${escapeHtml(feeGroupLabel(key,mode))}</strong></td><td>${rows.length}</td><td>${money(sumMode("upi"))}</td><td>${money(sumMode("cash"))}</td><td>${money(other)}</td><td><strong>${money(total(rows))}</strong></td></tr>`;
  }).join("") : '<tr class="empty-row"><td colspan="6">No verified payments found.</td></tr>';
  const sorted = [...inRange].sort((a,b)=>feePaymentDate(b).localeCompare(feePaymentDate(a)));
  $("feeTransactionCount").textContent = `${sorted.length} TRANSACTION${sorted.length===1?"":"S"}`;
  $("feeTransactionsTable").innerHTML = sorted.length ? sorted.map(a => `<tr><td><strong>${escapeHtml(a.id)}</strong></td><td>${escapeHtml(a.patientName||"")}</td><td>${escapeHtml(a.doctor||"")}</td><td>${escapeHtml(formatDate(feePaymentDate(a)))}</td><td>${escapeHtml(a.paymentMode||"")}</td><td>${escapeHtml(a.upiReference||"—")}</td><td><strong>${money(a.fee)}</strong></td></tr>`).join("") : '<tr class="empty-row"><td colspan="7">No verified payments found.</td></tr>';
}
function paymentsForSelectedDoctor(rows, doctorId) {
  if (!doctorId || doctorId === "all") return rows;
  const doctor = doctors.find(d => d.id === doctorId);
  if (!doctor) return [];
  return rows.filter(a => a.doctorId === doctorId || (!a.doctorId && String(a.doctor || "").toLowerCase().startsWith(doctor.name.toLowerCase())));
}
function populateFeeDoctorFilter() {
  const select = $("feeDoctor");
  if (!select) return;
  const previous = select.value || "all";
  select.innerHTML = '<option value="all">All doctors</option>' + doctors.map(d => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}${d.active ? "" : " (Inactive)"}</option>`).join("");
  select.value = doctors.some(d => d.id === previous) ? previous : "all";
}
function updateFeeFilterControls() {
  const mode = feePeriod.value;
  $("feeYearWrap").hidden = !["year","quarter"].includes(mode);
  $("feeQuarterWrap").hidden = mode !== "quarter";
  $("feeMonthWrap").hidden = mode !== "month";
  $("feeDateWrap").hidden = !["week","day"].includes(mode);
  $("feeCustomWrap").hidden = mode !== "custom";
  $("feeCustomEndWrap").hidden = mode !== "custom";
  renderFeeDashboard();
}
function exportFeeDashboard() {
  const selectedDoctorId = $("feeDoctor").value || "all";
  const all = paymentsForSelectedDoctor(getVerifiedPayments(), selectedDoctorId), selection = getFeePeriodSelection();
  if (selection.mode === "custom" && (!selection.start || !selection.end || selection.start > selection.end)) { showToast("Choose a valid custom date range."); return; }
  const rows = all.filter(a => !selection.start || (feePaymentDate(a)>=selection.start && feePaymentDate(a)<=selection.end));
  if (!window.XLSX) { showToast("Excel export library is unavailable. Check your internet connection and try again."); return; }
  const wb = XLSX.utils.book_new();
  const selectedDoctor = selectedDoctorId === "all" ? null : doctors.find(d => d.id === selectedDoctorId);
  const doctorLabel = selectedDoctor ? selectedDoctor.name : "All doctors";
  const summary = [["Clinic",FEE_CLINIC_NAME],["Report","Fee Collection"],["Doctor",doctorLabel],["Reporting period",selection.label],["Generated at",new Date().toLocaleString("en-IN")],["Lifetime collection",all.reduce((s,a)=>s+Number(a.fee||0),0)],["Selected period collection",rows.reduce((s,a)=>s+Number(a.fee||0),0)],["Verified transactions",rows.length],["Average collection",rows.length?Math.round(rows.reduce((s,a)=>s+Number(a.fee||0),0)/rows.length):0]];
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(summary),"Fee Summary");
  const mode = feePeriod.value === "lifetime" ? "month" : feePeriod.value === "quarter" ? "month" : ["month","week"].includes(feePeriod.value) ? "day" : feePeriod.value;
  const grouped = new Map(); rows.forEach(a=>{const k=feeGroupKey(feePaymentDate(a),mode);if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(a);});
  const breakdown=[["Period","Transactions","UPI","Cash","Card / Other","Total"]];
  [...grouped.entries()].sort((a,b)=>a[0].localeCompare(b[0])).forEach(([k,list])=>{const sum=x=>list.filter(a=>String(a.paymentMode||"").toLowerCase()===x).reduce((s,a)=>s+Number(a.fee||0),0);const other=list.filter(a=>!["upi","cash"].includes(String(a.paymentMode||"").toLowerCase())).reduce((s,a)=>s+Number(a.fee||0),0);breakdown.push([feeGroupLabel(k,mode),list.length,sum("upi"),sum("cash"),other,list.reduce((s,a)=>s+Number(a.fee||0),0)]);});
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(breakdown),"Collection Breakdown");
  const tx=[["Appointment ID","Patient","Phone","Doctor","Payment date","Payment mode","UPI reference","Amount","Payment status"]];
  rows.forEach(a=>tx.push([a.id,a.patientName,a.phone,a.doctor,feePaymentDate(a),a.paymentMode,a.upiReference||"",Number(a.fee||0),a.paymentStatus]));
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(tx),"Transaction Register");
  const now=new Date(), pad=n=>String(n).padStart(2,"0"), date=`${pad(now.getDate())}-${pad(now.getMonth()+1)}-${now.getFullYear()}`, time=`${pad(now.getHours())}${pad(now.getMinutes())}`, month=now.toLocaleDateString("en-IN",{month:"long"}), clinic=FEE_CLINIC_NAME.replace(/[^a-z0-9]+/gi,"_").replace(/^_|_$/g,"");
  const doctorSlug = selectedDoctor ? `_${selectedDoctor.name.replace(/[^a-z0-9]+/gi,"_").replace(/^_|_$/g,"")}` : "_All_Doctors";
  XLSX.writeFile(wb,`${clinic}_Fee_Collection${doctorSlug}_${date}_${time}_${month}_${now.getFullYear()}.xlsx`);
}
$("openFeeDashboard").addEventListener("click",()=>navigateReceptionistPage("fees"));
$("backFromFees").addEventListener("click",event=>{event.preventDefault();navigateReceptionistPage("overview");});
feePeriod.addEventListener("change",updateFeeFilterControls);
$("feeDoctor").addEventListener("change",renderFeeDashboard);
["feeYear","feeQuarter","feeMonth","feeDate","feeStartDate","feeEndDate"].forEach(id=>$(id).addEventListener("change",renderFeeDashboard));
$("applyFeeFilters").addEventListener("click",()=>{const s=getFeePeriodSelection();if(s.mode==="custom"&&(!s.start||!s.end||s.start>s.end)){showToast("Choose a valid custom date range.");return;}renderFeeDashboard();});
$("exportFeeDashboard").addEventListener("click",exportFeeDashboard);
const yearOptions = [...new Set([new Date().getFullYear(), ...appointments.map(a=>{const d=new Date(a.createdAt);return Number.isNaN(d.getTime())?null:d.getFullYear();}).filter(Boolean)])].sort((a,b)=>b-a);
$("feeYear").innerHTML=yearOptions.map(y=>`<option value="${y}">${y}</option>`).join("");
populateFeeDoctorFilter();
$("feeMonth").value=`${new Date().getFullYear()}-${String(new Date().getMonth()+1).padStart(2,"0")}`;
$("feeDate").value=localDateInputValue();
$("feeStartDate").value=`${new Date().getFullYear()}-01-01`;
$("feeEndDate").value=localDateInputValue();

function renderAppointments() {
  if (!appointments.length) { appointmentsTable.innerHTML = '<tr class="empty-row"><td colspan="10">No appointments yet. Create your first appointment to get started.</td></tr>'; } else { appointmentsTable.innerHTML = appointments.map(a => `
    <tr>
      <td><strong>${escapeHtml(a.id)}</strong></td>
      <td>${escapeHtml(a.patientName)}<br><small>${escapeHtml(a.phone)}</small></td>
      <td>${escapeHtml(a.doctor)}</td>
      <td>${escapeHtml(formatDate(a.appointmentDate))}</td>
      <td>${escapeHtml(getRegistrationTimeLabel(a))}</td>
      <td>${escapeHtml(a.reason)}</td>
      <td>${escapeHtml(a.paymentMode)}<br><small>${escapeHtml(a.paymentStatus || "Pending")} · ${money(a.fee)}</small></td>
      <td><small>${escapeHtml((a.queueStatus || "scheduled").replace("-", " "))}</small></td>
      <td><small>${a.clinicalRecord ? "Feedback available" : "Pending doctor"}</small></td>
      <td><button class="text-button view-appointment" data-id="${escapeHtml(a.id)}" type="button">View</button></td>
    </tr>`).join(""); }
  const today = localDateInputValue();
  const todaysAppointments = appointments.filter(a => a.createdAt && localDateInputValue(new Date(a.createdAt)) === today);
  $("todayCount").textContent = todaysAppointments.length;
  const total = todaysAppointments.filter(a => a.paymentStatus === "Verified").reduce((sum,a) => sum + Number(a.fee || 0), 0);
  $("collectionTotal").textContent = money(total);
  if (currentPage() === "fees") renderFeeDashboard();
  renderDoctorQueues();
  if (currentPage() === "follow-ups") renderFollowUps();
  document.querySelectorAll(".view-appointment").forEach(button => button.addEventListener("click", () => {
    currentAppointment = appointments.find(a => a.id === button.dataset.id);
    showConfirmationForCurrent();
  }));
}
function getFollowUpItems() {
  return appointments.filter(a => a.clinicalRecord && a.clinicalRecord.followUpDate).map(a => ({
    appointment: a,
    date: a.clinicalRecord.followUpDate,
    status: a.followUpStatus || "Pending"
  })).sort((a,b) => a.date.localeCompare(b.date));
}
function renderFollowUps() {
  const tbody = $("followupsTable");
  if (!tbody) return;
  const items = getFollowUpItems();
  const today = localDateInputValue();
  const plusSeven = new Date(); plusSeven.setDate(plusSeven.getDate()+7);
  const end = localDateInputValue(plusSeven);
  $("followupUpcomingCount").textContent = items.filter(x => x.date > today && x.date <= end && !["Completed"].includes(x.status)).length;
  $("followupTodayCount").textContent = items.filter(x => x.date === today && x.status !== "Completed").length;
  $("followupOverdueCount").textContent = items.filter(x => x.date < today && x.status !== "Completed").length;
  if (!items.length) { tbody.innerHTML = '<tr class="empty-row"><td colspan="6">No follow-ups recorded yet. Doctors can add a follow-up date in their consultation record.</td></tr>'; return; }
  tbody.innerHTML = items.map(({appointment:a,date,status}) => {
    const msg = `Hello ${a.patientName}, this is a reminder from the clinic. Dr. ${a.doctor.replace(/^Dr\\.?\\s*/i, "")} recommended a follow-up on ${formatDate(date)}. Please contact us to confirm a suitable appointment time.`;
    const phone = String(a.phone || "").replace(/[^0-9]/g, "");
    const wa = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}` : "#";
    return `<tr><td><strong>${escapeHtml(a.patientName)}</strong><br><small>${escapeHtml(a.phone)}</small></td><td>${escapeHtml(a.doctor)}</td><td>${escapeHtml(formatDate(date))}</td><td>${escapeHtml(formatDate(a.appointmentDate))}</td><td><select class="followup-status" data-id="${escapeHtml(a.id)}"><option ${status==="Pending"?"selected":""}>Pending</option><option ${status==="Contacted"?"selected":""}>Contacted</option><option ${status==="Appointment booked"?"selected":""}>Appointment booked</option><option ${status==="Completed"?"selected":""}>Completed</option></select></td><td><a class="text-button" href="${wa}" target="_blank" rel="noopener" ${phone?"":"aria-disabled=\"true\""}>WhatsApp reminder</a></td></tr>`;
  }).join("");
  tbody.querySelectorAll(".followup-status").forEach(select => select.addEventListener("change", () => {
    const a = appointments.find(x => x.id === select.dataset.id); if (!a) return;
    a.followUpStatus = select.value; a.followUpStatusUpdatedAt = new Date().toISOString(); saveDemoState(); renderFollowUps();
  }));
}

function renderReceptionClinicalFeedback(appointment) {
  const wrap = $("receptionClinicalFeedback");
  const content = $("receptionClinicalFeedbackContent");
  if (!wrap || !content) return;
  const record = appointment?.clinicalRecord;
  wrap.hidden = !record;
  if (!record) { content.innerHTML = ""; return; }
  const medicineText = (record.medicines || []).map(m => [m.name, m.dose, m.frequency].filter(Boolean).join(" · ")).join("\n");
  const fields = [["Diagnosis", record.diagnosis], ["Consultation notes", record.notes], ["Treatment / prescription", record.treatment], ["Medicines", medicineText], ["Follow-up date", record.followUpDate ? formatDate(record.followUpDate) : "—"], ["Updated by", record.doctorName], ["Last updated", record.updatedAt ? formatTime(record.updatedAt) : "—"]];
  content.innerHTML = fields.map(([label, value]) => `<div><small>${escapeHtml(label)}</small><strong>${escapeHtml(value || "—")}</strong></div>`).join("");
}
function getDoctorFacingAppointmentStatus(appointment) {
  // Queue status is the source of truth for operational progress. Clinical feedback
  // is a separate record and must not determine whether a consultation has started.
  const status = appointment.queueStatus || "waiting";
  if (status === "consulting") return { label: "In consultation", className: "consulting" };
  if (status === "completed") return { label: appointment.clinicalRecord ? "Completed · Feedback saved" : "Consultation completed", className: "completed" };
  if (status === "no-show") return { label: "No-show", className: "inactive" };
  if (status === "scheduled") return { label: "Scheduled", className: "inactive" };
  if (appointment.clinicalRecord) return { label: "Feedback saved", className: "" };
  return { label: "Waiting", className: "inactive" };
}
function renderDoctorPortal() {
  const doctorId = sessionStorage.getItem("clinicdeskDoctorId");
  const doctor = doctors.find(d => d.id === doctorId);
  if (!doctor) return;
  $("doctorDateLabel").textContent = formatLongLocalDate();
  const own = appointments.filter(a => a.doctorId === doctorId).sort((a,b) =>
    (b.appointmentDate || "").localeCompare(a.appointmentDate || "") || new Date(b.createdAt) - new Date(a.createdAt));
  const list = $("doctorAppointmentList");
  list.innerHTML = own.length ? own.map(a => {
    const status = getDoctorFacingAppointmentStatus(a);
    return `<article class="doctor-appointment-row">
    <div class="doctor-appointment-main"><strong>${escapeHtml(a.patientName)}</strong><small>${escapeHtml(a.id)} · ${escapeHtml(formatDate(a.appointmentDate))} · Registered ${escapeHtml(getRegistrationTimeLabel(a))}</small><p>${escapeHtml(a.reason || "No reason recorded")}</p></div>
    <div class="doctor-appointment-side"><span class="status-pill ${status.className}">${escapeHtml(status.label)}</span><button class="secondary-button doctor-open-record" type="button" data-doctor-record="${escapeHtml(a.id)}">${a.clinicalRecord ? "View / edit record" : "Open patient"}</button></div>
  </article>`;
  }).join("") : '<p class="queue-empty">No appointments have been assigned to you yet.</p>';
  document.querySelectorAll("[data-doctor-record]").forEach(button => button.addEventListener("click", () => openDoctorRecord(button.dataset.doctorRecord)));
}
function openDoctorRecord(appointmentId) {
  const appointment = appointments.find(a => a.id === appointmentId);
  const doctorId = sessionStorage.getItem("clinicdeskDoctorId");
  if (!appointment || appointment.doctorId !== doctorId) return;
  const record = appointment.clinicalRecord || {};
  $("doctorRecordAppointmentId").value = appointment.id;
  $("doctorRecordSubtitle").textContent = `${appointment.patientName} · ${appointment.id} · ${formatDate(appointment.appointmentDate)}`;
  $("doctorRecordStatus").textContent = record.updatedAt ? "UPDATED" : "NEW RECORD";
  $("doctorPatientContext").innerHTML = `<div><small>Reason for visit (patient stated)</small><strong>${escapeHtml(appointment.reason || "—")}</strong></div><div><small>Vitals</small><strong>Age ${escapeHtml(appointment.age || "—")} · Height ${escapeHtml(appointment.height || "—")} cm · Weight ${escapeHtml(appointment.weight || "—")} kg · BP ${escapeHtml(appointment.bp || "—")}</strong></div>`;
  $("doctorDiagnosis").value = record.diagnosis || "";
  $("doctorNotes").value = record.notes || "";
  $("doctorTreatment").value = record.treatment || "";
  $("doctorFollowUp").value = record.followUpDate || "";
  renderMedicineRows(record.medicines || []);
  const doctor = doctors.find(d => d.id === doctorId);
  const medicineEnabled = doctor?.settings?.medicineSectionEnabled !== false;
  $("doctorMedicineSection").hidden = !medicineEnabled;
  $("completeDoctorConsultation").disabled = appointment.queueStatus === "completed";
  $("doctorRecordPanel").hidden = false;
  $("doctorRecordPanel").scrollIntoView({behavior:"smooth",block:"start"});
}
function getMedicineRows() {
  return [...document.querySelectorAll(".doctor-medicine-row")].map(row => ({
    name: row.querySelector("[data-medicine-name]").value.trim(),
    dose: row.querySelector("[data-medicine-dose]").value.trim(),
    frequency: row.querySelector("[data-medicine-frequency]").value
  })).filter(item => item.name || item.dose || item.frequency);
}
function renderMedicineRows(items = []) {
  const doctor = doctors.find(d => d.id === sessionStorage.getItem("clinicdeskDoctorId"));
  const options = doctor?.settings?.medicineFrequencyOptions || ["Once daily", "Twice daily", "Thrice daily", "As needed"];
  const rows = items.length ? items : [{ name: "", dose: "", frequency: "" }];
  $("doctorMedicineRows").innerHTML = rows.map(item => `<div class="doctor-medicine-row">
    <div class="field"><label>Medicine name</label><input data-medicine-name autocomplete="off" placeholder="Medicine name" value="${escapeHtml(item.name || "")}"></div>
    <div class="field"><label>Dose</label><input data-medicine-dose autocomplete="off" placeholder="e.g. 1 tablet" value="${escapeHtml(item.dose || "")}"></div>
    <div class="field"><label>Dosage frequency</label><select data-medicine-frequency><option value="">Select frequency</option>${options.map(option => `<option value="${escapeHtml(option)}" ${item.frequency === option ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select></div>
    <button class="secondary-button remove-medicine-row" type="button" aria-label="Remove medicine">Remove</button>
  </div>`).join("");
  document.querySelectorAll(".remove-medicine-row").forEach(button => button.addEventListener("click", () => { button.closest(".doctor-medicine-row").remove(); if (!$("doctorMedicineRows").children.length) renderMedicineRows([]); }));
}
$("addMedicineRow").addEventListener("click", () => {
  const current = getMedicineRows(); current.push({ name: "", dose: "", frequency: "" }); renderMedicineRows(current);
});
function saveDoctorConsultationRecord(complete = false) {
  const appointment = appointments.find(a => a.id === $("doctorRecordAppointmentId").value);
  const doctor = doctors.find(d => d.id === sessionStorage.getItem("clinicdeskDoctorId"));
  if (!appointment || !doctor || appointment.doctorId !== doctor.id) return;
  const existing = appointment.clinicalRecord || {};
  appointment.clinicalRecord = {
    diagnosis: $("doctorDiagnosis").value.trim(),
    notes: $("doctorNotes").value.trim(),
    treatment: $("doctorTreatment").value.trim(),
    medicines: doctor.settings?.medicineSectionEnabled === false ? (existing.medicines || []) : getMedicineRows(),
    followUpDate: $("doctorFollowUp").value,
    doctorId: doctor.id,
    doctorName: doctor.name,
    updatedAt: new Date().toISOString()
  };
  if (complete) {
    appointment.queueStatus = "completed";
    appointment.completedAt = new Date().toISOString();
  }
  saveDemoState();
  renderDoctorPortal();
  $("doctorRecordStatus").textContent = complete ? "COMPLETED" : "SAVED";
  $("completeDoctorConsultation").disabled = appointment.queueStatus === "completed";
  showToast(complete ? "Consultation completed and record saved." : "Consultation record saved to this browser demo.");
}
$("doctorFeedbackForm").addEventListener("submit", event => { event.preventDefault(); saveDoctorConsultationRecord(false); });
$("completeDoctorConsultation").addEventListener("click", () => saveDoctorConsultationRecord(true));
function showDoctorView(view) {
  const appointmentsView = view === "appointments";
  const availabilityView = view === "availability";
  $("doctorAppointmentsPanel").hidden = !appointmentsView;
  $("doctorRecordPanel").hidden = true;
  $("doctorSettingsPanel").hidden = appointmentsView || availabilityView;
  $("doctorAvailabilityPanel").hidden = !availabilityView;
  $("doctorNavAppointments").classList.toggle("active", appointmentsView);
  $("doctorNavAvailability").classList.toggle("active", availabilityView);
  $("doctorNavSettings").classList.toggle("active", !appointmentsView && !availabilityView);
  if (availabilityView) loadDoctorAvailability();
  if (view === "settings") loadDoctorSettingsForm();
}
function loadDoctorSettingsForm() {
  const doctor = doctors.find(d => d.id === sessionStorage.getItem("clinicdeskDoctorId"));
  if (!doctor) return;
  const settings = doctor.settings || {};
  $("enableMedicineSection").checked = settings.medicineSectionEnabled !== false;
  $("medicineFrequencyOptions").value = (settings.medicineFrequencyOptions || ["Once daily", "Twice daily", "Thrice daily", "As needed"]).join("\n");
  $("medicineFrequencySettings").hidden = !$("enableMedicineSection").checked;
}
function getCurrentDoctor() { return doctors.find(d => d.id === sessionStorage.getItem("clinicdeskDoctorId")); }
function ensureDoctorAvailability(doctor) {
  if (!doctor.availability) doctor.availability = { clockStatus:"out", clockInAt:null, clockOutAt:null, attendanceLog:[], weeklySchedule:[], leaveRequests:[] };
  const a = doctor.availability; a.attendanceLog ||= []; a.weeklySchedule ||= []; a.leaveRequests ||= []; return a;
}
function loadDoctorAvailability() {
  const doctor = getCurrentDoctor(); if (!doctor) return;
  const a = ensureDoctorAvailability(doctor);
  $("doctorAttendanceStatus").textContent = a.clockStatus === "in" ? "Clocked in · On duty" : "Not clocked in · Off duty";
  $("doctorAttendanceSince").textContent = a.clockStatus === "in" ? `Since ${formatDateTime(a.clockInAt)}` : (a.clockOutAt ? `Last clocked out ${formatDateTime(a.clockOutAt)}` : "Clock in when you begin your clinic duty.");
  $("doctorClockIn").disabled = a.clockStatus === "in"; $("doctorClockOut").disabled = a.clockStatus !== "in";
  document.querySelectorAll(".weekly-day-row").forEach(row => {
    const saved = a.weeklySchedule.find(day => day.day === row.dataset.day);
    row.querySelector(".schedule-day-enabled").checked = !!saved?.enabled;
    row.querySelector(".schedule-start").value = saved?.start || (row.dataset.day === "Saturday" || row.dataset.day === "Sunday" ? "09:00" : "09:00");
    row.querySelector(".schedule-end").value = saved?.end || (row.dataset.day === "Saturday" || row.dataset.day === "Sunday" ? "13:00" : "17:00");
    row.querySelector(".schedule-start").disabled = !saved?.enabled; row.querySelector(".schedule-end").disabled = !saved?.enabled;
  });
  const tbody = $("doctorLeaveRequests");
  tbody.innerHTML = a.leaveRequests.length ? [...a.leaveRequests].sort((x,y) => new Date(y.createdAt)-new Date(x.createdAt)).map(r => `<tr><td>${escapeHtml(r.type)}</td><td>${escapeHtml(formatDate(r.start))} – ${escapeHtml(formatDate(r.end))}</td><td>${escapeHtml(r.reason || "—")}</td><td><span class="status-pill ${r.status === "Pending" ? "inactive" : ""}">${escapeHtml(r.status)}</span></td></tr>`).join("") : '<tr class="empty-row"><td colspan="4">No leave or holiday requests yet.</td></tr>';
}
$("doctorClockIn").addEventListener("click", () => {
  const doctor = getCurrentDoctor(); if (!doctor) return; const a = ensureDoctorAvailability(doctor); if (a.clockStatus === "in") return;
  const now = new Date().toISOString(); a.clockStatus = "in"; a.clockInAt = now; a.attendanceLog.push({type:"clock-in", at:now}); saveDemoState(); addNotification("Doctor clocked in", `${doctor.name} clocked in at ${formatTime(now)}.`, "attendance", doctor.id); loadDoctorAvailability(); renderDoctorPortal(); showToast("You are now clocked in.");
});
$("doctorClockOut").addEventListener("click", () => {
  const doctor = getCurrentDoctor(); if (!doctor) return; const a = ensureDoctorAvailability(doctor); if (a.clockStatus !== "in") return;
  const now = new Date().toISOString(); a.clockStatus = "out"; a.clockOutAt = now; a.attendanceLog.push({type:"clock-out", at:now}); saveDemoState(); addNotification("Doctor clocked out", `${doctor.name} clocked out at ${formatTime(now)}.`, "attendance", doctor.id); loadDoctorAvailability(); renderDoctorPortal(); showToast("You are now clocked out.");
});
document.querySelectorAll(".schedule-day-enabled").forEach(input => input.addEventListener("change", () => { const row=input.closest(".weekly-day-row"); row.querySelector(".schedule-start").disabled=!input.checked; row.querySelector(".schedule-end").disabled=!input.checked; }));
$("saveDoctorSchedule").addEventListener("click", () => {
  const doctor=getCurrentDoctor(); if(!doctor) return; const a=ensureDoctorAvailability(doctor);
  const schedule=[...document.querySelectorAll(".weekly-day-row")].map(row=>({day:row.dataset.day,enabled:row.querySelector(".schedule-day-enabled").checked,start:row.querySelector(".schedule-start").value,end:row.querySelector(".schedule-end").value}));
  const invalid=schedule.find(day=>day.enabled&&(!day.start||!day.end||day.end<=day.start)); if(invalid){showToast(`Check the working hours for ${invalid.day}. End time must be after start time.`);return;}
  a.weeklySchedule=schedule; a.scheduleUpdatedAt=new Date().toISOString(); saveDemoState(); addNotification("Doctor schedule updated", `${doctor.name} updated their typical weekly working hours.`, "schedule", doctor.id); showToast("Your weekly working hours have been saved.");
});
$("doctorLeaveForm").addEventListener("submit", event => {
  event.preventDefault(); const doctor=getCurrentDoctor(); if(!doctor) return; const start=$("doctorLeaveStart").value,end=$("doctorLeaveEnd").value;
  if(end<start){showToast("The leave end date cannot be before the start date.");return;}
  const a=ensureDoctorAvailability(doctor); a.leaveRequests.push({id:`leave-${Date.now()}`,type:$("doctorLeaveType").value,start,end,reason:$("doctorLeaveReason").value.trim(),status:"Pending",createdAt:new Date().toISOString()});
  saveDemoState(); addNotification("New doctor leave request", `${doctor.name} submitted ${$("doctorLeaveType").value.toLowerCase()} for ${formatDate(start)} to ${formatDate(end)}.`, "leave", doctor.id); $("doctorLeaveForm").reset(); loadDoctorAvailability(); showToast("Leave / holiday request sent to clinic admin.");
});
$("doctorNavAppointments").addEventListener("click", () => showDoctorView("appointments"));
$("doctorNavAvailability").addEventListener("click", () => showDoctorView("availability"));
$("doctorNavSettings").addEventListener("click", () => showDoctorView("settings"));
$("enableMedicineSection").addEventListener("change", event => { $("medicineFrequencySettings").hidden = !event.target.checked; });
$("saveDoctorSettings").addEventListener("click", () => {
  const doctor = doctors.find(d => d.id === sessionStorage.getItem("clinicdeskDoctorId"));
  if (!doctor) return;
  const options = $("medicineFrequencyOptions").value.split(/\r?\n/).map(v => v.trim()).filter(Boolean);
  if ($("enableMedicineSection").checked && !options.length) { showToast("Add at least one dosage frequency option."); return; }
  doctor.settings = { ...(doctor.settings || {}), medicineSectionEnabled: $("enableMedicineSection").checked, medicineFrequencyOptions: options.length ? options : ["Once daily", "As needed"] };
  saveDemoState();
  showToast("Doctor settings saved.");
});
$("closeDoctorRecord").addEventListener("click", () => { $("doctorRecordPanel").hidden = true; });
function refreshSharedDemoState() {
  try {
    const latest = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (Array.isArray(latest.appointments)) appointments = latest.appointments;
    if (Array.isArray(latest.doctors)) doctors = latest.doctors;
    if (latest.appointmentSequence) appointmentSequence = latest.appointmentSequence;
    if (sessionStorage.getItem("clinicdeskDemoRole") === "doctor") { renderDoctorPortal(); if ($("doctorAvailabilityPanel") && !$("doctorAvailabilityPanel").hidden) loadDoctorAvailability(); }
    else if (sessionStorage.getItem("clinicdeskDemoRole") === "receptionist") { renderAppointments(); renderAdminDoctorAvailability(); if (currentAppointment) { const updated = appointments.find(a => a.id === currentAppointment.id); if (updated) { currentAppointment = updated; renderReceptionClinicalFeedback(updated); } } }
  } catch (error) { console.warn("Could not refresh ClinicDesk demo data", error); }
}
window.addEventListener("storage", event => { if (event.key === STORAGE_KEY) refreshSharedDemoState(); });

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[ch]));
}
function showConfirmationForCurrent() {
  if (!currentAppointment) return;
  $("createdAppointmentId").textContent = currentAppointment.id;
  $("createdPatientName").textContent = currentAppointment.patientName;
  $("createdDoctor").textContent = currentAppointment.doctor;
  $("createdDate").textContent = formatDate(currentAppointment.appointmentDate);
  $("createdTime").textContent = getRegistrationTimeLabel(currentAppointment);
  if ($("createdConsultationTime")) $("createdConsultationTime").textContent = currentAppointment.consultationTime || "Based on registration time";
  if ($("createdDuration")) $("createdDuration").textContent = `${Number(currentAppointment.consultationDuration || DEFAULT_CONSULTATION_MINUTES)} minutes`;
  renderReceptionClinicalFeedback(currentAppointment);
  appointmentSection.hidden = true;
  newAppointmentSection.hidden = true;
  confirmationSection.hidden = false;
  $("whatsappBox").hidden = true;
}

$("printFormButton").addEventListener("click", () => {
  if (!currentAppointment) return;
  const a = currentAppointment;
  $("printSheet").innerHTML = `
    <div class="print-header"><h1>CLINIC NAME</h1><p>Clinic address · Phone number · Email</p><p>Consultation / Patient Registration Form</p></div>
    <h2 class="print-title">Appointment details</h2>
    <div class="print-grid">
      ${printField("Appointment ID",a.id)}${printField("Appointment date",formatDate(a.appointmentDate))}
      ${printField("Registered at",getRegistrationTimeLabel(a))}${printField("Entered into system at",formatTime(a.createdAt))}${printField("Consultation time",a.consultationTime || "At registration / queue order")}
      ${printField("Consultation duration",`${Number(a.consultationDuration || DEFAULT_CONSULTATION_MINUTES)} minutes`)}
      ${printField("Patient name",a.patientName)}${printField("Phone number",a.phone)}
      ${printField("Age",a.age ? a.age+" years" : "—")}${printField("Assigned doctor",a.doctor)}
      ${printField("Height",a.height ? a.height+" cm" : "—")}${printField("Weight",a.weight ? a.weight+" kg" : "—")}
      ${printField("Blood pressure",a.bp || "—")}${printField("Consultation fee",money(a.fee))}
      ${printField("Payment mode",a.paymentMode)}${printField("Payment status",a.paymentStatus || "Pending")}
    </div>
    <div class="print-reason"><strong>Reason for visit (as stated by patient)</strong><p>${escapeHtml(a.reason)}</p></div>
    <div class="print-doctor-space"><span>Doctor's notes / diagnosis: __________________________</span><span>Doctor's signature: __________________</span></div>`;
  window.print();
});
function printField(label,value) { return `<div class="print-field"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value || "—")}</strong></div>`; }
function formatDate(value) {
  if (!value) return "—";
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
function formatTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
}

$("openWhatsAppButton").addEventListener("click", () => {
  $("whatsappBox").hidden = false;
  $("whatsappBox").scrollIntoView({behavior:"smooth",block:"nearest"});
});
$("triggerWhatsApp").addEventListener("click", () => {
  const recipient = document.querySelector('input[name="recipient"]:checked').value;
  const label = recipient === "both" ? "patient and assigned doctor" : recipient;
  $("whatsappStatus").textContent = `Demo trigger recorded for ${label}. No WhatsApp message has been sent.`;
  $("whatsappStatus").style.color = "#267647";
  showToast("WhatsApp demo trigger recorded — integration comes later.");
});


// Clinic Admin doctor configuration (prototype-local only; not yet saved to a database).
function renderDoctorOptions() {
  const select = $("doctor");
  if (!select) return;
  const current = select.value;
  select.innerHTML = '<option value="">Select a doctor</option>' + doctors
    .filter(d => d.active)
    .map(d => {
      const stats = getDoctorQueueStats(d.id);
      const dot = stats.consulting ? "🟡" : "🟢";
      return `<option value="${escapeHtml(d.id)}">${dot} ${escapeHtml(d.name)} — ${escapeHtml(d.speciality)} (${stats.queued})</option>`;
    })
    .join("");
  if (doctors.some(d => d.id === current && d.active)) select.value = current;
}
function renderDoctors() {
  renderDoctorOptions();
  $("doctorsTable").innerHTML = doctors.map(d => `
    <tr>
      <td><strong>${escapeHtml(d.name)}</strong>${d.phone ? `<br><small>${escapeHtml(d.phone)}</small>` : ""}</td>
      <td>${escapeHtml(d.speciality)}</td>
      <td>${money(d.fee)}</td>
      <td><strong>${escapeHtml(d.username || "—")}</strong><br><small>Demo password: ${escapeHtml(d.password || "—")}</small></td>
      <td><span class="status-pill ${d.active ? "" : "inactive"}">${d.active ? "Active" : "Inactive"}</span></td>
      <td>
        <button class="table-action" type="button" data-edit-doctor="${escapeHtml(d.id)}">Edit</button>
        <button class="table-action danger" type="button" data-toggle-doctor="${escapeHtml(d.id)}">${d.active ? "Deactivate" : "Activate"}</button>
      </td>
    </tr>`).join("");
  document.querySelectorAll("[data-edit-doctor]").forEach(btn => btn.addEventListener("click", () => editDoctor(btn.dataset.editDoctor)));
  document.querySelectorAll("[data-toggle-doctor]").forEach(btn => btn.addEventListener("click", () => toggleDoctor(btn.dataset.toggleDoctor)));
  renderAdminDoctorAvailability();
  if (typeof renderDoctorQueues === "function") renderDoctorQueues();
}
function formatScheduleSummary(schedule = []) {
  const active = schedule.filter(day => day.enabled);
  if (!active.length) return "Not configured";
  return active.map(day => `${day.day.slice(0,3)} ${day.start}-${day.end}`).join(", ");
}
function getWorkedMinutesToday(doctor) {
  const log = [...(doctor.availability?.attendanceLog || [])]
    .filter(entry => entry.at && localDateInputValue(new Date(entry.at)) === localDateInputValue())
    .sort((a,b) => new Date(a.at) - new Date(b.at));
  let open = null, total = 0;
  for (const entry of log) {
    if (entry.type === "clock-in") open = new Date(entry.at);
    else if (entry.type === "clock-out" && open) { total += Math.max(0, new Date(entry.at) - open); open = null; }
  }
  if (open) total += Math.max(0, Date.now() - open.getTime());
  if (!log.length && doctor.availability?.clockStatus === "in" && doctor.availability.clockInAt && localDateInputValue(new Date(doctor.availability.clockInAt)) === localDateInputValue()) total = Math.max(0, Date.now() - new Date(doctor.availability.clockInAt).getTime());
  const minutes = Math.floor(total / 60000);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2,"0")}m`;
}
function standardizeDoctorAttendance(doctorId) {
  const doctor = doctors.find(d => d.id === doctorId); if (!doctor) return;
  const a = doctor.availability || (doctor.availability = {clockStatus:"out",clockInAt:null,clockOutAt:null,attendanceLog:[],weeklySchedule:[],leaveRequests:[]});
  a.attendanceLog ||= [];
  const today = localDateInputValue();
  const alreadyLogged = a.attendanceLog.some(entry => entry.type === "clock-in" && entry.at && localDateInputValue(new Date(entry.at)) === today);
  if (alreadyLogged || (a.clockStatus === "in" && a.clockInAt && localDateInputValue(new Date(a.clockInAt)) === today)) {
    showToast(`${doctor.name} already has a clock-in record for today.`); return;
  }
  const now = new Date();
  const suggested = `${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;
  const clockIn = prompt(`Enter ${doctor.name}'s actual clock-in time (24-hour HH:MM):`, suggested);
  if (clockIn === null) return;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clockIn.trim())) { showToast("Enter clock-in time in HH:MM format."); return; }
  const clockInAt = localDateTimeValue(today, clockIn.trim()).toISOString();
  const clockOut = prompt("Enter clock-out time if the doctor has finished duty. Leave blank if still on duty:", "");
  if (clockOut === null) return;
  if (clockOut.trim() && !/^([01]\d|2[0-3]):[0-5]\d$/.test(clockOut.trim())) { showToast("Enter clock-out time in HH:MM format, or leave it blank."); return; }
  if (clockOut.trim() && clockOut.trim() <= clockIn.trim()) { showToast("Clock-out time must be later than clock-in time."); return; }
  a.attendanceLog.push({type:"clock-in",at:clockInAt,source:"admin-correction",correctedAt:now.toISOString()});
  a.clockInAt = clockInAt;
  if (clockOut.trim()) {
    const clockOutAt = localDateTimeValue(today, clockOut.trim()).toISOString();
    a.attendanceLog.push({type:"clock-out",at:clockOutAt,source:"admin-correction",correctedAt:now.toISOString()});
    a.clockOutAt = clockOutAt; a.clockStatus = "out";
  } else { a.clockOutAt = null; a.clockStatus = "in"; }
  saveDemoState();
  addNotification("Attendance standardized", `${doctor.name}'s attendance for ${formatDate(today)} was corrected by reception.`, "attendance-correction", doctor.id);
  renderAdminDoctorAvailability(); renderDoctorQueues();
  showToast(`${doctor.name}'s attendance has been standardized.`);
}
function renderAdminDoctorAvailability() {
  const body = $("adminDoctorAvailabilityTable");
  const requestsBody = $("adminLeaveRequestsTable");
  if (!body || !requestsBody) return;
  body.innerHTML = doctors.map(d => {
    const a = d.availability || {};
    const pending = (a.leaveRequests || []).filter(r => r.status === "Pending").length;
    const status = a.clockStatus === "in" ? "Clocked in" : "Off duty";
    const stamp = a.clockStatus === "in" ? (a.clockInAt ? formatDateTime(a.clockInAt) : "—") : (a.clockOutAt ? `Out ${formatDateTime(a.clockOutAt)}` : "Not recorded");
    const worked = getWorkedMinutesToday(d);
    return `<tr><td><strong>${escapeHtml(d.name)}</strong></td><td><span class="status-pill ${a.clockStatus === "in" ? "" : "inactive"}">${status}</span></td><td>${escapeHtml(stamp)}</td><td><strong class="worked-duration">${worked}</strong></td><td>${escapeHtml(formatScheduleSummary(a.weeklySchedule || []))}</td><td>${pending}</td><td><button class="table-action" type="button" data-standardize-attendance="${escapeHtml(d.id)}">Standardize</button></td></tr>`;
  }).join("") || '<tr class="empty-row"><td colspan="7">No doctors configured.</td></tr>';
  body.querySelectorAll("[data-standardize-attendance]").forEach(button => button.addEventListener("click", () => standardizeDoctorAttendance(button.dataset.standardizeAttendance)));
  const allRequests = doctors.flatMap(d => (d.availability?.leaveRequests || []).map(r => ({doctor:d, request:r}))).sort((a,b) => new Date(b.request.createdAt || 0) - new Date(a.request.createdAt || 0));
  requestsBody.innerHTML = allRequests.length ? allRequests.map(({doctor,request}) => `<tr><td><strong>${escapeHtml(doctor.name)}</strong></td><td>${escapeHtml(request.type)}</td><td>${escapeHtml(formatDate(request.start))} – ${escapeHtml(formatDate(request.end))}</td><td>${escapeHtml(request.reason || "—")}</td><td>${request.status === "Pending" ? `<button class="table-action" data-leave-decision="Approved" data-doctor-id="${escapeHtml(doctor.id)}" data-request-id="${escapeHtml(request.id)}">Approve</button> <button class="table-action danger" data-leave-decision="Declined" data-doctor-id="${escapeHtml(doctor.id)}" data-request-id="${escapeHtml(request.id)}">Decline</button>` : `<span class="status-pill ${request.status === "Approved" ? "" : "inactive"}">${escapeHtml(request.status)}</span>`}</td></tr>`).join("") : '<tr class="empty-row"><td colspan="5">No leave requests submitted.</td></tr>';
  requestsBody.querySelectorAll("[data-leave-decision]").forEach(button => button.addEventListener("click", () => {
    const doctor = doctors.find(d => d.id === button.dataset.doctorId);
    const request = doctor?.availability?.leaveRequests?.find(r => r.id === button.dataset.requestId);
    if (!request) return;
    request.status = button.dataset.leaveDecision; request.reviewedAt = new Date().toISOString();
    saveDemoState(); addNotification("Leave request reviewed", `${doctor.name}'s ${request.type.toLowerCase()} request was ${request.status.toLowerCase()}.`, "leave-decision", doctor.id); renderAdminDoctorAvailability(); showToast(`${doctor.name}'s request ${request.status.toLowerCase()}.`);
  }));
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return `${date.toLocaleDateString("en-IN")} ${date.toLocaleTimeString("en-GB", {hour:"2-digit",minute:"2-digit"})}`;
}
function editDoctor(id) {
  const d = doctors.find(item => item.id === id);
  if (!d) return;
  openDoctorForm();
  $("doctorEditId").value = d.id;
  $("doctorName").value = d.name;
  $("doctorSpeciality").value = d.speciality;
  $("doctorFee").value = d.fee;
  $("doctorPhone").value = d.phone || "";
  $("saveDoctorButton").textContent = "Save changes";
  $("doctorName").focus();
}
function resetDoctorForm() {
  $("doctorForm").reset();
  $("doctorEditId").value = "";
  $("saveDoctorButton").textContent = "Add doctor";
}
function toggleDoctor(id) {
  const d = doctors.find(item => item.id === id);
  if (!d) return;
  d.active = !d.active;
  saveDemoState();
  renderDoctors();
  showToast(`${d.name} ${d.active ? "activated" : "deactivated"}.`);
}
$("doctorForm").addEventListener("submit", event => {
  event.preventDefault();
  const id = $("doctorEditId").value;
  const record = {
    id: id || `doc-${Date.now()}`,
    name: $("doctorName").value.trim(),
    speciality: $("doctorSpeciality").value.trim(),
    fee: Number($("doctorFee").value || 0),
    phone: $("doctorPhone").value.trim(),
    username: id ? (doctors.find(d => d.id === id)?.username || "") : `dr${$("doctorName").value.trim().toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^dr/, "")}`,
    password: id ? (doctors.find(d => d.id === id)?.password || "clinic123") : "clinic123",
    active: true
  };
  if (!id) {
    const base = record.username || "doctor";
    let candidate = base, suffix = 2;
    while (doctors.some(d => d.username === candidate)) candidate = `${base}${suffix++}`;
    record.username = candidate;
  }
  if (id) {
    const index = doctors.findIndex(d => d.id === id);
    if (index >= 0) doctors[index] = { ...doctors[index], ...record, active: doctors[index].active };
  } else {
    doctors.push(record);
  }
  resetDoctorForm();
  saveDemoState();
  renderDoctors();
  closeDoctorForm();
  showToast(id ? "Doctor details updated." : `Doctor added. Portal login: ${record.username} / ${record.password}`);
});
$("cancelDoctorEdit").addEventListener("click", closeDoctorForm);
$("navSettings").addEventListener("click", () => navigateReceptionistPage("settings"));
// Optional same-day consultation time. Registration time remains the actual device timestamp.
const autoRegistrationTime = $("autoRegistrationTime");
autoRegistrationTime.addEventListener("change", updateRegistrationTimeControl);
const useConsultationTime = $("useConsultationTime");
const consultationTimeWrap = $("consultationTimeWrap");
const consultationTimeInput = $("consultationTime");
function updateConsultationTimeControl() {
  const enabled = useConsultationTime.checked;
  consultationTimeWrap.hidden = !enabled;
  consultationTimeInput.required = enabled;
  if (!enabled) consultationTimeInput.value = "";
  const selectedDate = $("appointmentDate").value;
  if (selectedDate === localDateInputValue()) {
    const now = new Date();
    now.setMinutes(now.getMinutes() + 1);
    consultationTimeInput.min = `${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;
  } else {
    consultationTimeInput.removeAttribute("min");
  }
}
useConsultationTime.addEventListener("change", updateConsultationTimeControl);
$("appointmentDate").addEventListener("change", updateConsultationTimeControl);
appointmentForm.addEventListener("reset", () => {
  window.setTimeout(() => {
    useConsultationTime.checked = false;
    autoRegistrationTime.checked = true;
    updateRegistrationTimeControl();
    updateConsultationTimeControl();
  }, 0);
});
$("doctor").addEventListener("change", () => {
  const selected = doctors.find(d => d.id === $("doctor").value);
  if (selected && selected.fee) $("fee").value = selected.fee;
});

// Add-doctor form is hidden by default and shown only on demand.
const showDoctorFormButton = $("showDoctorForm");
function openDoctorForm() {
  $("doctorForm").hidden = false;
  showDoctorFormButton.hidden = true;
  $("doctorName").focus();
}
function closeDoctorForm() {
  resetDoctorForm();
  $("doctorForm").hidden = true;
  showDoctorFormButton.hidden = false;
}
showDoctorFormButton.addEventListener("click", openDoctorForm);


window.addEventListener("focus", () => {
  if (!workspaceView.hidden) { updateCurrentDateLabel(); if (currentPage() === "new-appointment") updateRegistrationClock(); }
});
window.setInterval(() => {
  if (!workspaceView.hidden) {
    updateCurrentDateLabel();
    refreshScheduledAppointments();
    if (currentPage() === "appointments") renderAppointments();
    else if (currentPage() === "overview") renderDoctorQueues();
    else if (currentPage() === "follow-ups") renderFollowUps();
    else if (currentPage() === "fees") renderFeeDashboard();
    if (currentPage() === "new-appointment") updateRegistrationClock();
    if (currentPage() === "settings") renderAdminDoctorAvailability();
    ensureWeeklyFollowupNotification();
    renderNotifications();
    saveDemoState();
  }
}, 30000);

// Multi-page receptionist workspace bootstrap. Session state survives page navigation.
ensureWeeklyFollowupNotification();
renderNotifications();
configurePageView();
window.addEventListener("hashchange", configurePageView);
window.addEventListener("storage", event => {
  if (event.key !== STORAGE_KEY || !event.newValue) return;
  try {
    const latest = JSON.parse(event.newValue);
    if (Array.isArray(latest.notifications)) notifications = latest.notifications;
    if (Array.isArray(latest.doctors)) doctors = latest.doctors;
    renderNotifications();
    if (currentPage() === "settings") renderAdminDoctorAvailability();
    if (currentPage() === "overview") renderDoctorQueues();
  } catch (error) { console.warn("ClinicDesk could not refresh shared browser updates.", error); }
});
