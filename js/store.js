import {
  db, collection, query, where, limit, getDocs, addDoc, serverTimestamp
} from "./firebase-init.js";
import {
  formatNaira, toast, qs, qsa, escapeHtml, currentShopSlug,
  buildOrderMessage, buildWhatsappLink
} from "./utils.js";

const cart = {}; // productId -> qty
let merchantId = null;
let merchant = null;
let products = [];

const spinner = qs("#loading-spinner");

async function init() {
  const slug = currentShopSlug();
  if (!slug) { showNotFound(); return; }

  const q = query(collection(db, "merchants"), where("shopSlug", "==", slug), limit(1));
  const snap = await getDocs(q);
  if (snap.empty) { showNotFound(); return; }

  const merchantDoc = snap.docs[0];
  merchantId = merchantDoc.id;
  merchant = merchantDoc.data();

  qs("#shop-name").textContent = merchant.shopName;
  document.title = `${merchant.shopName} — Duka`;

  const productsSnap = await getDocs(collection(db, "merchants", merchantId, "products"));
  products = productsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  spinner.style.display = "none";
  qs("#app").style.display = "flex";
  renderProducts();
}

function showNotFound() {
  spinner.style.display = "none";
  qs("#not-found").style.display = "flex";
}

function renderProducts() {
  const grid = qs("#product-grid");
  qs("#product-empty").style.display = products.length ? "none" : "block";

  grid.innerHTML = products.map((p) => {
    const outOfStock = (p.stock ?? 0) <= 0;
    const qty = cart[p.id] || 0;
    return `
      <div class="product-card">
        ${outOfStock ? `<div class="tag-corner">OUT</div>` : ""}
        <div class="product-photo">
          ${p.photoUrl ? `<img src="${p.photoUrl}" alt="${escapeHtml(p.name)}" />` : "No photo"}
        </div>
        <div class="product-info">
          <div class="product-name">${escapeHtml(p.name)}</div>
          <div class="product-price">${formatNaira(p.price)}</div>
          ${outOfStock
            ? `<div class="product-stock low">Out of stock</div>`
            : `<div class="qty-stepper" style="margin-top:8px;">
                 <button data-dec="${p.id}" ${qty === 0 ? "disabled" : ""}>−</button>
                 <span class="n" id="qty-${p.id}">${qty}</span>
                 <button data-inc="${p.id}" ${qty >= p.stock ? "disabled" : ""}>+</button>
               </div>`
          }
        </div>
      </div>
    `;
  }).join("");

  qsa("[data-inc]").forEach((btn) => btn.addEventListener("click", () => changeQty(btn.dataset.inc, 1)));
  qsa("[data-dec]").forEach((btn) => btn.addEventListener("click", () => changeQty(btn.dataset.dec, -1)));
}

function changeQty(productId, delta) {
  const product = products.find((p) => p.id === productId);
  if (!product) return;
  const next = (cart[productId] || 0) + delta;
  if (next <= 0) delete cart[productId];
  else if (next <= product.stock) cart[productId] = next;
  renderProducts();
  updateCartBar();
}

function cartItems() {
  return Object.entries(cart).map(([productId, qty]) => {
    const p = products.find((x) => x.id === productId);
    return { productId, name: p.name, price: p.price, qty };
  });
}

function cartTotal() {
  return cartItems().reduce((sum, it) => sum + it.price * it.qty, 0);
}

function updateCartBar() {
  const items = cartItems();
  const bar = qs("#cart-bar");
  if (!items.length) { bar.style.display = "none"; return; }
  bar.style.display = "flex";
  const count = items.reduce((s, it) => s + it.qty, 0);
  qs("#cart-count").textContent = `${count} item${count === 1 ? "" : "s"}`;
  qs("#cart-total").textContent = formatNaira(cartTotal());
}

/* ---------------- Checkout ---------------- */
const overlay = qs("#checkout-overlay");

qs("#checkout-btn").addEventListener("click", () => {
  const items = cartItems();
  qs("#cart-lines").innerHTML = items.map((it) => `
    <div class="cart-line">
      <span>${it.qty} x ${escapeHtml(it.name)}</span>
      <span class="amt">${formatNaira(it.price * it.qty)}</span>
    </div>
  `).join("");
  qs("#sheet-total").textContent = formatNaira(cartTotal());
  overlay.classList.add("open");
});

qs("#checkout-close").addEventListener("click", () => overlay.classList.remove("open"));

qs("#checkout-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = qs("#checkout-error");
  errEl.style.display = "none";
  const submitBtn = qs("#checkout-submit");
  submitBtn.disabled = true;
  submitBtn.textContent = "Placing order…";

  try {
    const items = cartItems();
    if (!items.length) throw new Error("Your cart is empty.");

    const customerName = qs("#c-name").value.trim();
    const customerPhone = qs("#c-phone").value.trim();
    const total = cartTotal();

    const orderRef = await addDoc(collection(db, "merchants", merchantId, "orders"), {
      items, total, customerName, customerPhone, status: "New", createdAt: serverTimestamp()
    });

    const message = buildOrderMessage({
      shopName: merchant.shopName,
      orderId: orderRef.id.slice(0, 6),
      items, total, customerName
    });
    const waLink = buildWhatsappLink(merchant.whatsappNumber, message);

    window.open(waLink, "_blank");

    Object.keys(cart).forEach((k) => delete cart[k]);
    renderProducts();
    updateCartBar();
    overlay.classList.remove("open");
    toast("Order sent — finish up on WhatsApp");
  } catch (err) {
    errEl.textContent = err.message || "Couldn't place your order. Please try again.";
    errEl.style.display = "block";
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Order via WhatsApp";
  }
});

init();
