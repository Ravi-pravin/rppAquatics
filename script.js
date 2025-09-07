// =============================
// Toggle Responsive Navbar
// =============================
const navToggle = document.querySelector(".nav-toggle");
const navItems = document.querySelector(".nav-items");

if (navToggle && navItems) {
  navToggle.addEventListener("click", () => {
    navItems.classList.toggle("show");
  });
}

// =============================
// Product Filter Script
// =============================
const filterBtn = document.querySelector(".filter-btn"); // "All" button
const subFilterBtns = document.querySelectorAll(".sub-filter-btn"); // Category sub-filters
const products = document.querySelectorAll(".product-item");
const searchInput = document.getElementById("productSearch");

// Show/hide products based on filters
function filterProducts(sub = "", search = "") {
  products.forEach(p => {
    const matchesSub = sub === "" || p.dataset.subcategory === sub;
    const title = p.querySelector(".card-title").textContent.toLowerCase();
    const matchesSearch = title.includes(search.toLowerCase());
    p.style.display = (matchesSub && matchesSearch) ? "block" : "none";
  });
}

// Main filter: All
if (filterBtn && subFilterBtns.length && products.length) {
  filterBtn.addEventListener("click", () => {
    filterBtn.classList.add("active");
    subFilterBtns.forEach(btn => btn.classList.remove("active"));
    filterProducts("", searchInput ? searchInput.value : "");
  });

  // Sub-filters
  subFilterBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      subFilterBtns.forEach(b => b.classList.remove("active"));
      filterBtn.classList.remove("active");
      btn.classList.add("active");
      filterProducts(btn.dataset.subfilter, searchInput ? searchInput.value : "");
    });
  });
}

// Search input
if (searchInput) {
  searchInput.addEventListener("input", () => {
    // Get active sub-filter (if any)
    const activeSub = Array.from(subFilterBtns).find(b => b.classList.contains("active"));
    const sub = activeSub ? activeSub.dataset.subfilter : "";
    filterProducts(sub, searchInput.value);
  });
}










