// Login page behavior: validation, inline errors, show success message, password toggle, fade-in
(function () {
  const loginForm = document.getElementById("loginForm");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const emailMsg = document.getElementById("emailMsg");
  const passwordMsg = document.getElementById("passwordMsg");
  const formMsg = document.getElementById("formMsg");
  const loginBtn = document.getElementById("loginBtn");
  const togglePassword = document.getElementById("togglePassword");
  const companyYear = document.getElementById("companyYear");

  companyYear.textContent = new Date().getFullYear();

  // Fade-in card
  document.addEventListener("DOMContentLoaded", () => {
    const card = document.getElementById("loginCard");
    requestAnimationFrame(() => card.classList.add("visible"));
    emailInput.focus();
  });

  // Simple validators
  function validateEmail() {
    const v = emailInput.value.trim();
    if (!v) {
      emailMsg.textContent = "Email is required.";
      return false;
    }
    // simple regex
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!re.test(v)) {
      emailMsg.textContent = "Please enter a valid email address.";
      return false;
    }
    emailMsg.textContent = "";
    return true;
  }

  function validatePassword() {
    const v = passwordInput.value;
    if (!v) {
      passwordMsg.textContent = "Password is required.";
      return false;
    }
    passwordMsg.textContent = "";
    return true;
  }

  emailInput.addEventListener("input", validateEmail);
  passwordInput.addEventListener("input", validatePassword);

  // Toggle password visibility
  togglePassword.addEventListener("click", () => {
    const isPwd = passwordInput.type === "password";
    passwordInput.type = isPwd ? "text" : "password";
    togglePassword.setAttribute("aria-label", isPwd ? "Hide password" : "Show password");
    togglePassword.textContent = isPwd ? "🙈" : "👁️";
    passwordInput.focus();
  });

  // Submit handler (client-side demo)
  loginForm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    formMsg.textContent = "";
    formMsg.className = "msg";

    const okEmail = validateEmail();
    const okPwd = validatePassword();

    if (!okEmail) { emailInput.focus(); return; }
    if (!okPwd) { passwordInput.focus(); return; }

    // Simulate async login
    loginBtn.disabled = true;
    loginBtn.textContent = "Signing in…";

    setTimeout(() => {
      // For demo purposes accept any credentials that pass validation
      loginBtn.disabled = false;
      loginBtn.textContent = "Login";
      formMsg.textContent = "Signed in successfully (demo). Redirecting…";
      formMsg.classList.add("success");

      // In a real app you'd redirect on successful auth
      setTimeout(() => {
        formMsg.textContent = "";
      }, 1200);
    }, 900);
  });

  // Keyboard accessibility: allow Enter on toggle (button already supports it)
  // Ensure visible focus states (CSS handles)
})();