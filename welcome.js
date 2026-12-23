
"use strict";
document.addEventListener("DOMContentLoaded", () => {
  const welcome = document.getElementById("welcome");
  const application = document.getElementById("application");
  const enter = document.getElementById("enter");
  if (!welcome || !application || !enter) return;
  enter.addEventListener("click", () => {
    enter.disabled = true;
    welcome.classList.add("exit");
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 400;
    setTimeout(() => {
      welcome.hidden = true;
      application.hidden = false;
      document.getElementById("name")?.focus();
    }, duration);
  });
});
