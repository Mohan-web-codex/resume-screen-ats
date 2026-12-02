"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowUpRight, Check, Eye, FileCheck2, LoaderCircle, Plus, ScanEye, Search, Sparkles, Target, X } from "lucide-react";
import type {
  BulletRewriteResponse,
  DreamJobResponse,
  ParserXrayResponse,
  RecruiterScanResponse,
  ResumeRecord,
  RoleMatchResponse,
  RoleSuggestionResponse,
  SimulateAtsScoreResponse,
} from "@resume-screening/shared/types";
import {
  analyzeDreamJob,
  autoFillProfile,
  getParserXray,
  getRecruiterScan,
  getResume,
  matchRoles,
  rewriteBullets,
  simulateAtsScore,
  suggestRoles,
} from "@/lib/apiClient";
import { RawJsonPanel } from "@/components/RawJsonPanel";
import { useCareerProfile } from "@/lib/profileStore";
import { useToast } from "@/components/layout/ToastProvider";
import { ScoreCardSkeleton } from "@/components/layout/Skeletons";

const cardClass = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const inputClass = "w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

function renderTruthLockedBullet(
  text: string,
  values: Record<string, string>,
  onChange: (placeholder: string, value: string) => void,
) {
  return text.split(/(\[add [^\]]+\])/giu).map((part, index) =>
    /^\[add [^\]]+\]$/iu.test(part)
      ? <input aria-label={`Verified metric for ${part.slice(1, -1)}`} className="metric-placeholder-input" key={`${part}-${index}`} onChange={(event) => onChange(part, event.target.value)} placeholder={part.slice(1, -1)} title="Enter a real value you can verify" value={values[part] ?? ""} />
      : part,
  );
}

function displayError(cause: unknown): string {
  return cause instanceof Error ? cause.message : "The request could not be completed.";
}

export default function OverviewPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const router = useRouter();
  const career = useCareerProfile();
  const { toast } = useToast();
  const [resume, setResume] = useState<ResumeRecord | null>(null);
  const [roles, setRoles] = useState<RoleMatchResponse | null>(null);
  const [xray, setXray] = useState<ParserXrayResponse | null>(null);
  const [scan, setScan] = useState<RecruiterScanResponse | null>(null);
  const [gap, setGap] = useState<DreamJobResponse | null>(null);
  const [simulation, setSimulation] = useState<SimulateAtsScoreResponse | null>(null);
  const [suggestions, setSuggestions] = useState<RoleSuggestionResponse["suggestions"]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [targetRole, setTargetRole] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [rewriterJobDescription, setRewriterJobDescription] = useState("");
  const [rewrites, setRewrites] = useState<BulletRewriteResponse | null>(null);
  const [acceptedRewrites, setAcceptedRewrites] = useState<Record<number, string>>({});
  const [placeholderValues, setPlaceholderValues] = useState<Record<number, Record<string, string>>>({});
  const [proposedSkills, setProposedSkills] = useState<string[]>([]);
  const [skillDraft, setSkillDraft] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState<"xray" | "scan" | null>(null);
  const [drawerError, setDrawerError] = useState("");

  const sourceBullets = useMemo(() => resume ? [
    ...resume.parsedProfile.experience.flatMap((entry) => entry.bullets),
    ...resume.parsedProfile.projects.flatMap((project) => project.bullets),
  ] : [], [resume]);
  const projectedBullets = useMemo(
    () => sourceBullets.map((bullet, index) => acceptedRewrites[index] ?? bullet),
    [acceptedRewrites, sourceBullets],
  );
  const suggestedRequiredSkills = gap?.realtimeRequiredSkills ?? roles?.roles[0]?.realtimeRequiredSkills;
  const score = simulation?.score ?? xray?.atsParsabilityScore ?? 0;
  const recommendedProbability = roles?.roles[0]?.hiringProbability ?? 0;
  const dreamProbability = simulation?.hiringProbability ?? gap?.hiringProbability ?? 0;
  const currentProbability = roles?.roles.find((role) => role.roleTitle === (gap?.targetRole ?? targetRole))?.hiringProbability ?? recommendedProbability;
  const rawData = { resume, roleMatches: roles, dreamJob: gap, scoreSimulation: simulation, parserXray: xray, recruiterScan: scan, bulletRewrites: rewrites };

  useEffect(() => {
    let active = true;
    async function loadWorkspace() {
      const results = await Promise.allSettled([
        getResume(resumeId),
        matchRoles(resumeId),
        getParserXray(resumeId),
        getRecruiterScan(resumeId),
      ]);
      if (!active) return;
      const [resumeResult, rolesResult, xrayResult, scanResult] = results;
      if (resumeResult.status === "fulfilled") {
        setResume(resumeResult.value);
        setProposedSkills(resumeResult.value.parsedProfile.skills);
        setTargetRole(resumeResult.value.selectedDreamJob ?? "");
        if (resumeResult.value.selectedDreamJob) {
          try {
            const result = await analyzeDreamJob(resumeId, { targetRole: resumeResult.value.selectedDreamJob });
            if (active) setGap(result);
          } catch (cause) {
            if (active) setError(displayError(cause));
          }
        }
        try {
          const result = await simulateAtsScore(resumeId, {
            skills: resumeResult.value.parsedProfile.skills,
            ...(resumeResult.value.selectedDreamJob ? { targetRole: resumeResult.value.selectedDreamJob } : {}),
          });
          if (active) setSimulation(result);
        } catch (cause) {
          if (active) setError(displayError(cause));
        }
      } else {
        setError(displayError(resumeResult.reason));
      }
      if (rolesResult.status === "fulfilled") setRoles(rolesResult.value);
      if (xrayResult.status === "fulfilled") setXray(xrayResult.value);
      if (scanResult.status === "fulfilled") setScan(scanResult.value);
      const failed = results.filter((result) => result.status === "rejected");
      if (failed.length && resumeResult.status === "fulfilled") setError("Some analysis data could not be loaded. You can retry from the linked tools.");
    }
    void loadWorkspace();
    return () => { active = false; };
  }, [resumeId]);

  useEffect(() => {
    const query = targetRole.trim();
    if (!query || !showSuggestions) {
      setSuggestions([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void suggestRoles(query)
        .then((result) => { if (active) setSuggestions(result.suggestions); })
        .catch(() => { if (active) setSuggestions([]); });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [showSuggestions, targetRole]);

  const runSimulation = useCallback(async (skills: string[], bullets: string[], role = targetRole || gap?.targetRole) => {
    setBusy("score");
    setError("");
    try {
      const result = await simulateAtsScore(resumeId, {
        skills,
        bullets,
        ...(role ? { targetRole: role } : {}),
      });
      setSimulation(result);
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy("");
    }
  }, [gap?.targetRole, resumeId, targetRole]);

  async function runDreamJob(role = targetRole) {
    if (!role.trim()) return;
    setBusy("dream-job");
    setError("");
    setTargetRole(role);
    setShowSuggestions(false);
    try {
      const result = await analyzeDreamJob(resumeId, {
        targetRole: role,
        ...(jobDescription.trim() ? { jobDescription } : {}),
      });
      setGap(result);
      const projected = await simulateAtsScore(resumeId, {
        skills: proposedSkills,
        bullets: projectedBullets,
        targetRole: result.targetRole,
      });
      setSimulation(projected);
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy("");
    }
  }

  async function updateCareerProfile() {
    if (career.isLocked) {
      toast("Unlock your Career Profile before importing resume details.", "info");
      router.push("/profile");
      return;
    }
    setBusy("profile");
    setError("");
    try {
      const result = await autoFillProfile(resumeId, career.profile ?? undefined);
      career.saveProfile(result.profile);
      toast(`Career Profile updated from this resume. ${result.missingFields.length} details remain to review.`, "success");
      router.push("/profile?wizard=1");
    } catch (cause) {
      const message = displayError(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  function addSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const skill = skillDraft.trim();
    if (!skill) return;
    const next = Array.from(new Set([...proposedSkills, skill]));
    setProposedSkills(next);
    setSkillDraft("");
    void runSimulation(next, projectedBullets);
  }

  function toggleSkill(skill: string) {
    const exists = proposedSkills.some((candidate) => candidate.toLowerCase() === skill.toLowerCase());
    const next = exists
      ? proposedSkills.filter((candidate) => candidate.toLowerCase() !== skill.toLowerCase())
      : [...proposedSkills, skill];
    setProposedSkills(next);
    void runSimulation(next, projectedBullets);
  }

  async function submitRewrites() {
    if (!rewriterJobDescription.trim()) return;
    setBusy("rewriter");
    setError("");
    try {
      const result = await rewriteBullets(resumeId, {
        jobDescription: rewriterJobDescription,
        ...(sourceBullets.length ? { bullets: sourceBullets } : {}),
      });
      setRewrites(result);
      setAcceptedRewrites({});
      setPlaceholderValues({});
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy("");
    }
  }

  async function openToolDrawer(tool: "xray" | "scan") {
    setDrawer(tool);
    setDrawerError("");
    setBusy("tool");
    try {
      if (tool === "xray") setXray(await getParserXray(resumeId));
      else setScan(await getRecruiterScan(resumeId));
    } catch (cause) {
      setDrawerError(displayError(cause));
    } finally {
      setBusy("");
    }
  }

  function updatePlaceholder(index: number, placeholder: string, value: string) {
    setPlaceholderValues((current) => ({
      ...current,
      [index]: { ...current[index], [placeholder]: value },
    }));
  }

  function applyRewrite(index: number, rewrittenBullet: string) {
    const values = placeholderValues[index] ?? {};
    const filledBullet = rewrittenBullet.replace(/\[add [^\]]+\]/giu, (placeholder) => values[placeholder]?.trim() || placeholder);
    const next = { ...acceptedRewrites };
    if (next[index] === filledBullet) delete next[index];
    else next[index] = filledBullet;
    setAcceptedRewrites(next);
    const bullets = sourceBullets.length
      ? sourceBullets.map((bullet, bulletIndex) => next[bulletIndex] ?? bullet)
      : Object.values(next);
    void runSimulation(proposedSkills, bullets);
  }

  const activeRole = gap?.targetRole ?? targetRole;
  const requiredSkillGroups = [
    { label: "Core", skills: suggestedRequiredSkills?.core ?? [] },
    { label: "Trending 2026", skills: suggestedRequiredSkills?.trendingInDemand ?? [] },
    { label: "Nice to have", skills: suggestedRequiredSkills?.niceToHave ?? [] },
  ];

  return (
    <section className="mx-auto max-w-7xl">
      <header className="analyzer-commandbar">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><FileCheck2 size={20} />{resume ? <h1 className="break-all text-xl font-bold">{resume.fileName}</h1> : error ? <h1 className="text-xl font-bold">Resume workspace</h1> : <span aria-label="Loading resume" className="skeleton-line workspace-title-skeleton" role="status" />}<span className="pill pill-green"><Check size={14} />{xray?.parserTraps.length ?? resume?.parserTraps.length ?? "—"} Parser Traps</span><span className="pill pill-blue">Execution: {xray?.executionMode ?? roles?.executionMode ?? "…"}</span></div>
          <p className="mt-2 text-sm text-slate-500">{resume?.parsedProfile.contact.name ?? "Profile overview"}{resume?.parsedProfile.contact.location ? ` · ${resume.parsedProfile.contact.location}` : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="button" disabled={!resume || Boolean(busy)} onClick={() => void updateCareerProfile()} type="button"><FileCheck2 size={16} />{busy === "profile" ? "Updating Profile…" : "Update Career Profile from This Resume"}</button>
          <button className="button" disabled={!resume || busy === "tool"} onClick={() => void openToolDrawer("xray")} type="button"><ScanEye size={16} />Inspect ATS X-Ray</button>
          <button className="button" disabled={!resume || busy === "tool"} onClick={() => void openToolDrawer("scan")} type="button"><Eye size={16} />6-Second Recruiter Scan</button>
        </div>
      </header>

      {error && <p className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
      {!resume && !error && <section aria-label="Resume analysis loading" className="card mt-6 p-5"><ScoreCardSkeleton /></section>}
      {resume && <>
        <section className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(270px,0.7fr)]">
          <article className={cardClass}>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Profile summary</p>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{resume.parsedProfile.summary || "No summary section was detected. Add a concise profile summary to clarify your focus."}</p>
                <p className="mt-3 break-all text-sm text-slate-500">{[resume.parsedProfile.contact.email, resume.parsedProfile.contact.phone].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="shrink-0 text-center">
                <svg aria-label={`ATS score ${score} out of 100`} className="ats-donut" role="img" viewBox="0 0 120 120">
                  <circle className="ats-donut-track" cx="60" cy="60" r="48" />
                  <circle className="ats-donut-value" cx="60" cy="60" r="48" strokeDasharray={`${(Math.max(0, Math.min(score, 100)) / 100) * 301.6} 301.6`} />
                  <text className="ats-donut-score" textAnchor="middle" x="60" y="58">{score}</text><text className="ats-donut-total" textAnchor="middle" x="60" y="76">/ 100</text>
                </svg>
                <p className="mt-2 text-xs font-semibold text-slate-500">Live ATS score</p>
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {(simulation?.scoreBreakdown.categories ?? xray?.scoreBreakdown.categories ?? []).map((category) => (
                <div key={category.key}>
                  <div className="flex justify-between gap-3 text-xs"><span className="text-slate-600">{category.label}</span><span className="font-semibold text-slate-800">{category.score}%</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${category.score}%` }} /></div>
                </div>
              ))}
            </div>
            <details className="mt-5 rounded-xl border border-slate-200">
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-700">ATS X-Ray & 6-Second Scan details</summary>
              <div className="grid gap-4 border-t border-slate-100 p-4 lg:grid-cols-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Parser traps ({xray?.parserTraps.length ?? resume.parserTraps.length})</h3>
                  {(xray?.parserTraps ?? resume.parserTraps).length
                    ? <ul className="mt-2 space-y-2">{(xray?.parserTraps ?? resume.parserTraps).map((trap, index) => <li className="rounded-lg bg-amber-50 p-3 text-xs text-amber-950" key={`${trap.type}-${trap.page}-${index}`}><strong>{trap.type} · page {trap.page}</strong><p className="mt-1">{trap.fixAdvice}</p></li>)}</ul>
                    : <p className="mt-2 text-sm text-emerald-700">No parser traps detected.</p>}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">6-Second Scan</h3>
                  <p className="mt-2 text-sm text-slate-600">Top-third anchors: {scan?.topThirdAnchorScore ?? "—"}% · F-pattern: {scan?.fPatternScannabilityScore ?? "—"}% · quantified bullets: {scan?.quantifiedMetricRatio ?? "—"}%</p>
                  <ul className="mt-3 list-inside list-disc space-y-1 text-xs text-slate-600">{scan?.denseParagraphs.slice(0, 4).map((item) => <li key={`${item.page}-${item.text.slice(0, 24)}`}>Page {item.page}: {item.wordCount} words in a dense paragraph</li>)}</ul>
                </div>
                <div className="flex flex-wrap gap-3 text-sm font-semibold text-indigo-700 lg:col-span-2">
                  <Link href={`/workspace/${resumeId}/xray`}>Open full X-Ray <ArrowUpRight className="inline h-4 w-4" /></Link>
                  <Link href={`/workspace/${resumeId}/scan`}>Open full scan <ArrowUpRight className="inline h-4 w-4" /></Link>
                </div>
              </div>
            </details>
          </article>
          <article className={cardClass}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold text-slate-900">Skills in this resume</h2>
              <span className="text-xs text-slate-500">{proposedSkills.length} indexed</span>
            </div>
            <div className="mt-3 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
              {proposedSkills.map((skill) => <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-800" key={skill}>{skill}</span>)}
              {!proposedSkills.length && <span className="text-sm text-slate-500">No skills detected yet.</span>}
            </div>
            <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
              <Link className="rounded-lg bg-slate-100 px-3 py-2 text-slate-700 hover:bg-indigo-50" href={`/workspace/${resumeId}/xray`}>X-Ray</Link>
              <Link className="rounded-lg bg-slate-100 px-3 py-2 text-slate-700 hover:bg-indigo-50" href={`/workspace/${resumeId}/rewriter`}>Bullet rewriter</Link>
              <Link className="rounded-lg bg-slate-100 px-3 py-2 text-slate-700 hover:bg-indigo-50" href={`/workspace/${resumeId}/scan`}>Recruiter scan</Link>
            </div>
          </article>
        </section>

        <section className="mt-5 grid gap-4 xl:grid-cols-2" id="role-matcher">
          <article className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="font-semibold text-slate-900">Recommended jobs matching your skills</h2><p className="mt-1 text-xs text-slate-500">Role matches load automatically from the indexed resume skills.</p></div>
              {busy === "match" && <LoaderCircle className="h-4 w-4 animate-spin text-indigo-600" />}
            </div>
            <div className="mt-4 space-y-3">
              {(roles?.roles ?? []).map((role) => (
                <article className="rounded-xl border border-slate-200 p-4" key={role.roleTitle}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0"><h3 className="break-words font-semibold text-slate-900">{role.roleTitle}</h3><p className="mt-1 text-xs text-slate-500">{role.probabilityBand} shortlist outlook</p></div>
                    <div className="flex gap-3 text-right"><span className="text-sm font-bold text-indigo-700">{role.matchScore}%<small className="block text-[10px] font-medium text-slate-400">match</small></span><span className="text-sm font-bold text-emerald-700">{role.hiringProbability}%<small className="block text-[10px] font-medium text-slate-400">shortlist</small></span></div>
                  </div>
                  <p className="mt-3 text-xs text-emerald-800">Matched: {role.matchingSkills.join(", ") || "Build evidence for core skills"}</p>
                  <p className="mt-1 text-xs text-slate-600">Gaps: {role.missingSkills.slice(0, 5).join(", ") || "Core skills covered"}</p>
                  <button className="mt-3 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50" disabled={Boolean(busy)} onClick={() => void runDreamJob(role.roleTitle)} type="button"><Target className="h-3.5 w-3.5" /> Set as target</button>
                </article>
              ))}
              {!roles && <ScoreCardSkeleton />}
            </div>
          </article>

          <article className={cardClass}>
            <h2 className="font-semibold text-slate-900">Dream job search & probability</h2>
            <div className="relative mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600" htmlFor="target-role">Target role</label>
              <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><input autoComplete="off" className={`${inputClass} pl-9`} id="target-role" onChange={(event) => { setTargetRole(event.target.value); setShowSuggestions(true); }} onFocus={() => setShowSuggestions(Boolean(targetRole))} placeholder="Try ml, ai, backend, frontend…" value={targetRole} /></div>
              {showSuggestions && suggestions.length > 0 && targetRole.trim() && <ul className="absolute z-10 mt-1 max-h-52 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm">{suggestions.map((suggestion) => <li key={suggestion.title}><button className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-indigo-50" onClick={() => { setTargetRole(suggestion.title); setSuggestions([]); setShowSuggestions(false); }} type="button"><span>{suggestion.title}</span><span className="text-xs text-slate-400">{suggestion.matchScore}%</span></button></li>)}</ul>}
            </div>
            <label className="mt-3 block text-xs font-semibold text-slate-600" htmlFor="dream-job-description">Optional job description</label>
            <textarea className={`${inputClass} mt-1.5 min-h-24`} id="dream-job-description" onChange={(event) => setJobDescription(event.target.value)} placeholder="Paste a job description to refine required skills" value={jobDescription} />
            <button className="mt-3 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50" disabled={!targetRole.trim() || Boolean(busy)} onClick={() => void runDreamJob()} type="button">{busy === "dream-job" ? "Analyzing…" : "Run skill-gap analysis"}</button>
            {gap && <div className="mt-4 rounded-xl bg-indigo-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold text-indigo-950">{gap.targetRole}</h3><p className="text-xs text-indigo-800">{gap.probabilityBand} shortlist outlook</p></div><div className="text-right"><strong className="text-xl text-indigo-800">{gap.matchScore}%</strong><span className="ml-1 text-xs text-indigo-700">match</span><strong className="ml-3 text-xl text-emerald-700">{dreamProbability}%</strong><span className="ml-1 text-xs text-emerald-800">shortlist</span></div></div>
              <p className="mt-2 text-xs text-slate-600">Recommended job probability: {recommendedProbability}%</p>
              <div className="probability-comparison">
                <div><strong>Current: {currentProbability}%</strong><strong>Simulated: {dreamProbability}%</strong></div>
                <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.max(0, Math.min(dreamProbability, 100))}%`, background: "#15803d" }} /></div>
              </div>
              <p className="mt-2 text-xs text-emerald-800">Matched: {gap.matchedSkills.join(", ") || "No direct matches yet"}</p>
              <p className="mt-1 text-xs text-amber-900">Core gaps: {gap.missingCoreSkills.join(", ") || "None identified"}</p>
              <p className="mt-1 text-xs text-amber-900">Trending gaps: {gap.missingTrendingSkills.join(", ") || "None identified"}</p>
              <div className="mt-4 space-y-3">{requiredSkillGroups.map((group) => <div key={group.label}><p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">{group.label}</p><div className="flex flex-wrap gap-1.5">{group.skills.map((skill) => {
                const matched = proposedSkills.some((candidate) => candidate.toLowerCase() === skill.toLowerCase());
                return <button aria-pressed={matched} className={`rounded-full px-2.5 py-1 text-xs ${matched ? "bg-emerald-100 text-emerald-800" : "bg-white text-slate-700 ring-1 ring-slate-200"} hover:ring-indigo-400`} key={`${group.label}-${skill}`} onClick={() => toggleSkill(skill)} type="button">{matched ? <Check className="mr-1 inline h-3 w-3" /> : <Plus className="mr-1 inline h-3 w-3" />}{skill}</button>;
              })}</div></div>)}</div>
              <div className="mt-3 border-t border-indigo-100 pt-3"><p className="text-xs font-semibold text-slate-700">Probability drivers</p><ul className="mt-1 list-inside list-disc space-y-1 text-xs text-slate-600">{(simulation?.probabilityDrivers ?? gap.probabilityDrivers).map((driver) => <li key={driver}>{driver}</li>)}</ul></div>
            </div>}
            {suggestedRequiredSkills && !gap && <p className="mt-3 text-xs text-slate-500">Choose a suggested role or run a skill-gap analysis to view role requirements.</p>}
          </article>
        </section>

        <section className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,0.65fr)]" id="bullet-rewriter">
          <article className={cardClass}>
            <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-indigo-600" /><h2 className="font-semibold text-slate-900">Truth-locked bullet upgrader</h2></div>
            <p className="mt-1 text-xs text-slate-500">Missing impact metrics remain explicit editable placeholders. Nothing is invented.</p>
            <label className="mt-4 block text-xs font-semibold text-slate-600" htmlFor="rewriter-jd">Job description</label>
            <textarea className={`${inputClass} mt-1.5 min-h-24`} id="rewriter-jd" onChange={(event) => setRewriterJobDescription(event.target.value)} placeholder="Paste a job description to align your bullets" value={rewriterJobDescription} />
            <button className="mt-3 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50" disabled={!rewriterJobDescription.trim() || Boolean(busy)} onClick={() => void submitRewrites()} type="button">{busy === "rewriter" ? "Rewriting…" : "Rewrite resume bullets"}</button>
            {rewrites && <div className="mt-4 space-y-3">{rewrites.rewrites.map((rewrite, index) => {
              const candidateBullet = rewrite.rewrittenBullet.replace(/\[add [^\]]+\]/giu, (placeholder) => placeholderValues[index]?.[placeholder]?.trim() || placeholder);
              const accepted = acceptedRewrites[index] === candidateBullet;
              const alreadyApplied = Boolean(acceptedRewrites[index]);
              return <article className="rounded-xl border border-slate-200 p-4" key={`${rewrite.originalBullet}-${index}`}>
                <p className="text-xs font-semibold uppercase text-slate-400">Original</p><p className="mt-1 text-sm text-slate-600">{rewrite.originalBullet}</p>
                <p className="mt-3 text-xs font-semibold uppercase text-indigo-600">Truth-locked rewrite</p><p className="mt-1 text-sm leading-6 text-slate-800">{renderTruthLockedBullet(rewrite.rewrittenBullet, placeholderValues[index] ?? {}, (placeholder, value) => updatePlaceholder(index, placeholder, value))}</p>
                {rewrite.alignmentRationale && <p className="mt-2 text-xs text-slate-500">{rewrite.alignmentRationale}</p>}
                <button className={`mt-3 rounded-lg px-3 py-2 text-xs font-semibold ${accepted ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700 hover:bg-indigo-50"}`} disabled={Boolean(busy)} onClick={() => applyRewrite(index, rewrite.rewrittenBullet)} type="button">{accepted ? <><Check className="mr-1 inline h-3.5 w-3.5" />Applied to score · undo</> : alreadyApplied ? "Update Score" : "Apply to Score"}</button>
              </article>;
            })}</div>}
          </article>
          <article className={cardClass}>
            <h2 className="font-semibold text-slate-900">Live Skill Simulator</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">Add a skill you can genuinely evidence. It immediately recalculates ATS score and target-role shortlist probability.</p>
            <form className="mt-4 flex gap-2" onSubmit={addSkill}>
              <input className={inputClass} onChange={(event) => setSkillDraft(event.target.value)} placeholder="e.g. PostgreSQL" value={skillDraft} />
              <button aria-label="Add skill and recalculate" className="shrink-0 rounded-xl bg-indigo-600 px-3 text-white hover:bg-indigo-700 disabled:opacity-50" disabled={!skillDraft.trim() || Boolean(busy)} type="submit"><Plus className="mr-1 inline h-4 w-4" />Add Skill to Simulate</button>
            </form>
            {busy === "score" && <p className="mt-3 flex items-center gap-2 text-xs text-indigo-700"><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Updating ATS score and hiring probability…</p>}
            <div className="mt-5 rounded-xl bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-500">Current projection · {activeRole || simulation?.targetRole || "best-fit role"}</p><div className="mt-2 flex items-end justify-between"><div><span className="text-2xl font-bold text-slate-900">{score}%</span><span className="ml-2 text-xs text-slate-500">ATS</span></div><div className="text-right"><span className="text-2xl font-bold text-emerald-700">{dreamProbability}%</span><span className="ml-1 text-xs text-slate-500">shortlist</span></div></div></div>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <Link className="rounded-lg bg-slate-100 px-3 py-2 font-semibold text-slate-700 hover:bg-indigo-50" href={`/workspace/${resumeId}/dream-job`}>Skills & upgrade roadmap <ArrowUpRight className="inline h-3 w-3" /></Link>
              <Link className="rounded-lg bg-slate-100 px-3 py-2 font-semibold text-slate-700 hover:bg-indigo-50" href={`/workspace/${resumeId}/interview`}>Mock interview <ArrowUpRight className="inline h-3 w-3" /></Link>
            </div>
            {busy && busy !== "score" && <p className="mt-3 flex items-center gap-2 text-xs text-slate-500"><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Working…</p>}
          </article>
        </section>

        <details className="mt-5 rounded-xl border border-slate-200 bg-white">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-700">Focused tools & deep links</summary>
          <div className="flex flex-wrap gap-2 border-t border-slate-100 p-4 text-xs font-semibold text-indigo-700">
            {[["X-Ray", "xray"], ["Bullet Rewriter", "rewriter"], ["6-Second Scan", "scan"], ["Skills & Projects", "dream-job"], ["Mock Interview", "interview"]].map(([label, path]) => <Link className="rounded-lg bg-indigo-50 px-3 py-2" href={`/workspace/${resumeId}/${path}`} key={path}>{label} <ArrowUpRight className="inline h-3 w-3" /></Link>)}
          </div>
        </details>
        <RawJsonPanel data={rawData} />
      </>}
      {drawer && <div className="tool-drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDrawer(null); }}>
        <aside aria-label={drawer === "xray" ? "ATS X-Ray details" : "Recruiter scan details"} aria-modal="true" className="tool-drawer" role="dialog">
          <div className="tool-drawer-heading"><div><p className="eyebrow">{drawer === "xray" ? "Parser analysis" : "Human readability audit"}</p><h2>{drawer === "xray" ? "Inspect ATS X-Ray" : "6-Second Recruiter Scan"}</h2></div><button aria-label="Close details" className="icon-button" onClick={() => setDrawer(null)} type="button"><X size={17} /></button></div>
          {drawerError && <p className="error-note mt-4" role="alert">{drawerError}</p>}
          {busy === "tool" && <p className="muted-copy mt-4">Refreshing analysis…</p>}
          {drawer === "xray" && xray && <div className="tool-drawer-content">
            <p className="drawer-score">{xray.atsParsabilityScore}<small>/100 ATS score</small></p>
            <p className="fine-print">{xray.layoutSummary.pageCount} pages · {xray.layoutSummary.blockCount} text blocks · {xray.executionMode} mode</p>
            <h3>Parser traps ({xray.parserTraps.length})</h3>
            {xray.parserTraps.length ? xray.parserTraps.map((trap, index) => <article className="drawer-item" key={`${trap.type}-${trap.page}-${index}`}><strong>{trap.type.replaceAll("_", " ")} · page {trap.page}</strong><p>{trap.snippet || "No snippet available."}</p><small>{trap.fixAdvice}</small></article>) : <p className="fine-print">No parser traps detected.</p>}
            <h3>Extracted text</h3><pre className="drawer-raw-text">{xray.rawText || "No selectable text found."}</pre>
          </div>}
          {drawer === "scan" && scan && <div className="tool-drawer-content">
            <div className="drawer-score-grid"><p>{scan.topThirdAnchorScore}<small>Top-third anchors</small></p><p>{scan.fPatternScannabilityScore}<small>F-pattern scan</small></p><p>{Math.round(scan.quantifiedMetricRatio * 100)}%<small>Quantified metrics</small></p></div>
            <h3>Spotlight zones</h3>{scan.spotlightZones.map((zone, index) => <article className="drawer-item" key={`${zone.page}-${zone.label}-${index}`}><strong>Page {zone.page} · {zone.type.replaceAll("_", " ")}</strong><p>{zone.label}</p></article>)}
            <h3>Dense paragraphs</h3>{scan.denseParagraphs.length ? scan.denseParagraphs.map((paragraph, index) => <article className="drawer-item" key={`${paragraph.page}-${index}`}><strong>Page {paragraph.page} · {paragraph.wordCount} words</strong><p>{paragraph.text}</p></article>) : <p className="fine-print">No dense paragraphs detected.</p>}
          </div>}
        </aside>
      </div>}
    </section>
  );
}
