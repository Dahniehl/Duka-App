import { auth, signInWithEmailAndPassword } from "./firebase-init.js";
import { qs } from "./utils.js";

const form = qs("#login-form");
const submitBtn = qs("#submit-btn");
const formError = qs("#form-error");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  formError.style.display = "none";
  submitBtn.disabled = true;
  submitBtn.textContent = "Logging in…";

  try {
    const email = qs("#email").value.trim();
    const password = qs("#password").value;
    await signInWithEmailAndPassword(auth, email, password);
    location.href = "dashboard.html";
  } catch (err) {
    const code = err.code || "";
    formError.textContent = code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")
      ? "That email and password don't match our records."
      : (err.message || "Something went wrong. Please try again.");
    formError.style.display = "block";
    submitBtn.disabled = false;
    submitBtn.textContent = "Log in";
  }
});
