"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Compass,
  Eye,
  FileEdit,
  FileText,
  MessageSquareText,
  Plus,
  Sparkles,
  Target,
  WandSparkles,
} from "lucide-react";
import type {
  DreamJobResponse,
  ParserXrayResponse,
  ResumeDraft,
  ResumeRecord,
  ResumeSummary,
  RoleMatchResponse,
} from "@resume-screening/shared/types";
import {
  analyzeDreamJob,
  getParserXray,
  getResume,
  getResumes,
  matchRoles,
  safeErrorMessage,
  syncCareerProfile,
} from "@/lib/apiClient";
import { resolveActiveResumeId, triggerAnalyzeModal } from "@/lib/navigation";
import { profileCompleteness } from "@/lib/profileCompleteness";
import { useCareerProfile } from "@/lib/profileStore";
import { useAppSettings } from "@/lib/settingsStore";
import { sanitizeResumeText } from "@/lib/textSanitizer";
import { ScoreCardSkeleton } from "@/components/layout/Skeletons";
import { useToast } from "@/components/layout/ToastProvider";

interface ResumeCardMeta {
  score: number;
  trapCount: number;
  candidateName: string;
  roleTitle: string;
}

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Recently updated" : date.toLocaleDateString();
}

export default function ActiveHomeDashboardPage() {
  const router = useRouter();
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();

  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [activeRecord, setActiveRecord] = useState<ResumeRecord | null>(null);
  const [xray, setXray] = useState<ParserXrayResponse | null>(null);
  const [resumeMetaMap, setResumeMetaMap] = useState<Record<string, ResumeCardMeta>>({});
  const [roles, setRoles] = useState<RoleMatchResponse | null>(null);
  const [dreamJob, setDreamJob] = useState<DreamJobResponse | null>(null);
  const [creatorDraft, setCreatorDraft] = useState<ResumeDraft | null>(null);
  const [resumesLoading, setResumesLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const ownedResumes = useMemo(
    () => resumes.filter((resume) => settings.ownedResumeIds.includes(resume.id)),
    [resumes, settings.ownedResumeIds],
  );
  const activeResumeId = resolveActiveResumeId(career.profile, settings.ownedResumeIds);
  const activeResume = ownedResumes.find((resume) => resume.id === activeResumeId) ?? ownedResumes[0];
  const completeness = career.profile ? profileCompleteness(career.profile) : 0;

  const firstName = useMemo(() => {
    const raw = career.profile?.personal.fullName.trim();
    if (!raw) return "";
    return raw.split(/\s+/u)[0] ?? "";
  }, [career.profile?.personal.fullName]);

  const initials =
    career.profile?.personal.fullName
      .trim()
      .split(/\s+/u)
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "RS";

  useEffect(() => {
    let active = true;
    void getResumes()
      .then((list) => {
        if (active) setResumes(list);
      })
      .catch((cause) => {
        if (active) setError(safeErrorMessage(cause));
      })
      .finally(() => {
        if (active) setResumesLoading(false);
      });

    try {
      const raw = localStorage.getItem("resume-creator-draft-v1");
      if (raw) {
        const parsed = JSON.parse(raw) as ResumeDraft;
        if (parsed && typeof parsed.personal?.fullName === "string") setCreatorDraft(parsed);
      }
    } catch {
      setCreatorDraft(null);
    }

    if (new URLSearchParams(window.location.search).get("upload") === "1") {
      window.setTimeout(() => triggerAnalyzeModal(), 0);
      window.history.replaceState(null, "", "/dashboard");
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ownedResumes.length) return;
    let active = true;
    void Promise.allSettled(
      ownedResumes.slice(0, 6).map(async (item) => ({
        id: item.id,
        xray: await getParserXray(item.id),
        fallbackTitle: item.selectedDreamJob || item.fileName.replace(/\.[^.]+$/u, ""),
      })),
    ).then((results) => {
      if (!active) return;
      const map: Record<string, ResumeCardMeta> = {};
      results.forEach((res) => {
        if (res.status === "fulfilled") {
          const { id, xray: itemXray, fallbackTitle } = res.value;
          map[id] = {
            score: itemXray.atsParsabilityScore,
            trapCount: itemXray.parserTraps.length,
            candidateName: sanitizeResumeText(itemXray.parsedProfile.contact.name ?? "") || fallbackTitle,
            roleTitle:
              sanitizeResumeText(itemXray.parsedProfile.experience[0]?.title ?? "") ||
              fallbackTitle,
          };
        }
      });
      setResumeMetaMap(map);
    });
    return () => {
      active = false;
    };
  }, [ownedResumes]);

  useEffect(() => {
    if (!activeResume) {
      setActiveRecord(null);
      setXray(null);
      setRoles(null);
      setDreamJob(null);
      return;
    }
    let active = true;
    void Promise.allSettled([getResume(activeResume.id), getParserXray(activeResume.id), matchRoles(activeResume.id)]).then(
      async ([recordResult, xrayResult, rolesResult]) => {
        if (!active) return;
        if (recordResult.status === "fulfilled") setActiveRecord(recordResult.value);
        if (xrayResult.status === "fulfilled") setXray(xrayResult.value);
        if (rolesResult.status === "fulfilled") {
          setRoles(rolesResult.value);
          const target =
            career.profile?.workingStatus.targetDreamRole ||
            activeResume.selectedDreamJob ||
            settings.defaultDreamRole ||
            rolesResult.value.roles[0]?.roleTitle;
          if (target) {
            try {
              const gap = await analyzeDreamJob(activeResume.id, { targetRole: target });
              if (active) setDreamJob(gap);
            } catch {
              // Optional dream-job check
            }
          }
        }
      },
    );
    return () => {
      active = false;
    };
  }, [activeResume?.id, career.profile?.workingStatus.targetDreamRole, settings.defaultDreamRole]);

  async function openWorkspace(subpath: string) {
    let resumeId = resolveActiveResumeId(career.profile, settings.ownedResumeIds);
    if (!resumeId) {
      if (!career.profile || career.isLocked) {
        toast(career.isLocked ? "Unlock your career profile in Settings first." : "Complete your career profile first.", "info");
        router.push(career.isLocked ? "/settings" : "/profile");
        return;
      }
      setBusy("workspace");
      try {
        const result = await syncCareerProfile(career.profile);
        career.saveProfile({ ...result.profile, linkedResumeId: result.resumeId });
        resumeId = result.resumeId;
      } catch (cause) {
        toast(safeErrorMessage(cause, "Could not prepare workspace."), "error");
        return;
      } finally {
        setBusy("");
      }
    }
    router.push(`/workspace/${resumeId}${subpath}`);
  }

  const activeAtsScore = xray?.atsParsabilityScore ?? (activeResume ? resumeMetaMap[activeResume.id]?.score : undefined) ?? null;
  const targetRoleLabel =
    dreamJob?.targetRole ||
    career.profile?.workingStatus.targetDreamRole ||
    career.profile?.personal.headline ||
    roles?.roles[0]?.roleTitle ||
    "General Software & Tech";

  const extractedSkills = useMemo(() => {
    const rawSkills = activeRecord?.parsedProfile.skills.length
      ? activeRecord.parsedProfile.skills
      : (career.profile?.skills ?? []);
    return rawSkills.slice(0, 6);
  }, [activeRecord?.parsedProfile.skills, career.profile?.skills]);

  const missingKeywords = useMemo(() => {
    const missing = [
      ...(dreamJob?.missingCoreSkills ?? []),
      ...(dreamJob?.missingTrendingSkills ?? []),
    ];
    return Array.from(new Set(missing)).slice(0, 3);
  }, [dreamJob?.missingCoreSkills, dreamJob?.missingTrendingSkills]);

  const actionableImprovements = useMemo(() => {
    const items: string[] = [];
    if (xray?.parserTraps.length) {
      for (const trap of xray.parserTraps.slice(0, 2)) {
        items.push(trap.fixAdvice);
      }
    }
    if (!career.profile?.personal.phone) {
      items.push("Add a phone number in your profile or resume header for recruiter callbacks.");
    }
    if ((career.profile?.skills.length ?? 0) < 5) {
      items.push("Add at least 5 canonical technical skills to improve keyword matching.");
    }
    if (items.length === 0) {
      items.push("Quantify 2 experience bullets with measurable engineering impact.");
      items.push("Align summary keywords with your target role requirements.");
    }
    return items.slice(0, 3);
  }, [career.profile?.personal.phone, career.profile?.skills.length, xray?.parserTraps]);

  const hasLocalDraft = Boolean(creatorDraft && creatorDraft.personal.fullName.trim());
  const totalCards = ownedResumes.length + (hasLocalDraft ? 1 : 0);
  const inlineSnapshotSpan =
    totalCards === 1 ? "lg:col-span-8" : totalCards === 2 ? "lg:col-span-4" : "lg:col-span-12";

  const milestones = [
    {
      label: "Quantify 2 experience bullets",
      done: Boolean((activeRecord?.parsedProfile.experience.length ?? 0) > 0 && (activeAtsScore ?? 0) >= 80),
      action: () => void openWorkspace("/rewriter"),
    },
    {
      label: "Add missing role keywords",
      done: missingKeywords.length === 0 && extractedSkills.length >= 5,
      action: () => void openWorkspace("/dream-job"),
    },
    {
      label: "Complete a 5-question Mock Interview",
      done: false,
      action: () => void openWorkspace("/interview"),
    },
  ];

  const careerSnapshotCard = (
    <aside className="glass-surface flex h-full flex-col justify-between rounded-2xl border border-[#E2E8F0] p-5">
      <div>
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
          <div>
            <p className="text-xs font-bold text-[#111827]">Career &amp; Readiness Snapshot</p>
            <p className="mt-0.5 text-xs text-[#4B5563]">
              Target: <strong className="font-semibold text-[#111827]">{targetRoleLabel}</strong>
            </p>
          </div>
          <Link
            className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#004182] hover:bg-[#DBEAFE]"
            href="/profile/edit"
          >
            <span className="tabular-nums">{completeness}%</span>
            <span>Finish Profile →</span>
          </Link>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold text-[#6B7280]">
              Verified Skills ({extractedSkills.length}) · {ownedResumes.length} Verified {ownedResumes.length === 1 ? "Resume" : "Resumes"}
            </p>
            {extractedSkills.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {extractedSkills.map((skill) => (
                  <span
                    className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#111827]"
                    key={skill}
                  >
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-[#6B7280]">Upload or edit a resume to index skills.</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-[#6B7280]">Top Missing Keywords</p>
              <button
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0A66C2] hover:underline"
                disabled={busy === "workspace"}
                onClick={() => void openWorkspace("/dream-job")}
                type="button"
              >
                <Compass size={12} />
                <span>Role Matcher</span>
              </button>
            </div>
            {missingKeywords.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {missingKeywords.map((kw) => (
                  <span
                    className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#004182]"
                    key={kw}
                  >
                    + {kw}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-[#057642]">Core target keywords covered.</p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#E2E8F0] pt-3.5">
        <button
          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#111827] hover:border-[#0A66C2]"
          disabled={busy === "workspace"}
          onClick={() => void openWorkspace("/scan")}
          type="button"
        >
          <Eye size={13} />
          <span>6-Second Scan</span>
        </button>
        <button
          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#111827] hover:border-[#0A66C2]"
          disabled={busy === "workspace"}
          onClick={() => void openWorkspace("/interview")}
          type="button"
        >
          <MessageSquareText size={13} />
          <span>Mock Interview</span>
        </button>
      </div>
    </aside>
  );

  return (
    <main className="mx-auto w-[min(1200px,calc(100%-32px))] py-8 pb-16 sm:py-10">
      {error && (
        <p className="error-note mb-6" role="alert">
          {error}
        </p>
      )}

      {/* Clean Top Bar */}
      <header className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          <Link className="shrink-0" href="/profile/edit" title="Edit Profile">
            {career.profile?.personal.photoUrl ? (
              <img
                alt={career.profile.personal.fullName || "Profile"}
                className="h-12 w-12 rounded-full border border-[#E2E8F0] object-cover"
                src={career.profile.personal.photoUrl}
              />
            ) : (
              <span className="grid h-12 w-12 place-items-center rounded-full bg-[#0A66C2] text-sm font-bold text-white">
                {initials}
              </span>
            )}
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight text-[#111827]">
              {firstName ? `Welcome back, ${firstName}.` : "Welcome back."}
            </h1>
            <p className="mt-0.5 truncate text-sm text-[#4B5563]">
              Manage your verified resumes, run ATS checks, and tailor drafts for your target role.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#111827] transition-colors hover:border-[#0A66C2]"
            onClick={() => triggerAnalyzeModal()}
            type="button"
          >
            <Plus size={14} />
            <span>Upload Resume</span>
          </button>
          <Link
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#0A66C2] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#004182]"
            href="/resume-creator"
          >
            <span>Create New Resume</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </header>

      {/* Adaptive 12-Column My Resumes + Career Snapshot Row */}
      <section className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#111827]">My Resumes</h2>
          <span className="tabular-nums text-xs font-medium text-[#6B7280]">
            {ownedResumes.length} {ownedResumes.length === 1 ? "resume" : "resumes"}
          </span>
        </div>

        {resumesLoading ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-4"><ScoreCardSkeleton /></div>
            <div className="lg:col-span-4"><ScoreCardSkeleton /></div>
            <div className="lg:col-span-4"><ScoreCardSkeleton /></div>
          </div>
        ) : totalCards === 0 ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="glass-surface rounded-2xl border border-[#E2E8F0] p-8 text-center lg:col-span-6">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-[#EFF6FF] text-[#0A66C2]">
                <FileText size={22} />
              </div>
              <h3 className="mt-4 text-base font-bold text-[#111827]">No resumes uploaded yet</h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#4B5563]">
                Upload a PDF, DOCX, or image resume for instant ATS scoring, or build a fresh one in our 5-stage Resume Creator.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <Link
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#0A66C2] px-5 py-2 text-xs font-semibold text-white hover:bg-[#004182]"
                  href="/resume-creator"
                >
                  <FileEdit size={14} />
                  <span>Create New Resume</span>
                </Link>
                <button
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#111827] hover:border-[#0A66C2]"
                  onClick={() => triggerAnalyzeModal()}
                  type="button"
                >
                  <Plus size={14} />
                  <span>Upload Resume</span>
                </button>
              </div>
            </div>
            <div className="lg:col-span-6">{careerSnapshotCard}</div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {ownedResumes.map((resume) => {
              const meta = resumeMetaMap[resume.id];
              const score = meta?.score;
              const trapCount = meta?.trapCount ?? 0;
              const isHigh = typeof score === "number" && score >= 80;
              const cardCandidateName =
                meta?.candidateName ||
                resume.fileName.replace(/\.[^.]+$/u, "");
              const cardRole =
                resume.selectedDreamJob ||
                meta?.roleTitle ||
                "ATS Verified Resume";

              return (
                <article
                  className="glass-surface flex h-full flex-col justify-between rounded-2xl border border-[#E2E8F0] p-4 transition-all hover:border-[#0A66C2]/60 lg:col-span-4"
                  key={resume.id}
                >
                  <div>
                    {/* Miniature Formatted Document Preview Thumbnail */}
                    <div className="relative h-36 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                      <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-bold text-[#111827]">
                            {cardCandidateName}
                          </p>
                          <p className="truncate text-[9px] text-[#6B7280]">
                            {cardRole}
                          </p>
                        </div>
                        {typeof score === "number" && (
                          <span
                            className={`tabular-nums shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isHigh
                                ? "bg-[#ECFDF5] text-[#065F46]"
                                : "bg-[#EFF6FF] text-[#004182]"
                            }`}
                          >
                            ATS {score}/100
                          </span>
                        )}
                      </div>
                      <div className="mt-2.5 space-y-1.5">
                        <div className="h-1.5 w-2/3 rounded bg-[#E2E8F0]" />
                        <div className="h-1.5 w-full rounded bg-[#F1F5F9]" />
                        <div className="h-1.5 w-5/6 rounded bg-[#F1F5F9]" />
                        <div className="pt-1">
                          <div className="h-1.5 w-1/3 rounded bg-[#CBD5E1]" />
                          <div className="mt-1 h-1.5 w-11/12 rounded bg-[#F1F5F9]" />
                          <div className="mt-1 h-1.5 w-4/5 rounded bg-[#F1F5F9]" />
                        </div>
                      </div>
                    </div>

                    {/* Metadata */}
                    <div className="mt-3.5">
                      <h3 className="truncate text-sm font-bold text-[#111827]">
                        {cardCandidateName}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                        {formatUpdatedAt(resume.updatedAt)} · {trapCount} {trapCount === 1 ? "Trap" : "Traps"}
                      </p>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="mt-4 flex items-center gap-2 border-t border-[#E2E8F0] pt-3">
                    <Link
                      className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#111827] hover:border-[#0A66C2]"
                      href={`/resume-creator?resumeId=${encodeURIComponent(resume.id)}`}
                    >
                      <FileEdit size={13} />
                      <span>Edit</span>
                    </Link>
                    <Link
                      className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0A66C2] px-3 text-xs font-semibold text-white hover:bg-[#004182]"
                      href={`/workspace/${resume.id}`}
                    >
                      <Sparkles size={13} />
                      <span>Analyze</span>
                    </Link>
                  </div>
                </article>
              );
            })}

            {hasLocalDraft && creatorDraft && (
              <article className="glass-surface flex h-full flex-col justify-between rounded-2xl border border-[#E2E8F0] p-4 transition-all hover:border-[#0A66C2]/60 lg:col-span-4">
                <div>
                  <div className="relative h-36 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                    <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-bold text-[#111827]">
                          {creatorDraft.personal.fullName}
                        </p>
                        <p className="truncate text-[9px] text-[#6B7280]">
                          {creatorDraft.personal.headline || "5-Stage Builder Draft"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-bold text-[#004182]">
                        Draft
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-4 text-[10px] leading-relaxed text-[#4B5563]">
                      {creatorDraft.summary || "Live draft saved in browser storage."}
                    </p>
                  </div>

                  <div className="mt-3.5">
                    <h3 className="truncate text-sm font-bold text-[#111827]">
                      {creatorDraft.personal.headline || "Creator Draft"}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                      Saved locally · 5-Stage Resume Creator
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-[#E2E8F0] pt-3">
                  <Link
                    className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0A66C2] px-3 text-xs font-semibold text-white hover:bg-[#004182]"
                    href="/resume-creator"
                  >
                    <FileEdit size={13} />
                    <span>Continue Editing</span>
                  </Link>
                </div>
              </article>
            )}

            {/* Inline Career & Readiness Snapshot when 1-2 cards, or full-width strip when 3+ */}
            {totalCards < 3 && (
              <div className={inlineSnapshotSpan}>{careerSnapshotCard}</div>
            )}
          </div>
        )}

        {totalCards >= 3 && (
          <div className="mt-6">{careerSnapshotCard}</div>
        )}
      </section>

      {/* Balanced 8/4 Bottom Row: Resume Optimization + Next Milestones */}
      <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 columns: Resume Optimization */}
        <div className="glass-surface rounded-2xl border border-[#E2E8F0] p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
            <div className="flex items-center gap-2">
              <Target className="text-[#0A66C2]" size={18} />
              <h2 className="text-base font-bold text-[#111827]">Resume Optimization</h2>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <button
                className="inline-flex items-center gap-1 text-[#0A66C2] hover:underline disabled:opacity-60"
                disabled={busy === "workspace"}
                onClick={() => void openWorkspace("/rewriter")}
                type="button"
              >
                <WandSparkles size={13} />
                <span>Bullet Upgrader</span>
              </button>
              {activeResume && (
                <>
                  <span className="text-[#CBD5E1]">·</span>
                  <Link
                    className="text-[#0A66C2] hover:underline"
                    href={`/resume-creator?resumeId=${encodeURIComponent(activeResume.id)}`}
                  >
                    Open in Builder
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-6 sm:grid-cols-[0.8fr_1.2fr] sm:items-center">
            <div>
              <p className="text-xs font-semibold text-[#4B5563]">Active ATS Readiness</p>
              <p className="mt-1 tabular-nums text-4xl font-bold text-[#111827]">
                {activeAtsScore !== null ? `${activeAtsScore}` : "—"}
                <span className="text-lg text-[#94A3B8]">/100</span>
              </p>
              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                <div
                  className="h-full rounded-full bg-[#0A66C2] transition-all duration-300"
                  style={{ width: `${activeAtsScore !== null ? Math.max(8, activeAtsScore) : 8}%` }}
                />
              </div>
              <p className="mt-2.5 truncate text-xs text-[#6B7280]">
                {activeRecord ? activeRecord.fileName : "No active resume selected"}
              </p>
            </div>

            <div>
              <p className="text-xs font-bold text-[#111827]">Top Prioritized Fixes</p>
              <ul className="mt-2.5 grid gap-2">
                {actionableImprovements.map((tip) => (
                  <li className="flex items-start gap-2 text-xs leading-relaxed text-[#4B5563]" key={tip}>
                    <CheckCircle2 className="mt-0.5 shrink-0 text-[#057642]" size={14} />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Right 4 columns: Next Milestones & Recent Activity */}
        <div className="glass-surface flex flex-col justify-between rounded-2xl border border-[#E2E8F0] p-6 lg:col-span-4">
          <div>
            <h2 className="text-base font-bold text-[#111827]">Next Milestones</h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">High-impact steps for your next application</p>

            <ul className="mt-4 grid gap-2.5">
              {milestones.map((item) => (
                <li key={item.label}>
                  <button
                    className="flex w-full items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-left text-xs font-semibold text-[#111827] transition-colors hover:border-[#0A66C2]"
                    onClick={item.action}
                    type="button"
                  >
                    {item.done ? (
                      <CheckCircle2 className="shrink-0 text-[#057642]" size={15} />
                    ) : (
                      <Circle className="shrink-0 text-[#94A3B8]" size={15} />
                    )}
                    <span className="flex-1 truncate">{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 border-t border-[#E2E8F0] pt-3 text-xs text-[#6B7280]">
            {activeResume
              ? `Latest check: ${formatUpdatedAt(activeResume.updatedAt)}`
              : "Upload or create a resume to track checks"}
          </div>
        </div>
      </section>
    </main>
  );
}
