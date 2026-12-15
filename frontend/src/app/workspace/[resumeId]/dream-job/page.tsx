"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { DreamJobResponse, RoleMatchResponse, RoleSuggestionResponse, SkillProjectsResponse } from "@resume-screening/shared/types";
import {
  analyzeDreamJob,
  generateSkillProjects,
  getResume,
  getSkillProjects,
  matchRoles,
  safeErrorMessage,
  suggestRoles,
} from "@/lib/apiClient";
import { useAppSettings } from "@/lib/settingsStore";
import { WorkspacePage } from "@/components/WorkspacePage";
import { useToast } from "@/components/layout/ToastProvider";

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
      .catch((cause: unknown) => {
        if (active) setError(safeErrorMessage(cause, "Could not load roadmap data."));
      });
    return () => {
      active = false;
    };
  }, [resumeId, settings.defaultDreamRole]);

  useEffect(() => {
    if (!targetRole.trim() || !showSuggestions) {
      setSuggestions([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void suggestRoles(targetRole)
        .then((result) => {
          if (active) setSuggestions(result.suggestions);
        })
        .catch(() => {
          if (active) setSuggestions([]);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [showSuggestions, targetRole]);

  async function run<T>(action: string, operation: () => Promise<T>, apply: (result: T) => void) {
    setBusy(action);
    setError("");
    try {
      apply(await operation());
      toast(action === "projects" ? "Micro-projects generated and saved." : "Analysis updated.", "success");
    } catch (cause) {
      const message = safeErrorMessage(cause, "The request failed.");
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <WorkspacePage
      data={data}
      description="Explore suitable roles, benchmark your target dream job, and generate 3–7 day proof-of-skill micro-projects."
      title="Skills Roadmap & Role Matcher"
    >
      {error && (
        <p className="error-note mb-4" role="alert">
          {error}
        </p>
      )}

      <section className="card p-5" id="role-matcher">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#1F1F1F]">Role matcher</h2>
            <p className="mt-1 text-xs text-[#4D4B4B]">Five best-fit roles benchmarked against skills indexed in this resume.</p>
          </div>
          <button
            className="button button-primary text-xs"
            disabled={Boolean(busy)}
            onClick={() => void run("match", () => matchRoles(resumeId), setRoles)}
            type="button"
          >
            {busy === "match" ? "Matching…" : "Run Role Matcher"}
          </button>
        </div>

        {roles && (
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {roles.roles.map((role) => (
              <article className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4" key={role.roleTitle}>
                <div className="flex justify-between gap-3">
                  <h3 className="text-sm font-bold text-[#1F1F1F]">{role.roleTitle}</h3>
                  <span className="tabular-nums text-sm font-bold text-[#0A66C2]">{role.matchScore}%</span>
                </div>
                <p className="mt-2 text-xs leading-5 text-[#4D4B4B]">{role.rationale}</p>
                <p className="mt-2 text-xs font-bold text-[#065F46]">
                  {role.hiringProbability}% shortlist · {role.probabilityBand}
                </p>
                <p className="mt-2.5 text-xs text-[#065F46]">
                  Match: {role.matchingSkills.join(", ") || "No direct skill match"}
                </p>
                <p className="mt-1 text-xs text-[#4D4B4B]">
                  Explore: {role.missingSkills.slice(0, 5).join(", ") || "Core skills covered"}
                </p>
                <button
                  className="button button-soft-accent mt-3 min-h-8 px-3 py-1 text-xs"
                  onClick={() => {
                    setTargetRole(role.roleTitle);
                    void run("gap", () => analyzeDreamJob(resumeId, { targetRole: role.roleTitle }), setGap);
                  }}
                  type="button"
                >
                  Set as target
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card mt-5 p-5">
        <h2 className="text-base font-bold text-[#1F1F1F]">Set your dream job</h2>
        <div className="mt-4 grid gap-3">
          <div className="relative">
            <input
              autoComplete="off"
              className="field"
              onChange={(event) => {
                setTargetRole(event.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(Boolean(targetRole))}
              placeholder="Target role (e.g. Backend Developer)"
              value={targetRole}
            />
            {showSuggestions && suggestions.length > 0 && (
              <ul className="role-suggestion-list">
                {suggestions.map((suggestion) => (
                  <li key={suggestion.title}>
                    <button
                      onClick={() => {
                        setTargetRole(suggestion.title);
                        setSuggestions([]);
                        setShowSuggestions(false);
                      }}
                      type="button"
                    >
                      {suggestion.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <textarea
            className="field min-h-28"
            onChange={(event) => setJobDescription(event.target.value)}
            placeholder="Optional job description to identify role-specific skills"
            value={jobDescription}
          />
          <div className="flex flex-wrap gap-2.5">
            <button
              className="button button-primary text-xs"
              disabled={!targetRole.trim() || Boolean(busy)}
              onClick={() =>
                void run(
                  "gap",
                  () => analyzeDreamJob(resumeId, { targetRole, ...(jobDescription.trim() ? { jobDescription } : {}) }),
                  setGap,
                )
              }
              type="button"
            >
              {busy === "gap" ? "Analyzing…" : "Run Skill Gap"}
            </button>
            <button
              className="button button-soft-accent text-xs"
              disabled={Boolean(busy) || (!gap && !targetRole.trim())}
              onClick={() =>
                void run(
                  "projects",
                  () =>
                    generateSkillProjects(resumeId, {
                      ...(targetRole.trim() ? { targetRole } : {}),
                      ...(gap
                        ? { missingSkills: [...gap.missingCoreSkills, ...gap.missingTrendingSkills, ...gap.missingNiceToHave] }
                        : {}),
                    }),
                  setProjects,
                )
              }
              type="button"
            >
              {busy === "projects" ? "Generating…" : "Generate Micro-Projects"}
            </button>
          </div>
        </div>

        {gap && (
          <article className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#EFF6FF] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1F1F1F]">{gap.targetRole} readiness</h3>
              <span className="tabular-nums text-base font-bold text-[#0A66C2]">
                {gap.readinessScore}% match · {gap.hiringProbability}% shortlist
              </span>
            </div>
            <p className="mt-1 text-xs font-semibold text-[#4D4B4B]">{gap.probabilityBand} shortlist outlook</p>
            <p className="mt-3 text-xs text-[#065F46]">
              <strong>Matched:</strong> {gap.matchedSkills.join(", ") || "None identified"}
            </p>
            <p className="mt-1 text-xs text-[#92400E]">
              <strong>Core gaps:</strong> {gap.missingCoreSkills.join(", ") || "None identified"}
            </p>
            <p className="mt-1 text-xs text-[#92400E]">
              <strong>Trending gaps:</strong> {gap.missingTrendingSkills.join(", ") || "None identified"}
            </p>
            <p className="mt-1 text-xs text-[#4D4B4B]">
              <strong>Nice to have:</strong> {gap.missingNiceToHave.join(", ") || "None identified"}
            </p>
            <h4 className="mt-4 text-xs font-bold text-[#004182]">Interactive upgrade checklist</h4>
            <ul className="mt-2 space-y-2">
              {gap.upgradeSteps.map((step) => (
                <li key={step}>
                  <label className="flex cursor-pointer items-start gap-2 text-xs text-[#1F1F1F]">
                    <input
                      checked={completedSteps.includes(step)}
                      className="mt-0.5 accent-[#0A66C2]"
                      onChange={(event) =>
                        setCompletedSteps((current) =>
                          event.target.checked ? [...current, step] : current.filter((item) => item !== step),
                        )
                      }
                      type="checkbox"
                    />
                    <span className={completedSteps.includes(step) ? "line-through opacity-60" : ""}>{step}</span>
                  </label>
                </li>
              ))}
            </ul>
          </article>
        )}
      </section>

      <section className="mt-6 scroll-mt-24" id="skills-roadmap">
        <div className="mb-3">
          <h2 className="text-base font-bold text-[#1F1F1F]">Skills roadmap</h2>
          <p className="mt-1 text-xs text-[#4D4B4B]">
            Build scoped 3–7 day projects to demonstrate missing skills for your target role.
          </p>
        </div>

        {projects?.projects.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {projects.projects.map((project) => (
              <article className="glass-surface flex flex-col justify-between rounded-2xl p-4" key={project.id}>
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#111827]">{project.title}</h3>
                    <span className="pill pill-accent tabular-nums">{project.durationDays} days</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-5 text-[#4B5563]">{project.objective}</p>
                  <p className="mt-2.5 text-xs font-bold text-[#0A66C2]">{project.skills.join(" · ")}</p>

                  <details className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                    <summary className="cursor-pointer select-none text-xs font-semibold text-[#111827]">
                      Milestones &amp; Architecture ({project.dailyMilestones.length} days)
                    </summary>
                    <p className="mt-2 text-xs leading-5 text-[#4B5563]">
                      <strong>Architecture:</strong> {project.architectureOverview}
                    </p>
                    <ol className="mt-2 space-y-1 text-xs text-[#4B5563]">
                      {project.dailyMilestones.map((milestone) => (
                        <li key={`${milestone.day}-${milestone.milestone}`}>
                          Day {milestone.day}: {milestone.milestone}
                        </li>
                      ))}
                    </ol>
                    <p className="mt-2 text-xs text-[#111827]">
                      <strong>Deliverables:</strong> {project.deliverables.join(" · ")}
                    </p>
                  </details>

                  <blockquote className="mt-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs leading-relaxed text-[#065F46]">
                    {project.draftBullet.replace(/([a-z])([A-Z][a-z]{2,})/gu, "$1 $2")}
                  </blockquote>
                </div>

                <button
                  className="button mt-3 min-h-9 w-full px-3 py-1.5 text-xs sm:w-auto"
                  onClick={() => {
                    const cleanBullet = project.draftBullet.replace(/([a-z])([A-Z][a-z]{2,})/gu, "$1 $2");
                    void navigator.clipboard
                      .writeText(cleanBullet)
                      .then(() => toast("Draft bullet copied.", "success"))
                      .catch((cause: unknown) => toast(safeErrorMessage(cause, "Could not access clipboard."), "error"));
                  }}
                  type="button"
                >
                  Copy Draft Bullet
                </button>
              </article>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-[#D2D2D2] bg-white p-5 text-xs text-[#4D4B4B]">
            No micro-projects yet. Run skill-gap analysis above, then click Generate Micro-Projects.
          </p>
        )}
      </section>
    </WorkspacePage>
  );
}
