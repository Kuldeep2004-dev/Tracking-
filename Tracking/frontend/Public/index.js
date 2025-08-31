// Dummy JSON data and interactive behaviors for the dashboard.
// Uses the current user from environment where possible; fallback values.
(function () {
  // Sample data
  const user = {
    name: "Kuldeep2004-dev",
    role: "Manager",
  };

  const analytics = {
    totalStaff: 128,
    tasksCompleted: 9423,
    activeGeofences: 18,
    avgResponseTimeMins: 12,
  };

  const teams = [
    { name: "Team Alpha", members: 34 },
    { name: "Team Beta", members: 42 },
    { name: "Team Gamma", members: 52 },
  ];

  const activity = [
    { date: "2025-08-30T14:25:00Z", activity: "Checked in at Site A", status: "Completed", user: "A. Patel" },
    { date: "2025-08-30T15:40:00Z", activity: "Started task: Inspect Fence", status: "Scheduled", user: "J. Kim" },
    { date: "2025-08-29T09:10:00Z", activity: "Reported maintenance issue", status: "Pending", user: "L. Garcia" },
    { date: "2025-08-28T11:05:00Z", activity: "Completed geofence review", status: "Completed", user: "D. Li" },
    { date: "2025-08-27T19:30:00Z", activity: "Updated team roster", status: "Completed", user: "M. Rossi" },
    { date: "2025-08-26T07:20:00Z", activity: "Scheduled training session", status: "Scheduled", user: "S. Khan" }
  ];

  // Utility: format date to readable form
  function formatDate(iso) {
    const d = new Date(iso);
    return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  }

  // Populate header user
  document.addEventListener("DOMContentLoaded", function () {
    // User info
    const userNameEl = document.getElementById("userName");
    const userRoleEl = document.getElementById("userRole");
    const avatarEl = document.getElementById("avatar");
    userNameEl.textContent = user.name;
    userRoleEl.textContent = user.role;
    // Avatar: initials
    const initials = user.name.split(/[\s-_]+/).map(s => s[0]).slice(0,2).join('').toUpperCase();
    avatarEl.textContent = initials;

    // KPIs
    const kpiContainer = document.getElementById("kpiContainer");
    const kpis = [
      { label: "Total Staff", value: analytics.totalStaff },
      { label: "Tasks Completed", value: analytics.tasksCompleted.toLocaleString() },
      { label: "Active Geofences", value: analytics.activeGeofences },
      { label: "Avg. Response (min)", value: analytics.avgResponseTimeMins }
    ];
    kpiContainer.innerHTML = "";
    kpis.forEach(k => {
      const div = document.createElement("div");
      div.className = "kpi";
      div.innerHTML = `<div class="label">${k.label}</div><div class="value" aria-hidden="false">${k.value}</div>`;
      kpiContainer.appendChild(div);
    });

    // Teams
    const teamsList = document.getElementById("teamsList");
    teamsList.innerHTML = "";
    teams.forEach(t => {
      const li = document.createElement("li");
      li.className = "team-item";
      li.innerHTML = `<span class="team-name">${t.name}</span><span class="team-count">${t.members} members</span>`;
      teamsList.appendChild(li);
    });

    // Activity table
    const tbody = document.getElementById("activityTbody");
    function renderTable(rows) {
      tbody.innerHTML = "";
      rows.forEach(row => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${formatDate(row.date)}</td>
          <td>${row.activity}</td>
          <td><span class="badge ${row.status.toLowerCase()}">${row.status}</span></td>
          <td>${row.user}</td>
        `;
        tbody.appendChild(tr);
      });
    }
    renderTable(activity);

    // Sorting logic
    const headers = document.querySelectorAll(".sortable");
    const sortState = { column: null, dir: 1 }; // dir: 1 asc, -1 desc

    function compareDate(a, b) {
      return (new Date(a.date) - new Date(b.date));
    }
    const statusOrder = { "Completed": 1, "Scheduled": 2, "Pending": 3 };

    function sortBy(col, dir) {
      let sorted = [...activity];
      if (col === "date") {
        sorted.sort((a, b) => dir * compareDate(a, b));
      } else if (col === "status") {
        sorted.sort((a, b) => dir * (statusOrder[a.status] - statusOrder[b.status]));
      }
      renderTable(sorted);
    }

    headers.forEach(h => {
      h.addEventListener("click", () => {
        const col = h.dataset.sort;
        if (sortState.column === col) sortState.dir *= -1;
        else { sortState.column = col; sortState.dir = 1; }
        // update aria-sort
        headers.forEach(x => x.setAttribute("aria-sort", "none"));
        h.setAttribute("aria-sort", sortState.dir === 1 ? "ascending" : "descending");
        sortBy(col, sortState.dir);
      });
      // keyboard support
      h.addEventListener("keypress", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          h.click();
        }
      });
    });

    // Footer year
    document.getElementById("companyYear").textContent = new Date().getFullYear();

    // Fade-in animation for cards
    requestAnimationFrame(() => {
      const cards = document.querySelectorAll(".card");
      cards.forEach((c, i) => {
        setTimeout(() => c.classList.add("visible"), i * 80);
      });
    });

    // Small accessibility: make table rows focusable for keyboard hover-like effect
    document.querySelectorAll("#activityTbody tr").forEach(tr => {
      tr.setAttribute("tabindex", "0");
    });

    // If map integration will be added later, leave placeholder accessible text
    // (Map functionality / Mappls integration should replace the map-placeholder content.)
  });
})();