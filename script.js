// ClinicDesk prototype: browser-only demo. Do not enter real patient data.
const DEMO_USERNAME = "admin";
const DEMO_PASSWORD = "pass";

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

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if ($("username").value.trim() === DEMO_USERNAME && $("password").value === DEMO_PASSWORD) {
    formMessage.textContent = "";
    loginView.hidden = true;
    workspaceView.hidden = false;
  } else {
    formMessage.textContent = "Incorrect username or password. Please try again.";
  }
});

$("logoutButton").addEventListener("click", () => {
  workspaceView.hidden = true;
  loginView.hidden = false;
  loginForm.reset();
  formMessage.textContent = "";
});

function showAppointmentForm() {
  appointmentSection.hidden = true;
  confirmationSection.hidden = true;
  newAppointmentSection.hidden = false;
  $("appointmentDate").value ||= new Date().toISOString().slice(0, 10);
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function showOverview() {
  newAppointmentSection.hidden = true;
  confirmationSection.hidden = true;
  appointmentSection.hidden = false;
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
function makeAppointmentId() {
  const date = new Date();
  const stamp = `${date.getFullYear()}${String(date.getMonth()+1).padStart(2,"0")}${String(date.getDate()).padStart(2,"0")}`;
  return `CD-${stamp}-${String(appointmentSequence++).padStart(3,"0")}`;
}
function formData() {
  const data = Object.fromEntries(new FormData(appointmentForm).entries());
  data.id = makeAppointmentId();
  data.createdAt = new Date().toISOString();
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
  $("createdDate").textContent = new Date(currentAppointment.appointmentDate + "T00:00:00").toLocaleDateString("en-IN", {day:"numeric",month:"short",year:"numeric"});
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
      <td>${escapeHtml(a.reason)}</td>
      <td>${escapeHtml(a.paymentMode)}<br><small>${escapeHtml(a.paymentStatus || "Pending")} · ${money(a.fee)}</small></td>
      <td><button class="text-button view-appointment" data-id="${escapeHtml(a.id)}" type="button">View</button></td>
    </tr>`).join("");
  $("todayCount").textContent = appointments.length;
  const total = appointments.filter(a => a.paymentStatus === "Verified").reduce((sum,a) => sum + Number(a.fee || 0), 0);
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
  $("createdDate").textContent = new Date(currentAppointment.appointmentDate + "T00:00:00").toLocaleDateString("en-IN", {day:"numeric",month:"short",year:"numeric"});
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
function formatDate(value) { return new Date(value+"T00:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"long",year:"numeric"}); }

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
