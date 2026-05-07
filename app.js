const STATUS_FLOW = ["Submitted", "Under Review", "Assigned", "In Progress", "Resolved"];
const STORAGE_KEY = "civictrack_ai_demo";

const departments = {
  Garbage: "Sanitation",
  "Water Leakage": "Water Works",
  "Road Damage": "Roads",
  "Street Light Issue": "Electrical",
  "Drainage Problem": "Drainage",
  "Traffic Issue": "Traffic",
  Others: "General Desk",
};

const seededComplaints = [
  {
    id: "CT-2401",
    userId: "demo-user",
    reporter: "Rohan Mehta",
    category: "Road Damage",
    description: "Large pothole near the bus stop after last night's rain.",
    location: "MG Road, Ward 12",
    status: "Assigned",
    priority: "High",
    officer: "A. Sharma",
    createdAt: Date.now() - 1000 * 60 * 60 * 7,
    media: "",
  },
  {
    id: "CT-2402",
    userId: "guest",
    reporter: "Farah Khan",
    category: "Garbage",
    description: "Garbage overflow near market entrance causing bad smell.",
    location: "Central Market, Ward 8",
    status: "In Progress",
    priority: "Medium",
    officer: "P. Verma",
    createdAt: Date.now() - 1000 * 60 * 60 * 18,
    media: "",
  },
  {
    id: "CT-2403",
    userId: "guest",
    reporter: "Dev Nair",
    category: "Street Light Issue",
    description: "Street light not working for three days on the service lane.",
    location: "Lake View Colony, Ward 4",
    status: "Resolved",
    priority: "Low",
    officer: "N. Iyer",
    createdAt: Date.now() - 1000 * 60 * 60 * 42,
    media: "",
  },
];

let state = seededState();
let pendingMedia = "";

const $ = (selector) => document.querySelector(selector);

const elements = {
  loginForm: $("#loginForm"),
  complaintForm: $("#complaintForm"),
  nameInput: $("#nameInput"),
  contactInput: $("#contactInput"),
  otpInput: $("#otpInput"),
  signedInBox: $("#signedInBox"),
  categoryInput: $("#categoryInput"),
  locationInput: $("#locationInput"),
  descriptionInput: $("#descriptionInput"),
  gpsButton: $("#gpsButton"),
  mediaInput: $("#mediaInput"),
  previewBox: $("#previewBox"),
  smartSummary: $("#smartSummary"),
  aiBadge: $("#aiBadge"),
  trackerFilter: $("#trackerFilter"),
  trackerList: $("#trackerList"),
  adminRows: $("#adminRows"),
  categoryChart: $("#categoryChart"),
  areaHeatmap: $("#areaHeatmap"),
  notificationList: $("#notificationList"),
  resetDemo: $("#resetDemo"),
  loginMessage: $("#loginMessage"),
};

function seededState() {
  return {
    currentUser: null,
    complaints: seededComplaints,
    notifications: [
      "Complaint CT-2402 moved to In Progress by Sanitation.",
      "Officer A. Sharma assigned to CT-2401.",
      "Street light issue CT-2403 marked Resolved.",
    ],
  };
}

async function loadState() {
  if (window.location.protocol !== "file:") {
    try {
      const response = await fetch("/api/state");
      if (response.ok) {
        state = await response.json();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        return;
      }
    } catch (error) {
      console.warn("Backend unavailable, using browser storage.", error);
    }
  }

  const saved = localStorage.getItem(STORAGE_KEY);
  state = saved ? JSON.parse(saved) : seededState();
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

async function setCurrentUser(user) {
  if (elements.loginMessage) elements.loginMessage.textContent = "Signing you in...";
  if (window.location.protocol !== "file:") {
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(user),
      });
      if (response.ok) {
        state = await response.json();
        saveState();
        goToPage("report.html");
        return;
      }
    } catch (error) {
      console.warn("Login API unavailable, using browser storage.", error);
    }
  }

  state.currentUser = {
    id: user.contact.toLowerCase().replace(/[^a-z0-9]/g, "-") || "citizen",
    name: user.name,
    contact: user.contact,
  };
  saveState();
  goToPage("report.html");
}

function detectCategory(text) {
  const value = text.toLowerCase();
  const rules = [
    ["Road Damage", ["pothole", "road", "crack", "damage", "asphalt"]],
    ["Garbage", ["garbage", "trash", "waste", "dump", "overflow"]],
    ["Water Leakage", ["water", "leak", "pipe", "tap"]],
    ["Street Light Issue", ["light", "lamp", "dark", "streetlight"]],
    ["Drainage Problem", ["drain", "sewer", "clog", "flood"]],
    ["Traffic Issue", ["traffic", "signal", "jam", "parking"]],
  ];

  const match = rules.find(([, keywords]) => keywords.some((word) => value.includes(word)));
  return match ? match[0] : "Others";
}

function detectPriority(description, category) {
  const text = description.toLowerCase();
  if (["fire", "accident", "danger", "injury", "flood", "emergency"].some((word) => text.includes(word))) {
    return "High";
  }
  if (["Road Damage", "Water Leakage", "Drainage Problem"].includes(category)) return "High";
  if (["Garbage", "Traffic Issue"].includes(category)) return "Medium";
  return "Low";
}

function normalizeArea(location) {
  return location.split(",")[0].trim().toLowerCase();
}

function findDuplicate(category, location) {
  const area = normalizeArea(location);
  return state.complaints.find((complaint) => {
    return complaint.status !== "Resolved" && complaint.category === category && normalizeArea(complaint.location) === area;
  });
}

function updateSmartSummary() {
  if (!elements.descriptionInput || !elements.mediaInput || !elements.smartSummary || !elements.aiBadge) return;

  const text = `${elements.descriptionInput.value} ${elements.mediaInput.files[0]?.name || ""}`;
  const detected = elements.categoryInput.value || detectCategory(text);
  const priority = detectPriority(elements.descriptionInput.value, detected);
  const duplicate = elements.locationInput.value ? findDuplicate(detected, elements.locationInput.value) : null;

  elements.aiBadge.textContent = detected === "Others" ? "AI uncertain" : `AI: ${detected}`;
  elements.smartSummary.innerHTML = duplicate
    ? `<strong>Possible duplicate:</strong> ${duplicate.id} already reports ${detected} near ${duplicate.location}. Priority would be ${priority}.`
    : `<strong>Smart scan:</strong> Category ${detected}, ${priority} priority, no active duplicate found.`;
}

async function createComplaint(event) {
  event.preventDefault();

  const text = `${elements.descriptionInput.value} ${elements.mediaInput.files[0]?.name || ""}`;
  const category = elements.categoryInput.value || detectCategory(text);
  const duplicate = findDuplicate(category, elements.locationInput.value);

  if (duplicate && !window.confirm(`Possible duplicate found: ${duplicate.id}. Submit anyway?`)) return;

  const user = state.currentUser || {
    id: "walk-in",
    name: "Demo Citizen",
    contact: "demo@civictrack.ai",
  };

  const payload = {
    category,
    description: elements.descriptionInput.value.trim(),
    location: elements.locationInput.value.trim(),
    media: pendingMedia,
    fileName: elements.mediaInput.files[0]?.name || "",
  };

  if (window.location.protocol !== "file:") {
    try {
      const response = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        const result = await response.json();
        state = result.state;
        saveState();
        goToPage("tracker.html");
        return;
      }
    } catch (error) {
      console.warn("Complaint API unavailable, using browser storage.", error);
    }
  }

  const complaint = {
    id: `CT-${Math.floor(2400 + state.complaints.length + 1)}`,
    userId: user.id,
    reporter: user.name,
    ...payload,
    status: "Submitted",
    priority: detectPriority(payload.description, category),
    officer: "Unassigned",
    createdAt: Date.now(),
  };

  state.complaints.unshift(complaint);
  state.notifications.unshift(`Complaint ${complaint.id} submitted and categorized as ${complaint.category}.`);
  saveState();
  goToPage("tracker.html");
}

async function updateComplaint(id, updates) {
  if (window.location.protocol !== "file:") {
    try {
      const response = await fetch(`/api/complaints/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (response.ok) {
        state = await response.json();
        saveState();
        render();
        return;
      }
    } catch (error) {
      console.warn("Update API unavailable, using browser storage.", error);
    }
  }

  const complaint = state.complaints.find((item) => item.id === id);
  if (!complaint) return;
  Object.assign(complaint, updates);
  state.notifications.unshift(`Complaint ${id} updated to ${complaint.status}.`);
  saveState();
  render();
}

function advanceComplaint(id) {
  const complaint = state.complaints.find((item) => item.id === id);
  const index = STATUS_FLOW.indexOf(complaint.status);
  const nextStatus = STATUS_FLOW[Math.min(index + 1, STATUS_FLOW.length - 1)];
  const officer = complaint.officer === "Unassigned" ? defaultOfficer(complaint.category) : complaint.officer;
  updateComplaint(id, { status: nextStatus, officer });
}

function defaultOfficer(category) {
  const initials = departments[category]
    .split(" ")
    .map((word) => word[0])
    .join("");
  return `${initials}. Officer`;
}

function render() {
  renderUser();
  renderMetrics();
  renderTracker();
  renderAdmin();
  renderAnalytics();
  markActiveNav();
}

function renderUser() {
  if (!elements.signedInBox) return;
  if (!state.currentUser) {
    elements.signedInBox.hidden = true;
    return;
  }

  elements.signedInBox.hidden = false;
  elements.signedInBox.innerHTML = `<strong>${state.currentUser.name}</strong><br><span>${state.currentUser.contact}</span>`;
}

function renderMetrics() {
  const total = state.complaints.length;
  const resolved = state.complaints.filter((item) => item.status === "Resolved").length;
  const high = state.complaints.filter((item) => item.priority === "High" && item.status !== "Resolved").length;
  const pending = total - resolved;

  setText("#heroOpen", pending);
  setText("#heroResolved", resolved);
  setText("#heroPriority", high);
  setText("#totalMetric", total);
  setText("#pendingMetric", pending);
  setText("#resolvedMetric", resolved);
  setText("#timeMetric", `${Math.max(4, Math.round(total * 3.5))}h`);
}

function renderTracker() {
  if (!elements.trackerList) return;

  const filter = elements.trackerFilter?.value || "all";
  const mine = state.currentUser?.id;
  const complaints = state.complaints.filter((complaint) => {
    if (filter === "mine") return complaint.userId === mine;
    if (filter === "open") return complaint.status !== "Resolved";
    if (filter === "Resolved") return complaint.status === "Resolved";
    return true;
  });

  elements.trackerList.innerHTML = "";
  if (!complaints.length) {
    elements.trackerList.innerHTML = '<div class="empty-state">No complaints match this filter yet.</div>';
    return;
  }

  const template = $("#complaintCardTemplate");
  complaints.forEach((complaint) => {
    const card = template.content.cloneNode(true);
    const media = card.querySelector(".card-media");
    const statusPill = card.querySelector(".status-pill");
    const title = card.querySelector("strong");
    const description = card.querySelector("p");
    const meta = card.querySelector(".meta-line");
    const track = card.querySelector(".progress-track");

    media.innerHTML = complaint.media
      ? `<img src="${complaint.media}" alt="${complaint.category} evidence">`
      : `<span>${complaint.category}</span>`;
    media.style.display = "grid";
    media.style.placeItems = "center";
    statusPill.textContent = complaint.status;
    title.textContent = `${complaint.id} - ${complaint.category}`;
    description.textContent = complaint.description;
    meta.textContent = `${complaint.location} | ${complaint.priority} priority | ${timeAgo(complaint.createdAt)}`;

    const activeIndex = STATUS_FLOW.indexOf(complaint.status);
    STATUS_FLOW.forEach((_, index) => {
      const step = document.createElement("span");
      if (index <= activeIndex) step.className = "active";
      track.append(step);
    });

    elements.trackerList.append(card);
  });
}

function renderAdmin() {
  if (!elements.adminRows) return;

  elements.adminRows.innerHTML = state.complaints
    .map((complaint) => {
      const statusOptions = STATUS_FLOW.map((status) => {
        const selected = status === complaint.status ? "selected" : "";
        return `<option ${selected}>${status}</option>`;
      }).join("");

      return `
        <tr>
          <td>${complaint.id}</td>
          <td>${complaint.category}</td>
          <td>${complaint.location}</td>
          <td>${complaint.priority}</td>
          <td>
            <select data-status-id="${complaint.id}" aria-label="Update ${complaint.id} status">${statusOptions}</select>
          </td>
          <td>${complaint.officer}</td>
          <td><button data-advance-id="${complaint.id}" type="button">Advance</button></td>
        </tr>
      `;
    })
    .join("");
}

function renderAnalytics() {
  if (elements.categoryChart) renderCategoryChart();
  if (elements.areaHeatmap) renderAreaHeatmap();
  if (elements.notificationList) {
    elements.notificationList.innerHTML = state.notifications
      .slice(0, 5)
      .map((item) => `<div class="notification">${item}</div>`)
      .join("");
  }
}

function renderCategoryChart() {
  const counts = countBy(state.complaints, "category");
  const max = Math.max(1, ...Object.values(counts));
  elements.categoryChart.innerHTML = Object.entries(counts)
    .map(([category, count]) => {
      return `
        <div class="bar-row">
          <span>${category}</span>
          <span class="bar-fill" style="width: ${Math.max(12, (count / max) * 100)}%"></span>
          <strong>${count}</strong>
        </div>
      `;
    })
    .join("");
}

function renderAreaHeatmap() {
  const counts = countBy(
    state.complaints.map((complaint) => ({
      area: complaint.location.split(",")[0],
    })),
    "area",
  );

  elements.areaHeatmap.innerHTML = Object.entries(counts)
    .map(([area, count]) => {
      const opacity = Math.min(0.95, 0.2 + count * 0.18);
      return `<div class="heat-cell" style="background: rgba(79, 163, 255, ${opacity})">${area}<br><strong>${count} reports</strong></div>`;
    })
    .join("");
}

function countBy(items, key) {
  return items.reduce((acc, item) => {
    acc[item[key]] = (acc[item[key]] || 0) + 1;
    return acc;
  }, {});
}

function timeAgo(timestamp) {
  const hours = Math.max(1, Math.round((Date.now() - timestamp) / 36e5));
  return `${hours}h ago`;
}

function setText(selector, value) {
  const element = $(selector);
  if (element) element.textContent = value;
}

function markActiveNav() {
  const page = window.location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".main-nav a").forEach((link) => {
    const href = link.getAttribute("href");
    link.classList.toggle("active", href === page || (page === "" && href === "index.html"));
  });
}

function goToPage(page) {
  window.location.assign(new URL(page, window.location.href).href);
}

if (elements.loginForm) {
  elements.loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(elements.otpInput.value.trim())) {
      elements.otpInput.setCustomValidity("Enter any 6 digit OTP for the demo.");
      elements.otpInput.reportValidity();
      return;
    }
    elements.otpInput.setCustomValidity("");
    setCurrentUser({
      name: elements.nameInput.value.trim(),
      contact: elements.contactInput.value.trim(),
      otp: elements.otpInput.value.trim(),
    });
  });
}

if (elements.complaintForm) elements.complaintForm.addEventListener("submit", createComplaint);
if (elements.descriptionInput) elements.descriptionInput.addEventListener("input", updateSmartSummary);
if (elements.categoryInput) elements.categoryInput.addEventListener("change", updateSmartSummary);
if (elements.locationInput) elements.locationInput.addEventListener("input", updateSmartSummary);
if (elements.trackerFilter) elements.trackerFilter.addEventListener("change", renderTracker);

if (elements.gpsButton) {
  elements.gpsButton.addEventListener("click", () => {
    if (!navigator.geolocation) {
      elements.locationInput.value = "Current GPS unavailable, Ward 10";
      updateSmartSummary();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude.toFixed(5);
        const lng = position.coords.longitude.toFixed(5);
        elements.locationInput.value = `GPS ${lat}, ${lng}`;
        updateSmartSummary();
      },
      () => {
        elements.locationInput.value = "Demo Location, Ward 10";
        updateSmartSummary();
      },
    );
  });
}

if (elements.mediaInput) {
  elements.mediaInput.addEventListener("change", () => {
    const file = elements.mediaInput.files[0];
    if (!file) {
      pendingMedia = "";
      elements.previewBox.innerHTML = "<span>No media selected</span>";
      updateSmartSummary();
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      pendingMedia = file.type.startsWith("image/") ? reader.result : "";
      elements.previewBox.innerHTML = pendingMedia
        ? `<img src="${pendingMedia}" alt="Uploaded civic issue">`
        : `<span>${file.name}</span>`;
      updateSmartSummary();
    };
    reader.readAsDataURL(file);
  });
}

document.addEventListener("change", (event) => {
  const id = event.target.dataset.statusId;
  if (id) {
    const complaint = state.complaints.find((item) => item.id === id);
    const officer = complaint.officer === "Unassigned" ? defaultOfficer(complaint.category) : complaint.officer;
    updateComplaint(id, { status: event.target.value, officer });
  }
});

document.addEventListener("click", (event) => {
  const id = event.target.dataset.advanceId;
  if (id) advanceComplaint(id);
});

if (elements.resetDemo) {
  elements.resetDemo.addEventListener("click", async () => {
    if (window.location.protocol !== "file:") {
      try {
        const response = await fetch("/api/reset", { method: "POST" });
        if (response.ok) {
          state = await response.json();
          saveState();
          goToPage("index.html");
          return;
        }
      } catch (error) {
        console.warn("Reset API unavailable, using browser storage.", error);
      }
    }
    localStorage.removeItem(STORAGE_KEY);
    goToPage("index.html");
  });
}

loadState().then(() => {
  updateSmartSummary();
  render();
});
