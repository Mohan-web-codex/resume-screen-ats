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
