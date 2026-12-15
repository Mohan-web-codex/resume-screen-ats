import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./env.js";
import { HttpError } from "../utils/http.js";
import { redactSensitiveText, sanitizeStorageKey } from "../utils/security.js";
import type { ResumeRecord } from "../../../shared/types/resume.types.js";
import type { UserCareerProfile } from "../../../shared/types/career-profile.types.js";

type LocalDatabase = {
  resumes: ResumeRecord[];
  role_analyses: Record<string, unknown>[];
  skill_projects: Record<string, unknown>[];
  bullet_rewrites: Record<string, unknown>[];
  interview_sessions: Record<string, unknown>[];
};

export interface CareerProfileVaultRecord {
  id: string;
  pinHash: string | null;
  profile: UserCareerProfile;
  createdAt: string;
  updatedAt: string;
}

export type DatabaseMode = "neon" | "supabase" | "local";
export type StorageMode = "neon-s3" | "local-fallback" | "supabase" | "local";

const dataDirectory = path.resolve(process.cwd(), ".local-data");
const databaseFile = path.join(dataDirectory, "database.json");
const filesDirectory = path.join(dataDirectory, "files");
const profilesFile = path.join(dataDirectory, "profiles.json");
let localWriteQueue: Promise<void> = Promise.resolve();

const useNeon = Boolean(env.DATABASE_URL);
const useSupabase = !useNeon && Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
const useNeonS3 = useNeon && Boolean(
  env.NEON_STORAGE_ENDPOINT &&
  env.NEON_STORAGE_BUCKET &&
  env.NEON_STORAGE_ACCESS_KEY_ID &&
  env.NEON_STORAGE_SECRET_ACCESS_KEY,
);

const neonSql: NeonQueryFunction<false, false> | null = useNeon ? neon(env.DATABASE_URL!) : null;
const neonS3: S3Client | null = useNeonS3
  ? new S3Client({
    endpoint: env.NEON_STORAGE_ENDPOINT!,
    region: env.NEON_STORAGE_REGION,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.NEON_STORAGE_ACCESS_KEY_ID!,
      secretAccessKey: env.NEON_STORAGE_SECRET_ACCESS_KEY!,
    },
  })
  : null;
const supabase: SupabaseClient | null = useSupabase
  ? createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!)
  : null;

export const databaseMode: DatabaseMode = useNeon ? "neon" : useSupabase ? "supabase" : "local";
export const storageMode: StorageMode = useNeon
  ? (useNeonS3 ? "neon-s3" : "local-fallback")
  : useSupabase
    ? "supabase"
    : "local";

function emptyDatabase(): LocalDatabase {
  return { resumes: [], role_analyses: [], skill_projects: [], bullet_rewrites: [], interview_sessions: [] };
}

function isCareerProfileTableMissing(error: { code?: string } | null): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

function toPersistenceError(operation: string, error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  const code = typeof error === "object" && error !== null && "code" in error ? String((error as { code?: unknown }).code) : "";
  const message = redactSensitiveText(error instanceof Error ? error.message : "Database or storage error");
  const isTransient = ["ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "57P01", "08006"].includes(code) ||
    /timeout|connection|network|unavailable/iu.test(message);
  if (isTransient) {
    return new HttpError(503, `${operation} is temporarily unavailable. Please retry in a moment.`, "PERSISTENCE_UNAVAILABLE");
  }
  return new HttpError(500, `${operation} failed.`, "PERSISTENCE_ERROR");
}

function camelToSnake(key: string): string {
  return key.replace(/[A-Z]/gu, (letter) => `_${letter.toLowerCase()}`);
}

function snakeToCamel(key: string): string {
  return key.replace(/_([a-z])/gu, (_match, letter: string) => letter.toUpperCase());
}

async function readLocalCareerProfiles(): Promise<CareerProfileVaultRecord[]> {
  await mkdir(dataDirectory, { recursive: true });
  try {
    const records: unknown = JSON.parse(await readFile(profilesFile, "utf8"));
    if (!Array.isArray(records)) throw new Error("Local career profile store must contain a JSON array.");
    return records as CareerProfileVaultRecord[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

async function writeLocalCareerProfiles(records: CareerProfileVaultRecord[]): Promise<void> {
  await writeJsonFileAtomically(profilesFile, records);
}

function fromCareerProfileRow(row: Record<string, unknown>): CareerProfileVaultRecord {
  return {
    id: String(row.id),
    pinHash: typeof row.pin_hash === "string" ? row.pin_hash : null,
    profile: row.profile_json as UserCareerProfile,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function toCareerProfileRow(record: CareerProfileVaultRecord): Record<string, unknown> {
  return {
    id: record.id,
    pin_hash: record.pinHash,
    profile_json: record.profile,
    linked_resume_id: record.profile.linkedResumeId,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
  };
}

async function serializeLocalWrite<T>(operation: () => Promise<T>): Promise<T> {
  const result = localWriteQueue.then(operation);
  localWriteQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function readDatabase(): Promise<LocalDatabase> {
  await mkdir(dataDirectory, { recursive: true });
  try {
    return { ...emptyDatabase(), ...JSON.parse(await readFile(databaseFile, "utf8")) } as LocalDatabase;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyDatabase();
    throw error;
  }
}

async function writeDatabase(database: LocalDatabase): Promise<void> {
  await writeJsonFileAtomically(databaseFile, database);
}

async function writeJsonFileAtomically(filePath: string, value: unknown): Promise<void> {
  await mkdir(dataDirectory, { recursive: true });
  const temporary = `${filePath}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(value, null, 2), "utf8");
  try {
    for (let attempt = 0; ; attempt += 1) {
      try {
        await rename(temporary, filePath);
        return;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (process.platform !== "win32" || !["EPERM", "EBUSY", "EACCES"].includes(code ?? "") || attempt >= 5) {
          if (process.platform === "win32" && ["EPERM", "EBUSY", "EACCES"].includes(code ?? "")) {
            await copyFile(temporary, filePath);
            await rm(temporary, { force: true });
            return;
          }
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, 20 * (attempt + 1)));
      }
    }
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

function fromDatabaseRow(row: Record<string, unknown>): ResumeRecord {
  return {
    id: String(row.id),
    fileName: String(row.file_name),
    fileType: String(row.file_type) as ResumeRecord["fileType"],
    fileSize: Number(row.file_size),
    pageCount: Number(row.page_count),
    storagePath: String(row.storage_path),
    rawText: String(row.raw_text ?? ""),
    extractedPages: row.extracted_pages as ResumeRecord["extractedPages"],
    parserTraps: row.parser_traps as ResumeRecord["parserTraps"],
    parsedProfile: row.parsed_profile as ResumeRecord["parsedProfile"],
    selectedDreamJob: (row.selected_dream_job as string | null) ?? null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

function toDatabaseRow(resume: ResumeRecord): Record<string, unknown> {
  return {
    id: resume.id,
    file_name: resume.fileName,
    file_type: resume.fileType,
    file_size: resume.fileSize,
    page_count: resume.pageCount,
    storage_path: resume.storagePath,
    raw_text: resume.rawText,
    extracted_pages: resume.extractedPages,
    parser_traps: resume.parserTraps,
    parsed_profile: resume.parsedProfile,
    selected_dream_job: resume.selectedDreamJob,
    created_at: resume.createdAt,
    updated_at: resume.updatedAt,
  };
}

async function storeResumeBinary(resume: ResumeRecord, file: Buffer): Promise<void> {
  const safeKey = sanitizeStorageKey(resume.storagePath);
  if (neonS3) {
    await neonS3.send(new PutObjectCommand({
      Bucket: env.NEON_STORAGE_BUCKET,
      Key: safeKey,
      Body: file,
      ContentType: resume.fileType,
    }));
    return;
  }
  await serializeLocalWrite(async () => {
    await mkdir(filesDirectory, { recursive: true });
    await writeFile(path.join(filesDirectory, safeKey), file);
  });
}

async function removeResumeBinary(storagePath: string): Promise<void> {
  const safeKey = sanitizeStorageKey(storagePath);
  if (neonS3) {
    await neonS3.send(new DeleteObjectCommand({
      Bucket: env.NEON_STORAGE_BUCKET,
      Key: safeKey,
    }));
    return;
  }
  await rm(path.join(filesDirectory, safeKey), { force: true });
}

export async function saveResume(resume: ResumeRecord, file: Buffer): Promise<void> {
  if (neonSql) {
    await storeResumeBinary(resume, file);
    try {
      await neonSql.query(
        `insert into public.resumes (
          id, file_name, file_type, file_size, page_count, storage_path,
          raw_text, extracted_pages, parser_traps, parsed_profile, selected_dream_job,
          created_at, updated_at
        ) values (
          $1, $2, $3, $4, $5, $6,
          $7, $8::jsonb, $9::jsonb, $10::jsonb, $11,
          $12::timestamptz, $13::timestamptz
        )`,
        [
          resume.id,
          resume.fileName,
          resume.fileType,
          resume.fileSize,
          resume.pageCount,
          resume.storagePath,
          resume.rawText,
          JSON.stringify(resume.extractedPages),
          JSON.stringify(resume.parserTraps),
          JSON.stringify(resume.parsedProfile),
          resume.selectedDreamJob,
          resume.createdAt,
          resume.updatedAt,
        ],
      );
      return;
    } catch (error) {
      await removeResumeBinary(resume.storagePath).catch(() => undefined);
      throw toPersistenceError("Resume record save", error);
    }
  }

  if (supabase) {
    const { error: storageError } = await supabase.storage
      .from(env.SUPABASE_STORAGE_BUCKET)
      .upload(resume.storagePath, file, { contentType: resume.fileType, upsert: false });
    if (storageError) throw new Error(`Resume file storage failed: ${storageError.message}`);
    const { error } = await supabase.from("resumes").insert(toDatabaseRow(resume));
    if (error) {
      await supabase.storage.from(env.SUPABASE_STORAGE_BUCKET).remove([resume.storagePath]);
      throw new Error(`Resume record save failed: ${error.message}`);
    }
    return;
  }

  await serializeLocalWrite(async () => {
    await mkdir(filesDirectory, { recursive: true });
    const filePath = path.join(filesDirectory, resume.storagePath);
    try {
      await writeFile(filePath, file);
      const database = await readDatabase();
      database.resumes.push(resume);
      await writeDatabase(database);
    } catch (error) {
      await rm(filePath, { force: true });
      throw error;
    }
  });
}

export async function listResumes(): Promise<ResumeRecord[]> {
  if (neonSql) {
    const rows = await neonSql.query("select * from public.resumes order by created_at desc");
    return rows.map((row) => fromDatabaseRow(row));
  }
  if (supabase) {
    const { data, error } = await supabase.from("resumes").select("*").order("created_at", { ascending: false });
    if (error) throw new Error(`Resume list failed: ${error.message}`);
    return (data ?? []).map((row) => fromDatabaseRow(row as Record<string, unknown>));
  }
  return (await readDatabase()).resumes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getResume(id: string): Promise<ResumeRecord | null> {
  if (neonSql) {
    const rows = await neonSql.query("select * from public.resumes where id = $1 limit 1", [id]);
    return rows[0] ? fromDatabaseRow(rows[0]) : null;
  }
  if (supabase) {
    const { data, error } = await supabase.from("resumes").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`Resume lookup failed: ${error.message}`);
    return data ? fromDatabaseRow(data as Record<string, unknown>) : null;
  }
  return (await readDatabase()).resumes.find((resume) => resume.id === id) ?? null;
}

export async function readResumeFile(resume: ResumeRecord): Promise<Buffer> {
  if (neonSql) {
    if (neonS3) {
      const response = await neonS3.send(new GetObjectCommand({
        Bucket: env.NEON_STORAGE_BUCKET,
        Key: resume.storagePath,
      }));
      if (!response.Body) throw new Error("Resume file retrieval failed: Empty object body.");
      return Buffer.from(await response.Body.transformToByteArray());
    }
    return readFile(path.join(filesDirectory, resume.storagePath));
  }
  if (supabase) {
    const { data, error } = await supabase.storage.from(env.SUPABASE_STORAGE_BUCKET).download(resume.storagePath);
    if (error || !data) throw new Error(`Resume file retrieval failed: ${error?.message ?? "No file returned."}`);
    return Buffer.from(await data.arrayBuffer());
  }
  return readFile(path.join(filesDirectory, resume.storagePath));
}

export async function updateResume(id: string, updates: Partial<ResumeRecord>): Promise<ResumeRecord | null> {
  if (neonSql) {
    const current = await getResume(id);
    if (!current) return null;
    const updated = { ...current, ...updates, updatedAt: new Date().toISOString() };
    const rows = await neonSql.query(
      `update public.resumes set
        file_name = $2,
        file_type = $3,
        file_size = $4,
        page_count = $5,
        storage_path = $6,
        raw_text = $7,
        extracted_pages = $8::jsonb,
        parser_traps = $9::jsonb,
        parsed_profile = $10::jsonb,
        selected_dream_job = $11,
        updated_at = $12::timestamptz
      where id = $1
      returning *`,
      [
        id,
        updated.fileName,
        updated.fileType,
        updated.fileSize,
        updated.pageCount,
        updated.storagePath,
        updated.rawText,
        JSON.stringify(updated.extractedPages),
        JSON.stringify(updated.parserTraps),
        JSON.stringify(updated.parsedProfile),
        updated.selectedDreamJob,
        updated.updatedAt,
      ],
    );
    return rows[0] ? fromDatabaseRow(rows[0]) : null;
  }

  if (supabase) {
    const current = await getResume(id);
    if (!current) return null;
    const updated = { ...current, ...updates, updatedAt: new Date().toISOString() };
    const row = toDatabaseRow(updated);
    delete row.id;
    delete row.created_at;
    const { data, error } = await supabase.from("resumes").update(row).eq("id", id).select("*").single();
    if (error) throw new Error(`Resume update failed: ${error.message}`);
    return fromDatabaseRow(data as Record<string, unknown>);
  }
  return serializeLocalWrite(async () => {
    const database = await readDatabase();
    const current = database.resumes.find((resume) => resume.id === id);
    if (!current) return null;
    const updated = { ...current, ...updates, updatedAt: new Date().toISOString() };
    database.resumes = database.resumes.map((resume) => resume.id === id ? updated : resume);
    await writeDatabase(database);
    return updated;
  });
}

export async function deleteResume(id: string): Promise<boolean> {
  if (neonSql) {
    const rows = await neonSql.query("delete from public.resumes where id = $1 returning storage_path", [id]);
    if (!rows[0]) return false;
    await removeResumeBinary(String(rows[0].storage_path)).catch(() => undefined);
    return true;
  }

  if (supabase) {
    const resume = await getResume(id);
    if (!resume) return false;
    const { error } = await supabase.from("resumes").delete().eq("id", id);
    if (error) throw new Error(`Resume deletion failed: ${error.message}`);
    const { error: storageError } = await supabase.storage.from(env.SUPABASE_STORAGE_BUCKET).remove([resume.storagePath]);
    if (storageError) throw new Error(`Resume file deletion failed: ${storageError.message}`);
    return true;
  }
  return serializeLocalWrite(async () => {
    const database = await readDatabase();
    const resume = database.resumes.find((item) => item.id === id);
    if (!resume) return false;
    database.resumes = database.resumes.filter((item) => item.id !== id);
    database.role_analyses = database.role_analyses.filter((item) => item.resumeId !== id);
    database.skill_projects = database.skill_projects.filter((item) => item.resumeId !== id);
    database.bullet_rewrites = database.bullet_rewrites.filter((item) => item.resumeId !== id);
    database.interview_sessions = database.interview_sessions.filter((item) => item.resumeId !== id);
    await writeDatabase(database);
    await rm(path.join(filesDirectory, resume.storagePath), { force: true });
    return true;
  });
}

const allowedModuleTables = new Set<keyof Omit<LocalDatabase, "resumes">>([
  "role_analyses",
  "skill_projects",
  "bullet_rewrites",
  "interview_sessions",
]);

const jsonbColumns = new Set([
  "result",
  "skills",
  "daily_milestones",
  "deliverables",
  "rewrites",
  "questions",
  "evaluations",
]);

export async function insertModuleRecord(table: keyof Omit<LocalDatabase, "resumes">, record: { [key: string]: unknown }): Promise<void> {
  if (!allowedModuleTables.has(table)) throw new Error(`Unsupported table: ${table}`);
  const entries = Object.entries(record).map(([key, value]) => [camelToSnake(key), value] as const);

  if (neonSql) {
    const columns = entries.map(([column]) => column);
    const placeholders = entries.map(([column], index) => (jsonbColumns.has(column) ? `$${index + 1}::jsonb` : `$${index + 1}`));
    const values = entries.map(([column, value]) => (jsonbColumns.has(column) ? JSON.stringify(value) : value));
    await neonSql.query(
      `insert into public.${table} (${columns.join(", ")}) values (${placeholders.join(", ")})`,
      values,
    );
    return;
  }

  const databaseRecord = Object.fromEntries(entries);
  if (supabase) {
    const { error } = await supabase.from(table).insert(databaseRecord);
    if (error) throw new Error(`${table} record save failed: ${error.message}`);
    return;
  }
  await serializeLocalWrite(async () => {
    const database = await readDatabase();
    database[table].push(record);
    await writeDatabase(database);
  });
}

export async function listModuleRecords(
  table: keyof Omit<LocalDatabase, "resumes">,
  resumeId: string,
): Promise<Record<string, unknown>[]> {
  if (!allowedModuleTables.has(table)) throw new Error(`Unsupported table: ${table}`);
  if (neonSql) {
    const rows = await neonSql.query(
      `select * from public.${table} where resume_id = $1 order by created_at desc`,
      [resumeId],
    );
    return rows.map((row) => Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        snakeToCamel(key),
        value instanceof Date ? value.toISOString() : value,
      ]),
    ));
  }
  if (supabase) {
    const { data, error } = await supabase.from(table).select("*").eq("resume_id", resumeId).order("created_at", { ascending: false });
    if (error) throw new Error(`${table} records lookup failed: ${error.message}`);
    return (data ?? []).map((row) => Object.fromEntries(
      Object.entries(row as Record<string, unknown>).map(([key, value]) => [snakeToCamel(key), value]),
    ));
  }
  return (await readDatabase())[table]
    .filter((record) => record.resumeId === resumeId)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function updateModuleRecord(
  table: "interview_sessions",
  id: string,
  updates: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  if (table !== "interview_sessions") throw new Error(`Unsupported update table: ${table}`);
  const entries = Object.entries(updates).map(([key, value]) => [camelToSnake(key), value] as const);
  if (neonSql) {
    if (!entries.length) return null;
    const setClauses = entries.map(([column], index) =>
      `${column} = $${index + 2}${jsonbColumns.has(column) ? "::jsonb" : ""}`);
    const values = entries.map(([column, value]) => (jsonbColumns.has(column) ? JSON.stringify(value) : value));
    const rows = await neonSql.query(
      `update public.${table} set ${setClauses.join(", ")} where id = $1 returning *`,
      [id, ...values],
    );
    return rows[0] ? Object.fromEntries(
      Object.entries(rows[0]).map(([key, value]) => [
        snakeToCamel(key),
        value instanceof Date ? value.toISOString() : value,
      ]),
    ) : null;
  }

  if (supabase) {
    const databaseUpdates = Object.fromEntries(entries);
    const { data, error } = await supabase.from(table).update(databaseUpdates).eq("id", id).select("*").maybeSingle();
    if (error) throw new Error(`${table} record update failed: ${error.message}`);
    return data ? Object.fromEntries(
      Object.entries(data as Record<string, unknown>).map(([key, value]) => [snakeToCamel(key), value]),
    ) : null;
  }
  return serializeLocalWrite(async () => {
    const database = await readDatabase();
    const index = database[table].findIndex((record) => record.id === id);
    if (index < 0) return null;
    database[table][index] = { ...database[table][index], ...updates };
    await writeDatabase(database);
    return database[table][index];
  });
}

export async function getCareerProfileVaultRecord(id: string): Promise<CareerProfileVaultRecord | null> {
  if (neonSql) {
    try {
      const rows = await neonSql.query("select * from public.career_profiles where id = $1 limit 1", [id]);
      return rows[0] ? fromCareerProfileRow(rows[0]) : null;
    } catch (error) {
      if (!isCareerProfileTableMissing(error as { code?: string })) {
        throw toPersistenceError("Career profile lookup", error);
      }
    }
  }
  if (supabase) {
    const { data, error } = await supabase.from("career_profiles").select("*").eq("id", id).maybeSingle();
    if (!error) return data ? fromCareerProfileRow(data as Record<string, unknown>) : null;
    if (!isCareerProfileTableMissing(error)) throw new Error(`Career profile lookup failed: ${error.message}`);
  }
  return (await readLocalCareerProfiles()).find((record) => record.id === id) ?? null;
}

export async function saveCareerProfileVaultRecord(record: CareerProfileVaultRecord): Promise<void> {
  if (neonSql) {
    try {
      await neonSql.query(
        `insert into public.career_profiles (id, pin_hash, profile_json, linked_resume_id, created_at, updated_at)
         values ($1, $2, $3::jsonb, $4, $5::timestamptz, $6::timestamptz)
         on conflict (id) do update set
           pin_hash = excluded.pin_hash,
           profile_json = excluded.profile_json,
           linked_resume_id = excluded.linked_resume_id,
           updated_at = excluded.updated_at`,
        [
          record.id,
          record.pinHash,
          JSON.stringify(record.profile),
          record.profile.linkedResumeId,
          record.createdAt,
          record.updatedAt,
        ],
      );
      return;
    } catch (error) {
      if (!isCareerProfileTableMissing(error as { code?: string })) {
        throw toPersistenceError("Career profile save", error);
      }
    }
  }
  if (supabase) {
    const { error } = await supabase.from("career_profiles").upsert(toCareerProfileRow(record), { onConflict: "id" });
    if (!error) return;
    if (!isCareerProfileTableMissing(error)) throw new Error(`Career profile save failed: ${error.message}`);
  }
  await serializeLocalWrite(async () => {
    const records = await readLocalCareerProfiles();
    const index = records.findIndex((entry) => entry.id === record.id);
    if (index < 0) records.push(record);
    else records[index] = record;
    await writeLocalCareerProfiles(records);
  });
}

export async function deleteCareerProfileVaultRecord(id: string): Promise<boolean> {
  if (neonSql) {
    try {
      const rows = await neonSql.query("delete from public.career_profiles where id = $1 returning id", [id]);
      return Boolean(rows[0]);
    } catch (error) {
      if (!isCareerProfileTableMissing(error as { code?: string })) {
        throw toPersistenceError("Career profile deletion", error);
      }
    }
  }
  if (supabase) {
    const { data, error } = await supabase.from("career_profiles").delete().eq("id", id).select("id");
    if (!error) return Boolean(data?.length);
    if (!isCareerProfileTableMissing(error)) throw new Error(`Career profile deletion failed: ${error.message}`);
  }
  return serializeLocalWrite(async () => {
    const records = await readLocalCareerProfiles();
    if (!records.some((record) => record.id === id)) return false;
    const remaining = records.filter((record) => record.id !== id);
    if (remaining.length) await writeLocalCareerProfiles(remaining);
    else await rm(profilesFile, { force: true });
    return true;
  });
}

export function newId(): string {
  return randomUUID();
}
