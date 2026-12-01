export const roleSkills: Record<string, string[]> = {
  "Frontend Developer": ["JavaScript", "TypeScript", "React", "CSS", "HTML", "Next.js", "Accessibility"],
  "Backend Developer": ["Node.js", "TypeScript", "REST APIs", "SQL", "PostgreSQL", "Docker", "Authentication"],
  "Full-Stack Developer": ["JavaScript", "TypeScript", "React", "Node.js", "SQL", "REST APIs", "Git"],
  "Data Analyst": ["SQL", "Python", "Excel", "Data visualization", "Statistics", "Tableau", "Power BI"],
  "Product Manager": ["Product strategy", "Roadmapping", "Analytics", "Communication", "User research", "Agile"],
  "UX Designer": ["Figma", "User research", "Prototyping", "Accessibility", "Interaction design", "Usability testing"],
  "DevOps Engineer": ["Linux", "Docker", "Kubernetes", "AWS", "CI/CD", "Terraform", "Monitoring"],
  "Machine Learning Engineer": ["Python", "Machine learning", "PyTorch", "SQL", "Data pipelines", "Statistics", "Model evaluation"],
};

export function matchingSkills(candidate: string[], desired: string[]): string[] {
  const normalized = new Set(candidate.map((skill) => skill.toLowerCase()));
  return desired.filter((skill) => normalized.has(skill.toLowerCase()));
}

export function inferSkillsFromText(text: string): string[] {
  const known = Array.from(new Set(Object.values(roleSkills).flat()));
  return known.filter((skill) => new RegExp(`(^|[^a-z0-9])${skill.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}([^a-z0-9]|$)`, "iu").test(text));
}
