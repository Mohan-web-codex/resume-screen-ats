"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowRight, CircleCheck, CircleX, FileUp, LoaderCircle, PenTool, Trash2 } from "lucide-react";
import type { ResumeSummary } from "@resume-screening/shared/types";
import { deleteResume, getHealth, getResumes, uploadResume, type HealthResponse } from "@/lib/apiClient";

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [healthResult, resumeResult] = await Promise.all([getHealth(), getResumes()]);
      setHealth(healthResult);
      setResumes(resumeResult);
    } catch (requestError) {
      setHealth(null);
      setError(requestError instanceof Error ? requestError.message : "Unable to load backend data.");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function submitUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("Choose a PDF or DOCX file first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await uploadResume(file);
      window.location.assign(`/workspace/${result.resume.id}`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Resume upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setError("");
    try {
      await deleteResume(id);
      setResumes((current) => current.filter((resume) => resume.id !== id));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Resume could not be deleted.");
    }
  }

  return (
    <main className="min-h-screen px-5 py-12 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-indigo-600">Resume Screen</p>
            <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-950">A clearer path from resume to opportunity.</h1>
          </div>
          <div className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${health ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`} role="status">
            {health ? <CircleCheck className="h-4 w-4" /> : <CircleX className="h-4 w-4" />}
            {health ? `Backend connected · ${health.databaseMode ?? "ready"} storage · ${health.executionMode ?? "heuristic"} mode` : "Backend unavailable"}
          </div>
          <Link className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700" href="/creator">
            <PenTool className="h-4 w-4" /> Resume Creator
          </Link>
        </header>
        <p className="mt-4 max-w-2xl text-slate-600">Upload a resume to inspect ATS parsing, role fit, skill gaps, bullet strength, recruiter scannability, and interview readiness.</p>

        <section className="mt-9 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-indigo-50 p-2 text-indigo-700"><FileUp className="h-5 w-5" /></span>
            <div>
              <h2 className="font-semibold text-slate-900">Analyze a resume</h2>
              <p className="text-sm text-slate-500">PDF or DOCX, up to 5 MB</p>
            </div>
          </div>
          <form className="mt-5 flex flex-col gap-3 sm:flex-row" onSubmit={submitUpload}>
            <input
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:font-semibold file:text-indigo-700"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              type="file"
            />
            <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50" disabled={busy || !health} type="submit">
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "Upload and analyze"}
            </button>
          </form>
        </section>

        <section className="mt-10">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-950">Recent resumes</h2>
            <button className="text-sm font-semibold text-indigo-700 hover:text-indigo-900" onClick={() => void refresh()} type="button">Refresh</button>
          </div>
          {resumes.length ? (
            <div className="mt-4 grid gap-3">
              {resumes.map((resume) => (
                <article className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4" key={resume.id}>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{resume.fileName}</p>
                    <p className="mt-1 text-xs text-slate-500">{resume.pageCount} page{resume.pageCount === 1 ? "" : "s"} · {new Date(resume.createdAt).toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700" href={`/workspace/${resume.id}`}>
                      Open <ArrowRight className="h-4 w-4" />
                    </Link>
                    <button aria-label={`Delete ${resume.fileName}`} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700" onClick={() => void remove(resume.id)} type="button">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">No resumes uploaded yet.</p>}
        </section>
        {error && <p className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
      </div>
    </main>
  );
}
