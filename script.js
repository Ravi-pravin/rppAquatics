// ======= Navbar Mobile Toggle =======
const navToggle = document.querySelector('.nav-toggle');
const navItems = document.querySelector('.nav-items');

if (navToggle) {
    navToggle.addEventListener('click', () => {
        navItems.classList.toggle('d-none');
    });
}

// ======= Filter Functionality =======
const filterBtns = document.querySelectorAll('.filter-btn');
const subFilterBtns = document.querySelectorAll('.sub-filter-btn');
const productItems = document.querySelectorAll('.product-item');

// Function to show/hide products based on filter
function filterProducts(filter, subfilter = null) {
    productItems.forEach(item => {
        // Check main filter
        let mainMatch = filter === 'all' || item.dataset.subcategory?.toLowerCase() === filter;
        // Check subfilter if provided
        let subMatch = !subfilter || item.dataset.subcategory?.toLowerCase() === subfilter.toLowerCase();

        if (mainMatch && subMatch) {
            item.style.display = '';
        } else {
            item.style.display = 'none';
        }
    });
}

// Main filter buttons
filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        // Remove active class from all buttons
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const filterValue = btn.dataset.filter.toLowerCase();

        // Show all items if "all" is clicked
        filterProducts(filterValue);

        // Reset subfilters visibility
        if (subFilterBtns) {
            subFilterBtns.forEach(subBtn => {
                subBtn.classList.remove('active');
                subBtn.style.display = filterValue === 'all' ? 'inline-block' : 'inline-block';
            });
        }
    });
});


// Subfilter buttons
subFilterBtns.forEach(subBtn => {
    subBtn.addEventListener('click', () => {
        // Remove active class from all subfilters
        subFilterBtns.forEach(sb => sb.classList.remove('active'));
        subBtn.classList.add('active');

        const subFilterValue = subBtn.dataset.subfilter.toLowerCase();
        const mainFilterBtn = document.querySelector('.filter-btn.active');
        const mainFilterValue = mainFilterBtn ? mainFilterBtn.dataset.filter.toLowerCase() : 'all';

        filterProducts(mainFilterValue, subFilterValue);
    });
});










