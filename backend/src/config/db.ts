import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { env } from "./env.js";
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

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.local-data");
const databaseFile = path.join(dataDirectory, "database.json");
const filesDirectory = path.join(dataDirectory, "files");
const profilesFile = path.join(dataDirectory, "profiles.json");
let localWriteQueue: Promise<void> = Promise.resolve();
const useSupabase = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
const supabase: SupabaseClient | null = useSupabase
  ? createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!)
  : null;

function emptyDatabase(): LocalDatabase {
  return { resumes: [], role_analyses: [], skill_projects: [], bullet_rewrites: [], interview_sessions: [] };
}

function isCareerProfileTableMissing(error: { code?: string } | null): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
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
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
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

export const databaseMode = useSupabase ? "supabase" : "local";

export async function saveResume(resume: ResumeRecord, file: Buffer): Promise<void> {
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
  if (supabase) {
    const { data, error } = await supabase.from("resumes").select("*").order("created_at", { ascending: false });
    if (error) throw new Error(`Resume list failed: ${error.message}`);
    return (data ?? []).map((row) => fromDatabaseRow(row as Record<string, unknown>));
  }
  return (await readDatabase()).resumes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getResume(id: string): Promise<ResumeRecord | null> {
  if (supabase) {
    const { data, error } = await supabase.from("resumes").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`Resume lookup failed: ${error.message}`);
    return data ? fromDatabaseRow(data as Record<string, unknown>) : null;
  }
  return (await readDatabase()).resumes.find((resume) => resume.id === id) ?? null;
}

export async function readResumeFile(resume: ResumeRecord): Promise<Buffer> {
  if (supabase) {
    const { data, error } = await supabase.storage.from(env.SUPABASE_STORAGE_BUCKET).download(resume.storagePath);
    if (error || !data) throw new Error(`Resume file retrieval failed: ${error?.message ?? "No file returned."}`);
    return Buffer.from(await data.arrayBuffer());
  }
  return readFile(path.join(filesDirectory, resume.storagePath));
}

export async function updateResume(id: string, updates: Partial<ResumeRecord>): Promise<ResumeRecord | null> {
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

export async function insertModuleRecord(table: keyof Omit<LocalDatabase, "resumes">, record: { [key: string]: unknown }): Promise<void> {
  const databaseRecord = Object.fromEntries(Object.entries(record).map(([key, value]) => [
    key.replace(/[A-Z]/gu, (letter) => `_${letter.toLowerCase()}`),
    value,
  ]));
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
  if (supabase) {
    const { data, error } = await supabase.from(table).select("*").eq("resume_id", resumeId).order("created_at", { ascending: false });
    if (error) throw new Error(`${table} records lookup failed: ${error.message}`);
    return (data ?? []).map((row) => Object.fromEntries(
      Object.entries(row as Record<string, unknown>).map(([key, value]) => [
        key.replace(/_([a-z])/gu, (_match, letter: string) => letter.toUpperCase()),
        value,
      ]),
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
  if (supabase) {
    const databaseUpdates = Object.fromEntries(Object.entries(updates).map(([key, value]) => [
      key.replace(/[A-Z]/gu, (letter) => `_${letter.toLowerCase()}`),
      value,
    ]));
    const { data, error } = await supabase.from(table).update(databaseUpdates).eq("id", id).select("*").maybeSingle();
    if (error) throw new Error(`${table} record update failed: ${error.message}`);
    return data ? Object.fromEntries(Object.entries(data as Record<string, unknown>).map(([key, value]) => [
      key.replace(/_([a-z])/gu, (_match, letter: string) => letter.toUpperCase()),
      value,
    ])) : null;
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
  if (supabase) {
    const { data, error } = await supabase.from("career_profiles").select("*").eq("id", id).maybeSingle();
    if (!error) return data ? fromCareerProfileRow(data as Record<string, unknown>) : null;
    if (!isCareerProfileTableMissing(error)) throw new Error(`Career profile lookup failed: ${error.message}`);
  }
  return (await readLocalCareerProfiles()).find((record) => record.id === id) ?? null;
}

export async function saveCareerProfileVaultRecord(record: CareerProfileVaultRecord): Promise<void> {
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
