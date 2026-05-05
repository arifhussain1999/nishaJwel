// ===== STATE =====
let cart = JSON.parse(localStorage.getItem('nisha_cart')) || [];
let wishlist = new Set(JSON.parse(localStorage.getItem('nisha_wishlist')) || []);
let activeFilter = 'all';

// Default Gold Rates (Fallback)
let currentRates = {
    gold24k: 7520, // ₹ per gram
    gold22k: 6890, // ₹ per gram
    gold18k: 5640, // ₹ per gram
    lastUpdated: new Date().toLocaleTimeString()
};

// API Configuration
const METAL_API_URL = 'https://api.metalpriceapi.com/v1/latest?api_key=1e89e82599eefb8d7ba8d08cd84054de&base=INR&currencies=XAU,XAG'; 
const INDIAN_DUTY_FACTOR = 1.15; // India import duty + local taxes
const CALIBRATION_FACTOR = 0.5; // API seems to return double rates, calibrating back to real-world levels
const MARGIN_PERCENT = 2; // Your business markup/margin percentage

// Recalculate all product prices based on dynamic rates
function updateProductPrices() {
    products.forEach(p => {
        // Choose rate based on purity
        let rate = currentRates.gold22k;
        if (p.purity === '24K') rate = currentRates.gold24k;
        else if (p.purity === '18K') rate = currentRates.gold18k;

        const weight = parseFloat(p.weight);
        p.goldPrice = Math.round(weight * rate);
        p.gst = Math.round((p.goldPrice + p.making) * 0.03); // 3% GST
        p.finalPrice = p.goldPrice + p.making + p.gst;
    });
}

// Fetch live rates and adjust for Indian Market
async function fetchGoldRates() {
    try {
        const response = await fetch(METAL_API_URL);
        const data = await response.json();
        
        if (data && data.success && data.rates) {
            // Price of 1 Ounce in INR
            const pricePerOunceINR = (1 / data.rates.XAU) * CALIBRATION_FACTOR;
            
            // Price per Gram
            const pricePerGramINR_Spot = pricePerOunceINR / 31.1035;
            
            // Apply Duty and local factors
            const priceWithDuty = pricePerGramINR_Spot * INDIAN_DUTY_FACTOR;
            
            // Apply Margin
            const base24K = priceWithDuty * (1 + (MARGIN_PERCENT / 100));
            
            // Store specific carats
            currentRates.gold24k = Math.round(base24K);
            currentRates.gold22k = Math.round((base24K * 22) / 24);
            currentRates.gold18k = Math.round((base24K * 18) / 24);
            currentRates.lastUpdated = new Date().toLocaleTimeString();
            
            updateUIWithRates();
            updateProductPrices();
            renderProducts(activeFilter);
        }
    } catch (error) {
        console.warn('API Error. Using fallback rates.');
        updateUIWithRates();
    }
}

function updateUIWithRates() {
    const rate24kEl = document.getElementById('rate24k');
    const rate22kEl = document.getElementById('rate22k');
    const rate18kEl = document.getElementById('rate18k');
    const timeEl = document.getElementById('goldUpdateTime');

    if (rate24kEl) rate24kEl.textContent = `₹${currentRates.gold24k.toLocaleString('en-IN')}/g`;
    if (rate22kEl) rate22kEl.textContent = `₹${currentRates.gold22k.toLocaleString('en-IN')}/g`;
    if (rate18kEl) rate18kEl.textContent = `₹${currentRates.gold18k.toLocaleString('en-IN')}/g`;
    if (timeEl) timeEl.textContent = currentRates.lastUpdated;
}

// ===== DOM REFS =====
const productGrid = document.getElementById('productGrid');
const filterTabs = document.getElementById('filterTabs');
const cartBadge = document.getElementById('cartBadge');
const cartDrawer = document.getElementById('cartDrawer');
const cartOverlay = document.getElementById('cartOverlay');
const cartItems = document.getElementById('cartItems');
const cartFooter = document.getElementById('cartFooter');
const cartTotal = document.getElementById('cartTotal');
const cartCountDrawer = document.getElementById('cartCountDrawer');
const modalOverlay = document.getElementById('modalOverlay');
const modalBody = document.getElementById('modalBody');
const toast = document.getElementById('toast');
const hamburger = document.getElementById('hamburger');
const mobileNav = document.getElementById('mobileNav');
const mobileOverlayEl = document.getElementById('mobileOverlay');
const header = document.getElementById('header');

// ===== RENDER PRODUCTS =====
function renderProducts(filter = 'all') {
    if (!productGrid) return;
    const filtered = filter === 'all' ? products : products.filter(p => p.category === filter);
    productGrid.innerHTML = filtered.map((p, i) => {
        const priceFormatted = '₹' + p.finalPrice.toLocaleString('en-IN');
        const wasPrice = '₹' + Math.round(p.finalPrice * 1.12).toLocaleString('en-IN');
        const badgeHTML = p.badge === 'bestseller' ? '<span class="product-badge badge-bestseller">BESTSELLER</span>' :
            p.badge === 'new' ? '<span class="product-badge badge-new">NEW</span>' :
            p.badge === 'trending' ?
            '<span class="product-badge badge-trending">TRENDING</span>' : '';
        const likedClass = wishlist.has(p.id) ? 'liked' : '';
        return `
    <div class="product-card" data-id="${p.id}" style="animation-delay:${i*0.04}s">
      <div class="product-img-wrap">
        ${badgeHTML}
        <img src="${p.image}" class="product-img" alt="${p.name}">
        <button class="wishlist-btn ${likedClass}" data-wishlist="${p.id}" aria-label="Wishlist">${wishlist.has(p.id) ? '❤️' : '♡'}</button>
      </div>
      <div class="product-info">
        <div class="product-category-label">${p.purity} • ${p.category}</div>
        <div class="product-name">${p.name}</div>
        <div class="product-meta">Weight: ${p.weight}</div>
        <div class="product-price-row">
          <span class="product-price">${priceFormatted}</span>
          <span class="product-was">${wasPrice}</span>
        </div>
        <button class="add-cart-btn" data-add="${p.id}">Add to Cart</button>
      </div>
    </div>`;
    }).join('');

    // Attach event listeners
    productGrid.querySelectorAll('.product-card').forEach(card => {
        card.addEventListener('click', (e) => {
            if (e.target.closest('button')) return;
            const id = parseInt(card.dataset.id);
            openProductDetail(id);
        });
    });
    productGrid.querySelectorAll('.add-cart-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = parseInt(btn.dataset.add);
            addToCart(id);
            btn.classList.add('added');
            btn.textContent = '✓ Added';
            setTimeout(() => {
                btn.classList.remove('added');
                btn.textContent = 'Add to Cart';
            }, 1500);
        });
    });
    productGrid.querySelectorAll('.wishlist-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = parseInt(btn.dataset.wishlist);
            toggleWishlist(id, btn);
        });
    });
}

// ===== WISHLIST =====
function toggleWishlist(id, btn) {
    if (wishlist.has(id)) {
        wishlist.delete(id);
        btn.classList.remove('liked');
        btn.innerHTML = '♡';
        showToast('Removed from wishlist');
    } else {
        wishlist.add(id);
        btn.classList.add('liked');
        btn.innerHTML = '❤️';
        showToast('Added to wishlist ❤️');
    }
    localStorage.setItem('nisha_wishlist', JSON.stringify([...wishlist]));
}

// ===== CART =====
function addToCart(id) {
    const existing = cart.find(item => item.id === id);
    if (existing) {
        existing.qty += 1;
    } else {
        const product = products.find(p => p.id === id);
        cart.push({ ...product, qty: 1 });
    }
    updateCartUI();
    showToast('Added to cart ✓');
}

function removeFromCart(id) {
    cart = cart.filter(item => item.id !== id);
    updateCartUI();
}

function updateCartUI() {
    localStorage.setItem('nisha_cart', JSON.stringify(cart));
    const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
    if (totalItems > 0) {
        cartBadge.style.display = 'flex';
        cartBadge.textContent = totalItems;
    } else {
        cartBadge.style.display = 'none';
    }
    cartCountDrawer.textContent = totalItems;

    if (cart.length === 0) {
        cartItems.innerHTML = '<div class="cart-empty">Your cart is empty<br>✨ Add some sparkle!</div>';
        cartFooter.style.display = 'none';
    } else {
        cartItems.innerHTML = cart.map(item => `
      <div class="cart-item">
        <img src="${item.image}" class="cart-item-img" alt="${item.name}">
        <div class="cart-item-info">
          <div class="cart-item-name">${item.name}</div>
          <div class="cart-item-price">₹${item.finalPrice.toLocaleString('en-IN')} × ${item.qty}</div>
        </div>
        <button class="cart-item-remove" data-remove="${item.id}">🗑️</button>
      </div>`).join('');
        cartItems.querySelectorAll('.cart-item-remove').forEach(btn => {
            btn.addEventListener('click', () => removeFromCart(parseInt(btn.dataset.remove)));
        });
        cartFooter.style.display = 'block';
        const total = cart.reduce((sum, item) => sum + item.finalPrice * item.qty, 0);
        cartTotal.textContent = '₹' + total.toLocaleString('en-IN');
    }
}

function openCart() {
    cartDrawer.classList.add('open');
    cartOverlay.classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeCart() {
    cartDrawer.classList.remove('open');
    cartOverlay.classList.remove('open');
    document.body.style.overflow = '';
}

// ===== PRODUCT DETAIL MODAL =====
function openProductDetail(id) {
    const p = products.find(prod => prod.id === id);
    if (!p) return;
    const priceFormatted = '₹' + p.finalPrice.toLocaleString('en-IN');
    modalBody.innerHTML = `
    <img src="${p.image}" class="modal-img" alt="${p.name}">
    <div class="modal-category">${p.purity} Gold • ${p.category}</div>
    <h3 class="modal-title">${p.name}</h3>
    <p style="color:#666;font-size:0.9rem;">${p.desc}</p>
    <div class="price-breakdown">
      <div class="price-row"><span>Gold Value (${p.weight})</span><span>₹${p.goldPrice.toLocaleString('en-IN')}</span></div>
      <div class="price-row"><span>Making Charges</span><span>₹${p.making.toLocaleString('en-IN')}</span></div>
      <div class="price-row"><span>GST (3%)</span><span>₹${p.gst.toLocaleString('en-IN')}</span></div>
      <div class="price-row"><span>Total Price</span><span>${priceFormatted}</span></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-primary" id="modalAddCart">🛒 Add to Cart</button>
      <a href="https://wa.me/919876543210?text=Hi!%20I'm%20interested%20in%20${encodeURIComponent(p.name)}%20(${priceFormatted})" class="btn btn-gold" target="_blank">💬 WhatsApp</a>
    </div>
    <div class="trust-strip">
      <span>🛡️ BIS Hallmarked</span><span>🔄 Lifetime Exchange</span><span>🧼 Free Cleaning</span><span>📍 Durgapur Store</span>
    </div>
  `;
    modalOverlay.classList.add('open');
    document.body.style.overflow = 'hidden';

    document.getElementById('modalAddCart').addEventListener('click', () => {
        addToCart(p.id);
        closeModal();
        showToast('Added to cart ✓');
    });
}

function closeModal() {
    modalOverlay.classList.remove('open');
    document.body.style.overflow = '';
}

// ===== TOAST =====
function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._timeout);
    toast._timeout = setTimeout(() => toast.classList.remove('show'), 2000);
}

// ===== MOBILE NAV =====
function openMobileNav() {
    mobileNav.classList.add('open');
    mobileOverlayEl.classList.add('open');
    hamburger.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeMobileNav() {
    mobileNav.classList.remove('open');
    mobileOverlayEl.classList.remove('open');
    hamburger.classList.remove('active');
    document.body.style.overflow = '';
}

// ===== HEADER SCROLL =====
function handleScroll() {
    if (window.scrollY > 20) {
        header.classList.add('scrolled');
    } else {
        header.classList.remove('scrolled');
    }
}

// ===== EVENT LISTENERS =====
if (filterTabs) {
    filterTabs.addEventListener('click', (e) => {
        if (e.target.classList.contains('filter-tab')) {
            filterTabs.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
            e.target.classList.add('active');
            activeFilter = e.target.dataset.filter;
            renderProducts(activeFilter);
        }
    });
}

// Category card clicks
document.querySelectorAll('.category-card').forEach(card => {
    card.addEventListener('click', (e) => {
        // If on home page, we can just filter. If on other pages, we might need to go to shop.html
        const filter = card.dataset.filter;
        if (window.location.pathname.includes('shop.html')) {
            e.preventDefault();
            const tab = filterTabs.querySelector(`[data-filter="${filter}"]`);
            if (tab) {
                filterTabs.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                activeFilter = filter;
                renderProducts(filter);
                document.getElementById('products').scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }
    });
});

document.getElementById('cartBtn').addEventListener('click', openCart);
document.getElementById('cartCloseBtn').addEventListener('click', closeCart);
cartOverlay.addEventListener('click', closeCart);
document.getElementById('modalClose').addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });
hamburger.addEventListener('click', () => {
    if (mobileNav.classList.contains('open')) closeMobileNav();
    else openMobileNav();
});
mobileOverlayEl.addEventListener('click', closeMobileNav);
mobileNav.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', closeMobileNav);
});
window.addEventListener('scroll', handleScroll, { passive: true });
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeModal();
        closeCart();
        closeMobileNav();
    }
});

// ===== INIT =====
fetchGoldRates(); // Initial fetch
setInterval(fetchGoldRates, 600000); // Update every 10 minutes

updateCartUI();
handleScroll();

// Handle filter from URL hash (e.g. shop.html#rings)
window.addEventListener('DOMContentLoaded', () => {
    const hash = window.location.hash.replace('#', '');
    if (hash && filterTabs) {
        const tab = filterTabs.querySelector(`[data-filter="${hash}"]`);
        if (tab) {
            // Give it a tiny delay to ensure products are rendered first
            setTimeout(() => tab.click(), 100);
        }
    }
});

console.log('✨ Nisha Jewellers — Dynamic Price Engine Active');
