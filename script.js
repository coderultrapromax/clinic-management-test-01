// ClinicDesk prototype: browser-only demo. Do not enter real patient data.
const DEMO_USERNAME = "admin";
const DEMO_PASSWORD = "pass";
const SUPERADMIN_USERNAME = "superadmin";
const SUPERADMIN_PASSWORD = "superpass";

const $ = (id) => document.getElementById(id);
const loginForm = $("loginForm");
const loginView = $("loginView");
const workspaceView = $("workspaceView");
const formMessage = $("formMessage");
const appointmentForm = $("appointmentForm");
const newAppointmentSection = $("newAppointmentSection");
const appointmentSection = $("appointmentSection");
const confirmationSection = $("confirmationSection");
const appointmentsTable = $("appointmentsTable");
const toast = $("toast");
let appointments = [];
let currentAppointment = null;
let appointmentSequence = 1;
let doctors = [
  { id: "doc-1", name: "Dr. A", speciality: "General Physician", fee: 500, phone: "", active: true },
  { id: "doc-2", name: "Dr. B", speciality: "Dermatologist", fee: 600, phone: "", active: true },
  { id: "doc-3", name: "Dr. C", speciality: "Cardiologist", fee: 800, phone: "", active: true }
];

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
    formMessage.textContent = "";
    loginView.hidden = true;
    workspaceView.hidden = false;
    document.body.classList.add("authenticated");
    renderDoctors();
    updateCurrentDateLabel();
    setLocalAppointmentDate(true);
  } else {
    formMessage.textContent = "Incorrect username or password. Please try again.";
  }
});

$("logoutButton").addEventListener("click", () => {
  sessionStorage.removeItem("clinicdeskDemoRole");
  workspaceView.hidden = true;
  loginView.hidden = false;
  document.body.classList.remove("authenticated");
  loginForm.reset();
  formMessage.textContent = "";
});

function localDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function setLocalAppointmentDate(force = false) {
  if (force || !$("appointmentDate").value) $("appointmentDate").value = localDateInputValue();
  updateRegistrationClock();
}
function formatLongLocalDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(date).toUpperCase();
}
function updateCurrentDateLabel() {
  $("currentDateLabel").textContent = formatLongLocalDate();
}
function updateRegistrationClock() {
  $("registrationTime").value = formatTime(new Date());
}
function showAppointmentForm() {
  appointmentSection.hidden = true;
  confirmationSection.hidden = true;
  newAppointmentSection.hidden = false;
  setLocalAppointmentDate(true);
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function showOverview() {
  newAppointmentSection.hidden = true;
  confirmationSection.hidden = true;
  $("settingsSection").hidden = true;
  appointmentSection.hidden = false;
  document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item.id === "navAppointments"));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
["navNewAppointment", "topNewAppointment", "panelNewAppointment"].forEach(id => $(id).addEventListener("click", showAppointmentForm));
$("backToOverview").addEventListener("click", showOverview);
$("cancelAppointment").addEventListener("click", showOverview);
$("navAppointments").addEventListener("click", showOverview);

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2800);
}
function money(value) {
  return "₹" + (Number(value || 0)).toLocaleString("en-IN");
}
function makeAppointmentId(createdAt = new Date()) {
  const stamp = `${createdAt.getFullYear()}${String(createdAt.getMonth()+1).padStart(2,"0")}${String(createdAt.getDate()).padStart(2,"0")}`;
  return `CD-${stamp}-${String(appointmentSequence++).padStart(3,"0")}`;
}
function formData() {
  const data = Object.fromEntries(new FormData(appointmentForm).entries());
  data.doctorId = data.doctor;
  const assignedDoctor = doctors.find(d => d.id === data.doctorId);
  data.doctor = assignedDoctor ? `${assignedDoctor.name} — ${assignedDoctor.speciality}` : data.doctor;
  const createdAt = new Date();
  data.id = makeAppointmentId(createdAt);
  data.createdAt = createdAt.toISOString();
  return data;
}

appointmentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!appointmentForm.reportValidity()) return;
  currentAppointment = formData();
  appointments.unshift(currentAppointment);
  renderAppointments();
  $("createdAppointmentId").textContent = currentAppointment.id;
  $("createdPatientName").textContent = currentAppointment.patientName;
  $("createdDoctor").textContent = currentAppointment.doctor;
  $("createdDate").textContent = formatDate(currentAppointment.appointmentDate);
  $("createdTime").textContent = formatTime(currentAppointment.createdAt);
  newAppointmentSection.hidden = true;
  appointmentSection.hidden = true;
  confirmationSection.hidden = false;
  $("whatsappBox").hidden = true;
  $("whatsappStatus").textContent = "Demo button only — WhatsApp delivery will be connected later.";
  $("whatsappStatus").style.color = "";
  appointmentForm.reset();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

function renderAppointments() {
  if (!appointments.length) return;
  appointmentsTable.innerHTML = appointments.map(a => `
    <tr>
      <td><strong>${escapeHtml(a.id)}</strong></td>
      <td>${escapeHtml(a.patientName)}<br><small>${escapeHtml(a.phone)}</small></td>
      <td>${escapeHtml(a.doctor)}</td>
      <td>${escapeHtml(formatDate(a.appointmentDate))}</td>
      <td>${escapeHtml(formatTime(a.createdAt))}</td>
      <td>${escapeHtml(a.reason)}</td>
      <td>${escapeHtml(a.paymentMode)}<br><small>${escapeHtml(a.paymentStatus || "Pending")} · ${money(a.fee)}</small></td>
      <td><button class="text-button view-appointment" data-id="${escapeHtml(a.id)}" type="button">View</button></td>
    </tr>`).join("");
  const today = localDateInputValue();
  const todaysAppointments = appointments.filter(a => a.createdAt && localDateInputValue(new Date(a.createdAt)) === today);
  $("todayCount").textContent = todaysAppointments.length;
  const total = todaysAppointments.filter(a => a.paymentStatus === "Verified").reduce((sum,a) => sum + Number(a.fee || 0), 0);
  $("collectionTotal").textContent = money(total);
  document.querySelectorAll(".view-appointment").forEach(button => button.addEventListener("click", () => {
    currentAppointment = appointments.find(a => a.id === button.dataset.id);
    showConfirmationForCurrent();
  }));
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[ch]));
}
function showConfirmationForCurrent() {
  if (!currentAppointment) return;
  $("createdAppointmentId").textContent = currentAppointment.id;
  $("createdPatientName").textContent = currentAppointment.patientName;
  $("createdDoctor").textContent = currentAppointment.doctor;
  $("createdDate").textContent = formatDate(currentAppointment.appointmentDate);
  $("createdTime").textContent = formatTime(currentAppointment.createdAt);
  appointmentSection.hidden = true;
  newAppointmentSection.hidden = true;
  confirmationSection.hidden = false;
  $("whatsappBox").hidden = true;
}
$("doneButton").addEventListener("click", showOverview);

$("printFormButton").addEventListener("click", () => {
  if (!currentAppointment) return;
  const a = currentAppointment;
  $("printSheet").innerHTML = `
    <div class="print-header"><h1>CLINIC NAME</h1><p>Clinic address · Phone number · Email</p><p>Consultation / Patient Registration Form</p></div>
    <h2 class="print-title">Appointment details</h2>
    <div class="print-grid">
      ${printField("Appointment ID",a.id)}${printField("Appointment date",formatDate(a.appointmentDate))}
      ${printField("Registered at",formatTime(a.createdAt))}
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
  const current = select.value;
  select.innerHTML = '<option value="">Select a doctor</option>' + doctors
    .filter(d => d.active)
    .map(d => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)} — ${escapeHtml(d.speciality)}</option>`)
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
      <td><span class="status-pill ${d.active ? "" : "inactive"}">${d.active ? "Active" : "Inactive"}</span></td>
      <td>
        <button class="table-action" type="button" data-edit-doctor="${escapeHtml(d.id)}">Edit</button>
        <button class="table-action danger" type="button" data-toggle-doctor="${escapeHtml(d.id)}">${d.active ? "Deactivate" : "Activate"}</button>
      </td>
    </tr>`).join("");
  document.querySelectorAll("[data-edit-doctor]").forEach(btn => btn.addEventListener("click", () => editDoctor(btn.dataset.editDoctor)));
  document.querySelectorAll("[data-toggle-doctor]").forEach(btn => btn.addEventListener("click", () => toggleDoctor(btn.dataset.toggleDoctor)));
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
    active: true
  };
  if (id) {
    const index = doctors.findIndex(d => d.id === id);
    if (index >= 0) doctors[index] = { ...doctors[index], ...record, active: doctors[index].active };
  } else {
    doctors.push(record);
  }
  resetDoctorForm();
  renderDoctors();
  closeDoctorForm();
  showToast(id ? "Doctor details updated." : "Doctor added to this clinic.");
});
$("cancelDoctorEdit").addEventListener("click", closeDoctorForm);
$("navSettings").addEventListener("click", () => {
  appointmentSection.hidden = true;
  newAppointmentSection.hidden = true;
  confirmationSection.hidden = true;
  $("settingsSection").hidden = false;
  renderDoctors();
  document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item.id === "navSettings"));
});
["navAppointments", "navNewAppointment", "topNewAppointment", "panelNewAppointment"].forEach(id => {
  $(id).addEventListener("click", () => {
    $("settingsSection").hidden = true;
    document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item.id === (id === "navAppointments" ? "navAppointments" : "navNewAppointment")));
  });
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
  if (!workspaceView.hidden) { updateCurrentDateLabel(); updateRegistrationClock(); }
});
window.setInterval(() => {
  if (!workspaceView.hidden) updateCurrentDateLabel();
  if (!newAppointmentSection.hidden) updateRegistrationClock();
}, 30000);
