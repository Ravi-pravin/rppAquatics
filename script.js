// =============================
// Navbar Toggle
// =============================
const navToggle = document.querySelector(".nav-toggle");
const navItems = document.querySelector(".nav-items");

if (navToggle && navItems) {
  navToggle.addEventListener("click", () => {
    navItems.classList.toggle("show");
  });
}

// =============================
// Product Filter
// =============================
const allBtn = document.querySelector(".filter-btn"); // "All" button
const subBtns = document.querySelectorAll(".sub-filter-btn");
const products = document.querySelectorAll(".product-item");

function filterProducts(subcategory = "") {
  products.forEach(product => {
    const matches = subcategory === "" || product.dataset.subcategory === subcategory;
    product.style.display = matches ? "block" : "none";
  });
}

if (allBtn && subBtns.length && products.length) {
  // All button
  allBtn.addEventListener("click", () => {
    allBtn.classList.add("active");
    subBtns.forEach(btn => btn.classList.remove("active"));
    filterProducts(""); // show all
  });

  // Sub-filter buttons
  subBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      subBtns.forEach(b => b.classList.remove("active"));
      allBtn.classList.remove("active");
      btn.classList.add("active");
      filterProducts(btn.dataset.subfilter);
    });
  });
}

// =============================
// Wishlist Button Toggle
// =============================
const wishlistBtns = document.querySelectorAll(".wishlist-btn");

wishlistBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    const icon = btn.querySelector("i");
    icon.classList.toggle("fa-regular");
    icon.classList.toggle("fa-solid");
    icon.classList.toggle("text-danger"); // optional: red when active
  });
});









