interface SkillDefinition {
  canonical: string;
  aliases: string[];
}

const skillDefinitions: SkillDefinition[] = [
  { canonical: "TypeScript", aliases: ["ts", "typescript"] },
  { canonical: "JavaScript", aliases: ["js", "javascript", "javascript es2023", "ecmascript"] },
  { canonical: "Python", aliases: ["py", "python3", "python"] },
  { canonical: "Java", aliases: ["java"] },
  { canonical: "C++", aliases: ["c++", "cpp"] },
  { canonical: "C", aliases: ["c"] },
  { canonical: "C#", aliases: ["c#", "csharp"] },
  { canonical: "Go", aliases: ["golang", "go"] },
  { canonical: "Rust", aliases: ["rust"] },
  { canonical: "Kotlin", aliases: ["kotlin"] },
  { canonical: "Swift", aliases: ["swift"] },
  { canonical: "PHP", aliases: ["php"] },
  { canonical: "Ruby", aliases: ["ruby"] },
  { canonical: "Scala", aliases: ["scala"] },
  { canonical: "SQL", aliases: ["sql"] },
  { canonical: "HTML", aliases: ["html", "html5"] },
  { canonical: "CSS", aliases: ["css", "css3"] },
  { canonical: "React", aliases: ["react", "react 19"] },
  { canonical: "Next.js", aliases: ["next", "nextjs", "next.js"] },
  { canonical: "Angular", aliases: ["angular"] },
  { canonical: "Vue.js", aliases: ["vue", "vuejs", "vue.js"] },
  { canonical: "Svelte", aliases: ["svelte"] },
  { canonical: "React Native", aliases: ["react native"] },
  { canonical: "Node.js", aliases: ["node", "nodejs", "node.js"] },
  { canonical: "Express.js", aliases: ["express", "expressjs", "express.js"] },
  { canonical: "REST APIs", aliases: ["rest", "rest api", "rest apis", "restful api", "restful apis"] },
  { canonical: "GraphQL", aliases: ["graphql"] },
  { canonical: "gRPC", aliases: ["grpc"] },
  { canonical: "Microservices", aliases: ["microservice", "microservices"] },
  { canonical: "PostgreSQL", aliases: ["postgres", "postgresql", "psql"] },
  { canonical: "MySQL", aliases: ["mysql"] },
  { canonical: "MongoDB", aliases: ["mongodb", "mongo"] },
  { canonical: "Redis", aliases: ["redis"] },
  { canonical: "Elasticsearch", aliases: ["elasticsearch", "elastic search"] },
  { canonical: "DynamoDB", aliases: ["dynamodb"] },
  { canonical: "SQLite", aliases: ["sqlite"] },
  { canonical: "AWS", aliases: ["aws", "amazon web services"] },
  { canonical: "Azure", aliases: ["azure", "microsoft azure"] },
  { canonical: "Google Cloud", aliases: ["gcp", "google cloud", "google cloud platform"] },
  { canonical: "Docker", aliases: ["docker"] },
  { canonical: "Kubernetes", aliases: ["k8s", "kubernetes"] },
  { canonical: "Terraform", aliases: ["terraform"] },
  { canonical: "CI/CD", aliases: ["ci cd", "cicd", "continuous integration", "continuous delivery"] },
  { canonical: "Linux", aliases: ["linux"] },
  { canonical: "Git", aliases: ["git", "github", "gitlab"] },
  { canonical: "Machine Learning", aliases: ["ml", "machine learning", "machine learning (ml)"] },
  { canonical: "Deep Learning", aliases: ["dl", "deep learning"] },
  { canonical: "Artificial Intelligence", aliases: ["ai", "artificial intelligence"] },
  { canonical: "Generative AI", aliases: ["genai", "generative ai", "gen ai"] },
  { canonical: "Large Language Models", aliases: ["llm", "llms", "large language model", "large language models"] },
  { canonical: "RAG", aliases: ["rag", "retrieval augmented generation"] },
  { canonical: "Agentic AI", aliases: ["agentic ai", "ai agents", "llm agents"] },
  { canonical: "PyTorch", aliases: ["pytorch"] },
  { canonical: "TensorFlow", aliases: ["tensorflow", "tf"] },
  { canonical: "scikit-learn", aliases: ["scikit learn", "sklearn"] },
  { canonical: "Pandas", aliases: ["pandas"] },
  { canonical: "Data Analysis", aliases: ["data analysis", "data analytics"] },
  { canonical: "Data Visualization", aliases: ["data visualization", "data viz"] },
  { canonical: "Analytics", aliases: ["analytics"] },
  { canonical: "Data Structures", aliases: ["data structure", "data structures"] },
  { canonical: "Algorithms", aliases: ["algorithm", "algorithms"] },
  { canonical: "Roadmapping", aliases: ["roadmap", "roadmapping"] },
  { canonical: "Prototyping", aliases: ["prototyping", "prototypes"] },
  { canonical: "Data pipelines", aliases: ["data pipeline", "data pipelines"] },
  { canonical: "Data modeling", aliases: ["data modeling", "data modelling"] },
  { canonical: "Data governance", aliases: ["data governance"] },
  { canonical: "Cloud data platforms", aliases: ["cloud data platform", "cloud data platforms"] },
  { canonical: "Lakehouse", aliases: ["lakehouse"] },
  { canonical: "dbt", aliases: ["dbt"] },
  { canonical: "Semantic layer", aliases: ["semantic layer"] },
  { canonical: "Apache Spark", aliases: ["spark", "apache spark", "pyspark"] },
  { canonical: "Apache Kafka", aliases: ["kafka", "apache kafka"] },
  { canonical: "Airflow", aliases: ["airflow", "apache airflow"] },
  { canonical: "Tableau", aliases: ["tableau"] },
  { canonical: "Power BI", aliases: ["power bi", "powerbi"] },
  { canonical: "Excel", aliases: ["excel", "microsoft excel"] },
  { canonical: "Statistics", aliases: ["statistics", "statistical analysis"] },
  { canonical: "Cybersecurity", aliases: ["cybersecurity", "information security", "infosec"] },
  { canonical: "Cloud Security", aliases: ["cloud security"] },
  { canonical: "AI Security", aliases: ["ai security"] },
  { canonical: "Threat Hunting", aliases: ["threat hunting"] },
  { canonical: "Threat modeling", aliases: ["threat modeling", "threat modelling"] },
  { canonical: "Zero Trust", aliases: ["zero trust"] },
  { canonical: "Software Supply Chain Security", aliases: ["software supply chain security"] },
  { canonical: "SASE", aliases: ["sase"] },
  { canonical: "SIEM", aliases: ["siem"] },
  { canonical: "Incident Response", aliases: ["incident response"] },
  { canonical: "Penetration Testing", aliases: ["penetration testing", "pentesting", "pentest"] },
  { canonical: "OWASP", aliases: ["owasp", "owasp top 10"] },
  { canonical: "Networking", aliases: ["networking", "computer networking"] },
  { canonical: "Figma", aliases: ["figma"] },
  { canonical: "User Research", aliases: ["user research"] },
  { canonical: "Product Management", aliases: ["product management", "product strategy"] },
  { canonical: "Product analytics", aliases: ["product analytics"] },
  { canonical: "Experimentation", aliases: ["experimentation", "a b testing", "ab testing"] },
  { canonical: "Feature adoption", aliases: ["feature adoption"] },
  { canonical: "AI product strategy", aliases: ["ai product strategy"] },
  { canonical: "AI product design", aliases: ["ai product design"] },
  { canonical: "Responsible AI", aliases: ["responsible ai"] },
  { canonical: "Inclusive design", aliases: ["inclusive design"] },
  { canonical: "Interaction design", aliases: ["interaction design"] },
  { canonical: "Design systems", aliases: ["design system", "design systems"] },
  { canonical: "Web performance", aliases: ["web performance"] },
  { canonical: "Usability testing", aliases: ["usability testing"] },
  { canonical: "Communication", aliases: ["communication", "stakeholder communication"] },
  { canonical: "Program management", aliases: ["program management"] },
  { canonical: "Requirements analysis", aliases: ["requirements analysis"] },
  { canonical: "Process mapping", aliases: ["process mapping"] },
  { canonical: "Risk management", aliases: ["risk management"] },
  { canonical: "AI governance", aliases: ["ai governance"] },
  { canonical: "Metrics", aliases: ["metrics", "metric design"] },
  { canonical: "Automation", aliases: ["automation"] },
  { canonical: "AI workflow design", aliases: ["ai workflow design"] },
  { canonical: "Data storytelling", aliases: ["data storytelling"] },
  { canonical: "Causal inference", aliases: ["causal inference"] },
  { canonical: "FinOps", aliases: ["finops"] },
  { canonical: "Platform Engineering", aliases: ["platform engineering"] },
  { canonical: "GitOps", aliases: ["gitops"] },
  { canonical: "Backstage", aliases: ["backstage"] },
  { canonical: "SLOs", aliases: ["slo", "slos", "service level objectives"] },
  { canonical: "OpenTelemetry", aliases: ["opentelemetry", "open telemetry", "otel"] },
  { canonical: "AI-assisted testing", aliases: ["ai assisted testing", "ai assisted test automation"] },
  { canonical: "Contract testing", aliases: ["contract testing"] },
  { canonical: "Observability", aliases: ["observability"] },
  { canonical: "Kotlin Multiplatform", aliases: ["kotlin multiplatform", "kmp"] },
  { canonical: "Android SDK", aliases: ["android sdk"] },
  { canonical: "Jetpack Compose", aliases: ["jetpack compose"] },
  { canonical: "Mobile development", aliases: ["mobile development"] },
  { canonical: "iOS", aliases: ["ios"] },
  { canonical: "SwiftUI", aliases: ["swiftui"] },
  { canonical: "Expo", aliases: ["expo"] },
  { canonical: "AI on device", aliases: ["ai on device", "on device ai"] },
  { canonical: "Offline-first architecture", aliases: ["offline first architecture", "offline-first architecture"] },
  { canonical: "Mobile security", aliases: ["mobile security"] },
  { canonical: "Network automation", aliases: ["network automation"] },
  { canonical: "Cloud networking", aliases: ["cloud networking"] },
  { canonical: "Troubleshooting", aliases: ["troubleshooting"] },
  { canonical: "Jira", aliases: ["jira"] },
  { canonical: "Solidity", aliases: ["solidity"] },
  { canonical: "Smart contracts", aliases: ["smart contract", "smart contracts"] },
  { canonical: "Cryptography", aliases: ["cryptography"] },
  { canonical: "Ethereum", aliases: ["ethereum"] },
  { canonical: "Zero-knowledge proofs", aliases: ["zero knowledge proof", "zero knowledge proofs", "zkp", "zkps"] },
  { canonical: "Account abstraction", aliases: ["account abstraction"] },
  { canonical: "Layer 2", aliases: ["layer 2", "layer two", "l2"] },
  { canonical: "Embedded systems", aliases: ["embedded system", "embedded systems"] },
  { canonical: "Edge AI", aliases: ["edge ai"] },
  { canonical: "IoT security", aliases: ["iot security"] },
  { canonical: "Real-time systems", aliases: ["real time systems", "real-time systems"] },
  { canonical: "OTA updates", aliases: ["ota updates", "over the air updates"] },
  { canonical: "Database administration", aliases: ["database administration"] },
  { canonical: "Performance tuning", aliases: ["performance tuning", "query tuning"] },
  { canonical: "Cloud databases", aliases: ["cloud database", "cloud databases"] },
  { canonical: "Database reliability", aliases: ["database reliability"] },
  { canonical: "Platform delivery", aliases: ["platform delivery"] },
  { canonical: "Cloud modernization", aliases: ["cloud modernization"] },
  { canonical: "Agile", aliases: ["agile", "scrum"] },
  { canonical: "Accessibility", aliases: ["accessibility", "a11y", "wcag"] },
  { canonical: "Testing", aliases: ["testing", "test automation", "automated testing"] },
  { canonical: "Jest", aliases: ["jest"] },
  { canonical: "Playwright", aliases: ["playwright"] },
  { canonical: "Selenium", aliases: ["selenium"] },
  { canonical: "OAuth", aliases: ["oauth", "oauth 2", "oauth2"] },
  { canonical: "Authentication", aliases: ["authentication", "auth"] },
  { canonical: "Prometheus", aliases: ["prometheus"] },
  { canonical: "Grafana", aliases: ["grafana"] },
  { canonical: "EC2", aliases: ["ec2"] },
  { canonical: "RDS", aliases: ["rds"] },
  { canonical: "S3", aliases: ["s3"] },
  { canonical: "IAM", aliases: ["iam"] },
  { canonical: "Lambda", aliases: ["lambda", "aws lambda"] },
  { canonical: "Vercel", aliases: ["vercel"] },
  { canonical: "NLP", aliases: ["nlp", "natural language processing"] },
  { canonical: "Computer Vision", aliases: ["computer vision", "cv"] },
  { canonical: "MLOps", aliases: ["mlops"] },
  { canonical: "Vector Databases", aliases: ["vector database", "vector databases", "vector db"] },
  { canonical: "Prompt Engineering", aliases: ["prompt engineering"] },
];

function normalizePhrase(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/&/gu, " and ")
    .replace(/[^a-z0-9+#]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

const aliasIndex = new Map<string, string>();
for (const definition of skillDefinitions) {
  for (const alias of [definition.canonical, ...definition.aliases]) {
    aliasIndex.set(normalizePhrase(alias), definition.canonical.trim());
  }
}

const searchableAliases = Array.from(aliasIndex.keys()).sort((a, b) => b.length - a.length);
const stopSkills = new Set(["work experience", "experience", "skills", "education", "projects", "summary"]);

export function canonicalizeSkill(value: string, allowUnknown = false): string | null {
  const cleaned = value
    .replace(/^[\s•●▪*-]+/u, "")
    .replace(/^[^:]{1,40}:\s*/u, "")
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/^[,;|]+|[,;|.]+$/gu, "");
  const normalized = normalizePhrase(cleaned);
  const canonical = aliasIndex.get(normalized);
  if (canonical) return canonical;
  if (!allowUnknown || !cleaned || stopSkills.has(normalized)) return null;
  if (cleaned.length > 48 || cleaned.split(/\s+/u).length > 4 || !/^[\p{L}\d+#./ -]+$/u.test(cleaned)) return null;
  if (/^\d+(?:[,.]\d+)*$/u.test(cleaned) || /[.!?].+\s/u.test(cleaned)) return null;
  return cleaned;
}

export function extractCanonicalSkills(text: string): string[] {
  const normalizedText = normalizePhrase(text);
  const found = new Set<string>();
  for (const alias of searchableAliases) {
    if (!alias) continue;
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&").replace(/\s+/gu, "\\s+");
    if (new RegExp(`(?:^|\\s)${escaped}(?=$|\\s)`, "u").test(normalizedText)) {
      found.add(aliasIndex.get(alias)!);
    }
  }
  return Array.from(found);
}

export function parseSkillLines(lines: string[]): string[] {
  const skills = new Set<string>();
  for (const rawLine of lines) {
    const line = rawLine.replace(/^[\s•●▪*-]+/u, "").trim();
    const categoryStripped = line.replace(/^[^:]{1,50}:\s*/u, "");
    for (const skill of extractCanonicalSkills(categoryStripped)) skills.add(skill);
  }
  return Array.from(skills);
}

export function normalizeSkillList(skills: string[], allowUnknown = true): string[] {
  const normalized = new Map<string, string>();
  for (const skill of skills) {
    const canonical = canonicalizeSkill(skill, allowUnknown);
    if (canonical) normalized.set(normalizePhrase(canonical), canonical);
  }
  return Array.from(normalized.values());
}

export function normalizeSkillKey(skill: string): string {
  return normalizePhrase(skill);
}
