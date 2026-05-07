const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

const STATUS_FLOW = ["Submitted", "Under Review", "Assigned", "In Progress", "Resolved"];
const departments = {
  Garbage: "Sanitation",
  "Water Leakage": "Water Works",
  "Road Damage": "Roads",
  "Street Light Issue": "Electrical",
  "Drainage Problem": "Drainage",
  "Traffic Issue": "Traffic",
  Others: "General Desk",
};

function seededState() {
  return {
    currentUser: null,
    complaints: [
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
    ],
    notifications: [
      "Complaint CT-2402 moved to In Progress by Sanitation.",
      "Officer A. Sharma assigned to CT-2401.",
      "Street light issue CT-2403 marked Resolved.",
    ],
  };
}

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
  if (!fs.existsSync(DB_FILE)) writeDb(seededState());
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function writeDb(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 8_000_000) {
        req.destroy();
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => resolve(body ? JSON.parse(body) : {}));
    req.on("error", reject);
  });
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
  if (["fire", "accident", "danger", "injury", "flood", "emergency"].some((word) => text.includes(word))) return "High";
  if (["Road Damage", "Water Leakage", "Drainage Problem"].includes(category)) return "High";
  if (["Garbage", "Traffic Issue"].includes(category)) return "Medium";
  return "Low";
}

function defaultOfficer(category) {
  return `${departments[category].split(" ").map((word) => word[0]).join("")}. Officer`;
}

function normalizeArea(location) {
  return location.split(",")[0].trim().toLowerCase();
}

function findDuplicate(complaints, category, location) {
  const area = normalizeArea(location);
  return complaints.find((complaint) => {
    return complaint.status !== "Resolved" && complaint.category === category && normalizeArea(complaint.location) === area;
  });
}

async function handleApi(req, res, url) {
  if (req.method === "OPTIONS") return sendJson(res, 200, {});

  if (url.pathname === "/api/state" && req.method === "GET") {
    return sendJson(res, 200, readDb());
  }

  if (url.pathname === "/api/login" && req.method === "POST") {
    const body = await readBody(req);
    if (!body.name || !body.contact || !/^\d{6}$/.test(body.otp || "")) {
      return sendJson(res, 400, { message: "Name, contact, and 6 digit OTP are required." });
    }
    const db = readDb();
    db.currentUser = {
      id: body.contact.toLowerCase().replace(/[^a-z0-9]/g, "-") || "citizen",
      name: body.name,
      contact: body.contact,
    };
    writeDb(db);
    return sendJson(res, 200, db);
  }

  if (url.pathname === "/api/complaints" && req.method === "POST") {
    const body = await readBody(req);
    if (!body.description || !body.location) {
      return sendJson(res, 400, { message: "Description and location are required." });
    }
    const db = readDb();
    const user = db.currentUser || { id: "walk-in", name: "Demo Citizen", contact: "demo@civictrack.ai" };
    const category = body.category || detectCategory(`${body.description} ${body.fileName || ""}`);
    const duplicate = findDuplicate(db.complaints, category, body.location);
    const complaint = {
      id: `CT-${2400 + db.complaints.length + 1}`,
      userId: user.id,
      reporter: user.name,
      category,
      description: body.description,
      location: body.location,
      status: "Submitted",
      priority: detectPriority(body.description, category),
      officer: "Unassigned",
      createdAt: Date.now(),
      media: body.media || "",
    };
    db.complaints.unshift(complaint);
    db.notifications.unshift(`Complaint ${complaint.id} submitted and categorized as ${complaint.category}.`);
    writeDb(db);
    return sendJson(res, 201, { state: db, complaint, duplicate });
  }

  const complaintMatch = url.pathname.match(/^\/api\/complaints\/([^/]+)$/);
  if (complaintMatch && req.method === "PATCH") {
    const body = await readBody(req);
    const db = readDb();
    const complaint = db.complaints.find((item) => item.id === complaintMatch[1]);
    if (!complaint) return sendJson(res, 404, { message: "Complaint not found." });
    if (body.status && !STATUS_FLOW.includes(body.status)) return sendJson(res, 400, { message: "Invalid status." });
    Object.assign(complaint, body);
    if (complaint.officer === "Unassigned" && complaint.status !== "Submitted") {
      complaint.officer = defaultOfficer(complaint.category);
    }
    db.notifications.unshift(`Complaint ${complaint.id} updated to ${complaint.status}.`);
    writeDb(db);
    return sendJson(res, 200, db);
  }

  if (url.pathname === "/api/reset" && req.method === "POST") {
    const fresh = seededState();
    writeDb(fresh);
    return sendJson(res, 200, fresh);
  }

  return sendJson(res, 404, { message: "API route not found." });
}

function serveStatic(req, res, url) {
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(ROOT, pathname));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      return res.end("Not found");
    }

    const ext = path.extname(filePath);
    const contentType = {
      ".html": "text/html",
      ".css": "text/css",
      ".js": "text/javascript",
      ".json": "application/json",
    }[ext] || "application/octet-stream";

    res.writeHead(200, { "Content-Type": contentType });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
    } else {
      serveStatic(req, res, url);
    }
  } catch (error) {
    sendJson(res, 500, { message: error.message });
  }
});

server.listen(PORT, () => {
  ensureDb();
  console.log(`CivicTrack AI backend running at http://localhost:${PORT}`);
});
