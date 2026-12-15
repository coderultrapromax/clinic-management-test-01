if (sessionStorage.getItem("clinicdeskDemoRole") !== "superadmin") {
  window.location.replace("index.html");
} else {
  const superDate = document.getElementById("superDate");
  superDate.textContent = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(new Date()).toUpperCase();
  document.getElementById("superSignOut").addEventListener("click", () => {
    sessionStorage.removeItem("clinicdeskDemoRole");
    window.location.href = "index.html";
  });
}
