const toggleBtn = document.querySelector(".nav-toggle");
const navItems = document.querySelector(".nav-items");
const closeBtn = document.querySelector(".close-menu");

// open menu
toggleBtn.addEventListener("click", () => {
  navItems.classList.add("show");
});

// close menu
closeBtn.addEventListener("click", () => {
  navItems.classList.remove("show");
});

// close when clicking menu item
document.querySelectorAll(".nav-item").forEach(item => {
  item.addEventListener("click", () => {
    navItems.classList.remove("show");
  });
});