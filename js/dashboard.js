import {
  auth, db, onAuthStateChanged, signOut,
  doc, getDoc, collection, addDoc, updateDoc, deleteDoc,
  onSnapshot, query, orderBy, serverTimestamp, runTransaction
} from "./firebase-init.js";
import { formatNaira, toast, qs, qsa, escapeHtml, buildWhatsappLink, compressImageToDataUrl } from "./utils.js";

let currentUid = null;
let shopSlug = null;
let products = [];
let orders = [];
let orderFilter = "all";
let editingProductId = null;
let existingPhotoUrl = "";

const app = qs("#app");
const spinner = qs("#loading-spinner");

onAuthStateChanged(auth, async (user) => {
  if (!user) { location.href = "login.html"; return; }
  currentUid = user.uid;

  const merchantSnap = await getDoc(doc(db, "merchants", currentUid));
  if (!merchantSnap.exists()) { location.href = "login.html"; return; }

  const merchant = merchantSnap.data();
  shopSlug = merchant.shopSlug;
  qs("#shop-name").textContent = merchant.shopName;
  qs("#shop-link").textContent = `duka.app/${shopSlug}`;
  qs("#view-store-link").href = `store.html?shop=${shopSlug}`;

  spinner.style.display = "none";
  app.style.display = "flex";

  listenProducts();
  listenOrders();
});

qs("#logout-btn").addEventListener("click", async () => {
  await signOut(auth);
  location.href = "index.html";
});

qs("#copy-link-btn").addEventListener("click", async () => {
  const url = `${location.origin}${location.pathname.replace("dashboard.html", "")}store.html?shop=${shopSlug}`;
  try {
    await navigator.clipboard.writeText(url);
    toast("Link copied");
  } catch {
    toast(url);
  }
});

/* ---------------- Tabs ---------------- */
qsa(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    qsa(".tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    const which = tab.dataset.tab;
    qs("#tab-products").style.display = which === "products" ? "block" : "none";
    qs("#tab-orders").style.display = which === "orders" ? "block" : "none";
  });
});

qsa(".status-tabs .pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    qsa(".status-tabs .pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    orderFilter = pill.dataset.status;
    renderOrders();
  });
});

/* ---------------- Products ---------------- */
function listenProducts() {
  const q = query(collection(db, "merchants", currentUid, "products"), orderBy("createdAt", "desc"));
  onSnapshot(q, (snap) => {
    products = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderProducts();
  });
}

function renderProducts() {
  const grid = qs("#product-grid");
  qs("#product-count").textContent = `${products.length} product${products.length === 1 ? "" : "s"}`;
  qs("#product-empty").style.display = products.length ? "none" : "block";

  grid.innerHTML = products.map((p) => `
    <div class="product-card">
      ${p.stock <= 3 ? `<div class="tag-corner">${p.stock === 0 ? "OUT" : "LOW"}</div>` : ""}
      <div class="product-photo">
        ${p.photoUrl ? `<img src="${p.photoUrl}" alt="${escapeHtml(p.name)}" />` : "No photo"}
      </div>
      <div class="product-info">
        <div class="product-name">${escapeHtml(p.name)}</div>
        <div class="product-price">${formatNaira(p.price)}</div>
        <div class="product-stock ${p.stock <= 3 ? "low" : ""}">${p.stock} in stock</div>
      </div>
      <div class="actions">
        <button class="icon-btn" data-edit="${p.id}">Edit</button>
        <button class="icon-btn" data-delete="${p.id}">Delete</button>
      </div>
    </div>
  `).join("");

  qsa("[data-edit]").forEach((btn) => btn.addEventListener("click", () => openEditProduct(btn.dataset.edit)));
  qsa("[data-delete]").forEach((btn) => btn.addEventListener("click", () => deleteProduct(btn.dataset.delete)));
}

const formPanel = qs("#product-form-panel");
const productForm = qs("#product-form");
const photoPreview = qs("#p-photo-preview");

qs("#add-product-btn").addEventListener("click", () => {
  resetProductForm();
  qs("#form-title").textContent = "Add product";
  formPanel.classList.add("open");
});

qs("#product-cancel-btn").addEventListener("click", () => {
  formPanel.classList.remove("open");
  resetProductForm();
});

qs("#p-photo").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => { photoPreview.innerHTML = `<img src="${reader.result}" />`; };
  reader.readAsDataURL(file);
});

function resetProductForm() {
  editingProductId = null;
  existingPhotoUrl = "";
  productForm.reset();
  photoPreview.innerHTML = "No photo";
  qs("#product-form-error").style.display = "none";
}

function openEditProduct(id) {
  const p = products.find((x) => x.id === id);
  if (!p) return;
  editingProductId = id;
  existingPhotoUrl = p.photoUrl || "";
  qs("#p-name").value = p.name;
  qs("#p-price").value = p.price;
  qs("#p-stock").value = p.stock;
  photoPreview.innerHTML = p.photoUrl ? `<img src="${p.photoUrl}" />` : "No photo";
  qs("#form-title").textContent = "Edit product";
  formPanel.classList.add("open");
  formPanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function deleteProduct(id) {
  if (!confirm("Delete this product? This can't be undone.")) return;
  await deleteDoc(doc(db, "merchants", currentUid, "products", id));
  toast("Product deleted");
}

productForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = qs("#product-form-error");
  errEl.style.display = "none";
  const saveBtn = qs("#product-save-btn");
  saveBtn.disabled = true;
  saveBtn.textContent = "Saving…";

  try {
    const name = qs("#p-name").value.trim();
    const price = Number(qs("#p-price").value);
    const stock = Number(qs("#p-stock").value);
    const file = qs("#p-photo").files[0];

    let photoUrl = existingPhotoUrl;
    if (file) {
      photoUrl = await compressImageToDataUrl(file);
    }

    if (editingProductId) {
      await updateDoc(doc(db, "merchants", currentUid, "products", editingProductId), {
        name, price, stock, photoUrl
      });
      toast("Product updated");
    } else {
      await addDoc(collection(db, "merchants", currentUid, "products"), {
        name, price, stock, photoUrl, createdAt: serverTimestamp()
      });
      toast("Product added");
    }

    formPanel.classList.remove("open");
    resetProductForm();
  } catch (err) {
    errEl.textContent = err.message || "Couldn't save this product. Try again.";
    errEl.style.display = "block";
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "Save product";
  }
});

/* ---------------- Orders ---------------- */
function listenOrders() {
  const q = query(collection(db, "merchants", currentUid, "orders"), orderBy("createdAt", "desc"));
  onSnapshot(q, (snap) => {
    orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderOrders();
  });
}

function renderOrders() {
  const list = qs("#orders-list");
  const visible = orderFilter === "all" ? orders : orders.filter((o) => o.status === orderFilter);
  qs("#orders-empty").style.display = visible.length ? "none" : "block";

  list.innerHTML = visible.map((o) => {
    const stampClass = o.status === "New" ? "stamp-new" : o.status === "Confirmed" ? "stamp-confirmed" : "stamp-fulfilled";
    const lines = (o.items || []).map((it) => `
      <div class="ticket-line">
        <span><span class="qty">${it.qty}x</span>${escapeHtml(it.name)}</span>
        <span class="amt">${formatNaira(it.price * it.qty)}</span>
      </div>
    `).join("");

    const nextAction = o.status === "New"
      ? `<button class="btn btn-sm btn-primary" data-advance="${o.id}">Confirm order</button>`
      : o.status === "Confirmed"
        ? `<button class="btn btn-sm btn-primary" data-advance="${o.id}">Mark fulfilled</button>`
        : `<span class="muted" style="font-size:13px;">Stock updated</span>`;

    const waLink = o.customerPhone ? buildWhatsappLink(o.customerPhone, `Hi ${o.customerName || ""}, following up on your order #${o.id.slice(0,6)}.`) : null;

    return `
      <div class="ticket">
        <div class="ticket-head">
          <div>
            <div class="ticket-customer">${escapeHtml(o.customerName || "Customer")}</div>
            <div class="ticket-phone">${escapeHtml(o.customerPhone || "")}</div>
          </div>
          <div style="text-align:right;">
            <span class="stamp ${stampClass}">${o.status}</span>
            <div class="ticket-id">#${o.id.slice(0,6)}</div>
          </div>
        </div>
        ${lines}
        <div class="ticket-total"><span>Total</span><span>${formatNaira(o.total)}</span></div>
        <div class="ticket-actions">
          ${nextAction}
          ${waLink ? `<a class="btn btn-sm btn-whatsapp" href="${waLink}" target="_blank">Message</a>` : ""}
        </div>
      </div>
    `;
  }).join("");

  qsa("[data-advance]").forEach((btn) => btn.addEventListener("click", () => advanceOrder(btn.dataset.advance)));
}

async function advanceOrder(orderId) {
  const order = orders.find((o) => o.id === orderId);
  if (!order) return;

  if (order.status === "New") {
    await updateDoc(doc(db, "merchants", currentUid, "orders", orderId), { status: "Confirmed" });
    toast("Order confirmed");
    return;
  }

  if (order.status === "Confirmed") {
    try {
      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, "merchants", currentUid, "orders", orderId);
        const items = (order.items || []).filter((it) => it.productId);

        // Firestore transactions require ALL reads before ANY writes —
        // so gather every product snapshot first, then write.
        const productRefs = items.map((it) => doc(db, "merchants", currentUid, "products", it.productId));
        const productSnaps = await Promise.all(productRefs.map((ref) => tx.get(ref)));

        productSnaps.forEach((snap, i) => {
          if (!snap.exists()) return;
          const currentStock = snap.data().stock ?? 0;
          const newStock = Math.max(0, currentStock - items[i].qty);
          tx.update(productRefs[i], { stock: newStock });
        });

        tx.update(orderRef, { status: "Fulfilled" });
      });
      toast("Order fulfilled — stock updated");
    } catch (err) {
      toast("Couldn't update stock. Try again.");
    }
  }
}
