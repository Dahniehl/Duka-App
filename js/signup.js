import {
  auth, db, createUserWithEmailAndPassword, doc, setDoc, getDocs,
  collection, query, where, limit, serverTimestamp
} from "./firebase-init.js";
import { slugify, qs, toast } from "./utils.js";

const form = qs("#signup-form");
const shopNameEl = qs("#shopName");
const slugEl = qs("#slug");
const slugStatus = qs("#slug-status");
const submitBtn = qs("#submit-btn");
const formError = qs("#form-error");

let slugTouchedManually = false;
slugEl.addEventListener("input", () => { slugTouchedManually = true; });
shopNameEl.addEventListener("input", () => {
  if (!slugTouchedManually) slugEl.value = slugify(shopNameEl.value);
});

async function slugIsTaken(slug) {
  const q = query(collection(db, "merchants"), where("shopSlug", "==", slug), limit(1));
  const snap = await getDocs(q);
  return !snap.empty;
}

let slugCheckTimer;
slugEl.addEventListener("input", () => {
  const slug = slugify(slugEl.value);
  slugStatus.textContent = "Checking availability…";
  clearTimeout(slugCheckTimer);
  slugCheckTimer = setTimeout(async () => {
    if (!slug) { slugStatus.textContent = ""; return; }
    const taken = await slugIsTaken(slug);
    slugStatus.textContent = taken
      ? `duka.app/${slug} is already taken.`
      : `duka.app/${slug} is available.`;
    slugStatus.style.color = taken ? "var(--red)" : "var(--green)";
  }, 400);
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  formError.style.display = "none";
  submitBtn.disabled = true;
  submitBtn.textContent = "Creating your shop…";

  try {
    const shopName = shopNameEl.value.trim();
    const slug = slugify(slugEl.value);
    const whatsapp = qs("#whatsapp").value.trim();
    const email = qs("#email").value.trim();
    const password = qs("#password").value;

    if (!slug) throw new Error("Please choose a link for your shop.");
    if (await slugIsTaken(slug)) throw new Error("That shop link is already taken. Try another.");

    const cred = await createUserWithEmailAndPassword(auth, email, password);

    await setDoc(doc(db, "merchants", cred.user.uid), {
      shopName,
      shopSlug: slug,
      whatsappNumber: whatsapp,
      ownerEmail: email,
      createdAt: serverTimestamp()
    });

    toast("Shop created!");
    location.href = "dashboard.html";
  } catch (err) {
    formError.textContent = friendlyError(err);
    formError.style.display = "block";
    submitBtn.disabled = false;
    submitBtn.textContent = "Create my shop";
  }
});

function friendlyError(err) {
  const code = err.code || "";
  if (code.includes("email-already-in-use")) return "That email already has an account. Try logging in.";
  if (code.includes("weak-password")) return "Password should be at least 6 characters.";
  if (code.includes("invalid-email")) return "That email address doesn't look right.";
  return err.message || "Something went wrong. Please try again.";
}
