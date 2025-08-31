// Dummy JSON data (id, name, role, status, email, phone, avatar)
const TEAM = [
  { id: 1, name: "Aisha Khan", role: "Manager", status: "On-Duty", email: "aisha.k@example.com", phone: "+1-555-0123", avatar: "https://i.pravatar.cc/150?img=32" },
  { id: 2, name: "Diego Ramirez", role: "Field Staff", status: "Off-Duty", email: "diego.r@example.com", phone: "+1-555-0456", avatar: "" },
  { id: 3, name: "Maya Patel", role: "Admin", status: "On-Duty", email: "maya.p@example.com", phone: "+1-555-0789", avatar: "https://i.pravatar.cc/150?img=21" },
  { id: 4, name: "Liam O'Connor", role: "Field Staff", status: "On-Duty", email: "liam.o@example.com", phone: "+1-555-0114", avatar: "" },
  { id: 5, name: "Hannah Lee", role: "Manager", status: "Off-Duty", email: "hannah.l@example.com", phone: "+1-555-0991", avatar: "https://i.pravatar.cc/150?img=45" },
  { id: 6, name: "Samir Gupta", role: "Field Staff", status: "On-Duty", email: "samir.g@example.com", phone: "+1-555-0228", avatar: "" },
  { id: 7, name: "Olivia Chen", role: "Admin", status: "Off-Duty", email: "olivia.c@example.com", phone: "+1-555-0345", avatar: "https://i.pravatar.cc/150?img=12" },
  { id: 8, name: "Noah Brown", role: "Field Staff", status: "On-Duty", email: "noah.b@example.com", phone: "+1-555-0666", avatar: "" }
];

const state = {
  q: "",
  role: "All",
  status: "All",
  data: TEAM.slice()
};

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("year").textContent = new Date().getFullYear();

  populateFilterOptions();
  bindControls();
  renderGrid();
});

// Populate role filter based on data
function populateFilterOptions(){
  const roles = [...new Set(TEAM.map(t => t.role))].sort();
  const roleSelect = document.getElementById("roleFilter");
  roles.forEach(r => {
    const opt = document.createElement("option");
    opt.value = r;
    opt.textContent = r;
    roleSelect.appendChild(opt);
  });
}

// Bind search and filters
function bindControls(){
  const search = document.getElementById("search");
  const roleFilter = document.getElementById("roleFilter");
  const statusFilter = document.getElementById("statusFilter");

  let debounceTimer;
  search.addEventListener("input", (e) => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      state.q = e.target.value.trim().toLowerCase();
      renderGrid();
    }, 180);
  });

  roleFilter.addEventListener("change", (e) => {
    state.role = e.target.value;
    renderGrid();
  });

  statusFilter.addEventListener("change", (e) => {
    state.status = e.target.value;
    renderGrid();
  });
}

// Render the grid with current filters and search
function renderGrid(){
  const container = document.getElementById("teamGrid");
  container.innerHTML = "";

  const filtered = state.data.filter(person => {
    const matchesQ = !state.q || person.name.toLowerCase().includes(state.q);
    const matchesRole = state.role === "All" || person.role === state.role;
    const matchesStatus = state.status === "All" || person.status === state.status;
    return matchesQ && matchesRole && matchesStatus;
  });

  if(filtered.length === 0){
    const msg = document.createElement("div");
    msg.className = "muted";
    msg.style.padding = "24px";
    msg.textContent = "No team members match your search or filters.";
    container.appendChild(msg);
    return;
  }

  filtered.forEach((person, idx) => {
    const card = buildCard(person, idx);
    container.appendChild(card);

    // Staggered fade-in by applying CSS animation delay
    requestAnimationFrame(() => {
      card.style.animationDelay = `${idx * 60}ms`;
      card.classList.add("show");
    });
  });
}

// Build a single team card element
function buildCard(p, idx){
  const card = document.createElement("article");
  card.className = "card";
  card.setAttribute("role", "article");
  card.setAttribute("aria-labelledby", `name-${p.id}`);

  // Avatar
  const avatar = document.createElement("div");
  avatar.className = "avatar";
  const img = document.createElement("img");
  img.alt = `${p.name}'s avatar`;
  img.width = 64;
  img.height = 64;
  img.style.height = "64px";
  img.style.width = "64px";
  img.style.objectFit = "cover";
  img.style.display = "block";

  if(p.avatar){
    img.src = p.avatar;
    // handle image loading error -> fallback to initials
    img.addEventListener("error", () => {
      avatar.innerHTML = "";
      avatar.appendChild(makeInitialsSVG(p.name));
    });
    avatar.appendChild(img);
  } else {
    avatar.appendChild(makeInitialsSVG(p.name));
  }

  // Details
  const details = document.createElement("div");
  details.className = "details";

  const name = document.createElement("h3");
  name.className = "name";
  name.id = `name-${p.id}`;
  name.textContent = p.name;

  const roleRow = document.createElement("div");
  roleRow.className = "role";

  const roleEl = document.createElement("span");
  roleEl.textContent = p.role;

  const badge = document.createElement("span");
  badge.className = "status-badge " + (p.status === "On-Duty" ? "status-on" : "status-off");
  badge.setAttribute("aria-label", `Status: ${p.status}`);
  badge.textContent = p.status;

  roleRow.appendChild(roleEl);
  roleRow.appendChild(badge);

  // Contact icons row
  const contactRow = document.createElement("div");
  contactRow.className = "icon-row";
  contactRow.style.marginTop = "8px";

  // Email button
  const emailBtn = makeIconButton("Email", "M0 0h24v24H0z", svgEnvelope(), () => {
    window.location.href = `mailto:${p.email}`;
  }, `Send email to ${p.name}`);
  emailBtn.title = p.email;
  contactRow.appendChild(emailBtn);

  // Phone
  const phoneBtn = makeIconButton("Phone", "M0 0h24v24H0z", svgPhone(), () => {
    window.location.href = `tel:${p.phone}`;
  }, `Call ${p.name}`);
  phoneBtn.title = p.phone;
  contactRow.appendChild(phoneBtn);

  // Chat (placeholder)
  const chatBtn = makeIconButton("Chat", "M0 0h24v24H0z", svgChat(), () => {
    // Placeholder action - In real app this would open a chat modal
    alert(`Open chat with ${p.name} (${p.email})`);
  }, `Chat with ${p.name}`);
  contactRow.appendChild(chatBtn);

  details.appendChild(name);
  details.appendChild(roleRow);
  details.appendChild(contactRow);

  // Actions column
  const actions = document.createElement("div");
  actions.className = "actions";

  const viewBtn = document.createElement("button");
  viewBtn.className = "view-btn";
  viewBtn.textContent = "View Profile";
  viewBtn.setAttribute("aria-label", `View profile of ${p.name}`);
  viewBtn.addEventListener("click", () => {
    // Placeholder - open profile, here just console
    console.log("View profile:", p);
    alert(`${p.name}\nRole: ${p.role}\nEmail: ${p.email}`);
  });
  actions.appendChild(viewBtn);

  // Compose card
  card.appendChild(avatar);
  card.appendChild(details);
  card.appendChild(actions);

  return card;
}

// Create an accessible icon button
function makeIconButton(label, viewBox, innerSVG, onClick, ariaLabel){
  const btn = document.createElement("button");
  btn.className = "icon-btn";
  btn.type = "button";
  btn.title = label;
  btn.setAttribute("aria-label", ariaLabel || label);
  btn.innerHTML = innerSVG;
  btn.addEventListener("click", onClick);
  return btn;
}

// SVG icons (kept simple)
function svgEnvelope(){
  return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 6h16v12H4z" />
    <polyline points="4,6 12,13 20,6" />
  </svg>`;
}
function svgPhone(){
  return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M22 16.92V21a1 1 0 0 1-1.11 1 19.86 19.86 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.86 19.86 0 0 1 2 3.11 1 1 0 0 1 3 2h4.09a1 1 0 0 1 1 .75c.12.53.29 1.06.5 1.57a1 1 0 0 1-.24 1L7.91 7.91a16 16 0 0 0 8.18 8.18l1.6-1.44a1 1 0 0 1 1-.24c.51.21 1.04.38 1.57.5a1 1 0 0 1 .75 1V21z" />
  </svg>`;
}
function svgChat(){
  return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
  </svg>`;
}

// Create initials SVG data URL
function makeInitialsSVG(name){
  const initials = (name.split(" ").map(n=>n[0]||"").slice(0,2).join("")).toUpperCase() || "?";
  const bgColors = ["#1f2937","#0ea5a4","#1976d2","#7c3aed","#ef4444","#059669"];
  // pick a color based on name hash
  let hash = 0; for(let i=0;i<name.length;i++) hash = name.charCodeAt(i) + ((hash<<5)-hash);
  const color = bgColors[Math.abs(hash) % bgColors.length];
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'>
    <rect width='100%' height='100%' fill='${color}' rx='12' />
    <text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' font-family='Inter, sans-serif' font-size='24' fill='#fff' font-weight='700'>${initials}</text>
  </svg>`;
  const img = new Image(64,64);
  img.alt = `${name}'s avatar`;
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return img;
}