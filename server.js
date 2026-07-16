const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const net = require("node:net");
const path = require("node:path");
const { once } = require("node:events");
const { createServer } = require("node:http");

const PORT = Number(process.env.PORT || 3000);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "local-dev-token";
const SITE_EMAIL = process.env.SITE_EMAIL || "fzbassman@yahoo.com";
const SMTP_HOST = process.env.SMTP_HOST || "127.0.0.1";
const SMTP_PORT = Number(process.env.SMTP_PORT || 1025);
const SMTP_FROM = process.env.SMTP_FROM || "Eric Wallengren Photography <no-reply@eric-wallengren.local>";

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml"
};

const allowedImageTypes = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"]
]);

async function ensureData() {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  try {
    await fs.access(DB_FILE);
  } catch {
    await writeDb(seedDb());
  }
}

function seedDb() {
  return {
    photos: [
      {
        id: "starter-hero",
        title: "Live Event Portfolio",
        category: "Live Events",
        artist: "Eric Wallengren",
        caption: "Replace this starter image with a strong event frame, concert moment, street scene, landscape, or sky photograph.",
        filename: "/assets/hero-concert.png",
        featured: true,
        createdAt: new Date().toISOString()
      }
    ],
    inquiries: []
  };
}

async function readDb() {
  await ensureData();
  return JSON.parse(await fs.readFile(DB_FILE, "utf8"));
}

async function writeDb(db) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, `${JSON.stringify(db, null, 2)}\n`);
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload)
  });
  res.end(payload);
}

function notFound(res) {
  sendJson(res, 404, { error: "Not found" });
}

async function readBody(req, maxBytes = 8 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error("Request body is too large"), { statusCode: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function parseMultipart(body, boundary) {
  const marker = Buffer.from(`--${boundary}`);
  const parts = [];
  let index = body.indexOf(marker);

  while (index !== -1) {
    const next = body.indexOf(marker, index + marker.length);
    if (next === -1) break;

    let part = body.subarray(index + marker.length, next);
    if (part.subarray(0, 2).toString() === "--") break;
    if (part.subarray(0, 2).toString() === "\r\n") part = part.subarray(2);
    if (part.subarray(-2).toString() === "\r\n") part = part.subarray(0, -2);

    const headerEnd = part.indexOf(Buffer.from("\r\n\r\n"));
    if (headerEnd !== -1) {
      const rawHeaders = part.subarray(0, headerEnd).toString("utf8");
      const data = part.subarray(headerEnd + 4);
      const headers = Object.fromEntries(
        rawHeaders.split("\r\n").map((line) => {
          const colon = line.indexOf(":");
          return [line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim()];
        })
      );
      const disposition = headers["content-disposition"] || "";
      const name = /name="([^"]+)"/.exec(disposition)?.[1];
      const filename = /filename="([^"]*)"/.exec(disposition)?.[1];
      if (name) parts.push({ name, filename, contentType: headers["content-type"], data });
    }

    index = next;
  }

  return parts;
}

function authOk(req) {
  return req.headers["x-admin-token"] === ADMIN_TOKEN;
}

function cleanText(value, max = 500) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

async function handleUpload(req, res) {
  if (!authOk(req)) return sendJson(res, 401, { error: "Missing or invalid admin token" });

  const contentType = req.headers["content-type"] || "";
  const boundary = /boundary=(.+)$/.exec(contentType)?.[1];
  if (!boundary) return sendJson(res, 400, { error: "Expected multipart upload" });

  const body = await readBody(req, 100 * 1024 * 1024);
  const parts = parseMultipart(body, boundary);
  const fields = Object.fromEntries(
    parts.filter((part) => !part.filename).map((part) => [part.name, part.data.toString("utf8")])
  );
  const images = parts.filter((part) => part.name === "photo" && part.filename && part.data.length);

  if (!images.length) return sendJson(res, 400, { error: "Choose at least one image to upload" });
  if (images.some((image) => !allowedImageTypes.has(image.contentType))) {
    return sendJson(res, 415, { error: "Supported image types are JPG, PNG, WebP, and GIF" });
  }

  const db = await readDb();
  const uploadedAt = new Date().toISOString();
  const baseTitle = cleanText(fields.title, 90) || "Untitled session";
  const photos = [];

  for (const [index, image] of images.entries()) {
    const id = crypto.randomUUID();
    const ext = allowedImageTypes.get(image.contentType);
    const storedName = `${id}${ext}`;
    await fs.writeFile(path.join(UPLOAD_DIR, storedName), image.data);

    photos.push({
      id,
      title: images.length > 1 ? `${baseTitle} ${index + 1}` : baseTitle,
      category: cleanText(fields.category, 40) || "Live Events",
      artist: cleanText(fields.artist, 90) || "Unspecified artist",
      caption: cleanText(fields.caption, 280),
      filename: `/uploads/${storedName}`,
      featured: fields.featured === "on" && index === 0,
      createdAt: uploadedAt
    });
  }

  db.photos.unshift(...photos);
  await writeDb(db);
  sendJson(res, 201, { photos });
}

async function handleInquiry(req, res) {
  const payload = JSON.parse((await readBody(req, 1024 * 1024)).toString("utf8") || "{}");
  const inquiry = {
    id: crypto.randomUUID(),
    name: cleanText(payload.name, 80),
    email: cleanText(payload.email, 120),
    shootType: cleanText(payload.shootType, 80),
    date: cleanText(payload.date, 40),
    message: cleanText(payload.message, 1200),
    createdAt: new Date().toISOString()
  };

  if (!inquiry.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inquiry.email) || !inquiry.message) {
    return sendJson(res, 400, { error: "Name, valid email, and message are required" });
  }

  const db = await readDb();
  db.inquiries.unshift(inquiry);
  await writeDb(db);

  await sendEmail({
    to: SITE_EMAIL,
    subject: `New photography inquiry from ${inquiry.name}`,
    text: [
      `Name: ${inquiry.name}`,
      `Email: ${inquiry.email}`,
      `Shoot type: ${inquiry.shootType || "Not specified"}`,
      `Preferred date: ${inquiry.date || "Not specified"}`,
      "",
      inquiry.message
    ].join("\n")
  });

  sendJson(res, 201, { ok: true });
}

function shareText(photo, platform) {
  const subject = photo.artist && photo.artist !== photo.title
    ? `${photo.artist} - ${photo.title}`
    : photo.title;
  const base = `${subject || photo.title} by Eric Wallengren Photography`;
  const caption = photo.caption ? `${base}: ${photo.caption}` : base;
  const tags = "#liveeventphotography #concertphotography #streetphotography #landscapephotography #edinburghphotographer";

  if (platform === "instagram") return `${caption}\n\n${tags}`;
  if (platform === "threads") return `${caption}\n\nAvailable for live events, concerts, street, landscape, sky, and editorial work. ${tags}`;
  return `${caption}\n\nSee more live event work and book photography coverage. ${tags}`;
}

async function handleShare(req, res) {
  const payload = JSON.parse((await readBody(req)).toString("utf8") || "{}");
  const db = await readDb();
  const photo = db.photos.find((item) => item.id === payload.photoId) || db.photos[0];
  if (!photo) return sendJson(res, 404, { error: "No photos available" });

  const platform = cleanText(payload.platform, 20) || "facebook";
  sendJson(res, 200, {
    photo,
    platform,
    text: shareText(photo, platform),
    facebookUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent("http://localhost:3000")}`,
    threadsUrl: `https://www.threads.net/intent/post?text=${encodeURIComponent(shareText(photo, "threads"))}`
  });
}

async function sendEmail({ to, subject, text }) {
  const socket = net.createConnection({ host: SMTP_HOST, port: SMTP_PORT });
  socket.setEncoding("utf8");
  await once(socket, "connect");

  let buffer = "";
  socket.on("data", (chunk) => {
    buffer += chunk;
  });

  async function readCode(expected) {
    for (let i = 0; i < 100; i += 1) {
      if (new RegExp(`(^|\\n)${expected}`).test(buffer)) {
        buffer = "";
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`SMTP server did not return ${expected}`);
  }

  async function command(line, expected) {
    socket.write(`${line}\r\n`);
    await readCode(expected);
  }

  await readCode(220);
  await command("HELO localhost", 250);
  await command(`MAIL FROM:<${extractEmail(SMTP_FROM)}>`, 250);
  await command(`RCPT TO:<${to}>`, 250);
  await command("DATA", 354);
  socket.write(
    [
      `From: ${SMTP_FROM}`,
      `To: ${to}`,
      `Subject: ${subject}`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "",
      text.replace(/\r?\n/g, "\r\n"),
      "."
    ].join("\r\n") + "\r\n"
  );
  await readCode(250);
  await command("QUIT", 221);
  socket.end();
}

function extractEmail(value) {
  return /<([^>]+)>/.exec(value)?.[1] || value;
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const decoded = decodeURIComponent(url.pathname);
  let filePath;

  if (decoded.startsWith("/uploads/")) {
    filePath = path.join(UPLOAD_DIR, decoded.replace("/uploads/", ""));
  } else {
    const requested = decoded === "/" ? "/index.html" : decoded;
    filePath = path.join(PUBLIC_DIR, requested);
  }

  const normalized = path.normalize(filePath);
  if (!normalized.startsWith(PUBLIC_DIR) && !normalized.startsWith(UPLOAD_DIR)) return notFound(res);

  try {
    const file = await fs.readFile(normalized);
    res.writeHead(200, { "content-type": contentTypes[path.extname(normalized)] || "application/octet-stream" });
    res.end(req.method === "HEAD" ? undefined : file);
  } catch {
    notFound(res);
  }
}

async function route(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === "GET" && url.pathname === "/api/photos") {
      const db = await readDb();
      return sendJson(res, 200, { photos: db.photos });
    }
    if (req.method === "POST" && url.pathname === "/api/upload") return handleUpload(req, res);
    if (req.method === "POST" && url.pathname === "/api/inquiries") return handleInquiry(req, res);
    if (req.method === "POST" && url.pathname === "/api/share") return handleShare(req, res);
    if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res);
    notFound(res);
  } catch (error) {
    console.error(error);
    sendJson(res, error.statusCode || 500, { error: error.message || "Server error" });
  }
}

ensureData().then(() => {
  createServer(route).listen(PORT, () => {
    console.log(`Eric Wallengren Photography listening on http://localhost:${PORT}`);
  });
});
