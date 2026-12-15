"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  CircleX,
  Download,
  FileImage,
  FileText,
  LoaderCircle,
  Search,
  Settings2,
  Trash2,
} from "lucide-react";
import type { ResumeSummary } from "@resume-screening/shared/types";
import {
  analyzeDreamJob,
  deleteResume,
  evaluateCareerProfile,
  getHealth,
  getParserXray,
  getResume,
  getResumes,
  matchRoles,
  safeErrorMessage,
  suggestRoles,
  type HealthResponse,
} from "@/lib/apiClient";
import { triggerAnalyzeModal } from "@/lib/navigation";
import { useCareerProfile } from "@/lib/profileStore";
import { removeOwnedResumeId, updateAppSettings, useAppSettings } from "@/lib/settingsStore";
import { ActivityRowSkeleton } from "@/components/layout/Skeletons";
import { useToast } from "@/components/layout/ToastProvider";
import { ProfileSecuritySettings } from "./ProfileSecuritySettings";

type ActivityFilter = "all" | "pdf" | "docx" | "image" | "creator";

function saveDownload(data: unknown, fileName: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ActivitySettings({ mode }: { mode: "activity" | "settings" }) {
  const settings = useAppSettings();
  const career = useCareerProfile();
  const { toast } = useToast();

  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [probabilities, setProbabilities] = useState<Record<string, number>>({});
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [keyVisible, setKeyVisible] = useState(false);
  const [roleSuggestions, setRoleSuggestions] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    try {
      setGeminiKey(sessionStorage.getItem("byokGeminiKey") ?? "");
    } catch (cause) {
      setError(safeErrorMessage(cause));
    }
    void Promise.all([getHealth(), getResumes()])
      .then(([healthResult, resumeResult]) => {
        if (active) {
          setHealth(healthResult);
          setResumes(resumeResult);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(safeErrorMessage(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const owned = useMemo(
    () => resumes.filter((resume) => settings.ownedResumeIds.includes(resume.id)),
    [resumes, settings.ownedResumeIds],
  );
  const visible = useMemo(
    () =>
      owned.filter((resume) => {
        const matchesText = resume.fileName.toLowerCase().includes(query.trim().toLowerCase());
        const isCreator = settings.creatorResumeIds.includes(resume.id);
        const matchesFilter =
          filter === "all" ||
          (filter === "pdf" && resume.fileType === "application/pdf") ||
          (filter === "docx" && resume.fileType.includes("wordprocessingml")) ||
          (filter === "image" && resume.fileType.startsWith("image/")) ||
          (filter === "creator" && isCreator);
        return matchesText && matchesFilter;
      }),
    [filter, owned, query, settings.creatorResumeIds],
  );

  useEffect(() => {
    let active = true;
    if (!owned.length) {
      setScores({});
      setProbabilities({});
      return;
    }
    void Promise.all(
      owned.slice(0, 12).map(async (resume) => {
        const [xray, roles] = await Promise.allSettled([getParserXray(resume.id), matchRoles(resume.id)]);
        return {
          id: resume.id,
          score: xray.status === "fulfilled" ? xray.value.atsParsabilityScore : undefined,
          probability: roles.status === "fulfilled" ? roles.value.roles[0]?.hiringProbability : undefined,
        };
      }),
    ).then((results) => {
      if (!active) return;
      setScores(
        results.reduce<Record<string, number>>((accumulator, item) => {
          if (item.score !== undefined) accumulator[item.id] = item.score;
          return accumulator;
        }, {}),
      );
      setProbabilities(
        results.reduce<Record<string, number>>((accumulator, item) => {
          if (item.probability !== undefined) accumulator[item.id] = item.probability;
          return accumulator;
        }, {}),
      );
    });
    return () => {
      active = false;
    };
  }, [owned]);

  useEffect(() => {
    const role = settings.defaultDreamRole.trim();
    if (!role) {
      setRoleSuggestions([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void suggestRoles(role)
        .then((result) => {
          if (active) setRoleSuggestions(result.suggestions.map((item) => item.title));
        })
        .catch(() => {
          if (active) setRoleSuggestions([]);
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [settings.defaultDreamRole]);

  async function removeResume(id: string) {
    if (!window.confirm("Delete this resume and its server-side analysis data?")) return;
    setBusy(id);
    try {
      await deleteResume(id);
      removeOwnedResumeId(id);
      if (career.profile?.linkedResumeId === id) {
        const nextResumeId = settings.ownedResumeIds.find((resumeId) => resumeId !== id) ?? null;
        career.saveProfile({ ...career.profile, linkedResumeId: nextResumeId });
      }
      setResumes((current) => current.filter((resume) => resume.id !== id));
      toast("Resume and associated analysis deleted.", "success");
    } catch (cause) {
      const message = safeErrorMessage(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  async function deleteAllOwned() {
    if (!owned.length) {
      toast("There are no browser-owned resumes to delete.");
      return;
    }
    if (!window.confirm(`Permanently delete all ${owned.length} resumes uploaded from this browser?`)) return;
    setBusy("delete-all");
    setError("");
    const outcomes = await Promise.allSettled(owned.map((resume) => deleteResume(resume.id)));
    const deletedIds = owned.filter((_resume, index) => outcomes[index].status === "fulfilled").map((resume) => resume.id);
    deletedIds.forEach(removeOwnedResumeId);
    setResumes((current) => current.filter((resume) => !deletedIds.includes(resume.id)));
    const failures = outcomes.filter((outcome) => outcome.status === "rejected");
    if (failures.length) {
      const message = `Deleted ${deletedIds.length} resume(s); ${failures.length} could not be deleted.`;
      setError(message);
      toast(message, "error");
    } else {
      toast("All browser-owned resumes were deleted.", "success");
    }
    setBusy("");
  }

  async function testGeminiKey() {
    const resume = owned[0];
    if (!resume) {
      toast("Upload a resume before testing Gemini-backed analysis.", "info");
      return;
    }
    setBusy("test-key");
    try {
      const role = settings.defaultDreamRole || resume.selectedDreamJob || "Backend Developer";
      const result = await analyzeDreamJob(resume.id, { targetRole: role });
      toast(
        result.executionMode === "ai"
          ? "Gemini API key is working; AI analysis completed."
          : "Request succeeded in heuristic mode. Verify the key and model if you expected AI.",
        result.executionMode === "ai" ? "success" : "info",
      );
    } catch (cause) {
      const message = safeErrorMessage(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  function saveGeminiKey(value: string) {
    setGeminiKey(value);
    try {
      if (value) sessionStorage.setItem("byokGeminiKey", value);
      else sessionStorage.removeItem("byokGeminiKey");
    } catch (cause) {
      const message = safeErrorMessage(cause);
      setError(message);
      toast(message, "error");
    }
  }

  async function exportAllData() {
    if (career.pinEnabled && career.isLocked) {
      toast("Unlock the Career Profile before exporting it.", "error");
      return;
    }
    setBusy("export");
    try {
      const resumeData = await Promise.all(owned.map(async (resume) => getResume(resume.id)));
      const profile = career.profile ? await evaluateCareerProfile(career.profile).then((result) => result.profile) : null;
      saveDownload(
        {
          exportedAt: new Date().toISOString(),
          profile,
          settings: { ...settings, showDeveloperJson: settings.showDeveloperJson },
          resumes: resumeData,
        },
        "resumescreen-export.json",
      );
      toast("Your browser-owned data was exported as JSON.", "success");
    } catch (cause) {
      const message = safeErrorMessage(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="page-shell">
      {mode === "activity" && (
        <>
          <section className="card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="eyebrow inline-flex items-center gap-1.5">
                <Activity size={13} /> Private browser history
              </p>
              <h1 className="page-title mt-1">Recent Activity</h1>
              <p className="page-subtitle">
                Only resumes owned in this browser are shown. Server records from other browsers remain hidden.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex min-w-[210px] items-center gap-2 rounded-full border border-[#D2D2D2] bg-[#F7F7F9] px-3.5 py-2 text-xs text-[#4D4B4B]">
                <Search size={15} />
                <input
                  aria-label="Search resumes"
                  className="w-full bg-transparent text-[#1F1F1F] outline-none"
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search resumes…"
                  value={query}
                />
              </label>
              {(["all", "pdf", "docx", "image", "creator"] as ActivityFilter[]).map((kind) => (
                <button
                  className={`min-h-9 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    filter === kind
                      ? "border-[#0A66C2] bg-[#0A66C2] text-white"
                      : "border-[#E3E3E3] bg-white text-[#4D4B4B] hover:border-[#0A66C2]"
                  }`}
                  key={kind}
                  onClick={() => setFilter(kind)}
                  type="button"
                >
                  {kind === "all"
                    ? "All"
                    : kind === "pdf"
                      ? "PDF"
                      : kind === "docx"
                        ? "DOCX"
                        : kind === "image"
                          ? "Images"
                          : "Creator Exports"}
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Resume activity list" className="mt-4 grid gap-3">
            {loading && (
              <div className="activity-skeleton-list">
                <ActivityRowSkeleton />
                <ActivityRowSkeleton />
                <ActivityRowSkeleton />
              </div>
            )}
            {!loading &&
              visible.map((resume) => {
                const isImage = resume.fileType.startsWith("image/");
                const isPdf = resume.fileType === "application/pdf";
                return (
                  <article className="card p-4 flex flex-wrap items-center gap-4" key={resume.id}>
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                        isPdf
                          ? "bg-[#FEF2F2] text-[#991B1B]"
                          : isImage
                            ? "bg-[#FEF3C7] text-[#92400E]"
                            : "bg-[#EFF6FF] text-[#0A66C2]"
                      }`}
                    >
                      {isImage ? <FileImage size={20} /> : <FileText size={20} />}
                    </span>
                    <div className="min-w-[140px] flex-1">
                      <strong className="block truncate text-sm text-[#1F1F1F]">{resume.fileName}</strong>
                      <small className="mt-0.5 block text-xs text-[#4D4B4B]">
                        {resume.selectedDreamJob || "Resume analysis"} · {new Date(resume.updatedAt).toLocaleString()}
                      </small>
                    </div>
                    {settings.creatorResumeIds.includes(resume.id) && (
                      <span className="pill pill-accent text-xs">Creator Export</span>
                    )}
                    <span className={`pill ${(scores[resume.id] ?? 0) >= settings.targetAtsScore ? "pill-green" : "pill-amber"} tabular-nums`}>
                      ATS {scores[resume.id] ?? "—"}%
                    </span>
                    <span className="tabular-nums text-xs font-medium text-[#4D4B4B]">
                      {probabilities[resume.id] !== undefined ? `${probabilities[resume.id]}%` : "—"} shortlist
                    </span>
                    <Link className="button min-h-9 px-3 text-xs" href={`/resume-creator?resumeId=${encodeURIComponent(resume.id)}`}>
                      Edit
                    </Link>
                    <Link className="button min-h-9 px-3 text-xs" href={`/workspace/${resume.id}/report`}>
                      <BarChart3 size={13} />
                      Report
                    </Link>
                    <Link className="button button-primary min-h-9 px-3 text-xs" href={`/workspace/${resume.id}`}>
                      Analyze
                    </Link>
                    <button
                      aria-label={`Delete ${resume.fileName}`}
                      className="icon-button danger-icon"
                      disabled={Boolean(busy)}
                      onClick={() => void removeResume(resume.id)}
                      type="button"
                    >
                      {busy === resume.id ? <LoaderCircle className="animate-spin" size={16} /> : <Trash2 size={16} />}
                    </button>
                  </article>
                );
              })}
            {!loading && !visible.length && (
              <div className="card p-8 text-center">
                <FileText className="mx-auto text-[#0A66C2]" size={24} />
                <p className="mt-2 text-sm font-semibold text-[#1F1F1F]">
                  {owned.length ? "No resumes match this filter." : "No resumes are saved to this browser yet."}
                </p>
                <button className="button button-primary mt-4 text-xs" onClick={() => triggerAnalyzeModal()} type="button">
                  Analyze a Resume
                </button>
              </div>
            )}
          </section>
        </>
      )}

      <section className={`flex flex-wrap items-end justify-between gap-4 ${mode === "activity" ? "mt-8" : ""} mb-4`}>
        <div>
          <p className="eyebrow inline-flex items-center gap-1.5">
            <Settings2 size={13} /> Browser-scoped controls
          </p>
          <h1 className="page-title mt-1">Workspace Settings &amp; Security</h1>
          <p className="page-subtitle">Preferences and the optional Gemini key live in this browser only.</p>
        </div>
        {mode === "settings" && (
          <Link className="button text-xs" href="/activity">
            <Activity size={14} />
            View Recent Activity
          </Link>
        )}
      </section>

      {error && (
        <p className="error-note mb-4" role="alert">
          {error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5">
          <h2 className="text-base font-bold text-[#1F1F1F]">AI &amp; Backend Engine</h2>
          <div
            className={`mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${
              health ? "bg-[#ECFDF5] text-[#065F46]" : "bg-[#FEF2F2] text-[#991B1B]"
            }`}
          >
            {health ? <CheckCircle2 size={15} /> : <CircleX size={15} />}
            {health ? `Backend Connected · ${health.databaseMode ?? "ready"}` : "Backend unavailable"}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="pill text-[11px]">Execution: {health?.executionMode ?? "unknown"}</span>
            <span className="pill text-[11px]">Storage: {health?.databaseMode ?? "unknown"}</span>
          </div>
          <label className="field-label mt-5">
            Session Gemini API Key (Optional BYOK)
            <div className="flex items-center gap-2">
              <input
                autoComplete="off"
                className="field min-w-0 flex-1"
                onChange={(event) => saveGeminiKey(event.target.value)}
                placeholder="Paste an API key for this tab session"
                type={keyVisible ? "text" : "password"}
                value={geminiKey}
              />
              <button
                aria-label={keyVisible ? "Hide API key" : "Show API key"}
                className="button px-3 text-xs"
                onClick={() => setKeyVisible((v) => !v)}
                type="button"
              >
                {keyVisible ? "Hide" : "Show"}
              </button>
            </div>
          </label>
          <p className="fine-print mt-2">
            Stored in sessionStorage only and sent only as a request header. Cleared when this tab session ends.
          </p>
          <button className="button mt-3 text-xs" disabled={Boolean(busy)} onClick={() => void testGeminiKey()} type="button">
            {busy === "test-key" ? <LoaderCircle className="animate-spin" size={14} /> : null}
            Test Key with Role Analysis
          </button>
        </section>

        <section className="card p-5">
          <h2 className="text-base font-bold text-[#1F1F1F]">Career &amp; ATS Calibration</h2>
          <label className="field-label mt-4">
            Default Dream Role
            <input
              className="field"
              onChange={(event) => updateAppSettings({ defaultDreamRole: event.target.value })}
              placeholder="Choose a role"
              value={settings.defaultDreamRole}
            />
          </label>
          {roleSuggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {roleSuggestions.slice(0, 4).map((role) => (
                <button
                  className="pill pill-accent text-[11px]"
                  key={role}
                  onClick={() => {
                    updateAppSettings({ defaultDreamRole: role });
                    setRoleSuggestions([]);
                  }}
                  type="button"
                >
                  {role}
                </button>
              ))}
            </div>
          )}

          <fieldset className="mt-4 border-0 p-0">
            <legend className="mb-2 text-xs font-semibold text-[#4D4B4B]">Experience level</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["fresher", "early", "mid", "senior"] as const).map((level) => (
                <button
                  aria-pressed={settings.experienceLevel === level}
                  className={`min-h-9 rounded-lg border text-xs font-semibold transition-colors ${
                    settings.experienceLevel === level
                      ? "border-[#0A66C2] bg-[#0A66C2] text-white"
                      : "border-[#E3E3E3] bg-[#F7F7F9] text-[#4D4B4B] hover:border-[#0A66C2]"
                  }`}
                  key={level}
                  onClick={() => updateAppSettings({ experienceLevel: level })}
                  type="button"
                >
                  {level === "early" ? "1–3 Years" : level === "mid" ? "3–6 Years" : level === "senior" ? "Senior" : "Fresher"}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="field-label mt-4">
            Target ATS Threshold
            <span className="flex items-center gap-3">
              <input
                className="flex-1 accent-[#0A66C2]"
                max={100}
                min={0}
                onChange={(event) => updateAppSettings({ targetAtsScore: Number(event.target.value) })}
                type="range"
                value={settings.targetAtsScore}
              />
              <b className="tabular-nums text-sm text-[#0A66C2]">{settings.targetAtsScore}%</b>
            </span>
          </label>
        </section>

        <section className="card p-5">
          <h2 className="text-base font-bold text-[#1F1F1F]">Export Defaults &amp; Local Privacy</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <fieldset className="border-0 p-0">
              <legend className="mb-1.5 text-xs font-semibold text-[#4D4B4B]">Default Format</legend>
              <div className="grid grid-cols-2 gap-1.5">
                {(["pdf", "docx"] as const).map((format) => (
                  <button
                    aria-pressed={settings.preferredExportFormat === format}
                    className={`min-h-9 rounded-lg border text-xs font-bold transition-colors ${
                      settings.preferredExportFormat === format
                        ? "border-[#0A66C2] bg-[#0A66C2] text-white"
                        : "border-[#E3E3E3] bg-[#F7F7F9] text-[#4D4B4B]"
                    }`}
                    key={format}
                    onClick={() => updateAppSettings({ preferredExportFormat: format })}
                    type="button"
                  >
                    {format.toUpperCase()}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="border-0 p-0">
              <legend className="mb-1.5 text-xs font-semibold text-[#4D4B4B]">Page Size</legend>
              <div className="grid grid-cols-2 gap-1.5">
                {(["letter", "a4"] as const).map((size) => (
                  <button
                    aria-pressed={settings.preferredPageSize === size}
                    className={`min-h-9 rounded-lg border text-xs font-bold transition-colors ${
                      settings.preferredPageSize === size
                        ? "border-[#0A66C2] bg-[#0A66C2] text-white"
                        : "border-[#E3E3E3] bg-[#F7F7F9] text-[#4D4B4B]"
                    }`}
                    key={size}
                    onClick={() => updateAppSettings({ preferredPageSize: size })}
                    type="button"
                  >
                    {size === "letter" ? "Letter" : "A4"}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          <label className="mt-4 flex cursor-pointer items-start gap-2.5">
            <input
              checked={settings.showDeveloperJson}
              className="mt-0.5 accent-[#0A66C2]"
              onChange={(event) => updateAppSettings({ showDeveloperJson: event.target.checked })}
              type="checkbox"
            />
            <span>
              <b className="block text-xs text-[#1F1F1F]">Developer JSON Inspector</b>
              <small className="block text-xs text-[#4D4B4B]">
                Show raw API payloads on analysis pages (off by default).
              </small>
            </span>
          </label>

          <div className="mt-5 grid gap-2 border-t border-[#E3E3E3] pt-4">
            <button className="button w-full text-xs" disabled={busy === "export"} onClick={() => void exportAllData()} type="button">
              {busy === "export" ? <LoaderCircle className="animate-spin" size={14} /> : <Download size={14} />}
              Export All Data (.json)
            </button>
            <button
              className="button button-danger w-full text-xs"
              disabled={busy === "delete-all"}
              onClick={() => void deleteAllOwned()}
              type="button"
            >
              {busy === "delete-all" ? <LoaderCircle className="animate-spin" size={14} /> : <Trash2 size={14} />}
              Delete All My Resumes from Server
            </button>
          </div>
        </section>
      </div>

      {mode === "settings" && (
        <div className="mt-5">
          <ProfileSecuritySettings />
        </div>
      )}

      <p className="fine-print mt-5">
        Owned resumes: {owned.length}. ResumeScreen does not create accounts or sync history between browsers.
      </p>
    </main>
  );
}
