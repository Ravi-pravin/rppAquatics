const toggleBtn = document.querySelector(".nav-toggle");
const navItems = document.querySelector(".nav-items");
const closeBtn = document.querySelector(".close-menu");

// open menu
toggleBtn?.addEventListener("click", () => {
  navItems?.classList.add("show");
  toggleBtn.setAttribute("aria-expanded", "true");
});

// close menu
closeBtn?.addEventListener("click", () => {
  navItems?.classList.remove("show");
  toggleBtn?.setAttribute("aria-expanded", "false");
});

// close when clicking menu item or nav link
document.querySelectorAll(".nav-item, .nav-link").forEach((item) => {
  item.addEventListener("click", () => {
    if (item.id === "searchToggleBtn") return;
    navItems?.classList.remove("show");
    toggleBtn?.setAttribute("aria-expanded", "false");
  });
});

// Search bar toggle (UI only)
const searchToggleBtn = document.getElementById("searchToggleBtn");
const navSearchBar = document.getElementById("navSearchBar");
const siteSearchInput = document.getElementById("siteSearchInput");

searchToggleBtn?.addEventListener("click", () => {
  const isOpen = navSearchBar?.classList.toggle("is-open");
  searchToggleBtn.setAttribute("aria-expanded", String(Boolean(isOpen)));
  navSearchBar?.setAttribute("aria-hidden", String(!isOpen));
  if (isOpen) {
    siteSearchInput?.focus();
  }
});