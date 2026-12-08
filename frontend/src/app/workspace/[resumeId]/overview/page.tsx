"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileUp,
  Lightbulb,
  LoaderCircle,
  Plus,
  ScanEye,
  Search,
  Sparkles,
  Target,
  X,
} from "lucide-react";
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
  safeErrorMessage,
  simulateAtsScore,
  suggestRoles,
} from "@/lib/apiClient";
import { triggerAnalyzeModal } from "@/lib/navigation";
import { useCareerProfile } from "@/lib/profileStore";
import { RawJsonPanel } from "@/components/RawJsonPanel";
import { ScoreCardSkeleton } from "@/components/layout/Skeletons";
import { useToast } from "@/components/layout/ToastProvider";

function renderTruthLockedBullet(
  text: string,
  values: Record<string, string>,
  onChange: (placeholder: string, value: string) => void,
) {
  return text.split(/(\[add [^\]]+\])/giu).map((part, index) =>
    /^\[add [^\]]+\]$/iu.test(part) ? (
      <input
        aria-label={`Verified metric for ${part.slice(1, -1)}`}
        className="metric-placeholder-input"
        key={`${part}-${index}`}
        onChange={(event) => onChange(part, event.target.value)}
        placeholder={part.slice(1, -1)}
        title="Enter a real value you can verify"
        value={values[part] ?? ""}
      />
    ) : (
      part
    ),
  );
}

function displayError(cause: unknown): string {
  return safeErrorMessage(cause, "The request could not be completed.");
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

  useEffect(() => {
    if (!drawer) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawer(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawer]);

  const sourceBullets = useMemo(
    () =>
      resume
        ? [
            ...resume.parsedProfile.experience.flatMap((entry) => entry.bullets),
            ...resume.parsedProfile.projects.flatMap((project) => project.bullets),
          ]
        : [],
    [resume],
  );
  const projectedBullets = useMemo(
    () => sourceBullets.map((bullet, index) => acceptedRewrites[index] ?? bullet),
    [acceptedRewrites, sourceBullets],
  );

  const activeRole = gap?.targetRole ?? simulation?.targetRole ?? targetRole ?? roles?.roles[0]?.roleTitle ?? "";
  const score = simulation?.score ?? xray?.atsParsabilityScore ?? 0;
  const keywordMatchScore = simulation?.matchScore ?? gap?.matchScore ?? roles?.roles[0]?.matchScore ?? 0;
  const dreamProbability = simulation?.hiringProbability ?? gap?.hiringProbability ?? roles?.roles[0]?.hiringProbability ?? 0;
  const recommendedProbability = roles?.roles[0]?.hiringProbability ?? 0;
  const currentProbability =
    roles?.roles.find((role) => role.roleTitle === activeRole)?.hiringProbability ?? recommendedProbability;

  const suggestedRequiredSkills = simulation?.realtimeRequiredSkills ?? gap?.realtimeRequiredSkills ?? roles?.roles[0]?.realtimeRequiredSkills;
  const missingKeywords = useMemo(() => {
    const required = [
      ...(suggestedRequiredSkills?.core ?? []),
      ...(suggestedRequiredSkills?.trendingInDemand ?? []),
      ...(suggestedRequiredSkills?.niceToHave ?? []),
    ];
    const owned = new Set(proposedSkills.map((item) => item.toLowerCase()));
    return Array.from(new Set(required)).filter((skill) => !owned.has(skill.toLowerCase()));
  }, [proposedSkills, suggestedRequiredSkills]);

  const rawData = {
    resume,
    roleMatches: roles,
    dreamJob: gap,
    scoreSimulation: simulation,
    parserXray: xray,
    recruiterScan: scan,
    bulletRewrites: rewrites,
  };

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
        const initialRole = resumeResult.value.selectedDreamJob ?? "";
        setTargetRole(initialRole);
        if (initialRole) {
          try {
            const result = await analyzeDreamJob(resumeId, { targetRole: initialRole });
            if (active) setGap(result);
          } catch (cause) {
            if (active) setError(displayError(cause));
          }
        }
        try {
          const result = await simulateAtsScore(resumeId, {
            skills: resumeResult.value.parsedProfile.skills,
            ...(initialRole ? { targetRole: initialRole } : {}),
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
    }
    void loadWorkspace();
    return () => {
      active = false;
    };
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

  const runSimulation = useCallback(
    async (skills: string[], bullets: string[], role = targetRole || gap?.targetRole) => {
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
    },
    [gap?.targetRole, resumeId, targetRole],
  );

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
      router.push("/settings");
      return;
    }
    setBusy("profile");
    setError("");
    try {
      const result = await autoFillProfile(resumeId, career.profile ?? undefined);
      career.saveProfile(result.profile);
      toast(`Career Profile updated from this resume. ${result.missingFields.length} details remain to review.`, "success");
      router.push("/profile");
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
    const filledBullet = rewrittenBullet.replace(
      /\[add [^\]]+\]/giu,
      (placeholder) => values[placeholder]?.trim() || placeholder,
    );
    const next = { ...acceptedRewrites };
    if (next[index] === filledBullet) delete next[index];
    else next[index] = filledBullet;
    setAcceptedRewrites(next);
    const bullets = sourceBullets.length
      ? sourceBullets.map((bullet, bulletIndex) => next[bulletIndex] ?? bullet)
      : Object.values(next);
    void runSimulation(proposedSkills, bullets);
  }

  const traps = xray?.parserTraps ?? resume?.parserTraps ?? [];
  const hasColumnOrTableTrap = traps.some((trap) => trap.type === "column_collision" || trap.type === "table_layout");
  const hasLowTextOrImageTrap = traps.some((trap) => trap.type === "image_only_resume" || trap.type === "low_text" || trap.type === "scanned_page");
  const passedChecks = [
    !hasColumnOrTableTrap ? "Clean single-column ATS layout" : null,
    resume?.parsedProfile.experience.length || resume?.parsedProfile.education.length ? "Standard section headings detected" : null,
    resume?.parsedProfile.contact.email ? "Contact details parsed cleanly" : null,
    !hasLowTextOrImageTrap ? "Selectable machine-readable text layer" : null,
  ].filter((item): item is string => Boolean(item));

  const quickTips = [
    traps.length > 0 ? traps[0].fixAdvice : "Your layout parsed cleanly with zero structural traps.",
    (scan?.quantifiedMetricRatio ?? 1) < 0.35
      ? "Add verifiable metrics (% latency, user count, delivery impact) to your experience bullets."
      : "Strong quantified impact across experience bullets.",
    missingKeywords.length > 0
      ? `Simulate adding missing ${activeRole || "target"} keywords like ${missingKeywords.slice(0, 2).join(" & ")}.`
      : "All top target role keywords are represented in your skills.",
  ];

  const totalSegments = 20;
  const filledSegments = Math.round((Math.max(0, Math.min(100, keywordMatchScore)) / 100) * totalSegments);
  const donutRadius = 56;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutStrokeDash = `${(Math.max(0, Math.min(score, 100)) / 100) * donutCircumference} ${donutCircumference}`;

  return (
    <section className="page-shell">
      {/* Unified Command Bar with ONE Launcher Button */}
      <header className="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <FileCheck2 className="text-[#7C3AED]" size={20} />
            {resume ? (
              <h1 className="break-all text-lg font-bold text-[#1F1F1F]">{resume.fileName}</h1>
            ) : error ? (
              <h1 className="text-lg font-bold text-[#1F1F1F]">Resume Analyzer</h1>
            ) : (
              <span aria-label="Loading resume" className="skeleton-line workspace-title-skeleton" role="status" />
            )}
            <span className={`pill ${traps.length === 0 ? "pill-green" : "pill-amber"}`}>
              {traps.length} Parser Traps
            </span>
            <span className="pill pill-accent">
              Mode: {xray?.executionMode ?? roles?.executionMode ?? "…"}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#4D4B4B]">
            {resume?.parsedProfile.contact.name || "Resume Overview"}
            {resume?.parsedProfile.contact.location ? ` · ${resume.parsedProfile.contact.location}` : ""}
            {activeRole ? ` · Target: ${activeRole}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            className="button button-primary text-xs"
            onClick={() => triggerAnalyzeModal()}
            type="button"
          >
            <FileUp size={15} />
            Switch or Upload Resume
          </button>
          <button
            className="button text-xs"
            disabled={!resume || Boolean(busy)}
            onClick={() => void updateCareerProfile()}
            type="button"
          >
            {busy === "profile" ? "Syncing…" : "Sync to Profile"}
          </button>
        </div>
      </header>

      {error && (
        <p className="error-note mt-4" role="alert">
          {error}
        </p>
      )}

      {!resume && !error && (
        <section aria-label="Resume analysis loading" className="card mt-5 p-6">
          <ScoreCardSkeleton />
        </section>
      )}

      {resume && (
        <>
          {/* Primary Ats score resume.png Bento Grid */}
          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(310px,0.85fr)_minmax(0,1.15fr)]">
            {/* Left Primary Score Card */}
            <article className="card p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#1F1F1F]">ATS Analysis Score</h2>
                  <span className="pill pill-accent text-[11px]">{activeRole || "General Fit"}</span>
                </div>

                <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-[#E3E3E3] bg-[#F7F7F9] py-6 px-4">
                  <svg aria-label={`ATS score ${score} percent`} className="ats-donut" role="img" viewBox="0 0 140 140">
                    <circle className="ats-donut-track" cx="70" cy="70" r={donutRadius} />
                    <circle
                      className="ats-donut-value"
                      cx="70"
                      cy="70"
                      r={donutRadius}
                      strokeDasharray={donutStrokeDash}
                    />
                    <text className="ats-donut-score" textAnchor="middle" x="70" y="72">
                      {score}%
                    </text>
                    <text className="ats-donut-total" textAnchor="middle" x="70" y="92">
                      ATS Score
                    </text>
                  </svg>

                  <p className="mt-4 text-center text-base font-bold text-[#1F1F1F] break-all">
                    New CV: {resume.fileName}
                  </p>
                  <p className="mt-1 text-center text-xs text-[#4D4B4B]">
                    {proposedSkills.length !== resume.parsedProfile.skills.length || Object.keys(acceptedRewrites).length > 0
                      ? "Simulated projection active · shortlist probability " + dreamProbability + "%"
                      : "Your resume has been analyzed"}
                  </p>
                </div>

                {/* Two Prominent Tile Buttons */}
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Link
                    className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#E4CFFD] bg-[#F5EEFE] px-3 py-4 text-center text-xs font-bold text-[#5B21B6] transition hover:bg-[#ebd8fd]"
                    href={`/workspace/${resumeId}/report`}
                  >
                    <Download size={18} />
                    <span>Download Report</span>
                  </Link>
                  <button
                    className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] px-3 py-4 text-center text-xs font-bold text-[#1F1F1F] transition hover:border-[#BA7DF2] hover:bg-white"
                    onClick={() => triggerAnalyzeModal()}
                    type="button"
                  >
                    <FileUp size={18} />
                    <span>Upload New Resume</span>
                  </button>
                </div>
              </div>

              {/* Quick Tips */}
              <div className="mt-5 border-t border-[#E3E3E3] pt-4">
                <div className="flex items-center gap-2 text-xs font-bold text-[#1F1F1F]">
                  <Lightbulb className="text-[#7C3AED]" size={15} />
                  <span>Quick Tips</span>
                </div>
                <ul className="mt-2.5 grid gap-2">
                  {quickTips.map((tip) => (
                    <li className="rounded-lg bg-[#F7F7F9] px-3 py-2 text-xs leading-5 text-[#4D4B4B]" key={tip}>
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>
            </article>

            {/* Right Column: Keyword Match, Formatting Feedback, Extracted & Missing Skills */}
            <div className="grid gap-5 min-w-0">
              {/* Keyword Match Card */}
              <article className="card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#1F1F1F]">Keyword Match</h2>
                    <p className="mt-0.5 text-xs text-[#4D4B4B]">
                      Industry-relevant terms vs. {activeRole || "recommended role"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-[#4D4B4B]">Your resume match</span>
                    <span className="tabular-nums text-sm font-bold text-[#7C3AED]">{keywordMatchScore}%</span>
                    <div className="flex items-center gap-0.5" aria-label={`Keyword match ${keywordMatchScore}%`}>
                      {Array.from({ length: totalSegments }).map((_, idx) => (
                        <span
                          className={`h-4 w-1.5 rounded-full ${
                            idx < filledSegments ? "bg-[#7C3AED]" : "bg-[#E3E3E3]"
                          }`}
                          key={idx}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <form className="mt-4 flex flex-wrap gap-2" onSubmit={addSkill}>
                  <input
                    aria-label="Add skill to simulate ATS score"
                    className="field min-w-[200px] flex-1 text-xs"
                    onChange={(event) => setSkillDraft(event.target.value)}
                    placeholder="Add a verifiable skill to simulate (e.g. Docker, PostgreSQL)…"
                    value={skillDraft}
                  />
                  <button
                    className="button button-primary text-xs"
                    disabled={!skillDraft.trim() || Boolean(busy)}
                    type="submit"
                  >
                    {busy === "score" ? <LoaderCircle className="animate-spin" size={14} /> : <Plus size={14} />}
                    Add Skill to Simulate
                  </button>
                </form>
              </article>

              {/* Formatting Feedback Card */}
              <article className="card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#1F1F1F]">Formatting Feedback</h2>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="button min-h-8 px-3 py-1 text-xs"
                      disabled={busy === "tool"}
                      onClick={() => void openToolDrawer("xray")}
                      type="button"
                    >
                      <ScanEye size={14} />
                      Inspect ATS X-Ray
                    </button>
                    <button
                      className="button min-h-8 px-3 py-1 text-xs"
                      disabled={busy === "tool"}
                      onClick={() => void openToolDrawer("scan")}
                      type="button"
                    >
                      <Eye size={14} />
                      6-Second Scan
                    </button>
                  </div>
                </div>

                <div className="mt-3.5 grid gap-2">
                  {passedChecks.map((check) => (
                    <div
                      className="flex items-center gap-2.5 rounded-xl border border-[#BCEBC0] bg-[#EAF9EC] px-3.5 py-2.5 text-xs font-semibold text-[#15803D]"
                      key={check}
                    >
                      <CheckCircle2 className="shrink-0 text-[#37BB40]" size={16} />
                      <span>{check}</span>
                    </div>
                  ))}
                  {traps.map((trap, index) => (
                    <div
                      className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-3.5 py-2.5 text-xs text-[#92400E]"
                      key={`${trap.type}-${trap.page}-${index}`}
                    >
                      <AlertTriangle className="mt-0.5 shrink-0 text-[#D97706]" size={16} />
                      <div className="min-w-0">
                        <p className="font-bold capitalize">
                          {trap.type.replaceAll("_", " ")} · Page {trap.page}
                        </p>
                        <p className="mt-0.5 leading-4">{trap.fixAdvice}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </article>

              {/* Bottom Split Cards: Extracted Skills + Missing High-Value Keywords */}
              <div className="grid gap-5 md:grid-cols-2">
                <article className="card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-[#1F1F1F]">Extracted Skills</h2>
                    <span className="tabular-nums text-xs font-semibold text-[#4D4B4B]">
                      {proposedSkills.length} active
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {proposedSkills.length ? (
                      proposedSkills.map((skill) => {
                        const isOriginal = resume.parsedProfile.skills.some(
                          (item) => item.toLowerCase() === skill.toLowerCase(),
                        );
                        return (
                          <button
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                              isOriginal
                                ? "border border-[#E4CFFD] bg-[#F5EEFE] text-[#5B21B6]"
                                : "border border-[#BCEBC0] bg-[#EAF9EC] text-[#15803D]"
                            }`}
                            key={skill}
                            onClick={() => toggleSkill(skill)}
                            title="Click to toggle from simulation"
                            type="button"
                          >
                            {skill}
                            {!isOriginal && <X size={12} />}
                          </button>
                        );
                      })
                    ) : (
                      <p className="text-xs text-[#4D4B4B]">No skills detected yet.</p>
                    )}
                  </div>
                </article>

                <article className="card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-[#1F1F1F]">Missing High-Value Keywords</h2>
                    <span className="tabular-nums text-xs font-semibold text-[#92400E]">
                      {missingKeywords.length} gaps
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {missingKeywords.length ? (
                      missingKeywords.slice(0, 12).map((skill) => (
                        <button
                          className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-3 py-1 text-xs font-semibold text-[#92400E] transition hover:bg-[#fde68a]"
                          key={skill}
                          onClick={() => toggleSkill(skill)}
                          title="Click to simulate adding this keyword"
                          type="button"
                        >
                          <Plus size={12} />
                          {skill}
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-[#15803D] font-medium">
                        No missing core keywords for {activeRole || "this role"}.
                      </p>
                    )}
                  </div>
                </article>
              </div>
            </div>
          </div>

          {/* 4-Category Weighted Breakdown */}
          <section className="card mt-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#1F1F1F]">Weighted Score Breakdown</h2>
              <Link className="text-link text-xs" href={`/workspace/${resumeId}/report`}>
                <BarChart3 size={14} />
                Open Full Resume Report <ArrowUpRight size={13} />
              </Link>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(simulation?.scoreBreakdown.categories ?? xray?.scoreBreakdown.categories ?? []).map((category) => (
                <div className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-3.5" key={category.key}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#4D4B4B]">{category.label}</span>
                    <strong className="tabular-nums text-[#1F1F1F]">{category.score}%</strong>
                  </div>
                  <div className="progress-track mt-2">
                    <div
                      className={`progress-fill ${category.score >= 80 ? "progress-fill-success" : ""}`}
                      style={{ width: `${category.score}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#4D4B4B]">Weight: {category.weight}%</p>
                </div>
              ))}
            </div>
          </section>

          {/* Role Matcher + Dream Job Benchmark */}
          <section className="mt-5 grid gap-5 lg:grid-cols-2" id="role-matcher">
            <article className="card p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#1F1F1F]">Recommended Roles Matching Your Skills</h2>
                  <p className="mt-0.5 text-xs text-[#4D4B4B]">Set any role as target to benchmark keyword coverage.</p>
                </div>
                {busy === "match" && <LoaderCircle className="animate-spin text-[#7C3AED]" size={16} />}
              </div>
              <div className="mt-4 grid gap-3">
                {(roles?.roles ?? []).map((role) => (
                  <article className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4" key={role.roleTitle}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#1F1F1F]">{role.roleTitle}</h3>
                        <p className="mt-0.5 text-xs text-[#4D4B4B]">{role.probabilityBand} shortlist outlook</p>
                      </div>
                      <div className="flex gap-3 text-right">
                        <span className="tabular-nums text-sm font-bold text-[#7C3AED]">
                          {role.matchScore}%
                          <small className="block text-[10px] font-medium text-[#4D4B4B]">match</small>
                        </span>
                        <span className="tabular-nums text-sm font-bold text-[#15803D]">
                          {role.hiringProbability}%
                          <small className="block text-[10px] font-medium text-[#4D4B4B]">shortlist</small>
                        </span>
                      </div>
                    </div>
                    <p className="mt-2.5 text-xs text-[#15803D]">
                      Matched: {role.matchingSkills.join(", ") || "Build evidence for core skills"}
                    </p>
                    <p className="mt-1 text-xs text-[#4D4B4B]">
                      Gaps: {role.missingSkills.slice(0, 5).join(", ") || "Core skills covered"}
                    </p>
                    <button
                      className="button button-soft-accent mt-3 min-h-8 px-3 py-1 text-xs"
                      disabled={Boolean(busy)}
                      onClick={() => void runDreamJob(role.roleTitle)}
                      type="button"
                    >
                      <Target size={13} />
                      Set as Target
                    </button>
                  </article>
                ))}
                {!roles && <ScoreCardSkeleton />}
              </div>
            </article>

            <article className="card p-5">
              <h2 className="text-base font-bold text-[#1F1F1F]">Dream Job Search &amp; Probability</h2>
              <div className="relative mt-4">
                <label className="field-label" htmlFor="target-role">
                  Target role
                </label>
                <div className="relative mt-1.5">
                  <Search className="absolute left-3 top-3 text-[#979797]" size={15} />
                  <input
                    autoComplete="off"
                    className="field pl-9"
                    id="target-role"
                    onChange={(event) => {
                      setTargetRole(event.target.value);
                      setShowSuggestions(true);
                    }}
                    onFocus={() => setShowSuggestions(Boolean(targetRole))}
                    placeholder="Try ml, ai, backend, frontend…"
                    value={targetRole}
                  />
                </div>
                {showSuggestions && suggestions.length > 0 && targetRole.trim() && (
                  <ul className="role-suggestion-list">
                    {suggestions.map((suggestion) => (
                      <li key={suggestion.title}>
                        <button
                          className="flex items-center justify-between"
                          onClick={() => {
                            setTargetRole(suggestion.title);
                            setSuggestions([]);
                            setShowSuggestions(false);
                          }}
                          type="button"
                        >
                          <span>{suggestion.title}</span>
                          <span className="tabular-nums text-xs text-[#4D4B4B]">{suggestion.matchScore}%</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <label className="field-label mt-3" htmlFor="dream-job-description">
                Optional job description
              </label>
              <textarea
                className="field mt-1.5 min-h-24"
                id="dream-job-description"
                onChange={(event) => setJobDescription(event.target.value)}
                placeholder="Paste a job description to refine required skills"
                value={jobDescription}
              />
              <button
                className="button button-primary mt-3 text-xs"
                disabled={!targetRole.trim() || Boolean(busy)}
                onClick={() => void runDreamJob()}
                type="button"
              >
                {busy === "dream-job" ? "Analyzing…" : "Run Skill-Gap Analysis"}
              </button>

              {gap && (
                <div className="mt-4 rounded-xl border border-[#E4CFFD] bg-[#F5EEFE] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#1F1F1F]">{gap.targetRole}</h3>
                      <p className="text-xs text-[#4D4B4B]">{gap.probabilityBand} shortlist outlook</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <strong className="text-lg text-[#7C3AED]">{gap.matchScore}%</strong>
                      <span className="ml-1 text-xs text-[#4D4B4B]">match</span>
                      <strong className="ml-3 text-lg text-[#15803D]">{dreamProbability}%</strong>
                      <span className="ml-1 text-xs text-[#15803D]">shortlist</span>
                    </div>
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] font-semibold text-[#4D4B4B]">
                    <span>Current: {currentProbability}%</span>
                    <span>Simulated: {dreamProbability}%</span>
                  </div>
                  <div className="progress-track mt-1.5">
                    <div
                      className="progress-fill progress-fill-success"
                      style={{ width: `${Math.max(0, Math.min(dreamProbability, 100))}%` }}
                    />
                  </div>
                  <ul className="mt-3 list-inside list-disc space-y-1 text-xs text-[#4D4B4B]">
                    {(simulation?.probabilityDrivers ?? gap.probabilityDrivers).map((driver) => (
                      <li key={driver}>{driver}</li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          </section>

          {/* Truth-Locked Bullet Rewriter */}
          <section className="card mt-5 p-5" id="bullet-rewriter">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="text-[#7C3AED]" size={18} />
                <div>
                  <h2 className="text-base font-bold text-[#1F1F1F]">Truth-Locked Bullet Upgrader</h2>
                  <p className="text-xs text-[#4D4B4B]">
                    Align bullets to a job description without inventing numbers. Missing impact uses editable placeholders.
                  </p>
                </div>
              </div>
              <Link className="text-link text-xs" href={`/workspace/${resumeId}/rewriter`}>
                Full Rewriter <ArrowUpRight size={13} />
              </Link>
            </div>

            <div className="mt-4 grid gap-3">
              <textarea
                aria-label="Job description for bullet rewriting"
                className="field min-h-24"
                onChange={(event) => setRewriterJobDescription(event.target.value)}
                placeholder="Paste a target job description to rewrite and align your resume bullets…"
                value={rewriterJobDescription}
              />
              <div>
                <button
                  className="button button-primary text-xs"
                  disabled={!rewriterJobDescription.trim() || Boolean(busy)}
                  onClick={() => void submitRewrites()}
                  type="button"
                >
                  {busy === "rewriter" ? <LoaderCircle className="animate-spin" size={14} /> : <Sparkles size={14} />}
                  {busy === "rewriter" ? "Rewriting…" : "Rewrite Resume Bullets"}
                </button>
              </div>
            </div>

            {rewrites && (
              <div className="mt-4 grid gap-3">
                {rewrites.rewrites.map((rewrite, index) => {
                  const candidateBullet = rewrite.rewrittenBullet.replace(
                    /\[add [^\]]+\]/giu,
                    (placeholder) => placeholderValues[index]?.[placeholder]?.trim() || placeholder,
                  );
                  const accepted = acceptedRewrites[index] === candidateBullet;
                  const alreadyApplied = Boolean(acceptedRewrites[index]);
                  return (
                    <article className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4" key={`${rewrite.originalBullet}-${index}`}>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#4D4B4B]">Original</p>
                      <p className="mt-1 text-xs leading-5 text-[#4D4B4B]">{rewrite.originalBullet}</p>
                      <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-[#7C3AED]">Truth-locked rewrite</p>
                      <p className="mt-1 text-sm leading-6 text-[#1F1F1F]">
                        {renderTruthLockedBullet(rewrite.rewrittenBullet, placeholderValues[index] ?? {}, (placeholder, value) =>
                          updatePlaceholder(index, placeholder, value),
                        )}
                      </p>
                      {rewrite.alignmentRationale && (
                        <p className="mt-2 text-xs text-[#4D4B4B]">{rewrite.alignmentRationale}</p>
                      )}
                      <button
                        className={`button mt-3 min-h-8 px-3 py-1 text-xs ${accepted ? "button-soft-accent" : ""}`}
                        disabled={Boolean(busy)}
                        onClick={() => applyRewrite(index, rewrite.rewrittenBullet)}
                        type="button"
                      >
                        {accepted ? (
                          <>
                            <Check size={13} /> Applied to Score · Undo
                          </>
                        ) : alreadyApplied ? (
                          "Update Score"
                        ) : (
                          "Apply to Score"
                        )}
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <RawJsonPanel data={rawData} />
        </>
      )}

      {/* Slide-Over ATS X-Ray & 6-Second Scan Drawers */}
      {drawer && (
        <div
          className="tool-drawer-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDrawer(null);
          }}
        >
          <aside
            aria-label={drawer === "xray" ? "ATS X-Ray details" : "Recruiter scan details"}
            aria-modal="true"
            className="tool-drawer"
            role="dialog"
          >
            <div className="tool-drawer-heading">
              <div>
                <p className="eyebrow">{drawer === "xray" ? "Parser analysis" : "Human readability audit"}</p>
                <h2>{drawer === "xray" ? "Inspect ATS X-Ray" : "6-Second Recruiter Scan"}</h2>
              </div>
              <button aria-label="Close details" className="icon-button" onClick={() => setDrawer(null)} type="button">
                <X size={17} />
              </button>
            </div>

            {drawerError && (
              <p className="error-note mt-4" role="alert">
                {drawerError}
              </p>
            )}
            {busy === "tool" && <p className="muted-copy mt-4">Refreshing analysis…</p>}

            {drawer === "xray" && xray && (
              <div className="tool-drawer-content">
                <p className="drawer-score">
                  {xray.atsParsabilityScore}
                  <small>/100 ATS score</small>
                </p>
                <p className="fine-print">
                  {xray.layoutSummary.pageCount} pages · {xray.layoutSummary.blockCount} text blocks · {xray.executionMode} mode
                </p>
                <h3 className="text-sm font-bold text-[#1F1F1F]">Parser traps ({xray.parserTraps.length})</h3>
                {xray.parserTraps.length ? (
                  xray.parserTraps.map((trap, index) => (
                    <article className="drawer-item" key={`${trap.type}-${trap.page}-${index}`}>
                      <strong>
                        {trap.type.replaceAll("_", " ")} · page {trap.page}
                      </strong>
                      <p>{trap.snippet || "No snippet available."}</p>
                      <small>{trap.fixAdvice}</small>
                    </article>
                  ))
                ) : (
                  <p className="text-xs font-semibold text-[#15803D]">No parser traps detected.</p>
                )}
                <h3 className="text-sm font-bold text-[#1F1F1F]">Extracted text</h3>
                <pre className="drawer-raw-text">{xray.rawText || "No selectable text found."}</pre>
              </div>
            )}

            {drawer === "scan" && scan && (
              <div className="tool-drawer-content">
                <div className="drawer-score-grid">
                  <p>
                    {scan.topThirdAnchorScore}
                    <small>Top-third anchors</small>
                  </p>
                  <p>
                    {scan.fPatternScannabilityScore}
                    <small>F-pattern scan</small>
                  </p>
                  <p>
                    {Math.round(scan.quantifiedMetricRatio * 100)}%
                    <small>Quantified metrics</small>
                  </p>
                </div>
                <h3 className="text-sm font-bold text-[#1F1F1F]">Spotlight zones</h3>
                {scan.spotlightZones.map((zone, index) => (
                  <article className="drawer-item" key={`${zone.page}-${zone.label}-${index}`}>
                    <strong>
                      Page {zone.page} · {zone.type.replaceAll("_", " ")}
                    </strong>
                    <p>{zone.label}</p>
                  </article>
                ))}
                <h3 className="text-sm font-bold text-[#1F1F1F]">Dense paragraphs</h3>
                {scan.denseParagraphs.length ? (
                  scan.denseParagraphs.map((paragraph, index) => (
                    <article className="drawer-item" key={`${paragraph.page}-${index}`}>
                      <strong>
                        Page {paragraph.page} · {paragraph.wordCount} words
                      </strong>
                      <p>{paragraph.text}</p>
                    </article>
                  ))
                ) : (
                  <p className="text-xs font-semibold text-[#15803D]">No dense paragraphs detected.</p>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}
