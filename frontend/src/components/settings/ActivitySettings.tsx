"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity, CheckCircle2, CircleX, Download, FileText, LoaderCircle, Search,
  Settings2, ShieldCheck, Trash2,
} from "lucide-react";
import type { ResumeSummary } from "@resume-screening/shared/types";
import {
  analyzeDreamJob, deleteResume, evaluateCareerProfile, getHealth, getParserXray, getResume, getResumes,
  matchRoles, safeErrorMessage, suggestRoles, type HealthResponse,
} from "@/lib/apiClient";
import { useAppSettings, updateAppSettings, removeOwnedResumeId } from "@/lib/settingsStore";
import { useCareerProfile } from "@/lib/profileStore";
import { useToast } from "@/components/layout/ToastProvider";
import { ActivityRowSkeleton } from "@/components/layout/Skeletons";
import { ProfileSecuritySettings } from "./ProfileSecuritySettings";

type ActivityFilter = "all" | "pdf" | "docx" | "image" | "creator";

function messageOf(error: unknown): string {
  return safeErrorMessage(error);
}

function saveDownload(data: unknown, fileName: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = fileName; anchor.click();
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
    try { setGeminiKey(sessionStorage.getItem("byokGeminiKey") ?? ""); }
    catch (cause) { setError(messageOf(cause)); }
    void Promise.all([getHealth(), getResumes()])
      .then(([healthResult, resumeResult]) => {
        if (active) { setHealth(healthResult); setResumes(resumeResult); }
      })
      .catch((cause: unknown) => { if (active) setError(messageOf(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const owned = useMemo(() => resumes.filter((resume) => settings.ownedResumeIds.includes(resume.id)), [resumes, settings.ownedResumeIds]);
  const visible = useMemo(() => owned.filter((resume) => {
    const matchesText = resume.fileName.toLowerCase().includes(query.trim().toLowerCase());
    const isCreator = settings.creatorResumeIds.includes(resume.id);
    const matchesFilter = filter === "all" || (filter === "pdf" && resume.fileType === "application/pdf") ||
      (filter === "docx" && resume.fileType.includes("wordprocessingml")) ||
      (filter === "image" && resume.fileType.startsWith("image/")) || (filter === "creator" && isCreator);
    return matchesText && matchesFilter;
  }), [filter, owned, query, settings.creatorResumeIds]);

  useEffect(() => {
    let active = true;
    if (!owned.length) { setScores({}); setProbabilities({}); return; }
    void Promise.all(owned.slice(0, 12).map(async (resume) => {
      const [xray, roles] = await Promise.allSettled([getParserXray(resume.id), matchRoles(resume.id)]);
      return {
        id: resume.id,
        score: xray.status === "fulfilled" ? xray.value.atsParsabilityScore : undefined,
        probability: roles.status === "fulfilled" ? roles.value.roles[0]?.hiringProbability : undefined,
      };
    })).then((results) => {
      if (!active) return;
      setScores(results.reduce<Record<string, number>>((accumulator, item) => {
        if (item.score !== undefined) accumulator[item.id] = item.score;
        return accumulator;
      }, {}));
      setProbabilities(results.reduce<Record<string, number>>((accumulator, item) => {
        if (item.probability !== undefined) accumulator[item.id] = item.probability;
        return accumulator;
      }, {}));
    });
    return () => { active = false; };
  }, [owned]);

  useEffect(() => {
    const role = settings.defaultDreamRole.trim();
    if (!role) { setRoleSuggestions([]); return; }
    let active = true;
    const timer = window.setTimeout(() => {
      void suggestRoles(role).then((result) => { if (active) setRoleSuggestions(result.suggestions.map((item) => item.title)); })
        .catch(() => { if (active) setRoleSuggestions([]); });
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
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
    } catch (cause) { const message = messageOf(cause); setError(message); toast(message, "error"); }
    finally { setBusy(""); }
  }

  async function deleteAllOwned() {
    if (!owned.length) { toast("There are no browser-owned resumes to delete."); return; }
    if (!window.confirm(`Permanently delete all ${owned.length} resumes uploaded from this browser?`)) return;
    setBusy("delete-all"); setError("");
    const outcomes = await Promise.allSettled(owned.map((resume) => deleteResume(resume.id)));
    const deletedIds = owned.filter((_resume, index) => outcomes[index].status === "fulfilled").map((resume) => resume.id);
    deletedIds.forEach(removeOwnedResumeId);
    setResumes((current) => current.filter((resume) => !deletedIds.includes(resume.id)));
    const failures = outcomes.filter((outcome) => outcome.status === "rejected");
    if (failures.length) {
      const message = `Deleted ${deletedIds.length} resume(s); ${failures.length} could not be deleted.`;
      setError(message); toast(message, "error");
    } else toast("All browser-owned resumes were deleted.", "success");
    setBusy("");
  }

  async function testGeminiKey() {
    const resume = owned[0];
    if (!resume) { toast("Upload a resume before testing Gemini-backed analysis.", "info"); return; }
    setBusy("test-key");
    try {
      const role = settings.defaultDreamRole || resume.selectedDreamJob || "Backend Developer";
      const result = await analyzeDreamJob(resume.id, { targetRole: role });
      toast(result.executionMode === "ai" ? "Gemini API key is working; AI analysis completed." : "Request succeeded in heuristic mode. Verify the key and model if you expected AI.", result.executionMode === "ai" ? "success" : "info");
    } catch (cause) { const message = messageOf(cause); setError(message); toast(message, "error"); }
    finally { setBusy(""); }
  }

  function saveGeminiKey(value: string) {
    setGeminiKey(value);
    try {
      if (value) sessionStorage.setItem("byokGeminiKey", value);
      else sessionStorage.removeItem("byokGeminiKey");
    } catch (cause) { const message = messageOf(cause); setError(message); toast(message, "error"); }
  }

  async function exportAllData() {
    if (career.pinEnabled && career.isLocked) {
      toast("Unlock the Career Profile before exporting it.", "error");
      return;
    }
    setBusy("export");
    try {
      const resumeData = await Promise.all(owned.map(async (resume) => {
        return getResume(resume.id);
      }));
      const profile = career.profile ? await evaluateCareerProfile(career.profile).then((result) => result.profile) : null;
      saveDownload({ exportedAt: new Date().toISOString(), profile, settings: { ...settings, showDeveloperJson: settings.showDeveloperJson }, resumes: resumeData }, "resumescreen-export.json");
      toast("Your browser-owned data was exported as JSON.", "success");
    } catch (cause) { const message = messageOf(cause); setError(message); toast(message, "error"); }
    finally { setBusy(""); }
  }

  return (
    <main className="page-shell">
      {mode === "activity" && <>
        <section className="card activity-heading">
          <div><p className="eyebrow"><Activity size={13} /> Private browser history</p><h1 className="page-title">Recent Activity</h1><p className="page-subtitle">Only resumes in this browser’s owned-resume list are shown. Server records from other browsers stay hidden.</p></div>
          <div className="activity-filters">
            <label className="activity-search"><Search size={16} /><input aria-label="Search resumes" onChange={(event) => setQuery(event.target.value)} placeholder="Search resumes…" value={query} /></label>
            {(["all", "pdf", "docx", "image", "creator"] as ActivityFilter[]).map((kind) => <button className={`filter-pill ${filter === kind ? "selected" : ""}`} key={kind} onClick={() => setFilter(kind)} type="button">{kind === "all" ? "All" : kind === "pdf" ? "PDF" : kind === "docx" ? "DOCX" : kind === "image" ? "Images" : "Creator Exports"}</button>)}
          </div>
        </section>
        <section aria-label="Resume activity list" className="activity-list">
          {loading && <div className="activity-skeleton-list"><ActivityRowSkeleton /><ActivityRowSkeleton /><ActivityRowSkeleton /></div>}
          {!loading && visible.map((resume) => <article className="card activity-resume-row" key={resume.id}>
            <span className={`file-icon ${resume.fileType === "application/pdf" ? "pdf" : resume.fileType.startsWith("image/") ? "image" : "docx"}`}><FileText size={22} /></span>
            <div className="activity-resume-name"><strong>{resume.fileName}</strong><small>{resume.selectedDreamJob || "Resume analysis"} · {new Date(resume.updatedAt).toLocaleString()}</small></div>
            {settings.creatorResumeIds.includes(resume.id) && <span className="pill pill-blue">Creator Export</span>}
            <span className={`pill ${(scores[resume.id] ?? 0) >= settings.targetAtsScore ? "pill-green" : "pill-amber"}`}>ATS {scores[resume.id] ?? "—"}%</span>
            <span className="probability-inline">{probabilities[resume.id] !== undefined ? `${probabilities[resume.id]}%` : "—"} shortlist</span>
            <Link className="button button-primary" href={`/workspace/${resume.id}`}>Open Analyzer</Link>
            <button aria-label={`Delete ${resume.fileName}`} className="icon-button danger-icon" disabled={Boolean(busy)} onClick={() => void removeResume(resume.id)} type="button">{busy === resume.id ? <LoaderCircle className="animate-spin" size={16} /> : <Trash2 size={16} />}</button>
          </article>)}
          {!loading && !visible.length && <div className="card empty-activity"><FileText size={22} /><p>{owned.length ? "No resumes match this filter." : "No resumes are saved to this browser yet."}</p><Link className="button button-primary" href="/#upload">Upload a resume</Link></div>}
        </section>
      </>}

      <section className="settings-title">
        <div><p className="eyebrow"><Settings2 size={13} /> Browser-scoped controls</p><h1 className="page-title">Workspace Settings & Security</h1><p className="page-subtitle">Preferences and the optional Gemini key live in this browser only.</p></div>
        {mode === "settings" && <Link className="button" href="/activity">View Recent Activity <Activity size={15} /></Link>}
      </section>
      {error && <p className="error-note mt-4" role="alert">{error}</p>}
      <div className="settings-grid">
        <section className="card settings-card">
          <h2>AI & Backend Engine</h2>
          <div className={`health-status ${health ? "online" : "offline"}`}>{health ? <CheckCircle2 size={16} /> : <CircleX size={16} />}{health ? `Backend Connected · ${health.databaseMode ?? "ready"}` : "Backend unavailable"}</div>
          <div className="settings-badges"><span className="pill">Execution: {health?.executionMode ?? "unknown"}</span><span className="pill">Storage: {health?.databaseMode ?? "unknown"}</span></div>
          <label className="field-label mt-5">Session Gemini API Key (Optional BYOK)<span className="key-entry"><input autoComplete="off" className="field" onChange={(event) => saveGeminiKey(event.target.value)} placeholder="Paste an API key for this tab session" type={keyVisible ? "text" : "password"} value={geminiKey} /><button aria-label={keyVisible ? "Hide API key" : "Show API key"} className="button" onClick={() => setKeyVisible((visible) => !visible)} type="button">{keyVisible ? "Hide" : "Show"}</button></span></label>
          <p className="fine-print">Stored in sessionStorage only and sent only as a request header. It is cleared when this tab session ends.</p>
          <button className="button mt-3" disabled={Boolean(busy)} onClick={() => void testGeminiKey()} type="button">{busy === "test-key" ? <LoaderCircle className="animate-spin" size={15} /> : null}Test Key with Role Analysis</button>
        </section>
        <section className="card settings-card">
          <h2>Career & ATS Calibration</h2>
          <label className="field-label mt-4">Default Dream Role<input className="field" onChange={(event) => updateAppSettings({ defaultDreamRole: event.target.value })} placeholder="Choose a role" value={settings.defaultDreamRole} /></label>
          {roleSuggestions.length > 0 && <div className="suggestion-row">{roleSuggestions.slice(0, 4).map((role) => <button className="pill pill-blue" key={role} onClick={() => { updateAppSettings({ defaultDreamRole: role }); setRoleSuggestions([]); }} type="button">{role}</button>)}</div>}
          <fieldset className="settings-fieldset"><legend>Experience level</legend><div className="segment-grid">{(["fresher", "early", "mid", "senior"] as const).map((level) => <button aria-pressed={settings.experienceLevel === level} className={settings.experienceLevel === level ? "segment selected" : "segment"} key={level} onClick={() => updateAppSettings({ experienceLevel: level })} type="button">{level === "early" ? "1–3 Years" : level === "mid" ? "3–6 Years" : level === "senior" ? "Senior" : "Fresher"}</button>)}</div></fieldset>
          <label className="field-label mt-5">Target ATS Threshold <span className="slider-heading"><input max="100" min="0" onChange={(event) => updateAppSettings({ targetAtsScore: Number(event.target.value) })} type="range" value={settings.targetAtsScore} /><b className="tabular-nums">{settings.targetAtsScore}%</b></span></label>
        </section>
        <section className="card settings-card">
          <h2>Export Defaults & Local Privacy</h2>
          <div className="export-choice-grid">
            <fieldset className="settings-fieldset"><legend>Default Format</legend><div className="segment-grid two">{(["pdf", "docx"] as const).map((format) => <button aria-pressed={settings.preferredExportFormat === format} className={settings.preferredExportFormat === format ? "segment selected" : "segment"} key={format} onClick={() => updateAppSettings({ preferredExportFormat: format })} type="button">{format.toUpperCase()}</button>)}</div></fieldset>
            <fieldset className="settings-fieldset"><legend>Page Size</legend><div className="segment-grid two">{(["letter", "a4"] as const).map((size) => <button aria-pressed={settings.preferredPageSize === size} className={settings.preferredPageSize === size ? "segment selected" : "segment"} key={size} onClick={() => updateAppSettings({ preferredPageSize: size })} type="button">{size.toUpperCase()}</button>)}</div></fieldset>
          </div>
          <label className="toggle-row"><input checked={settings.showDeveloperJson} onChange={(event) => updateAppSettings({ showDeveloperJson: event.target.checked })} type="checkbox" /><span><b>Developer JSON Inspector</b><small>Show raw API payloads on analysis pages (off by default).</small></span></label>
          <div className="privacy-actions">
            <button className="button w-full" disabled={busy === "export"} onClick={() => void exportAllData()} type="button">{busy === "export" ? <LoaderCircle className="animate-spin" size={15} /> : <Download size={15} />}Export All Data (.json)</button>
            <button className="button button-danger w-full" disabled={busy === "delete-all"} onClick={() => void deleteAllOwned()} type="button">{busy === "delete-all" ? <LoaderCircle className="animate-spin" size={15} /> : <Trash2 size={15} />}Delete All My Resumes from Server</button>
          </div>
        </section>
      </div>
      {mode === "settings" && <div className="settings-security-section"><ProfileSecuritySettings /></div>}
      <p className="fine-print mt-5">Owned resumes: {owned.length}. The app does not create accounts or sync history between browsers.</p>
    </main>
  );
}
