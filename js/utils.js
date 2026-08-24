// Duka — shared helpers

export function slugify(input) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40);
}

export function formatNaira(amount) {
  const n = Number(amount) || 0;
  return "₦" + n.toLocaleString("en-NG", { maximumFractionDigits: 0 });
}

// Normalizes a Nigerian number to international format for wa.me (no + or leading 0).
// Accepts 080..., 234..., +234..., with spaces/dashes.
export function normalizeWhatsappNumber(raw) {
  let digits = String(raw).replace(/[^\d]/g, "");
  if (digits.startsWith("0")) digits = "234" + digits.slice(1);
  if (!digits.startsWith("234")) digits = "234" + digits;
  return digits;
}

export function buildOrderMessage({ shopName, orderId, items, total, customerName }) {
  const lines = items.map(
    (it) => `• ${it.qty} x ${it.name} — ${formatNaira(it.price * it.qty)}`
  );
  return [
    `Hi ${shopName}, I'd like to place an order (#${orderId}).`,
    ``,
    ...lines,
    ``,
    `Total: ${formatNaira(total)}`,
    `Name: ${customerName}`,
    ``,
    `(Sent via Duka)`
  ].join("\n");
}

export function buildWhatsappLink(number, message) {
  const n = normalizeWhatsappNumber(number);
  return `https://wa.me/${n}?text=${encodeURIComponent(message)}`;
}

export function toast(message, ms = 2600) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

export function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str ?? "";
  return d.innerHTML;
}

export function qs(sel, root = document) { return root.querySelector(sel); }
export function qsa(sel, root = document) { return [...root.querySelectorAll(sel)]; }

// Resizes + JPEG-compresses a photo in the browser and returns a base64 data URL,
// small enough to store directly inside a Firestore document (no Storage/Blaze needed).
// A Firestore document caps out at 1 MiB; this keeps a typical product photo to ~30-90 KB.
export function compressImageToDataUrl(file, { maxDimension = 640, quality = 0.7 } = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Couldn't read that image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That file doesn't look like a valid image."));
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxDimension) {
          height = Math.round(height * (maxDimension / width));
          width = maxDimension;
        } else if (height >= width && height > maxDimension) {
          width = Math.round(width * (maxDimension / height));
          height = maxDimension;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// Reads the shop slug this page should show: /store.html?shop=slug (works with no server config),
// or a clean path like /amaka via a Firebase Hosting rewrite (see firebase.json).
export function currentShopSlug() {
  const params = new URLSearchParams(location.search);
  if (params.get("shop")) return slugify(params.get("shop"));
  const path = location.pathname.replace(/^\/+|\/+$/g, "");
  if (path && path !== "store.html" && path !== "index.html") return slugify(path);
  return null;
}
