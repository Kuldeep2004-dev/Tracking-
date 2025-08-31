/* Settings page interactivity and validation (vanilla JS)
   - Dummy JSON data
   - Form validation (profile, security/password)
   - Toggle switches and checkbox handling
   - Success/error messages
   - Fade-in for cards
   - Basic "Change Photo" preview (no upload)
*/

(function () {
  // Current user (from session/context) - using provided login
  const currentUser = {
    login: "Kuldeep2004-dev",
    fullName: "Kuldeep Dev",
    email: "kuldeep@example.com",
    phone: "+1 555 555 0101",
    role: "Manager", // set "Admin" to enable full system settings
    twoFactorEnabled: false,
    avatarDataUrl: "" // will be set to placeholder if empty
  };

  // Dummy system settings (would be admin-controlled)
  const systemDefaults = {
    timezone: "UTC",
    datetimeFormat: "24",
    mapProvider: "mappls"
  };

  // Helpers
  const qs = s => document.querySelector(s);
  const qsa = s => document.querySelectorAll(s);

  // DOM refs
  const avatarImg = qs("#avatarImg");
  const photoInput = qs("#photoInput");
  const changePhotoBtn = qs("#changePhotoBtn");

  const profileForm = qs("#profileForm");
  const profileMsg = qs("#profileMsg");
  const fullNameInput = qs("#fullName");
  const emailInput = qs("#email");
  const phoneInput = qs("#phone");
  const jobRoleInput = qs("#jobRole");

  const securityForm = qs("#securityForm");
  const securityMsg = qs("#securityMsg");
  const currentPasswordInput = qs("#currentPassword");
  const newPasswordInput = qs("#newPassword");
  const confirmPasswordInput = qs("#confirmPassword");
  const twoFactorToggle = qs("#twoFactorToggle");

  const notificationsForm = qs("#notificationsForm");
  const notificationsMsg = qs("#notificationsMsg");

  const systemForm = qs("#systemForm");
  const systemMsg = qs("#systemMsg");
  const timezoneSelect = qs("#timezone");
  const datetimeFormatSelect = qs("#datetimeFormat");
  const mapProviderSelect = qs("#mapProvider");
  const systemSaveBtn = qs("#systemSaveBtn");
  const adminNotice = qs("#adminNotice");

  const companyYear = qs("#companyYear");
  companyYear.textContent = new Date().getFullYear();

  // Initialize UI with dummy data
  function loadProfile() {
    // set avatar (placeholder svg data URI if no avatarDataUrl)
    if (!currentUser.avatarDataUrl) {
      const initials = currentUser.fullName.split(/\s+/).map(n => n[0]).slice(0,2).join('').toUpperCase();
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><rect rx='24' width='100%' height='100%' fill='${encodeURIComponent('#1976d2')}' /><text x='50%' y='55%' font-size='88' text-anchor='middle' fill='#0f172a' font-family='Arial' font-weight='700'>${initials}</text></svg>`;
      currentUser.avatarDataUrl = `data:image/svg+xml;utf8,${svg}`;
    }
    avatarImg.src = currentUser.avatarDataUrl;
    avatarImg.alt = `Avatar of ${currentUser.fullName}`;

    fullNameInput.value = currentUser.fullName;
    emailInput.value = currentUser.email;
    phoneInput.value = currentUser.phone;
    jobRoleInput.value = currentUser.role;

    twoFactorToggle.checked = !!currentUser.twoFactorEnabled;

    // system settings
    timezoneSelect.value = systemDefaults.timezone;
    datetimeFormatSelect.value = systemDefaults.datetimeFormat;
    mapProviderSelect.value = systemDefaults.mapProvider;

    // system card availability for non-admins
    const isAdmin = currentUser.role.toLowerCase() === "admin";
    if (!isAdmin) {
      adminNotice.classList.remove("sr-only");
      adminNotice.textContent = "System settings are restricted to administrators. Contact an admin to change system-wide defaults.";
      timezoneSelect.disabled = true;
      datetimeFormatSelect.disabled = true;
      mapProviderSelect.disabled = true;
      systemSaveBtn.disabled = true;
    } else {
      adminNotice.classList.add("sr-only");
      timezoneSelect.disabled = false;
      datetimeFormatSelect.disabled = false;
      mapProviderSelect.disabled = false;
      systemSaveBtn.disabled = false;
    }
  }

  // Photo preview
  changePhotoBtn.addEventListener("click", () => {
    photoInput.click();
  });
  photoInput.addEventListener("change", (ev) => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      avatarImg.src = e.target.result;
      currentUser.avatarDataUrl = e.target.result;
      showMessage(profileMsg, "Profile photo updated (preview). Click Save Changes to persist.", "success");
    };
    reader.readAsDataURL(f);
  });

  // Utility message helper
  function showMessage(el, text, type) {
    el.textContent = text;
    el.classList.remove("success", "error");
    if (type === "success") el.classList.add("success");
    if (type === "error") el.classList.add("error");
    // clear after a few seconds
    setTimeout(() => {
      // don't remove if content changed by other action
      if (el.textContent === text) {
        el.textContent = "";
        el.classList.remove("success", "error");
      }
    }, 6000);
  }

  // Profile validation & save (client-side only)
  profileForm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    profileMsg.textContent = "";

    const name = fullNameInput.value.trim();
    const email = emailInput.value.trim();
    const role = jobRoleInput.value.trim();

    if (!name) {
      showMessage(profileMsg, "Full Name is required.", "error");
      fullNameInput.focus();
      return;
    }
    if (!email) {
      showMessage(profileMsg, "Email is required.", "error");
      emailInput.focus();
      return;
    }
    // simple email regex
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(email)) {
      showMessage(profileMsg, "Please enter a valid email address.", "error");
      emailInput.focus();
      return;
    }
    if (!role) {
      showMessage(profileMsg, "Job Role is required.", "error");
      jobRoleInput.focus();
      return;
    }

    // "Save" to dummy user object
    currentUser.fullName = name;
    currentUser.email = email;
    currentUser.phone = phoneInput.value.trim();
    currentUser.role = role;

    // success
    showMessage(profileMsg, "Profile updated successfully.", "success");
  });

  // Security form (password change)
  securityForm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    securityMsg.textContent = "";

    const current = currentPasswordInput.value;
    const next = newPasswordInput.value;
    const confirm = confirmPasswordInput.value;

    if (!current) {
      showMessage(securityMsg, "Current password is required.", "error");
      currentPasswordInput.focus();
      return;
    }
    if (!next || next.length < 8) {
      showMessage(securityMsg, "New password must be at least 8 characters.", "error");
      newPasswordInput.focus();
      return;
    }
    if (next !== confirm) {
      showMessage(securityMsg, "New password and confirmation do not match.", "error");
      confirmPasswordInput.focus();
      return;
    }

    // For static demo: pretend to validate current password and save
    // In real app: send to backend securely
    currentPasswordInput.value = "";
    newPasswordInput.value = "";
    confirmPasswordInput.value = "";
    showMessage(securityMsg, "Password updated successfully.", "success");
  });

  // Two-factor toggle change
  twoFactorToggle.addEventListener("change", (ev) => {
    const enabled = ev.target.checked;
    currentUser.twoFactorEnabled = enabled;
    showMessage(securityMsg, enabled ? "Two-factor authentication enabled." : "Two-factor authentication disabled.", "success");
  });

  // Notifications
  notificationsForm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    // gather values (no backend)
    const prefs = {
      emailTasks: qs("#emailTasks").checked,
      emailSos: qs("#emailSos").checked,
      emailGeofence: qs("#emailGeofence").checked,
      smsNotifications: qs("#smsNotifications").checked,
      inAppNotifications: qs("#inAppNotifications").checked
    };
    // simulate save
    showMessage(notificationsMsg, "Notification preferences saved.", "success");
    console.log("Saved notification prefs (demo):", prefs);
  });

  // System settings (admin only)
  systemForm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    systemMsg.textContent = "";

    // check admin
    if (currentUser.role.toLowerCase() !== "admin") {
      showMessage(systemMsg, "You do not have permission to change system settings.", "error");
      return;
    }

    const tz = timezoneSelect.value;
    const fmt = datetimeFormatSelect.value;
    const provider = mapProviderSelect.value;

    if (!tz) {
      showMessage(systemMsg, "Please select a timezone.", "error");
      timezoneSelect.focus();
      return;
    }

    // pretend to save
    showMessage(systemMsg, "System settings saved.", "success");
  });

  // Accessibility: keyboard for buttons (Enter/Space)
  qsa(".btn").forEach(b => {
    b.addEventListener("keypress", (e) => {
      if (e.key === "Enter" || e.key === " ") b.click();
    });
  });

  // Fade-in animation for cards
  function revealCards() {
    const cards = qsa(".card");
    cards.forEach((c, i) => setTimeout(() => c.classList.add("visible"), i * 80));
  }

  // Hover effect touches: add focus styles for keyboard users
  qsa("input, select, button").forEach(el => {
    el.addEventListener("focus", () => el.classList.add("focused"));
    el.addEventListener("blur", () => el.classList.remove("focused"));
  });

  // Initialize
  document.addEventListener("DOMContentLoaded", function () {
    loadProfile();
    revealCards();
  });
})();
