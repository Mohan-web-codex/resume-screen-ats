import assert from "node:assert/strict";
import test from "node:test";
import { parseResumeProfile } from "./profileParser.js";

test("strips trailing resume section labels from the extracted name", () => {
  const profile = parseResumeProfile("Avery Chen PROFILE SUMMARY\navery@example.com");
  assert.equal(profile.contact.name, "Avery Chen");
});

test("does not classify project bullets as education and ignores bare headings", () => {
  const profile = parseResumeProfile([
    "Avery Chen",
    "PROJECTS",
    "- Built a campus event platform using TypeScript and PostgreSQL.",
    "EDUCATION",
    "Bachelor of Science, Lakeview College",
    "CERTIFICATIONS",
    "ACHIEVEMENTS",
    "SKILLS",
  ].join("\n"));

  assert.deepEqual(profile.education.map((entry) => entry.institution), ["Bachelor of Science, Lakeview College"]);
  assert.equal(profile.projects.some((project) => project.name === "CERTIFICATIONS" || project.name === "ACHIEVEMENTS" || project.name === "SKILLS"), false);
});

test("extracts international phone, ALL CAPS pipe name, CGPA, and diverse date ranges", () => {
  const profile = parseResumeProfile([
    "MOHANA PRIYAN B | AI/ML Engineer",
    "Chennai, India | +91 98765 43210 | mohana@example.com",
    "OBJECTIVE",
    "Final-year student building resilient machine learning pipelines and TypeScript APIs.",
    "INTERNSHIPS",
    "ML Intern at Northstar Labs | Jan 2024 - Present",
    "• Built Python inference pipelines and Docker services.",
    "Research Intern at CloudGrid | Aug '22 - May '23",
    "• Automated evaluation benchmarks using PostgreSQL.",
    "ACADEMIC PROJECTS",
    "Smart Resume Screener",
    "• Implemented FastAPI and React scoring dashboard.",
    "EDUCATION",
    "B.Tech Computer Science, Anna University, Chennai | 2023 - 2027 | CGPA: 8.7/10 | 92.4%",
  ].join("\n"));

  assert.equal(profile.contact.name, "MOHANA PRIYAN B");
  assert.equal(profile.contact.email, "mohana@example.com");
  assert.equal(profile.contact.phone, "+91 98765 43210");
  assert.match(profile.contact.location ?? "", /Chennai, India/i);
  assert.equal(profile.experience.length, 2);
  assert.equal(profile.experience[0]?.dates, "Jan 2024 - Present");
  assert.equal(profile.experience[1]?.dates, "Aug '22 - May '23");
  assert.equal(profile.projects.length, 1);
  assert.equal(profile.education.length, 1);
  assert.match(profile.education[0]?.qualification ?? "", /B\.Tech/i);
  assert.match(profile.education[0]?.qualification ?? "", /8\.7\/10/i);
  assert.equal(profile.education[0]?.dates, "2023 - 2027");
});

test("sanitizes stray question-mark and PUA bullet artifacts in contact and summary lines", () => {
  const profile = parseResumeProfile(`
ROHAN VERMA
? rohan.verma@example.com ? +91 9876543210
? SUMMARY
\uFFFD Full-stack developer building reliable web platforms.
`);
  assert.equal(profile.contact.email, "rohan.verma@example.com");
  assert.ok(!profile.summary.includes("?"));
  assert.ok(!profile.summary.includes("\uFFFD"));
  assert.ok(profile.summary.includes("Full-stack developer"));
});
