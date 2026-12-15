// ClinicDesk temporary demo login.
// DEMO ONLY: credentials are checked in browser-side JavaScript.
// Do not use this approach for real clinic accounts or patient data.

const DEMO_USERNAME = "admin";
const DEMO_PASSWORD = "pass";

const loginForm = document.getElementById("loginForm");
const loginView = document.getElementById("loginView");
const workspaceView = document.getElementById("workspaceView");
const formMessage = document.getElementById("formMessage");
const logoutButton = document.getElementById("logoutButton");

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;

  if (username === DEMO_USERNAME && password === DEMO_PASSWORD) {
    formMessage.textContent = "";
    loginView.hidden = true;
    workspaceView.hidden = false;
  } else {
    formMessage.textContent = "Incorrect username or password. Please try again.";
  }
});

logoutButton.addEventListener("click", () => {
  workspaceView.hidden = true;
  loginView.hidden = false;
  loginForm.reset();
  formMessage.textContent = "";
});
