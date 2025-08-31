// Analytics -> Leaderboard + Tasks (vanilla JS)
// Dummy JSON data, sorting and collapsible panels.
// Current user: Kuldeep2004-dev (used where helpful).

(function () {
  const userLogin = "Kuldeep2004-dev";

  // Dummy data
  const leaderboardData = [
    { name: "Alice Smith", role: "Developer", points: 1200 },
    { name: "Bob Lee", role: "Designer", points: 1100 },
    { name: "Carol Jones", role: "Manager", points: 950 },
    { name: "Diego Ruiz", role: "Developer", points: 810 },
    { name: "Emma Wong", role: "Designer", points: 760 },
    { name: "Felix Park", role: "Manager", points: 720 }
  ];

  const tasksByRole = {
    "Developer": [
      { desc: "Implement new API endpoints", status: "In Progress" },
      { desc: "Fix reported bugs", status: "Pending" },
      { desc: "Write unit tests", status: "Completed" }
    ],
    "Designer": [
      { desc: "Create UI mockups for dashboard", status: "In Progress" },
      { desc: "Update style guide", status: "Completed" },
      { desc: "Review accessibility compliance", status: "Pending" }
    ],
    "Manager": [
      { desc: "Prepare weekly report", status: "Pending" },
      { desc: "Organize team meeting", status: "Completed" },
      { desc: "Review project milestones", status: "In Progress" }
    ]
  };

  // Utilities
  function el(q) { return document.querySelector(q) }
  function formatNumber(n){ return n.toLocaleString() }

  // Render leaderboard
  function renderLeaderboard(rows) {
    const tbody = el("#leaderboardTbody");
    tbody.innerHTML = "";

    // We'll compute rank by current ordering (1-based)
    rows.forEach((r, i) => {
      const tr = document.createElement("tr");
      const rank = i + 1;
      tr.classList.add(`rank-${rank}`);
      // rank badge cell
      const rankCell = document.createElement("td");
      rankCell.innerHTML = `<span class="rank-badge" aria-hidden="true">${rank}</span>`;

      const nameCell = document.createElement("td");
      nameCell.textContent = r.name;

      const roleCell = document.createElement("td");
      roleCell.textContent = r.role;

      const pointsCell = document.createElement("td");
      pointsCell.textContent = formatNumber(r.points);

      tr.appendChild(rankCell);
      tr.appendChild(nameCell);
      tr.appendChild(roleCell);
      tr.appendChild(pointsCell);

      tbody.appendChild(tr);
    });
  }

  // Initial sort: points desc
  let sortState = { column: "points", dir: -1 }; // -1 descending

  function sortRows(data, col, dir) {
    const copy = data.slice();
    if (col === "points") {
      copy.sort((a, b) => dir * (a.points - b.points));
    } else if (col === "name") {
      copy.sort((a, b) => {
        const A = a.name.toLowerCase(), B = b.name.toLowerCase();
        if (A < B) return -1 * dir;
        if (A > B) return 1 * dir;
        return 0;
      });
    }
    return copy;
  }

  // Table header interactions
  function setupTableSorting() {
    const headers = document.querySelectorAll(".sortable");
    headers.forEach(h => {
      h.addEventListener("click", () => {
        const col = h.dataset.sort;
        if (sortState.column === col) sortState.dir *= -1;
        else { sortState.column = col; sortState.dir = 1; }
        // set aria-sort attributes
        headers.forEach(x => x.setAttribute("aria-sort", "none"));
        h.setAttribute("aria-sort", sortState.dir === 1 ? "ascending" : "descending");
        const sorted = sortRows(leaderboardData, sortState.column, sortState.dir);
        renderLeaderboard(sorted);
      });
      h.addEventListener("keypress", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          h.click();
        }
      });
    });
  }

  // Render tasks (collapsible panels)
  function renderTasks(obj) {
    const container = el("#tasksContainer");
    container.innerHTML = "";

    Object.keys(obj).forEach((role, idx) => {
      const panel = document.createElement("section");
      panel.className = "role-panel";
      panel.setAttribute("aria-labelledby", `role-${idx}-title`);

      // Header with toggle
      const header = document.createElement("div");
      header.className = "role-header";

      const title = document.createElement("div");
      title.id = `role-${idx}-title`;
      title.className = "role-title";
      title.textContent = role;

      const toggle = document.createElement("button");
      toggle.className = "collapse-toggle";
      toggle.type = "button";
      toggle.setAttribute("aria-expanded", "true");
      toggle.setAttribute("aria-controls", `role-${idx}-panel`);
      toggle.innerHTML = `Collapse`;

      header.appendChild(title);
      header.appendChild(toggle);

      const panelBody = document.createElement("div");
      panelBody.className = "collapse-panel";
      panelBody.id = `role-${idx}-panel`;
      panelBody.style.maxHeight = "1000px"; // open by default
      panelBody.setAttribute("aria-hidden", "false");

      // tasks list
      const tasks = obj[role];
      tasks.forEach(t => {
        const item = document.createElement("div");
        item.className = "task-item";
        item.tabIndex = 0;

        const left = document.createElement("div");
        left.className = "task-left";
        left.innerHTML = `<div class="task-desc">${t.desc}</div><div class="task-meta">${role}</div>`;

        const badge = document.createElement("div");
        const status = t.status;
        const normalized = status.toLowerCase().replace(/\s+/g, '-');
        badge.className = `badge status-${normalized}`;
        badge.textContent = status;

        item.appendChild(left);
        item.appendChild(badge);

        panelBody.appendChild(item);
      });

      // Toggle behavior
      toggle.addEventListener("click", () => {
        const expanded = toggle.getAttribute("aria-expanded") === "true";
        toggle.setAttribute("aria-expanded", String(!expanded));
        // animate collapse/expand
        if (expanded) {
          panelBody.style.maxHeight = "0px";
          panelBody.setAttribute("aria-hidden", "true");
          toggle.textContent = "Expand";
        } else {
          panelBody.style.maxHeight = panelBody.scrollHeight + "px";
          panelBody.setAttribute("aria-hidden", "false");
          toggle.textContent = "Collapse";
        }
      });

      panel.appendChild(header);
      panel.appendChild(panelBody);
      container.appendChild(panel);

      // set initial maxHeight to allow transition
      requestAnimationFrame(() => {
        panelBody.style.maxHeight = panelBody.scrollHeight + "px";
      });
    });
  }

  // Fade-in animation for sections
  function revealCards() {
    const cards = document.querySelectorAll(".card");
    cards.forEach((c, i) => {
      setTimeout(() => c.classList.add("visible"), i * 90);
    });
  }

  // Init
  document.addEventListener("DOMContentLoaded", function () {
    // Render leaderboard default sorted
    const sorted = sortRows(leaderboardData, sortState.column, sortState.dir);
    renderLeaderboard(sorted);
    setupTableSorting();

    // render tasks
    renderTasks(tasksByRole);

    // Footer year
    document.getElementById("companyYear").textContent = new Date().getFullYear();

    // Reveal
    revealCards();
  });
})();