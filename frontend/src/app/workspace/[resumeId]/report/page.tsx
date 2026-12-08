"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookmarkCheck,
  BriefcaseBusiness,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  Layers,
  LoaderCircle,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import type {
  DreamJobResponse,
  ParserXrayResponse,
  RecruiterScanResponse,
  ResumeRecord,
  RoleMatchResponse,
  SkillProject,
} from "@resume-screening/shared/types";
import {
  analyzeDreamJob,
  generateSkillProjects,
  getParserXray,
  getRecruiterScan,
  getResume,
  getSkillProjects,
  matchRoles,
  safeErrorMessage,
} from "@/lib/apiClient";
import { buildReportPdfBlob } from "@/lib/pdfExport";
import { saveReportSnapshot } from "@/lib/reportStore";
import { useCareerProfile } from "@/lib/profileStore";
import { useAppSettings } from "@/lib/settingsStore";
import { RawJsonPanel } from "@/components/RawJsonPanel";
import { ScoreCardSkeleton } from "@/components/layout/Skeletons";
import { useToast } from "@/components/layout/ToastProvider";

function SegmentedOutlookGauge({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const totalTicks = 36;
  const activeTicks = Math.round((clamped / 100) * totalTicks);
  const cx = 120;
  const cy = 115;
  const innerR = 76;
  const outerR = 98;

  return (
    <svg aria-label={`Overall readiness ${clamped} out of 100`} className="w-full max-w-[240px]" role="img" viewBox="0 0 240 135">
      {Array.from({ length: totalTicks }).map((_, index) => {
        const t = index / (totalTicks - 1);
        const angle = Math.PI + t * Math.PI;
        const x1 = cx + innerR * Math.cos(angle);
        const y1 = cy + innerR * Math.sin(angle);
        const x2 = cx + outerR * Math.cos(angle);
        const y2 = cy + outerR * Math.sin(angle);
        const isActive = index < activeTicks;
        const stroke = !isActive
          ? "#E3E3E3"
          : t < 0.45
            ? "#BA7DF2"
            : t < 0.78
              ? "#7C3AED"
              : "#37BB40";
        return (
          <line
            key={index}
            stroke={stroke}
            strokeLinecap="round"
            strokeWidth={4}
            x1={x1}
            x2={x2}
            y1={y1}
            y2={y2}
          />
        );
      })}
      <text
        fill="#1F1F1F"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontSize="32"
        fontWeight="700"
        textAnchor="middle"
        x={cx}
        y={104}
      >
        {clamped}
      </text>
      <text fill="#4D4B4B" fontSize="11" fontWeight="600" textAnchor="middle" x={cx} y={123}>
        out of 100
      </text>
    </svg>
  );
}

function BestMatchArcGauge({ percent, roleTitle }: { percent: number; roleTitle: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 84;
  const halfCircumference = Math.PI * radius;
  const dashLength = (clamped / 100) * halfCircumference;

  return (
    <svg aria-label={`${percent}% match for ${roleTitle}`} className="w-full max-w-[230px]" role="img" viewBox="0 0 220 130">
      <path
        d="M 26 112 A 84 84 0 0 1 194 112"
        fill="none"
        stroke="#E3E3E3"
        strokeLinecap="round"
        strokeWidth="14"
      />
      <path
        d="M 26 112 A 84 84 0 0 1 194 112"
        fill="none"
        stroke="#7C3AED"
        strokeDasharray={`${dashLength} ${halfCircumference}`}
        strokeLinecap="round"
        strokeWidth="14"
      />
      <text
        fill="#1F1F1F"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontSize="28"
        fontWeight="700"
        textAnchor="middle"
        x="110"
        y="90"
      >
        {clamped}%
      </text>
      <text fill="#4D4B4B" fontSize="11" fontWeight="600" textAnchor="middle" x="110" y="108">
        Top match
      </text>
    </svg>
  );
}

export default function ResumeIntelligenceReportPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();

  const [resume, setResume] = useState<ResumeRecord | null>(null);
  const [xray, setXray] = useState<ParserXrayResponse | null>(null);
  const [roles, setRoles] = useState<RoleMatchResponse | null>(null);
  const [dreamJob, setDreamJob] = useState<DreamJobResponse | null>(null);
  const [scan, setScan] = useState<RecruiterScanResponse | null>(null);
  const [projects, setProjects] = useState<SkillProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [regeneratingProjects, setRegeneratingProjects] = useState(false);
  const [savedNow, setSavedNow] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadReport() {
      setLoading(true);
      setError("");
      try {
        const [resumeRes, xrayRes, rolesRes, scanRes, projectsRes] = await Promise.all([
          getResume(resumeId),
          getParserXray(resumeId),
          matchRoles(resumeId),
          getRecruiterScan(resumeId),
          getSkillProjects(resumeId),
        ]);
        if (!active) return;
        setResume(resumeRes);
        setXray(xrayRes);
        setRoles(rolesRes);
        setScan(scanRes);

        const targetRole =
          career.profile?.workingStatus.targetDreamRole ||
          resumeRes.selectedDreamJob ||
          settings.defaultDreamRole ||
          rolesRes.roles[0]?.roleTitle ||
          "Backend Developer";

        const gapRes = await analyzeDreamJob(resumeId, { targetRole });
        if (!active) return;
        setDreamJob(gapRes);

        if (projectsRes.projects.length > 0) {
          setProjects(projectsRes.projects);
        } else {
          const missing = [
            ...gapRes.missingCoreSkills,
            ...gapRes.missingTrendingSkills,
            ...gapRes.missingNiceToHave,
          ].slice(0, 8);
          try {
            const generated = await generateSkillProjects(resumeId, {
              targetRole: gapRes.targetRole,
              ...(missing.length ? { missingSkills: missing } : {}),
            });
            if (active) setProjects(generated.projects);
          } catch {
            // Non-blocking fallback if project generation fails.
          }
        }
      } catch (cause) {
        if (active) setError(safeErrorMessage(cause, "Could not load your Resume Intelligence Report."));
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadReport();
    return () => {
      active = false;
    };
  }, [resumeId, career.profile?.workingStatus.targetDreamRole, settings.defaultDreamRole]);

  const topRole = roles?.roles[0];
  const targetRole = dreamJob?.targetRole || topRole?.roleTitle || "Target Role";
  const atsScore = xray?.atsParsabilityScore ?? 0;
  const matchScore = dreamJob?.matchScore ?? topRole?.matchScore ?? 0;
  const recruiterComposite = scan
    ? Math.round(scan.topThirdAnchorScore * 0.5 + scan.fPatternScannabilityScore * 0.5)
    : atsScore;
  const overallReadiness = Math.round(atsScore * 0.45 + recruiterComposite * 0.3 + matchScore * 0.25);

  const readinessBand =
    overallReadiness >= 75
      ? { label: "Strong Ready", badgeClass: "pill-green", dot: "#37BB40" }
      : overallReadiness >= 50
        ? { label: "Moderate Gaps", badgeClass: "pill-accent", dot: "#7C3AED" }
        : { label: "Needs Rewrite", badgeClass: "pill-amber", dot: "#D97706" };

  const matchedSkillsCount = dreamJob?.matchedSkills.length ?? topRole?.matchingSkills.length ?? 0;
  const totalTrackedSkills =
    (dreamJob
      ? dreamJob.matchedSkills.length +
        dreamJob.missingCoreSkills.length +
        dreamJob.missingTrendingSkills.length +
        dreamJob.missingNiceToHave.length
      : (topRole?.matchingSkills.length ?? 0) + (topRole?.missingSkills.length ?? 0)) || resume?.parsedProfile.skills.length || 0;

  const rankedGaps = useMemo(() => {
    const items: Array<{ skill: string; impact: "High Impact" | "Medium Impact" | "Low Impact"; color: string }> = [];
    (dreamJob?.missingCoreSkills ?? []).forEach((skill) =>
      items.push({ skill, impact: "High Impact", color: "#7C3AED" }),
    );
    (dreamJob?.missingTrendingSkills ?? []).forEach((skill) =>
      items.push({ skill, impact: "Medium Impact", color: "#BA7DF2" }),
    );
    (dreamJob?.missingNiceToHave ?? []).forEach((skill) =>
      items.push({ skill, impact: "Low Impact", color: "#37BB40" }),
    );
    if (!items.length && topRole?.missingSkills.length) {
      topRole.missingSkills.slice(0, 5).forEach((skill, idx) =>
        items.push({
          skill,
          impact: idx < 2 ? "High Impact" : idx < 4 ? "Medium Impact" : "Low Impact",
          color: idx < 2 ? "#7C3AED" : idx < 4 ? "#BA7DF2" : "#37BB40",
        }),
      );
    }
    return items.slice(0, 6);
  }, [dreamJob, topRole]);

  const estimatedTimeLabel = useMemo(() => {
    const totalDays = projects.reduce((sum, item) => sum + item.durationDays, 0);
    if (rankedGaps.length === 0) return "Ready Now";
    if (totalDays > 0 && totalDays <= 7) return `${totalDays} days`;
    if (totalDays > 7) {
      const minWeeks = Math.ceil(totalDays / 7);
      const maxWeeks = Math.ceil(totalDays / 5);
      return minWeeks === maxWeeks
        ? `${minWeeks} week${minWeeks === 1 ? "" : "s"}`
        : `${minWeeks}–${maxWeeks} weeks`;
    }
    if (rankedGaps.length <= 2) return "3–7 days";
    if (rankedGaps.length <= 4) return "1–2 weeks";
    return "2–4 weeks";
  }, [projects, rankedGaps.length]);

  const executiveSummary = useMemo(() => {
    if (!scan || !xray) return "Analyzing structural parsability, visual anchors, and skill coverage.";
    const metricPct = Math.round(scan.quantifiedMetricRatio * 100);
    const trapText =
      xray.parserTraps.length === 0
        ? "Your document parses cleanly with zero parser traps."
        : `${xray.parserTraps.length} parser formatting risk${xray.parserTraps.length === 1 ? " was" : "s were"} detected.`;
    const scanText =
      scan.denseParagraphs.length > 0
        ? `${scan.denseParagraphs.length} dense paragraph block${scan.denseParagraphs.length === 1 ? "" : "s"} may slow a 6-second recruiter scan.`
        : "Top-third anchors and F-pattern readability are cleanly structured.";
    return `${trapText} ${scanText} Quantified impact appears in ${metricPct}% of bullets.`;
  }, [scan, xray]);

  const coreTotal = dreamJob?.realtimeRequiredSkills.core.length ?? topRole?.realtimeRequiredSkills.core.length ?? 0;
  const coreMet = Math.max(0, coreTotal - (dreamJob?.missingCoreSkills.length ?? 0));
  const trendingGapCount = dreamJob?.missingTrendingSkills.length ?? 0;

  async function refreshProjects() {
    setRegeneratingProjects(true);
    try {
      const missing = rankedGaps.map((item) => item.skill);
      const res = await generateSkillProjects(resumeId, {
        targetRole,
        ...(missing.length ? { missingSkills: missing } : {}),
      });
      setProjects(res.projects);
      toast("Recommended micro-projects updated.", "success");
    } catch (cause) {
      toast(safeErrorMessage(cause, "Could not generate skill projects."), "error");
    } finally {
      setRegeneratingProjects(false);
    }
  }

  function handleSaveSnapshot() {
    if (!resume) return;
    saveReportSnapshot({
      id: crypto.randomUUID(),
      resumeId: resume.id,
      fileName: resume.fileName,
      targetRole,
      overallScore: overallReadiness,
      atsScore,
      matchScore,
      matchedSkillsCount,
      totalRequiredSkills: totalTrackedSkills,
      estimatedTime: estimatedTimeLabel,
      savedAt: new Date().toISOString(),
    });
    setSavedNow(true);
    toast("Resume Intelligence Report saved to your browser history.", "success");
  }

  function handleDownloadPdf() {
    if (!resume) return;
    const blob = buildReportPdfBlob(
      "ResumeScreen — Career & Resume Intelligence Report",
      `Resume: ${resume.fileName} | Target Role: ${targetRole} | Generated: ${new Date().toLocaleDateString()}`,
      [
        {
          heading: "OVERALL READINESS OUTLOOK",
          lines: [
            `Overall Score: ${overallReadiness} / 100 (${readinessBand.label})`,
            `ATS Parsability: ${atsScore}% | Canonical Skills Matched: ${matchedSkillsCount} / ${totalTrackedSkills} | Est. Time to Target: ${estimatedTimeLabel}`,
            executiveSummary,
          ],
        },
        {
          heading: "TOP SKILL GAPS",
          lines: rankedGaps.length
            ? rankedGaps.map((gap) => `- ${gap.skill} (${gap.impact})`)
            : ["- No high-priority core or trending skill gaps detected."],
        },
        {
          heading: "TOP CAREER MATCHES",
          lines: (roles?.roles ?? []).slice(0, 3).map(
            (role) =>
              `- ${role.roleTitle}: ${role.matchScore}% skill match (${role.hiringProbability}% shortlist probability, ${role.matchingSkills.length} skills matched)`,
          ),
        },
        {
          heading: "RECOMMENDED MICRO-PROJECTS",
          lines: projects.length
            ? projects.slice(0, 3).map(
                (project) =>
                  `- ${project.title} (${project.durationDays} days · ${project.skills.join(", ")}): ${project.objective}`,
              )
            : (dreamJob?.upgradeSteps ?? []).slice(0, 3).map((step) => `- ${step}`),
        },
      ],
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `Resume-Intelligence-Report-${resume.fileName.replace(/\.[^.]+$/u, "")}.pdf`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast("Downloaded formatted PDF Intelligence Report.", "success");
  }

  const generatedDate = new Date().toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const rawData = { resume, xray, roles, dreamJob, scan, projects };

  return (
    <section className="page-shell">
      {/* Top Header */}
      <header className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="page-title">Your Resume Intelligence Report</h1>
          <p className="mt-1 text-xs text-[#4D4B4B]">
            Generated on {generatedDate} · Active resume:{" "}
            <strong className="text-[#1F1F1F]">{resume?.fileName || "Loading…"}</strong> · Target role:{" "}
            <strong className="text-[#7C3AED]">{targetRole}</strong>
          </p>
        </div>

        <div className="no-print flex flex-wrap gap-2">
          <button
            className="button text-xs"
            disabled={!resume || loading}
            onClick={() => window.print()}
            type="button"
          >
            <Printer size={14} />
            Print
          </button>
          <button
            className={`button text-xs ${savedNow ? "button-soft-accent" : ""}`}
            disabled={!resume || loading}
            onClick={handleSaveSnapshot}
            type="button"
          >
            <BookmarkCheck size={14} />
            {savedNow ? "Report Saved" : "Save Report"}
          </button>
          <button
            className="button button-primary text-xs"
            disabled={!resume || loading}
            onClick={handleDownloadPdf}
            type="button"
          >
            <Download size={14} />
            Download Report
          </button>
        </div>
      </header>

      {error && (
        <p className="error-note mb-5" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <div className="card p-6">
          <ScoreCardSkeleton />
        </div>
      ) : (
        <>
          {/* Row 1: Overall Readiness Outlook & At a Glance */}
          <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
            <article className="card p-6">
              <h2 className="text-base font-bold text-[#1F1F1F]">Overall Readiness Outlook</h2>
              <div className="mt-4 grid items-center gap-6 sm:grid-cols-[230px_minmax(0,1fr)]">
                <div className="flex justify-center">
                  <SegmentedOutlookGauge score={overallReadiness} />
                </div>
                <div className="min-w-0">
                  <span className={`pill ${readinessBand.badgeClass}`}>
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: readinessBand.dot }}
                    />
                    {readinessBand.label}
                  </span>
                  <p className="mt-3 text-xs leading-5 text-[#4D4B4B]">{executiveSummary}</p>
                  <div className="mt-4 rounded-xl border border-[#E4CFFD] bg-[#F5EEFE] p-3 text-xs font-medium text-[#1F1F1F]">
                    You cover <strong className="tabular-nums text-[#7C3AED]">{matchScore}%</strong> of benchmarked skills for{" "}
                    <strong>{targetRole}</strong>.
                  </div>
                </div>
              </div>
            </article>

            <article className="card p-6 flex flex-col justify-between">
              <h2 className="text-base font-bold text-[#1F1F1F]">At a glance</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                <div className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#F5EEFE] text-[#7C3AED]">
                    <ShieldCheck size={18} />
                  </span>
                  <p className="mt-3 tabular-nums text-xl font-bold text-[#1F1F1F]">{atsScore}%</p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#4D4B4B]">ATS Parsability</p>
                </div>

                <div className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#EAF9EC] text-[#15803D]">
                    <CheckCircle2 size={18} />
                  </span>
                  <p className="mt-3 tabular-nums text-xl font-bold text-[#1F1F1F]">
                    {matchedSkillsCount} / {totalTrackedSkills}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#4D4B4B]">Canonical Skills Matched</p>
                </div>

                <div className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#F5EEFE] text-[#7C3AED]">
                    <Clock size={18} />
                  </span>
                  <p className="mt-3 tabular-nums text-xl font-bold text-[#1F1F1F]">{estimatedTimeLabel}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#4D4B4B]">Est. Time to Dream Role</p>
                </div>
              </div>
            </article>
          </div>

          {/* Row 2: Top Skill Gaps & Top Career Options */}
          <div className="mt-5 grid gap-5 lg:grid-cols-[0.88fr_1.12fr]">
            <article className="card p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#1F1F1F]">Your top skill gaps</h2>
                <span className="text-xs font-semibold text-[#4D4B4B]">{rankedGaps.length} prioritized</span>
              </div>

              {rankedGaps.length > 0 ? (
                <>
                  <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-[#E3E3E3] gap-0.5">
                    {rankedGaps.map((gap) => (
                      <span
                        key={gap.skill}
                        style={{
                          flex: gap.impact === "High Impact" ? 3 : gap.impact === "Medium Impact" ? 2 : 1,
                          backgroundColor: gap.color,
                        }}
                      />
                    ))}
                  </div>

                  <ul className="mt-4 grid gap-2.5">
                    {rankedGaps.map((gap) => (
                      <li className="flex items-center justify-between gap-3 text-xs" key={gap.skill}>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-3.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: gap.color }}
                          />
                          <span className="truncate font-semibold text-[#1F1F1F]">{gap.skill}</span>
                        </div>
                        <span
                          className={`shrink-0 font-semibold ${
                            gap.impact === "High Impact"
                              ? "text-[#7C3AED]"
                              : gap.impact === "Medium Impact"
                                ? "text-[#92400E]"
                                : "text-[#15803D]"
                          }`}
                        >
                          {gap.impact}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <div className="mt-4 rounded-xl border border-[#BCEBC0] bg-[#EAF9EC] p-4 text-xs font-semibold text-[#15803D]">
                  All core and trending skills for {targetRole} are already represented in your resume.
                </div>
              )}
            </article>

            <article className="card p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#1F1F1F]">Top career options for you</h2>
                <Link className="text-link text-xs" href={`/workspace/${resumeId}/dream-job#role-matcher`}>
                  See all matches <ArrowRight size={13} />
                </Link>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {(roles?.roles ?? []).slice(0, 3).map((role, index) => (
                  <article className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4 flex flex-col justify-between" key={role.roleTitle}>
                    <div>
                      <span
                        className={`grid h-9 w-9 place-items-center rounded-lg ${
                          index === 0
                            ? "bg-[#F5EEFE] text-[#7C3AED]"
                            : index === 1
                              ? "bg-[#EAF9EC] text-[#15803D]"
                              : "bg-white border border-[#E3E3E3] text-[#1F1F1F]"
                        }`}
                      >
                        <BriefcaseBusiness size={17} />
                      </span>
                      <h3 className="mt-3 text-sm font-bold leading-snug text-[#1F1F1F]">{role.roleTitle}</h3>
                    </div>
                    <div className="mt-4">
                      <p className="tabular-nums text-lg font-bold text-[#1F1F1F]">
                        {role.matchScore}% <span className="text-xs font-medium text-[#4D4B4B]">match</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#4D4B4B]">
                        {role.matchingSkills.length} of {role.matchingSkills.length + role.missingSkills.length} skills matched
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </article>
          </div>

          {/* Row 3: Best Career Match & Recommended Skill Actions */}
          <div className="mt-5 grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
            <article className="card p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#1F1F1F]">Your best career match</h2>
                <Link className="text-link text-xs" href={`/workspace/${resumeId}/dream-job#skills-roadmap`}>
                  See my roadmap <ArrowRight size={13} />
                </Link>
              </div>

              <div className="mt-4 grid items-center gap-5 sm:grid-cols-[210px_minmax(0,1fr)]">
                <div className="flex flex-col items-center text-center">
                  <BestMatchArcGauge percent={matchScore} roleTitle={targetRole} />
                  <p className="mt-1 text-xs font-bold text-[#1F1F1F]">{targetRole}</p>
                  <div className="mt-3 w-full rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-3 text-left text-[11px] leading-4 text-[#4D4B4B]">
                    <p>{topRole?.rationale || `Strong alignment with ${matchedSkillsCount} benchmarked skills.`}</p>
                    <Link className="text-link mt-1.5 text-[11px]" href={`/workspace/${resumeId}/dream-job`}>
                      Why this role? <ArrowRight size={12} />
                    </Link>
                  </div>
                </div>

                <div className="grid gap-3">
                  <div className="flex items-center gap-3 rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-3.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#F5EEFE] text-[#7C3AED]">
                      <Target size={17} />
                    </span>
                    <div>
                      <p className="tabular-nums text-sm font-bold text-[#1F1F1F]">
                        {coreMet} / {coreTotal} core skills
                      </p>
                      <p className="text-[11px] text-[#4D4B4B]">Core Skills Met</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-3.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#FEF3C7] text-[#92400E]">
                      <Layers size={17} />
                    </span>
                    <div>
                      <p className="tabular-nums text-sm font-bold text-[#1F1F1F]">
                        {trendingGapCount} {trendingGapCount === 1 ? "skill" : "skills"} to add
                      </p>
                      <p className="text-[11px] text-[#4D4B4B]">Trending Skills Gap</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-3.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#EAF9EC] text-[#15803D]">
                      <FileCheck2 size={17} />
                    </span>
                    <div>
                      <p className="tabular-nums text-sm font-bold text-[#1F1F1F]">
                        {(xray?.parserTraps.length ?? 0) === 0
                          ? "Clean (0 traps)"
                          : `${xray?.parserTraps.length} traps detected`}
                      </p>
                      <p className="text-[11px] text-[#4D4B4B]">Parser Health</p>
                    </div>
                  </div>
                </div>
              </div>
            </article>

            <article className="card p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#1F1F1F]">Recommended Micro-Projects &amp; Next Steps</h2>
                <div className="no-print flex items-center gap-3">
                  <button
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#4D4B4B] hover:text-[#7C3AED]"
                    disabled={regeneratingProjects}
                    onClick={() => void refreshProjects()}
                    type="button"
                  >
                    {regeneratingProjects ? <LoaderCircle className="animate-spin" size={13} /> : <RefreshCw size={13} />}
                    Refresh
                  </button>
                  <Link className="text-link text-xs" href={`/workspace/${resumeId}/dream-job#skills-roadmap`}>
                    Open Roadmap <ArrowRight size={13} />
                  </Link>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {projects.length > 0 ? (
                  projects.slice(0, 3).map((project, index) => (
                    <article
                      className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4 flex flex-col justify-between"
                      key={project.id}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="grid h-8 w-8 place-items-center rounded-lg bg-white border border-[#E3E3E3] text-[#7C3AED]">
                            <Sparkles size={15} />
                          </span>
                          <span className={`pill ${index === 0 ? "pill-green" : "pill-accent"} text-[10px] px-2 py-0.5`}>
                            {index === 0 ? "High Impact" : "Medium Impact"}
                          </span>
                        </div>
                        <h3 className="mt-3 text-xs font-bold leading-4 text-[#1F1F1F]">{project.title}</h3>
                        <p className="mt-1.5 text-[11px] text-[#4D4B4B]">
                          {project.durationDays} days · {project.skills.slice(0, 2).join(", ")}
                        </p>
                      </div>
                      <Link
                        className="text-link mt-4 text-xs"
                        href={`/workspace/${resumeId}/dream-job#skills-roadmap`}
                      >
                        Open Roadmap <ArrowRight size={12} />
                      </Link>
                    </article>
                  ))
                ) : (
                  (dreamJob?.upgradeSteps ?? []).slice(0, 3).map((step, index) => (
                    <article
                      className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4 flex flex-col justify-between"
                      key={step}
                    >
                      <div>
                        <span className={`pill ${index === 0 ? "pill-green" : "pill-accent"} text-[10px]`}>
                          {index === 0 ? "High Impact" : "Medium Impact"}
                        </span>
                        <p className="mt-3 text-xs font-semibold leading-5 text-[#1F1F1F]">{step}</p>
                      </div>
                      <Link className="text-link mt-4 text-xs" href={`/workspace/${resumeId}/dream-job#skills-roadmap`}>
                        Open Roadmap <ArrowRight size={12} />
                      </Link>
                    </article>
                  ))
                )}
              </div>
            </article>
          </div>

          <RawJsonPanel data={rawData} />
        </>
      )}
    </section>
  );
}
