import { extractCanonicalSkills, normalizeSkillKey } from "./skillTaxonomy.js";

export interface RoleDefinition {
  title: string;
  aliases: string[];
  coreSkills: string[];
  trendingInDemand: string[];
  niceToHave: string[];
}

export const roleCatalog: RoleDefinition[] = [
  {
    title: "Machine Learning Engineer",
    aliases: ["ml", "ml eng", "ml engineer", "machine learning", "machine learning engineer"],
    coreSkills: ["Python", "Machine Learning", "SQL", "Statistics", "PyTorch", "Data pipelines"],
    trendingInDemand: ["MLOps", "Generative AI", "RAG", "Vector Databases"],
    niceToHave: ["Docker", "Kubernetes", "AWS", "TensorFlow"],
  },
  {
    title: "AI / Generative AI Engineer",
    aliases: ["ai", "genai", "gen ai", "llm", "llms", "ai engineer", "generative ai engineer"],
    coreSkills: ["Python", "Generative AI", "Large Language Models", "RAG", "REST APIs"],
    trendingInDemand: ["Agentic AI", "Vector Databases", "Prompt Engineering", "OpenTelemetry"],
    niceToHave: ["Node.js", "Docker", "AWS", "Machine Learning"],
  },
  {
    title: "Backend Developer",
    aliases: ["be", "backend", "back end", "backend developer", "backend engineer", "server side engineer"],
    coreSkills: ["Node.js", "TypeScript", "REST APIs", "PostgreSQL", "SQL", "Docker"],
    trendingInDemand: ["OpenTelemetry", "Kubernetes", "AWS", "Apache Kafka"],
    niceToHave: ["GraphQL", "Redis", "Authentication", "Terraform"],
  },
  {
    title: "Frontend Engineer",
    aliases: ["fe", "frontend", "front end", "front-end", "ui", "frontend engineer", "frontend developer"],
    coreSkills: ["JavaScript", "TypeScript", "React", "HTML", "CSS", "Accessibility"],
    trendingInDemand: ["Next.js", "Playwright", "Web performance", "Design systems"],
    niceToHave: ["GraphQL", "Node.js", "Figma", "React Native"],
  },
  {
    title: "Full-Stack Developer",
    aliases: ["fs", "fullstack", "full stack", "full-stack", "mern", "full stack developer"],
    coreSkills: ["JavaScript", "TypeScript", "React", "Node.js", "REST APIs", "SQL"],
    trendingInDemand: ["Next.js", "Docker", "AWS", "Playwright"],
    niceToHave: ["MongoDB", "PostgreSQL", "GraphQL", "Kubernetes"],
  },
  {
    title: "Data Scientist",
    aliases: ["ds", "data science", "data scientist"],
    coreSkills: ["Python", "Statistics", "Machine Learning", "SQL", "Data Analysis"],
    trendingInDemand: ["Generative AI", "RAG", "MLOps", "Apache Spark"],
    niceToHave: ["PyTorch", "Tableau", "Pandas", "AWS"],
  },
  {
    title: "Data Analyst",
    aliases: ["da", "analyst", "data analyst", "business data analyst"],
    coreSkills: ["SQL", "Python", "Excel", "Data Analysis", "Data Visualization"],
    trendingInDemand: ["Power BI", "Tableau", "Generative AI", "Apache Spark"],
    niceToHave: ["Statistics", "Airflow", "AWS", "Product Management"],
  },
  {
    title: "DevOps / Cloud Engineer",
    aliases: ["devops", "sre", "cloud", "cloud engineer", "devops engineer", "site reliability engineer"],
    coreSkills: ["Linux", "Docker", "Kubernetes", "AWS", "CI/CD", "Terraform"],
    trendingInDemand: ["OpenTelemetry", "Platform Engineering", "GitOps", "FinOps"],
    niceToHave: ["Prometheus", "Grafana", "Python", "Azure"],
  },
  {
    title: "Cybersecurity / SOC Analyst",
    aliases: ["cyber", "soc", "sec", "security analyst", "cybersecurity", "soc analyst"],
    coreSkills: ["Cybersecurity", "SIEM", "Incident Response", "Networking", "Linux"],
    trendingInDemand: ["Cloud Security", "AI Security", "Threat Hunting", "Zero Trust"],
    niceToHave: ["OWASP", "Python", "Penetration Testing", "AWS"],
  },
  {
    title: "Software Development Engineer",
    aliases: ["sde", "swe", "software engineer", "software development engineer", "software developer"],
    coreSkills: ["Java", "Python", "Data Structures", "Algorithms", "SQL", "Git"],
    trendingInDemand: ["Generative AI", "Docker", "Kubernetes", "OpenTelemetry"],
    niceToHave: ["TypeScript", "REST APIs", "AWS", "Testing"],
  },
  {
    title: "Data Engineer",
    aliases: ["data engineer", "big data engineer"],
    coreSkills: ["Python", "SQL", "Apache Spark", "Apache Kafka", "Airflow", "Data pipelines"],
    trendingInDemand: ["Lakehouse", "dbt", "Data governance", "Cloud data platforms"],
    niceToHave: ["AWS", "Docker", "PostgreSQL", "Machine Learning"],
  },
  {
    title: "Analytics Engineer",
    aliases: ["analytics engineer", "bi engineer"],
    coreSkills: ["SQL", "Data Analysis", "Data Visualization", "dbt", "Data modeling"],
    trendingInDemand: ["Data governance", "Semantic layer", "Generative AI", "Cloud data platforms"],
    niceToHave: ["Python", "Tableau", "Power BI", "Airflow"],
  },
  {
    title: "Product Manager",
    aliases: ["pm", "product manager", "technical product manager"],
    coreSkills: ["Product Management", "Product strategy", "Roadmapping", "User Research", "Analytics"],
    trendingInDemand: ["AI product strategy", "Experimentation", "Product analytics", "Responsible AI"],
    niceToHave: ["Agile", "SQL", "Figma", "Communication"],
  },
  {
    title: "Product Analyst",
    aliases: ["product analyst", "product data analyst"],
    coreSkills: ["SQL", "Product analytics", "Data Analysis", "Statistics", "Experimentation"],
    trendingInDemand: ["Generative AI", "Data storytelling", "Causal inference", "Feature adoption"],
    niceToHave: ["Python", "Tableau", "Power BI", "Product Management"],
  },
  {
    title: "UX / Product Designer",
    aliases: ["ux", "ui ux", "ux designer", "product designer", "user experience designer"],
    coreSkills: ["Figma", "User Research", "Prototyping", "Accessibility", "Interaction design"],
    trendingInDemand: ["AI product design", "Design systems", "Inclusive design", "Usability testing"],
    niceToHave: ["HTML", "CSS", "Product Management", "Analytics"],
  },
  {
    title: "Android Developer",
    aliases: ["android", "android developer", "android engineer"],
    coreSkills: ["Kotlin", "Java", "Android SDK", "Mobile development", "REST APIs"],
    trendingInDemand: ["Jetpack Compose", "Mobile security", "Offline-first architecture", "Kotlin Multiplatform"],
    niceToHave: ["Firebase", "Testing", "CI/CD", "Git"],
  },
  {
    title: "iOS Developer",
    aliases: ["ios", "ios developer", "ios engineer"],
    coreSkills: ["Swift", "iOS", "Mobile development", "REST APIs", "Testing"],
    trendingInDemand: ["SwiftUI", "Mobile security", "Accessibility", "AI on device"],
    niceToHave: ["CI/CD", "Git", "Figma", "Firebase"],
  },
  {
    title: "Mobile Application Developer",
    aliases: ["mobile", "mobile developer", "mobile engineer", "react native developer"],
    coreSkills: ["React Native", "JavaScript", "TypeScript", "Mobile development", "REST APIs"],
    trendingInDemand: ["Expo", "Mobile security", "Offline-first architecture", "Accessibility"],
    niceToHave: ["Kotlin", "Swift", "Firebase", "Testing"],
  },
  {
    title: "QA Automation Engineer",
    aliases: ["qa", "qa automation", "test automation engineer", "automation tester"],
    coreSkills: ["Testing", "Playwright", "Selenium", "JavaScript", "CI/CD"],
    trendingInDemand: ["AI-assisted testing", "Contract testing", "Accessibility", "Observability"],
    niceToHave: ["Python", "Docker", "Jest", "Agile"],
  },
  {
    title: "Security Engineer",
    aliases: ["security engineer", "application security engineer", "appsec"],
    coreSkills: ["Cybersecurity", "OWASP", "Cloud Security", "Linux", "Networking"],
    trendingInDemand: ["AI Security", "Threat modeling", "Zero Trust", "Software supply chain security"],
    niceToHave: ["Python", "Kubernetes", "Penetration Testing", "AWS"],
  },
  {
    title: "Site Reliability Engineer",
    aliases: ["site reliability", "site reliability engineer", "reliability engineer"],
    coreSkills: ["Linux", "Kubernetes", "Prometheus", "Grafana", "Incident Response"],
    trendingInDemand: ["OpenTelemetry", "Platform Engineering", "SLOs", "FinOps"],
    niceToHave: ["Python", "Terraform", "AWS", "CI/CD"],
  },
  {
    title: "Platform Engineer",
    aliases: ["platform", "platform engineer", "internal developer platform engineer"],
    coreSkills: ["Kubernetes", "Docker", "Terraform", "CI/CD", "Linux"],
    trendingInDemand: ["Platform Engineering", "Backstage", "GitOps", "OpenTelemetry"],
    niceToHave: ["AWS", "Go", "Prometheus", "Grafana"],
  },
  {
    title: "Cloud Architect",
    aliases: ["cloud architect", "solutions architect", "aws architect"],
    coreSkills: ["AWS", "Azure", "Google Cloud", "Networking", "Terraform"],
    trendingInDemand: ["Cloud Security", "FinOps", "Platform Engineering", "Generative AI"],
    niceToHave: ["Kubernetes", "Docker", "Linux", "CI/CD"],
  },
  {
    title: "Database Administrator",
    aliases: ["dba", "database administrator", "database engineer"],
    coreSkills: ["SQL", "PostgreSQL", "MySQL", "Database administration", "Linux"],
    trendingInDemand: ["Database reliability", "Cloud databases", "Data governance", "Performance tuning"],
    niceToHave: ["AWS", "Redis", "MongoDB", "Terraform"],
  },
  {
    title: "Network Engineer",
    aliases: ["network engineer", "network administrator"],
    coreSkills: ["Networking", "Linux", "Cybersecurity", "Cloud networking", "Troubleshooting"],
    trendingInDemand: ["Zero Trust", "Cloud Security", "Network automation", "SASE"],
    niceToHave: ["Python", "AWS", "Azure", "Terraform"],
  },
  {
    title: "Business Analyst",
    aliases: ["business analyst", "ba", "systems analyst"],
    coreSkills: ["Requirements analysis", "Communication", "Data Analysis", "Process mapping", "SQL"],
    trendingInDemand: ["AI workflow design", "Data storytelling", "Product analytics", "Automation"],
    niceToHave: ["Agile", "Excel", "Power BI", "User Research"],
  },
  {
    title: "Technical Program Manager",
    aliases: ["tpm", "technical program manager", "technical project manager"],
    coreSkills: ["Program management", "Communication", "Roadmapping", "Agile", "Risk management"],
    trendingInDemand: ["AI governance", "Platform delivery", "Cloud modernization", "Metrics"],
    niceToHave: ["SQL", "Product Management", "AWS", "Jira"],
  },
  {
    title: "Blockchain Developer",
    aliases: ["blockchain", "web3", "blockchain developer", "smart contract developer"],
    coreSkills: ["Solidity", "Smart contracts", "JavaScript", "Cryptography", "Testing"],
    trendingInDemand: ["Zero-knowledge proofs", "Account abstraction", "Smart contract security", "Layer 2"],
    niceToHave: ["TypeScript", "Ethereum", "Python", "Cybersecurity"],
  },
  {
    title: "Embedded Systems Engineer",
    aliases: ["embedded", "embedded engineer", "embedded systems engineer", "firmware engineer"],
    coreSkills: ["C", "C++", "Linux", "Embedded systems", "Networking"],
    trendingInDemand: ["Edge AI", "IoT security", "Real-time systems", "OTA updates"],
    niceToHave: ["Python", "Rust", "Testing", "Cybersecurity"],
  },
];

function normalizeRoleQuery(value: string): string {
  return value.toLowerCase().replace(/&/gu, " and ").replace(/[^a-z0-9]+/gu, " ").trim().replace(/\s+/gu, " ");
}

function levenshtein(left: string, right: string): number {
  const row = Array.from({ length: right.length + 1 }, (_value, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + Number(left[i - 1] !== right[j - 1]));
      previous = current;
    }
  }
  return row[right.length];
}

function matchScore(query: string, alias: string): number {
  if (query === alias) return 1;
  if (alias.includes(query) || query.includes(alias)) return 0.88;
  const queryTokens = new Set(query.split(" "));
  const aliasTokens = alias.split(" ");
  const overlap = aliasTokens.filter((token) => queryTokens.has(token)).length / Math.max(queryTokens.size, aliasTokens.length);
  const edit = 1 - levenshtein(query, alias) / Math.max(query.length, alias.length, 1);
  return Math.max(overlap * 0.82, edit * 0.76);
}

export function searchRoles(query: string, limit = 8): { role: RoleDefinition; score: number }[] {
  const normalized = normalizeRoleQuery(query);
  if (!normalized) return [];
  return roleCatalog
    .map((role) => ({
      role,
      score: Math.max(...[role.title, ...role.aliases].map((alias) => matchScore(normalized, normalizeRoleQuery(alias)))),
    }))
    .filter((match) => match.score >= 0.34)
    .sort((a, b) => b.score - a.score || a.role.title.localeCompare(b.role.title))
    .slice(0, limit);
}

export function resolveRole(query: string): RoleDefinition | undefined {
  const normalized = normalizeRoleQuery(query);
  const exact = roleCatalog.find((role) =>
    [role.title, ...role.aliases].some((alias) => normalizeRoleQuery(alias) === normalized),
  );
  if (exact) return exact;
  const best = searchRoles(query, 1)[0];
  if (!best || best.score < 0.68) return undefined;
  const queryTokens = new Set(normalized.split(" "));
  const relatedAlias = [best.role.title, ...best.role.aliases].some((alias) => {
    const candidate = normalizeRoleQuery(alias);
    const aliasTokens = new Set(candidate.split(" "));
    const overlap = Array.from(aliasTokens).filter((token) => queryTokens.has(token)).length / queryTokens.size;
    return candidate.startsWith(normalized) || normalized.startsWith(candidate) || overlap >= 0.66;
  });
  return relatedAlias ? best.role : undefined;
}

export function requiredSkillsForCustomRole(role: string, jobDescription = ""): RoleDefinition {
  const phrase = `${role} ${jobDescription}`.trim();
  const tokens = phrase.match(/[A-Za-z][A-Za-z+#.-]{2,}/gu) ?? [];
  const stopWords = new Set(["the", "and", "for", "with", "from", "this", "that", "role", "engineer", "developer", "senior", "junior", "years", "experience", "required", "preferred", "skills", "seeking", "responsible", "including", "strong", "knowledge"]);
  const inferred = Array.from(new Set(tokens.filter((token) => !stopWords.has(token.toLowerCase()))).values()).slice(0, 12);
  const knownSkills = extractCanonicalSkills(phrase);
  const coreSkills = Array.from(new Set([...knownSkills, ...inferred])).slice(0, 15);
  return {
    title: role.trim(),
    aliases: [],
    coreSkills: coreSkills.length ? coreSkills : [role.trim()],
    trendingInDemand: [],
    niceToHave: [],
  };
}

export function canonicalSkillIntersection(candidate: string[], desired: string[]): string[] {
  const candidateKeys = new Set(candidate.map((skill) => normalizeSkillKey(skill)));
  return desired.filter((skill) => candidateKeys.has(normalizeSkillKey(skill)));
}
