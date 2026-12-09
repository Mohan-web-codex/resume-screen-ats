import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { access, readFile, readdir, rm, rmdir } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  Document,
  Header,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
} from "docx";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const backendDirectory = path.resolve(scriptDirectory, "..");
const defaultApiBase = "http://127.0.0.1:5101/api";
let apiBase = (process.env.VERIFY_BASE_URL ?? defaultApiBase).replace(/\/+$/u, "");
const forceExternalServer = /^(?:1|true|yes)$/iu.test(process.env.VERIFY_FORCE_EXTERNAL ?? "");
const dataDirectory = path.resolve(scriptDirectory, "../.local-data");
const filesDirectory = path.join(dataDirectory, "files");
const report = [];
const createdResumeIds = new Set();
const createdProfileVaults = new Map();
let activeHttpStatus = "—";
let failure;
let baseline;
let spawnedBackend;
let spawnedOutput = "";
let spawnedError;

async function check(name, operation) {
  const started = performance.now();
  activeHttpStatus = "—";
  try {
    const result = await operation();
    report.push({ name, status: activeHttpStatus, ms: performance.now() - started, passed: true });
    return result;
  } catch (error) {
    report.push({ name, status: activeHttpStatus, ms: performance.now() - started, passed: false });
    throw new Error(`${name} failed (HTTP ${activeHttpStatus}): ${error instanceof Error ? error.message : String(error)}`);
  }
}

function makeCareerProfile(id = randomUUID()) {
  const now = new Date().toISOString();
  return {
    id,
    personal: {
      fullName: "Aarav Sharma",
      headline: "Backend Software Engineer",
      dateOfBirth: "1998-04-12",
      age: null,
      gender: "Prefer not to say",
      email: "aarav.sharma@example.com",
      phone: "+91-98450-11223",
      location: "Bengaluru, India",
      nationality: "Indian",
      workAuthorization: "Authorized to work in India",
      languages: ["English", "Hindi"],
      portfolioUrl: "https://aarav.example.com",
    },
    workingStatus: {
      status: "employed_fulltime",
      currentRole: "Backend Engineer",
      currentOrganization: "Northstar Labs",
      totalExperienceYears: 5,
      noticePeriod: "30 days",
      workMode: "Hybrid",
      targetDreamRole: "Backend Developer",
      expectedCompensation: "Open to discussion",
    },
    summary: "Backend engineer building reliable API services and data products with maintainable delivery practices.",
    skills: ["TypeScript", "Node.js", "PostgreSQL", "Docker", "AWS"],
    experience: [{
      id: randomUUID(),
      role: "Backend Engineer",
      organization: "Northstar Labs",
      location: "Bengaluru",
      startDate: "2021-06",
      endDate: "",
      current: true,
      bullets: [
        "Built maintainable Node.js API services using TypeScript and PostgreSQL.",
        "Improved service reliability through automated testing and monitoring.",
      ],
    }],
    projects: [{
      id: randomUUID(),
      name: "Service Observability Dashboard",
      role: "Developer",
      techStack: ["Node.js", "PostgreSQL"],
      link: "https://aarav.example.com/observability",
      bullets: ["Created operational views for service health and request errors."],
    }],
    education: [{
      id: randomUUID(),
      degree: "Bachelor of Engineering in Computer Science",
      institution: "Northstar University",
      location: "Bengaluru",
      startDate: "2016",
      endDate: "2020",
      score: "8.5/10",
      coursework: ["Data Structures", "Database Systems"],
    }],
    certifications: [{
      id: randomUUID(),
      name: "Cloud Developer Certificate",
      issuer: "Cloud Academy",
      date: "2024",
      credentialId: "CA-1234",
    }],
    achievements: [{
      id: randomUUID(),
      title: "Finalist, Campus Buildathon",
      organizer: "Tech Association",
      date: "2023",
      category: "hackathon",
      description: "Presented a prototype for campus service discovery.",
    }],
    linkedResumeId: null,
    updatedAt: now,
  };
}

async function api(pathname, init = {}) {
  const response = await fetch(`${apiBase}${pathname}`, {
    ...init,
    signal: init.signal ?? AbortSignal.timeout(120_000),
  });
  activeHttpStatus = response.status;
  const buffer = Buffer.from(await response.arrayBuffer());
  const contentType = response.headers.get("content-type") ?? "";
  let body = null;
  if (/application\/json/iu.test(contentType) && buffer.length) {
    try {
      body = JSON.parse(buffer.toString("utf8"));
    } catch {
      throw new Error("The API returned malformed JSON.");
    }
  }
  return { response, buffer, body };
}

async function rawHttpGet(url, headers) {
  return new Promise((resolve, reject) => {
    const request = httpRequest(url, { method: "GET", headers }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      response.on("end", () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks),
      }));
    });
    request.once("error", reject);
    request.end();
  });
}

async function probeHealth(base, timeoutMs = 800) {
  try {
    const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(timeoutMs) });
    if (response.status !== 200) return null;
    const body = await response.json();
    return body?.status === "ok" ? { response, body } : null;
  } catch {
    return null;
  }
}

async function getAvailablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not allocate a local verification port.");
  const port = address.port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

function appendSpawnedOutput(chunk) {
  spawnedOutput = `${spawnedOutput}${chunk}`.slice(-16_000);
}

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startIsolatedBackend() {
  const port = await getAvailablePort();
  const base = `http://127.0.0.1:${port}/api`;
  console.log(`No healthy backend at ${apiBase}; starting an isolated backend at ${base}.`);
  const tsxCandidates = [
    path.join(backendDirectory, "node_modules", "tsx", "dist", "cli.mjs"),
    path.resolve(backendDirectory, "../node_modules/tsx/dist/cli.mjs"),
  ];
  let tsxCli;
  for (const candidate of tsxCandidates) {
    try {
      await access(candidate);
      tsxCli = candidate;
      break;
    } catch {
      // Check the next workspace dependency location.
    }
  }
  if (!tsxCli) throw new Error("Unable to locate the installed tsx CLI to start the backend.");

  const childEnv = {
    ...process.env,
    PORT: String(port),
    FRONTEND_URL: "http://localhost:3001,https://resumescreen.example.com",
    DATABASE_URL: "",
    NEON_STORAGE_ENDPOINT: "",
    NEON_STORAGE_ACCESS_KEY_ID: "",
    NEON_STORAGE_SECRET_ACCESS_KEY: "",
    SUPABASE_URL: "",
    SUPABASE_SERVICE_ROLE_KEY: "",
    GEMINI_API_KEY: "",
  };
  spawnedBackend = spawn(process.execPath, [tsxCli, "src/server.ts"], {
    cwd: backendDirectory,
    env: childEnv,
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  spawnedBackend.once("error", (error) => {
    spawnedError = error;
    appendSpawnedOutput(error.message);
  });
  spawnedBackend.stdout?.setEncoding("utf8").on("data", appendSpawnedOutput);
  spawnedBackend.stderr?.setEncoding("utf8").on("data", appendSpawnedOutput);

  const startedAt = performance.now();
  while (performance.now() - startedAt < 15_000) {
    const elapsedMs = performance.now() - startedAt;
    const remainingMs = 15_000 - elapsedMs;
    if (spawnedError) throw new Error(`Could not spawn the isolated backend: ${spawnedError.message}`);
    if (spawnedBackend.exitCode !== null) {
      throw new Error(`The isolated backend exited before becoming ready. ${spawnedOutput}`);
    }
    const health = await probeHealth(base, Math.min(800, remainingMs));
    if (health) {
      apiBase = base;
      return health;
    }
    const waitMs = 15_000 - (performance.now() - startedAt);
    if (waitMs > 0) await wait(Math.min(200, waitMs));
  }
  throw new Error(`The isolated backend did not become healthy within 15 seconds. ${spawnedOutput}`);
}

function waitForChildExit(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

async function stopIsolatedBackend() {
  const child = spawnedBackend;
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;

  if (process.platform === "win32") {
    await new Promise((resolve) => {
      const killer = spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
      const timer = setTimeout(() => {
        killer.kill();
        resolve();
      }, 5000);
      killer.once("error", () => {
        clearTimeout(timer);
        child.kill("SIGTERM");
        resolve();
      });
      killer.once("close", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  } else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
  }

  if (!(await waitForChildExit(child, 5000))) {
    if (process.platform === "win32") child.kill("SIGKILL");
    else {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    }
    await waitForChildExit(child, 2000);
  }
  if (child.exitCode !== null || child.signalCode !== null) {
    console.log("Isolated verification backend stopped.");
  }
}

function assertStatus(result, expected, message = "") {
  assert.equal(result.response.status, expected, message || JSON.stringify(result.body ?? result.buffer.toString("utf8").slice(0, 300)));
  return result;
}

function escapePdfText(value) {
  return value.replace(/\\/gu, "\\\\").replace(/\(/gu, "\\(").replace(/\)/gu, "\\)");
}

function buildPdf(entries) {
  const stream = [
    "BT",
    "/F1 10 Tf",
    ...entries.map(({ text, x = 54, y, fontSize = 10 }) =>
      `/F1 ${fontSize} Tf 1 0 0 1 ${x} ${y} Tm (${escapePdfText(text)}) Tj`,
    ),
    "ET",
  ].join("\n");
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];
  let source = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(source));
    source += object;
  }
  const xrefOffset = Buffer.byteLength(source);
  source += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) source += `${String(offset).padStart(10, "0")} 00000 n \n`;
  source += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(source, "ascii");
}

const cleanPdfEntries = [
  { text: "Aarav Sharma", y: 724, fontSize: 16 },
  { text: "Backend Software Engineer", y: 700 },
  { text: "aarav.sharma@example.com | +91-98450-11223 | Bengaluru, India", y: 680 },
  { text: "SUMMARY", y: 650 },
  { text: "Backend engineer building reliable API services and data products with a focus on maintainable delivery.", y: 632 },
  { text: "TECHNICAL SKILLS", y: 604 },
  { text: "Languages: TypeScript, JavaScript, Python, C++, SQL", y: 586 },
  { text: "Backend & Data: Node.js, PostgreSQL, REST APIs, Redis, Docker", y: 568 },
  { text: "Infrastructure: AWS, Kubernetes, Linux, Terraform", y: 550 },
  { text: "AI & Data: Machine Learning, Generative AI, Large Language Models, RAG, PyTorch", y: 532 },
  { text: "WORK EXPERIENCE", y: 502 },
  { text: "Backend Engineer at Northstar Labs", y: 484 },
  { text: "06/2024 - Present", x: 440, y: 484 },
  { text: "- Built service workflows with clear validation and repeatable deployment practices.", y: 464 },
  { text: "- Developed API integrations and supported production issue resolution.", y: 446 },
  { text: "PROJECTS", y: 416 },
  { text: "Service observability dashboard", y: 398 },
  { text: "- Created operational views for service health, request errors, and deployment status.", y: 380 },
  { text: "EDUCATION", y: 350 },
  { text: "Bachelor of Engineering in Computer Science, Northstar University", y: 332 },
];

const twoColumnEntries = [
  { text: "Backend architecture and API design", x: 54, y: 650 },
  { text: "Kubernetes deployment workflows", x: 390, y: 650 },
  { text: "PostgreSQL schema optimization", x: 54, y: 625 },
  { text: "OpenTelemetry production tracing", x: 390, y: 625 },
  { text: "Asynchronous message processing", x: 54, y: 600 },
  { text: "AWS reliability patterns", x: 390, y: 600 },
  { text: "Automated testing and CI pipelines", x: 54, y: 575 },
  { text: "Service security and observability", x: 390, y: 575 },
];

const wallText = [
  "SUMMARY",
  "A highly motivated professional who built dependable service workflows, collaborated across teams, documented operational processes, supported customer needs, improved maintainability, reviewed requirements, coordinated delivery, evaluated alternatives, prepared releases, monitored production behavior, resolved incidents, maintained clear documentation, shared knowledge, supported onboarding, managed priorities, reviewed quality, collaborated with partners, delivered reliable features, communicated decisions, improved workflows, supported testing, maintained services, coordinated updates, gathered feedback, documented outcomes, planned milestones, reviewed designs, shared progress, resolved issues, supported deployment, improved reliability, coordinated teams, maintained standards, refined processes, reviewed performance, handled requests, supported delivery, built reusable components, managed dependencies, documented interfaces, improved support, tracked work, collaborated consistently, and delivered thoughtful engineering outcomes.",
].join(" ");
const wallTextLines = [];
for (const word of wallText.split(/\s+/u)) {
  const line = wallTextLines[wallTextLines.length - 1];
  if (!line || `${line} ${word}`.length > 72) wallTextLines.push(word);
  else wallTextLines[wallTextLines.length - 1] = `${line} ${word}`;
}

const metricBullet = "Reduced p95 latency by 35% and supported 120,000 monthly requests through optimized caching.";
const zeroMetricBullet = "Built scalable backend APIs using Node.js and PostgreSQL for product workflows.";

async function makeTextPng(lines) {
  const fontSize = 34;
  const lineHeight = 54;
  const width = Math.max(1300, ...lines.map((line) => line.length * 22 + 100));
  const height = lines.length * lineHeight + 80;
  const escapeXml = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const text = lines.map((line, index) =>
    `<text x="50" y="${55 + index * lineHeight}" font-family="Arial, sans-serif" font-size="${fontSize}" fill="#111">${escapeXml(line)}</text>`,
  ).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="white"/>${text}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function makeCertificatePng() {
  return makeTextPng([
    "CERTIFICATE OF ACHIEVEMENT",
    "AWARDED TO AARAV SHARMA",
    "WINNER BENGALURU HACKATHON 2025",
    "TECH INNOVATORS ASSOCIATION",
    "SKILLS PYTHON",
  ]);
}

async function makeResumePng() {
  return makeTextPng([
    "JANE DOE",
    "SOFTWARE ENGINEER",
    "SUMMARY",
    "ENGINEER BUILDING RELIABLE BACKEND SERVICES",
    "TECHNICAL SKILLS",
    "TYPESCRIPT PYTHON NODE JS AWS",
    "WORK EXPERIENCE",
    "SOFTWARE ENGINEER AT NORTHSTAR LABS 2024 PRESENT",
    "BUILT API SERVICES WITH NODE JS",
    "PROJECTS",
    "SERVICE OBSERVABILITY DASHBOARD",
    "EDUCATION",
    "BACHELOR COMPUTER SCIENCE NORTHSTAR UNIVERSITY",
  ]);
}

async function createTableDocx() {
  const table = new Table({
    rows: [
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph("Skills")] }),
          new TableCell({ children: [new Paragraph("TypeScript and PostgreSQL")] }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph("Experience")] }),
          new TableCell({ children: [new Paragraph("Built dependable application services.")] }),
        ],
      }),
    ],
  });
  return Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph("Sample Resume"), table] }] }));
}

async function createResumeDocx() {
  const lines = [
    "Mira Chen",
    "Software Engineer",
    "mira.chen@example.com",
    "SUMMARY",
    "Software engineer building reliable API services and cloud products.",
    "TECHNICAL SKILLS",
    "TypeScript, Python, Node.js, AWS, PostgreSQL, Terraform",
    "WORK EXPERIENCE",
    "Software Engineer at Northstar Labs 2023 - Present",
    "Built API services and improved deployment reliability.",
    "PROJECTS",
    "Service Observability Dashboard",
    "EDUCATION",
    "Bachelor of Computer Science, Northstar University",
    "CERTIFICATIONS",
    "AWS Certified Developer",
  ];
  return Packer.toBuffer(new Document({
    sections: [{ children: lines.map((line) => new Paragraph(line)) }],
  }));
}

function makeDraft() {
  return {
    personal: {
      fullName: "Aarav Sharma",
      headline: "Backend Software Engineer",
      email: "aarav.sharma@example.com",
      phone: "+91-98450-11223",
      location: "Bengaluru, India",
      portfolioUrl: "https://aarav.example.com",
    },
    summary: "Backend engineer building reliable API services and data products with a focus on maintainable delivery.",
    skills: [
      { category: "Languages", items: ["TypeScript", "JavaScript", "Python", "C++", "SQL"] },
      { category: "Backend & Data", items: ["Node.js", "PostgreSQL", "REST APIs", "Redis", "Docker"] },
      { category: "Infrastructure", items: ["AWS", "Kubernetes", "Linux", "Terraform"] },
      { category: "AI & Data", items: ["Machine Learning", "Generative AI", "Large Language Models", "RAG", "PyTorch"] },
    ],
    experience: [{
      id: "verify-experience",
      role: "Backend Engineer",
      organization: "Northstar Labs",
      location: "Bengaluru",
      startDate: "2024",
      endDate: "",
      current: true,
      bullets: [zeroMetricBullet, "Developed API integrations and supported production issue resolution."],
    }],
    projects: [{
      id: "verify-project",
      name: "Service Observability Dashboard",
      role: "Developer",
      techStack: ["Node.js", "PostgreSQL", "OpenTelemetry"],
      link: "https://aarav.example.com/observability",
      bullets: ["Created operational views for service health, request errors, and deployment status."],
    }],
    education: [{
      id: "verify-education",
      degree: "Bachelor of Engineering in Computer Science",
      institution: "Northstar University",
      location: "Bengaluru",
      startDate: "2020",
      endDate: "2024",
      score: "8.5/10",
      coursework: ["Data Structures", "Database Systems"],
    }],
    certifications: [{
      id: "verify-certification",
      name: "Cloud Developer Certificate",
      issuer: "Cloud Academy",
      date: "2025",
      credentialId: "CA-1234",
    }],
    achievements: [{
      id: "verify-achievement",
      title: "Finalist, Campus Buildathon",
      organizer: "Tech Association",
      date: "2024",
      category: "hackathon",
      description: "Presented a project prototype for campus service discovery.",
    }],
    activities: [{
      id: "verify-activity",
      role: "Volunteer Mentor",
      organization: "Code for Community",
      dates: "2023-Present",
      description: "Mentored early-career developers in backend fundamentals.",
    }],
  };
}

async function takeLocalSnapshot() {
  let database;
  let databaseExists = true;
  try {
    database = JSON.parse(await readFile(path.join(dataDirectory, "database.json"), "utf8"));
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    databaseExists = false;
    database = { resumes: [], role_analyses: [], skill_projects: [], bullet_rewrites: [], interview_sessions: [] };
  }
  let files = [];
  let filesDirectoryExists = true;
  try {
    files = (await readdir(filesDirectory)).sort();
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    filesDirectoryExists = false;
  }
  let profiles = [];
  let profilesFileExists = true;
  try {
    profiles = JSON.parse(await readFile(path.join(dataDirectory, "profiles.json"), "utf8"));
    assert(Array.isArray(profiles), "Local career profile vault must contain a JSON array.");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    profilesFileExists = false;
  }
  return { database, databaseExists, files, filesDirectoryExists, profiles, profilesFileExists };
}

function uploadForm(fieldName, filename, contentType, data) {
  const form = new FormData();
  form.append(fieldName, new Blob([data], { type: contentType }), filename);
  return form;
}

async function uploadPdf(name, entries) {
  const result = assertStatus(await api("/resumes/upload", {
    method: "POST",
    body: uploadForm("resume", name, "application/pdf", buildPdf(entries)),
  }), 201);
  const id = result.body?.resume?.id;
  assert.equal(typeof id, "string", "Upload response omitted resume.id");
  createdResumeIds.add(id);
  return result.body.resume;
}

async function uploadResumeFile(name, contentType, data) {
  const result = assertStatus(await api("/resumes/upload", {
    method: "POST",
    body: uploadForm("resume", name, contentType, data),
  }), 201);
  const id = result.body?.resume?.id;
  assert.equal(typeof id, "string", "Upload response omitted resume.id");
  createdResumeIds.add(id);
  return result.body.resume;
}

async function runVerification() {
  const health = await check("Health and development CORS", async () => {
    const result = assertStatus(await api("/health", { headers: { Origin: "http://localhost:3001" } }), 200);
    assert.equal(result.body.status, "ok");
    assert(Number.isFinite(Date.parse(result.body.timestamp)));
    assert(["neon", "local", "supabase"].includes(result.body.databaseMode));
    assert(["neon-s3", "local-fallback", "local", "supabase"].includes(result.body.storageMode));
    assert(["ai", "heuristic"].includes(result.body.executionMode));
    assert.equal(result.response.headers.get("access-control-allow-origin"), "http://localhost:3001");
    assert.equal(result.response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(result.response.headers.get("x-powered-by"), null);
    return result.body;
  });
  assert(health);

  await check("Multi-origin production CORS header", async () => {
    const result = assertStatus(await api("/health", { headers: { Origin: "https://resumescreen.example.com" } }), 200);
    assert.equal(result.response.headers.get("access-control-allow-origin"), "https://resumescreen.example.com");
  });

  await check("CORS preflight and security headers", async () => {
    const response = await fetch(`${apiBase}/health`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3001",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,x-gemini-api-key",
      },
    });
    activeHttpStatus = response.status;
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:3001");
    assert.match(response.headers.get("access-control-allow-headers") ?? "", /x-gemini-api-key/iu);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  });

  await check("Reject disallowed browser origins", async () => {
    const result = await api("/health", { headers: { Origin: "https://not-allowed.example" } });
    assertStatus(result, 403);
    assert.equal(result.body.error, "Origin is not allowed by CORS.");
  });

  await check("Sanitize malformed request errors", async () => {
    const result = await api("/profile/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });
    assertStatus(result, 400);
    assert.equal(result.body.error, "Malformed JSON request body.");
    assert(!JSON.stringify(result.body).includes("SyntaxError"));
    assert(!JSON.stringify(result.body).includes("stack"));
  });

  await check("Unknown route JSON 404", async () => {
    const result = assertStatus(await api("/does-not-exist"), 404);
    assert.match(result.response.headers.get("content-type") ?? "", /application\/json/iu);
    assert.equal(result.body.error, "Route not found.");
    assert(result.response.headers.get("ratelimit-policy"), "API rate-limit headers are missing.");
  });

  await check("Reject resume upload above the 4 MB serverless limit", async () => {
    const oversizedPdf = Buffer.alloc(4 * 1024 * 1024 + 1, 0x41);
    oversizedPdf.write("%PDF-1.4\n", 0, "ascii");
    const result = await api("/resumes/upload", {
      method: "POST",
      body: uploadForm("resume", "oversized.pdf", "application/pdf", oversizedPdf),
    });
    assertStatus(result, 413);
  });

  const clean = await check("Clean backend PDF ingestion", async () => {
    const resume = await uploadPdf("clean-backend.pdf", cleanPdfEntries);
    for (const skill of ["TypeScript", "Node.js", "Docker", "PostgreSQL"]) {
      assert(resume.parsedProfile.skills.includes(skill), `Missing canonical skill ${skill}`);
    }
    assert(!resume.parsedProfile.skills.some((skill) => /work experience/iu.test(skill)), "WORK EXPERIENCE leaked into the skill list");
    assert.match(resume.parsedProfile.contact.phone ?? "", /\+91-98450-11223/u, "Phone number was truncated");
    return resume;
  });

  await check("Compress larger API responses", async () => {
    const result = await rawHttpGet(`${apiBase}/resumes/${clean.id}`, { "Accept-Encoding": "gzip" });
    assert.equal(result.status, 200);
    assert.equal(result.headers["content-encoding"], "gzip");
    assert(result.body.length > 0);
  });

  const docxSample = await createResumeDocx();
  await check("DOCX resume extraction, ATS scoring, and profile hydration", async () => {
    const resume = await uploadResumeFile(
      "sample-resume.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      docxSample,
    );
    assert.match(resume.rawText, /TypeScript/u);
    assert(resume.parsedProfile.skills.includes("TypeScript"));
    assert.equal(resume.fileType, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    const xray = assertStatus(await api(`/parser-xray/${resume.id}`), 200).body;
    assert(Number.isInteger(xray.atsParsabilityScore));
    const profile = assertStatus(await api(`/profile/from-resume/${resume.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }), 200).body;
    assert(profile.extractedFields.includes("personal.email"));
    assert(profile.profile.skills.includes("TypeScript"));
    return resume;
  });

  const imageResume = await check("PNG resume OCR, ATS scoring, and profile hydration", async () => {
    const resume = await uploadResumeFile("sample-resume.png", "image/png", await makeResumePng());
    assert(resume.rawText.trim().length > 30, "OCR extracted no resume text");
    assert(resume.parserTraps.some((trap) => trap.type === "image_only_resume"), "Image-only warning was not returned");
    assert(resume.parsedProfile.skills.length > 0, "OCR resume did not hydrate skills");
    const xray = assertStatus(await api(`/parser-xray/${resume.id}`), 200).body;
    assert(Number.isInteger(xray.atsParsabilityScore));
    const profile = assertStatus(await api(`/profile/from-resume/${resume.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }), 200).body;
    assert(profile.profile.skills.length > 0, "OCR profile extraction returned no skills");
    assert(profile.profile.experience.length > 0, `OCR profile extraction returned no experience. Text: ${resume.rawText}`);
    assert(profile.profile.education.length > 0, "OCR profile extraction returned no education");
    const roles = assertStatus(await api(`/role-matcher/${resume.id}/match`, { method: "POST" }), 200).body;
    assert.equal(roles.roles.length, 5);
    return resume;
  });

  const cleanXray = await check("Clean PDF X-Ray and weighted score", async () => {
    const result = assertStatus(await api(`/parser-xray/${clean.id}`), 200);
    assert(!result.body.parserTraps.some((trap) => trap.type === "column_collision"), "Clean dated experience was flagged as two-column");
    assert(result.body.atsParsabilityScore >= 85, `ATS score was ${result.body.atsParsabilityScore}`);
    assert.equal(result.body.scoreBreakdown.overall, result.body.atsParsabilityScore);
    return result.body;
  });

  await check("Merge certificate-image profile details without overwriting user fields", async () => {
    const existing = makeCareerProfile();
    const form = uploadForm("file", "certificate.png", "image/png", await makeCertificatePng());
    form.append("mode", "merge");
    form.append("existingProfile", JSON.stringify(existing));
    const result = assertStatus(await api("/profile/enrich-from-file", { method: "POST", body: form }), 200);
    assert.equal(result.body.profile.personal.fullName, existing.personal.fullName);
    assert.equal(result.body.profile.personal.email, existing.personal.email);
    assert(result.body.profile.skills.some((skill) => skill.toLowerCase() === "python"));
    assert(result.body.profile.certifications.length > existing.certifications.length ||
      result.body.profile.achievements.length > existing.achievements.length,
    "Certificate image did not add credentials or achievements");
    assert.equal(result.body.completenessPercent, 100);
  });

  await check("Merge DOCX profile updates and deduplicate existing details", async () => {
    const existing = makeCareerProfile();
    const form = uploadForm("file", "career-update.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docxSample);
    form.append("mode", "merge");
    form.append("existingProfile", JSON.stringify(existing));
    const result = assertStatus(await api("/profile/enrich-from-file", { method: "POST", body: form }), 200);
    assert.equal(result.body.profile.personal.fullName, existing.personal.fullName);
    assert(result.body.profile.skills.some((skill) => skill.toLowerCase() === "terraform"));
    assert(result.body.profile.certifications.some((item) => /aws certified developer/iu.test(item.name)));
    assert.equal(new Set(result.body.profile.skills.map((skill) => skill.toLowerCase())).size, result.body.profile.skills.length);
  });

  await check("Create profile directly from a DOCX file", async () => {
    const form = uploadForm("file", "profile-source.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docxSample);
    form.append("mode", "create");
    const result = assertStatus(await api("/profile/enrich-from-file", { method: "POST", body: form }), 200);
    assert(result.body.extractedFields.includes("personal.email"));
    assert(result.body.profile.skills.includes("TypeScript"));
    assert(result.body.missingFields.some((field) => field.key === "workingStatus.noticePeriod"));
  });

  await check("Create profile directly from a PDF file", async () => {
    const form = uploadForm("file", "profile-source.pdf", "application/pdf", buildPdf(cleanPdfEntries));
    form.append("mode", "create");
    const result = assertStatus(await api("/profile/enrich-from-file", { method: "POST", body: form }), 200);
    assert(result.body.profile.skills.length > 0);
    assert(result.body.profile.experience.length > 0);
    assert(result.body.profile.education.length > 0);
  });

  const autoProfile = await check("Career profile extraction and missing details", async () => {
    const existingProfileId = randomUUID();
    const result = assertStatus(await api(`/profile/from-resume/${clean.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        existingProfile: {
          id: existingProfileId,
          personal: { fullName: "User-Entered Name" },
          workingStatus: { targetDreamRole: "Backend Developer" },
        },
      }),
    }), 200);
    assert.equal(result.body.profile.id, existingProfileId);
    assert.equal(result.body.profile.personal.fullName, "User-Entered Name", "Resume extraction overwrote a user-entered name");
    assert.equal(result.body.profile.workingStatus.targetDreamRole, "Backend Developer", "Resume extraction overwrote the user-entered target role");
    assert.equal(result.body.profile.personal.email, "aarav.sharma@example.com");
    assert(result.body.extractedFields.includes("personal.email"));
    assert(result.body.extractedFields.includes("personal.fullName"));
    assert(result.body.extractedFields.includes("workingStatus.currentRole"));
    assert(result.body.missingFields.some((field) => field.key === "personal.dateOfBirth"));
    assert(result.body.missingFields.some((field) => field.key === "workingStatus.noticePeriod"));
    assert(result.body.extractedFields.includes("personal.languages"));
    assert.equal(result.body.executionMode, "heuristic");
    return result.body;
  });
  await check("Career profile extraction rejects missing resume", async () => {
    assertStatus(await api("/profile/from-resume/00000000-0000-4000-8000-000000000000", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }), 404);
  });

  const manualProfile = makeCareerProfile();
  await check("Career profile manual evaluation and completeness", async () => {
    const result = assertStatus(await api("/profile/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(manualProfile),
    }), 200);
    assert.equal(result.body.executionMode, "heuristic");
    assert.deepEqual(result.body.extractedFields, []);
    assert.equal(result.body.completenessPercent, 100);
    assert.equal(result.body.missingFields.length, 0);
    assert(Number.isInteger(result.body.profile.personal.age) && result.body.profile.personal.age > 0);
    return result.body;
  });

  const syncedCareerResume = await check("Career profile sync through creator ingestion", async () => {
    const result = assertStatus(await api("/profile/sync-to-resume", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(manualProfile),
    }), 201);
    assert.equal(result.body.profile.linkedResumeId, result.body.resumeId);
    assert(Number.isInteger(result.body.atsScore) && result.body.atsScore >= 0 && result.body.atsScore <= 100);
    createdResumeIds.add(result.body.resumeId);
    return result.body;
  });
  await check("Career profile synced resume parser analysis", async () => {
    const result = assertStatus(await api(`/parser-xray/${syncedCareerResume.resumeId}`), 200);
    assert.equal(result.body.parserTraps.length, 0, JSON.stringify(result.body.parserTraps));
    assert(result.body.atsParsabilityScore >= 85, `Career-profile ATS score was ${result.body.atsParsabilityScore}`);
  });

  const vaultProfileId = randomUUID();
  const vaultPinHash = createHash("sha256").update("verification-pin").digest("hex");
  createdProfileVaults.set(vaultProfileId, vaultPinHash);
  const vaultProfile = makeCareerProfile(vaultProfileId);
  await check("Career profile vault save with PIN", async () => {
    const result = assertStatus(await api(`/profile/vault/${vaultProfileId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-profile-pin-hash": vaultPinHash,
      },
      body: JSON.stringify(vaultProfile),
    }), 200);
    assert.equal(result.body.profile.id, vaultProfileId);
    assert(!JSON.stringify(result.body).includes(vaultPinHash), "Vault response exposed the stored PIN hash");
    return result.body;
  });
  await check("Career profile vault rejects missing PIN", async () => {
    const result = assertStatus(await api(`/profile/vault/${vaultProfileId}`), 401);
    assert.equal(result.body.code, "PROFILE_LOCKED");
    assert.equal(result.body.error, "Profile PIN required or invalid");
  });
  await check("Career profile vault rejects incorrect PIN", async () => {
    const result = assertStatus(await api(`/profile/vault/${vaultProfileId}`, {
      headers: { "x-profile-pin-hash": createHash("sha256").update("incorrect-pin").digest("hex") },
    }), 401);
    assert.equal(result.body.code, "PROFILE_LOCKED");
  });
  await check("Career profile vault rejects update without PIN", async () => {
    const updatedProfile = { ...vaultProfile, personal: { ...vaultProfile.personal, headline: "Unauthorized update" } };
    const result = assertStatus(await api(`/profile/vault/${vaultProfileId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedProfile),
    }), 401);
    assert.equal(result.body.code, "PROFILE_LOCKED");
  });
  await check("Career profile vault updates with matching PIN", async () => {
    const updatedProfile = { ...vaultProfile, personal: { ...vaultProfile.personal, headline: "Updated profile headline" } };
    const result = assertStatus(await api(`/profile/vault/${vaultProfileId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-profile-pin-hash": vaultPinHash },
      body: JSON.stringify(updatedProfile),
    }), 200);
    assert.equal(result.body.profile.personal.headline, "Updated profile headline");
  });
  await check("Career profile vault unlocks with matching PIN", async () => {
    const result = assertStatus(await api(`/profile/vault/${vaultProfileId}`, {
      headers: { "x-profile-pin-hash": vaultPinHash },
    }), 200);
    assert.equal(result.body.profile.id, vaultProfileId);
    assert.equal(result.body.profile.personal.headline, "Updated profile headline");
    assert(!JSON.stringify(result.body).includes(vaultPinHash), "Vault response exposed the stored PIN hash");
  });
  await check("Career profile vault requires PIN to delete", async () => {
    const result = assertStatus(await api(`/profile/vault/${vaultProfileId}`, { method: "DELETE" }), 401);
    assert.equal(result.body.code, "PROFILE_LOCKED");
  });
  await check("Career profile vault deletion and cleanup", async () => {
    const deleted = assertStatus(await api(`/profile/vault/${vaultProfileId}`, {
      method: "DELETE",
      headers: { "x-profile-pin-hash": vaultPinHash },
    }), 200);
    assert.equal(deleted.body.deleted, true);
    createdProfileVaults.delete(vaultProfileId);
    assertStatus(await api(`/profile/vault/${vaultProfileId}`), 404);
    activeHttpStatus = 200;
  });

  const twoColumn = await check("Two-column PDF ingestion", async () => uploadPdf("two-column.pdf", twoColumnEntries));
  await check("Two-column X-Ray detection", async () => {
    const result = assertStatus(await api(`/parser-xray/${twoColumn.id}`), 200);
    assert(result.body.parserTraps.some((trap) => trap.type === "column_collision"), "Expected a column_collision trap");
  });

  const marginResume = await check("Header/footer PDF ingestion", async () => uploadPdf("header-footer.pdf", [
    { text: "HEADER CONTACT DETAILS", x: 54, y: 778 },
    { text: "Readable resume body with enough extracted text to pass the low-text check.", y: 560 },
    { text: "FOOTER PAGE DETAILS", x: 54, y: 15 },
  ]));
  await check("Header/footer trap detection", async () => {
    const result = assertStatus(await api(`/parser-xray/${marginResume.id}`), 200);
    assert(result.body.parserTraps.some((trap) => trap.type === "header_footer" || trap.type === "icon_character"));
  });

  const denseResume = await check("Wall-of-text PDF ingestion", async () => uploadPdf("wall-of-text.pdf", [
    { text: "Aarav Sharma | aarav@example.com | Bengaluru", y: 700 },
    { text: "WORK EXPERIENCE", y: 650 },
    ...wallTextLines.map((text, index) => ({ text, y: 620 - index * 12 })),
    { text: "EDUCATION", y: 420 },
    { text: "Bachelor degree in computing and software systems", y: 400 },
  ]));
  await check("Dense text and metric-ratio scan", async () => {
    const result = assertStatus(await api(`/recruiter-scan/${denseResume.id}`), 200);
    assert(result.body.denseParagraphs.length > 0, `Dense paragraph warning was missing: ${JSON.stringify(result.body)}`);
    assert(result.body.quantifiedMetricRatio < 0.2, `Expected low metric ratio, received ${result.body.quantifiedMetricRatio}`);
  });

  const tableDocx = await createTableDocx();
  const docxResume = await check("Table-layout DOCX ingestion", async () => {
    const result = assertStatus(await api("/resumes/upload", {
      method: "POST",
      body: uploadForm("resume", "table-layout.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", tableDocx),
    }), 201);
    createdResumeIds.add(result.body.resume.id);
    return result.body.resume;
  });
  await check("DOCX table-layout X-Ray detection", async () => {
    const result = assertStatus(await api(`/parser-xray/${docxResume.id}`), 200);
    assert(result.body.parserTraps.some((trap) => trap.type === "table_layout"));
  });

  await check("Reject invalid TXT upload", async () => assertStatus(await api("/resumes/upload", {
    method: "POST",
    body: uploadForm("resume", "invalid.txt", "text/plain", Buffer.from("not a resume")),
  }), 400));
  await check("Reject corrupt PDF upload", async () => assertStatus(await api("/resumes/upload", {
    method: "POST",
    body: uploadForm("resume", "corrupt.pdf", "application/pdf", Buffer.from("%PDF-1.4\nnot a valid PDF")),
  }), 422));
  await check("Reject legacy .doc upload", async () => assertStatus(await api("/resumes/upload", {
    method: "POST",
    body: uploadForm("resume", "legacy.doc", "application/msword", Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])),
  }), 422));

  const headerDocx = await Packer.toBuffer(new Document({
    sections: [{
      headers: {
        default: new Header({
          children: [new Paragraph("PRIYA N | header.contact@example.com | +91 98765 43210")],
        }),
      },
      children: [
        new Paragraph("OBJECTIVE"),
        new Paragraph("Fresher software engineer skilled in TypeScript, Node.js, and PostgreSQL."),
        new Paragraph("EDUCATION"),
        new Paragraph("B.Tech Computer Science, Anna University, 2023 - 2027, CGPA: 8.7/10"),
      ],
    }],
  }));
  await check("Extract DOCX Word header contact and fresher education", async () => {
    const form = uploadForm("file", "header-fresher.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", headerDocx);
    form.append("mode", "create");
    const result = assertStatus(await api("/profile/enrich-from-file", { method: "POST", body: form }), 200);
    assert.equal(result.body.profile.personal.email, "header.contact@example.com");
    assert.equal(result.body.profile.personal.phone, "+91 98765 43210");
    assert.equal(result.body.profile.workingStatus.totalExperienceYears, 0);
    assert(result.body.profile.education.length >= 1);
  });
  await check("Missing resume returns 404", async () => assertStatus(await api("/resumes/00000000-0000-4000-8000-000000000000"), 404));

  await check("Lightweight resume summaries", async () => {
    const result = assertStatus(await api("/resumes"), 200);
    assert(Array.isArray(result.body));
    const summary = result.body.find((item) => item.id === clean.id);
    assert(summary, "New resume missing from list");
    assert(!("rawText" in summary) && !("extractedPages" in summary) && !("parserTraps" in summary));
  });
  await check("Original PDF binary download", async () => {
    const result = assertStatus(await api(`/resumes/${clean.id}/file`), 200);
    assert.equal(result.response.headers.get("content-type"), "application/pdf");
    assert(result.buffer.subarray(0, 5).toString("ascii") === "%PDF-");
  });

  const roles = await check("Top-five role matcher and probability", async () => {
    const result = assertStatus(await api(`/role-matcher/${clean.id}/match`, { method: "POST" }), 200);
    assert.equal(result.body.roles.length, 5);
    const backend = result.body.roles.find((role) => role.roleTitle === "Backend Developer");
    assert(backend && backend.matchScore >= 80, `Backend match score was ${backend?.matchScore}`);
    assert(backend.hiringProbability >= 0 && backend.hiringProbability <= 95);
    assert.equal(backend.probabilityDrivers.length, 3);
    return result.body;
  });

  for (const [query, expected] of [
    ["ml", "Machine Learning Engineer"],
    ["ai", "AI / Generative AI Engineer"],
    ["be", "Backend Developer"],
    ["fe", "Frontend Engineer"],
    ["cyber", "Cybersecurity / SOC Analyst"],
    ["sde", "Software Development Engineer"],
  ]) {
    await check(`Role suggestion ${query}`, async () => {
      const result = assertStatus(await api(`/role-matcher/suggest?q=${encodeURIComponent(query)}`), 200);
      assert(result.body.suggestions.some((suggestion) => suggestion.title === expected), `Expected ${expected}`);
    });
  }

  for (const [query, expected] of [
    ["ml", "Machine Learning Engineer"],
    ["Machine Learning", "Machine Learning Engineer"],
    ["ai", "AI / Generative AI Engineer"],
    ["Embedded Robotics Engineer", "Embedded Robotics Engineer"],
  ]) {
    await check(`Dream-job gap: ${query}`, async () => {
      const result = assertStatus(await api(`/role-matcher/${clean.id}/dream-job`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetRole: query,
          ...(query === "Embedded Robotics Engineer" ? { jobDescription: "Build robotics systems with embedded C++, Python, Linux, and AWS." } : {}),
        }),
      }), 200);
      assert.equal(result.body.targetRole, expected);
      assert(result.body.realtimeRequiredSkills.core.length > 0);
      assert(Array.isArray(result.body.realtimeRequiredSkills.trendingInDemand));
      assert(Array.isArray(result.body.realtimeRequiredSkills.niceToHave));
      assert(result.body.hiringProbability >= 0 && result.body.hiringProbability <= 95);
      assert(result.body.upgradeSteps.length > 0 || result.body.matchedSkills.length > 0, "Guidance was empty");
      if (result.body.matchedSkills.length > 0) assert(result.body.readinessScore > 0);
    });
  }

  const scoreBefore = await check("Baseline ATS score simulation", async () => {
    const result = assertStatus(await api(`/resumes/${clean.id}/simulate-score`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetRole: "Backend Developer" }),
    }), 200);
    return result.body;
  });
  const scoreAfter = await check("Simulation improves score and probability", async () => {
    const result = assertStatus(await api(`/resumes/${clean.id}/simulate-score`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetRole: "Backend Developer",
        skills: [...clean.parsedProfile.skills, "Apache Kafka", "OpenTelemetry", "Kubernetes", "AWS"],
        bullets: [
          ...clean.parsedProfile.experience.flatMap((entry) => entry.bullets),
          "Reduced API latency by 35% across 120,000 monthly requests through optimized caching.",
        ],
      }),
    }), 200);
    assert(result.body.score > scoreBefore.score, `ATS score did not increase: ${scoreBefore.score} -> ${result.body.score}`);
    assert(result.body.hiringProbability > scoreBefore.hiringProbability, `Shortlist probability did not increase: ${scoreBefore.hiringProbability} -> ${result.body.hiringProbability}`);
    return result.body;
  });
  assert(scoreAfter.score > scoreBefore.score);
  assert(roles.roles.length === 5);

  await check("Generate 3-7 day skill projects", async () => {
    const result = assertStatus(await api(`/skill-projects/${clean.id}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetRole: "Backend Developer", missingSkills: ["Apache Kafka", "OpenTelemetry"] }),
    }), 200);
    assert(result.body.projects.length >= 2);
    for (const project of result.body.projects) {
      assert(project.durationDays >= 3 && project.durationDays <= 7);
      assert(project.dailyMilestones.length >= 3);
      assert(project.draftBullet.length > 10);
    }
  });
  await check("List saved skill projects", async () => {
    const result = assertStatus(await api(`/skill-projects/${clean.id}`), 200);
    assert(result.body.projects.length >= 2);
  });

  await check("Truth-locked bullet rewriting", async () => {
    const result = assertStatus(await api(`/bullet-rewriter/${clean.id}/rewrite`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jobDescription: "Build scalable backend APIs using Node.js, PostgreSQL, and observability practices.",
        bullets: [zeroMetricBullet, metricBullet],
      }),
    }), 200);
    assert.equal(result.body.rewrites.length, 2);
    const zeroMetric = result.body.rewrites[0];
    assert(zeroMetric.placeholders.some((placeholder) => /^\[add .+\]$/iu.test(placeholder)), "Zero-metric bullet lacks an explicit placeholder");
    const metrics = (value) => value.replace(/\[add [^\]]+\]/giu, "").match(/\d+(?:[,.]\d+)*(?:\.\d+)?%?/gu) ?? [];
    assert.deepEqual(metrics(zeroMetric.rewrittenBullet), metrics(zeroMetric.originalBullet), "Zero-metric rewrite fabricated numeric facts");
    const quantified = result.body.rewrites[1];
    assert.deepEqual(metrics(quantified.rewrittenBullet), metrics(metricBullet), "Quantified rewrite changed or fabricated numeric facts");
  });

  const interview = await check("Start six-question stress interview", async () => {
    const result = assertStatus(await api(`/stress-interview/${clean.id}/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetRole: "Backend Developer" }),
    }), 200);
    assert.equal(result.body.questions.length, 6);
    assert(result.body.questions.every((question) => question.claim && question.question));
    return result.body;
  });
  await check("Evaluate shallow and detailed answers", async () => {
    const result = assertStatus(await api(`/stress-interview/${clean.id}/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: interview.sessionId,
        answers: [
          { questionId: interview.questions[0].questionId, answer: "I did it myself." },
          { questionId: interview.questions[1].questionId, answer: "I designed the API, measured p95 latency, tested database query plans, and reviewed tradeoffs using production telemetry." },
        ],
      }),
    }), 200);
    assert(result.body.evaluations[0].technicalDepthScore < result.body.evaluations[1].technicalDepthScore);
    assert(["red_flag", "needs_depth"].includes(result.body.evaluations[0].defensibility));
  });

  await check("OCR certificate and award image scan", async () => {
    const result = assertStatus(await api("/creator/scan-image", {
      method: "POST",
      body: uploadForm("image", "certificate.png", "image/png", await makeCertificatePng()),
    }), 200);
    assert(result.body.extractedText.trim().length > 15, "OCR extracted no readable text");
    assert(Object.keys(result.body.suggestedPatch).length > 0, "OCR returned no structured field suggestions");
    assert(result.body.suggestedPatch.certifications?.length || result.body.suggestedPatch.achievements?.length, "OCR did not map the certificate/award");
    return result.body;
  });
  await check("Creator scanner extracts PDF and DOCX documents", async () => {
    const pdfResult = assertStatus(await api("/creator/scan-image", {
      method: "POST",
      body: uploadForm("image", "creator-scan.pdf", "application/pdf", buildPdf(cleanPdfEntries)),
    }), 200);
    assert(pdfResult.body.extractedText.includes("TypeScript"));
    const docxResult = assertStatus(await api("/creator/scan-image", {
      method: "POST",
      body: uploadForm("image", "creator-scan.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docxSample),
    }), 200);
    assert(docxResult.body.extractedText.includes("TypeScript"));
    assert(Object.keys(docxResult.body.suggestedPatch).length > 0);
  });
  await check("Reject unsupported creator scan upload", async () => assertStatus(await api("/creator/scan-image", {
    method: "POST",
    body: uploadForm("image", "not-image.txt", "text/plain", Buffer.from("not an image")),
  }), 400));

  for (const url of ["http://127.0.0.1:5101", "http://localhost:3001", "http://169.254.169.254"]) {
    await check(`Block private portfolio URL ${new URL(url).hostname}`, async () => assertStatus(await api("/creator/scan-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    }), 400));
  }
  await check("Reject non-HTTP portfolio protocol", async () => assertStatus(await api("/creator/scan-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: "file:///etc/passwd" }),
  }), 400));

  const draft = makeDraft();
  for (const format of ["pdf", "docx"]) {
    await check(`Export ATS-clean ${format.toUpperCase()}`, async () => {
      const result = await api("/creator/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft, format }),
      });
      assert.equal(result.response.status, 200, result.buffer.toString("utf8").slice(0, 200));
      assert(result.buffer.length > 100, "Export response was empty");
      assert.equal(result.response.headers.get("content-disposition"), `attachment; filename="resume.${format}"`);
      assert.equal(result.buffer.subarray(0, format === "pdf" ? 5 : 2).toString("ascii"), format === "pdf" ? "%PDF-" : "PK");
    });
  }

  const created = await check("Save creator draft and analyze", async () => {
    const result = assertStatus(await api("/creator/save-and-analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ draft }),
    }), 201);
    createdResumeIds.add(result.body.resume.id);
    return result.body.resume;
  });
  await check("Creator PDF parser-trap and ATS certification", async () => {
    const result = assertStatus(await api(`/parser-xray/${created.id}`), 200);
    assert.equal(result.body.parserTraps.length, 0, JSON.stringify(result.body.parserTraps));
    assert(result.body.atsParsabilityScore >= 85, `Creator resume ATS score ${result.body.atsParsabilityScore}`);
  });

  await check("Five concurrent read and simulation requests", async () => {
    const operations = [
      api("/resumes"),
      api(`/parser-xray/${clean.id}`),
      api(`/recruiter-scan/${clean.id}`),
      api(`/resumes/${clean.id}/simulate-score`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetRole: "Backend Developer" }),
      }),
      api(`/resumes/${created.id}/simulate-score`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetRole: "Backend Developer" }),
      }),
    ];
    const results = await Promise.all(operations);
    assert(results.every((result) => result.response.status === 200), `Concurrent status codes: ${results.map((result) => result.response.status).join(", ")}`);
  });

  await check("Five concurrent role-analysis writes", async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () =>
      api(`/role-matcher/${clean.id}/match`, { method: "POST" }),
    ));
    assert(results.every((result) => result.response.status === 200), `Concurrent write status codes: ${results.map((result) => result.response.status).join(", ")}`);
  });
}

async function cleanupAndVerifyPersistence() {
  if (createdProfileVaults.size) {
    const started = performance.now();
    try {
      const results = await Promise.all([...createdProfileVaults].map(([id, pinHash]) =>
        api(`/profile/vault/${id}`, {
          method: "DELETE",
          headers: { "x-profile-pin-hash": pinHash },
        }),
      ));
      const invalid = results.filter((result) => ![200, 404].includes(result.response.status));
      assert.equal(invalid.length, 0, `Could not delete ${invalid.length} test career profile(s)`);
      createdProfileVaults.clear();
      report.push({ name: "Delete test career profile vault records", status: 200, ms: performance.now() - started, passed: true });
    } catch (error) {
      report.push({ name: "Delete test career profile vault records", status: 500, ms: performance.now() - started, passed: false });
      failure ??= error;
    }
  }

  if (createdResumeIds.size) {
    const started = performance.now();
    activeHttpStatus = "—";
    try {
      const ids = [...createdResumeIds];
      const results = await Promise.all(ids.map((id) => api(`/resumes/${id}`, { method: "DELETE" })));
      const invalid = results.filter((result) => result.response.status !== 200);
      activeHttpStatus = invalid.length ? invalid[0].response.status : 200;
      assert.equal(invalid.length, 0, `Could not delete ${invalid.length} test resume(s)`);
      report.push({ name: `Delete ${ids.length} test resumes`, status: activeHttpStatus, ms: performance.now() - started, passed: true });
    } catch (error) {
      report.push({ name: "Delete test resumes", status: activeHttpStatus, ms: performance.now() - started, passed: false });
      failure ??= error;
    }
  }

  if (baseline && baseline.databaseMode === "local") {
    const started = performance.now();
    try {
      const after = await takeLocalSnapshot();
      const beforeResumeIds = baseline.local.database.resumes.map((resume) => resume.id).sort();
      const afterResumeIds = after.database.resumes.map((resume) => resume.id).sort();
      assert.deepEqual(afterResumeIds, beforeResumeIds, "Local resume records differ from the pre-test snapshot");
      assert.deepEqual(after.files, baseline.local.files, "Local resume files differ from the pre-test snapshot");
      assert.deepEqual(after.profiles, baseline.local.profiles, "Local career profile vault records differ from the pre-test snapshot");
      assert.equal(after.profilesFileExists, baseline.local.profilesFileExists, "Local career profile store file existence changed");
      const liveIds = new Set(afterResumeIds);
      for (const table of ["role_analyses", "skill_projects", "bullet_rewrites", "interview_sessions"]) {
        assert(after.database[table].every((record) => liveIds.has(record.resumeId)), `${table} contains an orphaned module record`);
      }
      const referencedFiles = new Set(after.database.resumes.map((resume) => resume.storagePath));
      assert(after.files.every((file) => referencedFiles.has(file)), "An orphaned local binary remains");
      assert(after.database.resumes.every((resume) => after.files.includes(resume.storagePath)), "A local resume record is missing its binary");
      if (!baseline.local.databaseExists) await rm(path.join(dataDirectory, "database.json"), { force: true });
      if (!baseline.local.filesDirectoryExists) {
        try {
          await rmdir(filesDirectory);
        } catch (error) {
          if (error?.code !== "ENOENT") throw error;
        }
        if (!baseline.local.profilesFileExists) {
          await rm(path.join(dataDirectory, "profiles.json"), { force: true });
        }
      }
      report.push({ name: "Local DB, module, and file integrity", status: 200, ms: performance.now() - started, passed: true });
    } catch (error) {
      report.push({ name: "Local DB, module, and file integrity", status: 500, ms: performance.now() - started, passed: false });
      failure ??= error;
    }
  }
}

function printReport() {
  const widths = { name: 52, status: 8, ms: 12, result: 8 };
  const line = `+${"-".repeat(widths.name + 2)}+${"-".repeat(widths.status + 2)}+${"-".repeat(widths.ms + 2)}+${"-".repeat(widths.result + 2)}+`;
  const formatRow = (name, status, ms, result) =>
    `| ${name.slice(0, widths.name).padEnd(widths.name)} | ${String(status).padEnd(widths.status)} | ${(ms === "Latency" ? ms : `${Number(ms).toFixed(1)} ms`).padStart(widths.ms)} | ${result.padEnd(widths.result)} |`;
  console.log("\nBackend verification performance and pass/fail summary");
  console.log(line);
  console.log(formatRow("Test", "HTTP", "Latency", "Result"));
  console.log(line);
  for (const row of report) console.log(formatRow(row.name, row.status, row.ms, row.passed ? "PASS" : "FAIL"));
  console.log(line);
  console.log(`${report.filter((row) => row.passed).length}/${report.length} checks passed; total ${report.reduce((sum, row) => sum + row.ms, 0).toFixed(1)} ms.`);
  if (failure) console.error(`\nVERIFICATION FAILED: ${failure instanceof Error ? failure.message : String(failure)}`);
}

try {
  const healthResponse = await check("Backend availability (existing or auto-start)", async () => {
    const existing = await probeHealth(apiBase);
    if (forceExternalServer) {
      if (existing?.body.databaseMode === "local") {
        activeHttpStatus = existing.response.status;
        return existing;
      }
      if (existing?.body.databaseMode === "supabase") {
        throw new Error("Refusing to run destructive verification against a live Supabase-backed server.");
      }
      throw new Error(`No healthy local external backend at ${apiBase}. Start one or unset VERIFY_FORCE_EXTERNAL.`);
    }
    const started = await startIsolatedBackend();
    activeHttpStatus = started.response.status;
    return started;
  });
  assert.equal(healthResponse.body?.databaseMode, "local", "Verification must only run against isolated local storage.");
  baseline = {
    databaseMode: healthResponse.body?.databaseMode,
    local: healthResponse.body?.databaseMode === "local" ? await takeLocalSnapshot() : null,
  };
  await runVerification();
} catch (error) {
  failure = error;
} finally {
  await cleanupAndVerifyPersistence();
  await stopIsolatedBackend();
  printReport();
}

if (failure || report.some((row) => !row.passed)) process.exitCode = 1;
