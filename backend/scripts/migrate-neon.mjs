import "dotenv/config";
import { neon } from "@neondatabase/serverless";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../supabase/migrations");

/**
 * Strips comments and Supabase-only RLS/storage statements so the shared SQL
 * migrations execute cleanly on standard Neon Postgres.
 */
export function sanitizeSqlForNeon(sqlText) {
  const withoutComments = sqlText
    .replace(/--[^\r\n]*/gu, "")
    .replace(/\/\*[\s\S]*?\*\//gu, "");

  return withoutComments
    .split(/;\s*(?:\r?\n|$)/gu)
    .map((statement) => statement.trim())
    .filter(Boolean)
    .filter((statement) => {
      if (/^alter\s+table\s+[\w."]+\s+enable\s+row\s+level\s+security$/iu.test(statement)) {
        return false;
      }
      if (/\b(?:storage|auth)\.[a-z_]+/iu.test(statement)) {
        return false;
      }
      return true;
    });
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const files = (await readdir(migrationsDir))
    .filter((name) => name.endsWith(".sql"))
    .sort();

  const allStatements = [];
  for (const file of files) {
    const raw = await readFile(path.join(migrationsDir, file), "utf8");
    const statements = sanitizeSqlForNeon(raw);
    allStatements.push({ file, statements });
  }

  if (dryRun) {
    const total = allStatements.reduce((sum, entry) => sum + entry.statements.length, 0);
    console.log(JSON.stringify({ dryRun: true, files: allStatements.map((e) => ({ file: e.file, statements: e.statements.length })), total }));
    return;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error("DATABASE_URL is required to run Neon migrations (or pass --dry-run to validate SQL).");
    process.exit(1);
  }

  const sql = neon(databaseUrl);
  for (const { file, statements } of allStatements) {
    console.log(`Applying ${file} (${statements.length} statements)...`);
    for (const statement of statements) {
      await sql.query(statement);
    }
  }
  console.log("Neon database migrations applied cleanly.");
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  main().catch((error) => {
    console.error("Neon migration failed:", error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
