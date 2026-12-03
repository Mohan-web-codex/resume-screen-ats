"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { DreamJobResponse, RoleMatchResponse, RoleSuggestionResponse, SkillProjectsResponse } from "@resume-screening/shared/types";
import { analyzeDreamJob, generateSkillProjects, getResume, getSkillProjects, matchRoles, safeErrorMessage, suggestRoles } from "@/lib/apiClient";
import { WorkspacePage } from "@/components/WorkspacePage";
import { useToast } from "@/components/layout/ToastProvider";
import { useAppSettings } from "@/lib/settingsStore";

export default function DreamJobPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const settings = useAppSettings();
  const { toast } = useToast();
  const [targetRole, setTargetRole] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [roles, setRoles] = useState<RoleMatchResponse | null>(null);
  const [gap, setGap] = useState<DreamJobResponse | null>(null);
  const [projects, setProjects] = useState<SkillProjectsResponse | null>(null);
  const [suggestions, setSuggestions] = useState<RoleSuggestionResponse["suggestions"]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const data = { roles, skillGap: gap, projects };

  useEffect(() => {
    let active = true;
    void Promise.all([matchRoles(resumeId), getResume(resumeId), getSkillProjects(resumeId)])
      .then(([matches, resume, savedProjects]) => {
        if (!active) return;
        setRoles(matches);
        setTargetRole(resume.selectedDreamJob || settings.defaultDreamRole);
        setProjects(savedProjects);
      })
      .catch((cause: unknown) => { if (active) setError(safeErrorMessage(cause, "Could not load roadmap data.")); });
    return () => { active = false; };
  }, [resumeId, settings.defaultDreamRole]);

  useEffect(() => {
    if (!targetRole.trim() || !showSuggestions) {
      setSuggestions([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void suggestRoles(targetRole).then((result) => {
        if (active) setSuggestions(result.suggestions);
      }).catch(() => { if (active) setSuggestions([]); });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [showSuggestions, targetRole]);

  async function run<T>(action: string, operation: () => Promise<T>, apply: (result: T) => void) {
    setBusy(action);
    setError("");
    try { apply(await operation()); toast(action === "projects" ? "Micro-projects generated and saved." : "Analysis updated.", "success"); }
    catch (cause) { const message = safeErrorMessage(cause, "The request failed."); setError(message); toast(message, "error"); }
    finally { setBusy(""); }
  }

  return (
    <WorkspacePage title="Dream Job & Projects" description="Explore suitable roles, save a target role, and plan concrete ways to close skill gaps." data={data}>
      {error && <p className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
      <section className="rounded-2xl border border-slate-200 bg-white p-5" id="role-matcher">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div><h2 className="font-semibold text-slate-900">Role matcher</h2><p className="mt-1 text-sm text-slate-500">Find five roles based on skills in this resume.</p></div>
          <button className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50" disabled={Boolean(busy)} onClick={() => void run("match", () => matchRoles(resumeId), setRoles)} type="button">{busy === "match" ? "Matching…" : "Run Role Matcher"}</button>
        </div>
        {roles && <div className="mt-5 grid gap-3 md:grid-cols-2">
          {roles.roles.map((role) => <article className="rounded-xl border border-slate-200 p-4" key={role.roleTitle}>
            <div className="flex justify-between gap-3"><h3 className="font-semibold text-slate-900">{role.roleTitle}</h3><span className="font-bold tabular-nums text-blue-600">{role.matchScore}%</span></div>
            <p className="mt-2 text-sm text-slate-600">{role.rationale}</p>
            <p className="mt-2 text-xs font-semibold text-emerald-700">{role.hiringProbability}% shortlist · {role.probabilityBand}</p>
            <p className="mt-3 text-xs text-emerald-700">Match: {role.matchingSkills.join(", ") || "No direct skill match"}</p>
            <p className="mt-1 text-xs text-slate-500">Explore: {role.missingSkills.slice(0, 5).join(", ") || "Core skills covered"}</p>
            <button className="mt-3 rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100" onClick={() => { setTargetRole(role.roleTitle); void run("gap", () => analyzeDreamJob(resumeId, { targetRole: role.roleTitle }), setGap); }} type="button">Set as target</button>
          </article>)}
        </div>}
      </section>

      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Set your dream job</h2>
        <div className="mt-4 grid gap-3">
          <div className="relative">
            <input autoComplete="off" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" onChange={(event) => { setTargetRole(event.target.value); setShowSuggestions(true); }} onFocus={() => setShowSuggestions(Boolean(targetRole))} placeholder="Target role (e.g. Backend Developer)" value={targetRole} />
            {showSuggestions && suggestions.length > 0 && <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm">{suggestions.map((suggestion) => <li key={suggestion.title}><button className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-indigo-50" onClick={() => { setTargetRole(suggestion.title); setSuggestions([]); setShowSuggestions(false); }} type="button">{suggestion.title}</button></li>)}</ul>}
          </div>
          <textarea className="min-h-32 rounded-xl border border-slate-300 px-4 py-3 text-sm" onChange={(event) => setJobDescription(event.target.value)} placeholder="Optional job description to identify role-specific skills" value={jobDescription} />
          <div className="flex flex-wrap gap-3">
            <button className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50" disabled={!targetRole.trim() || Boolean(busy)} onClick={() => void run("gap", () => analyzeDreamJob(resumeId, { targetRole, ...(jobDescription.trim() ? { jobDescription } : {}) }), setGap)} type="button">{busy === "gap" ? "Analyzing…" : "Run Skill Gap"}</button>
            <button className="rounded-lg border border-indigo-200 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50" disabled={Boolean(busy) || (!gap && !targetRole.trim())} onClick={() => void run("projects", () => generateSkillProjects(resumeId, { ...(targetRole.trim() ? { targetRole } : {}), ...(gap ? { missingSkills: [...gap.missingCoreSkills, ...gap.missingTrendingSkills, ...gap.missingNiceToHave] } : {}) }), setProjects)} type="button">{busy === "projects" ? "Generating…" : "Generate Micro-Projects"}</button>
          </div>
        </div>
        {gap && <article className="mt-5 rounded-xl bg-indigo-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-slate-950">{gap.targetRole} readiness</h3><span className="tabular-nums text-xl font-bold text-blue-600">{gap.readinessScore}% match · {gap.hiringProbability}% shortlist</span></div>
          <p className="mt-1 text-xs font-medium text-slate-600">{gap.probabilityBand} shortlist outlook</p>
          <p className="mt-3 text-sm text-emerald-800"><strong>Matched:</strong> {gap.matchedSkills.join(", ") || "None identified"}</p>
          <p className="mt-1 text-sm text-amber-900"><strong>Core gaps:</strong> {gap.missingCoreSkills.join(", ") || "None identified"}</p>
          <p className="mt-1 text-sm text-amber-900"><strong>Trending gaps:</strong> {gap.missingTrendingSkills.join(", ") || "None identified"}</p>
          <p className="mt-1 text-sm text-slate-700"><strong>Nice to have:</strong> {gap.missingNiceToHave.join(", ") || "None identified"}</p>
          <h4 className="mt-4 text-sm font-semibold text-slate-800">Interactive upgrade checklist</h4>
          <ul className="mt-2 space-y-2">{gap.upgradeSteps.map((step) => <li key={step}><label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700"><input checked={completedSteps.includes(step)} className="mt-0.5 accent-indigo-600" onChange={(event) => setCompletedSteps((current) => event.target.checked ? [...current, step] : current.filter((item) => item !== step))} type="checkbox" /><span className={completedSteps.includes(step) ? "line-through opacity-60" : ""}>{step}</span></label></li>)}</ul>
        </article>}
      </section>

      <section className="mt-5 scroll-mt-24" id="skills-roadmap">
        <div className="mb-3">
          <h2 className="font-semibold text-slate-900">Skills roadmap</h2>
          <p className="mt-1 text-sm text-slate-500">Build short, practical projects to demonstrate skills for your target role.</p>
        </div>
        {projects
          ? <div className="grid gap-4 lg:grid-cols-2">
            {projects.projects.map((project) => <article className="rounded-2xl border border-slate-200 bg-white p-5" key={project.id}>
          <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="font-semibold text-slate-900">{project.title}</h2><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{project.durationDays} days</span></div>
          <p className="mt-2 text-sm text-slate-600">{project.objective}</p>
          <p className="mt-3 text-xs font-medium text-indigo-700">{project.skills.join(" · ")}</p>
          <p className="mt-3 text-sm text-slate-700"><strong>Architecture:</strong> {project.architectureOverview}</p>
          <h3 className="mt-4 text-sm font-semibold text-slate-800">Milestones</h3>
          <ol className="mt-2 space-y-1 text-sm text-slate-600">{project.dailyMilestones.map((milestone) => <li key={`${milestone.day}-${milestone.milestone}`}>Day {milestone.day}: {milestone.milestone}</li>)}</ol>
          <p className="mt-4 text-sm text-slate-700"><strong>Deliverables:</strong> {project.deliverables.join(" · ")}</p>
          <blockquote className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{project.draftBullet}</blockquote>
          <button className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50" onClick={() => {
            void navigator.clipboard.writeText(project.draftBullet).then(() => toast("Draft bullet copied.", "success")).catch((cause: unknown) => toast(safeErrorMessage(cause, "Could not access clipboard."), "error"));
          }} type="button">Copy Draft Bullet</button>
            </article>)}
          </div>
          : <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">No micro-projects yet. Run skill-gap analysis, then generate projects above.</p>}
      </section>
    </WorkspacePage>
  );
}
