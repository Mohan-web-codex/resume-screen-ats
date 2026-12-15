"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Circle,
  Download,
  Eye,
  FileEdit,
  FileText,
  FileUp,
  LoaderCircle,
  MapPin,
  Mail,
  MessageSquareText,
  PencilLine,
  Plus,
  ShieldCheck,
  Target,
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
  downloadResumeFile,
  exportCreatedResume,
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
import { REPORTS_CHANGE_EVENT, readSavedReports, type SavedIntelligenceReport } from "@/lib/reportStore";
import { useAppSettings } from "@/lib/settingsStore";
import { ActivityRowSkeleton, ProfileCardSkeleton, ScoreCardSkeleton } from "@/components/layout/Skeletons";
import { useToast } from "@/components/layout/ToastProvider";

type DashboardTab = "resumes" | "reports" | "drafts";

const scoreBars = [
  { key: "parsabilityFormatting", label: "Parsability" },
  { key: "sectionCompletenessContact", label: "Completeness" },
  { key: "skillDensityIndexing", label: "Canonical Skills" },
  { key: "impactBulletQuality", label: "Quantified Impact" },
] as const;

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Recently updated" : date.toLocaleDateString();
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function ActiveHomeDashboardPage() {
  const router = useRouter();
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();

  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [activeRecord, setActiveRecord] = useState<ResumeRecord | null>(null);
  const [xray, setXray] = useState<ParserXrayResponse | null>(null);
  const [resumeScores, setResumeScores] = useState<Record<string, number>>({});
  const [roles, setRoles] = useState<RoleMatchResponse | null>(null);
  const [dreamJob, setDreamJob] = useState<DreamJobResponse | null>(null);
  const [savedReports, setSavedReports] = useState<SavedIntelligenceReport[]>([]);
  const [creatorDraft, setCreatorDraft] = useState<ResumeDraft | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>("resumes");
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
  const initials =
    career.profile?.personal.fullName
      .trim()
      .split(/\s+/u)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "CP";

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

    const loadLocal = () => {
      setSavedReports(readSavedReports());
      try {
        const raw = localStorage.getItem("resume-creator-draft-v1");
        if (raw) {
          const parsed = JSON.parse(raw) as ResumeDraft;
          if (parsed && typeof parsed.personal?.fullName === "string") setCreatorDraft(parsed);
        }
      } catch {
        setCreatorDraft(null);
      }
    };
    loadLocal();
    window.addEventListener(REPORTS_CHANGE_EVENT, loadLocal);
    if (new URLSearchParams(window.location.search).get("upload") === "1") {
      window.setTimeout(() => triggerAnalyzeModal(), 0);
      window.history.replaceState(null, "", "/home");
    }
    return () => {
      active = false;
      window.removeEventListener(REPORTS_CHANGE_EVENT, loadLocal);
    };
  }, []);

  useEffect(() => {
    if (!ownedResumes.length) return;
    let active = true;
    void Promise.allSettled(ownedResumes.slice(0, 6).map(async (item) => ({ id: item.id, xray: await getParserXray(item.id) }))).then(
      (results) => {
        if (!active) return;
        const map: Record<string, number> = {};
        results.forEach((res) => {
          if (res.status === "fulfilled") map[res.value.id] = res.value.xray.atsParsabilityScore;
        });
        setResumeScores(map);
      },
    );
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

  async function handleDownloadActivePdf() {
    if (activeResume) {
      setBusy("download");
      try {
        const blob = await downloadResumeFile(activeResume.id);
        downloadBlob(blob, activeResume.fileName);
        toast(`Downloaded ${activeResume.fileName}.`, "success");
      } catch (cause) {
        toast(safeErrorMessage(cause, "Could not download resume file."), "error");
      } finally {
        setBusy("");
      }
      return;
    }
    if (career.profile) {
      setBusy("download");
      try {
        const draftFromProfile: ResumeDraft = {
          personal: {
            fullName: career.profile.personal.fullName,
            headline: career.profile.personal.headline,
            email: career.profile.personal.email,
            phone: career.profile.personal.phone,
            location: career.profile.personal.location,
            portfolioUrl: career.profile.personal.portfolioUrl,
          },
          summary: career.profile.summary,
          skills: career.profile.skills.length ? [{ category: "Skills", items: career.profile.skills }] : [],
          experience: career.profile.experience,
          projects: career.profile.projects,
          education: career.profile.education,
          certifications: career.profile.certifications,
          achievements: career.profile.achievements,
          activities: [],
        };
        const blob = await exportCreatedResume(draftFromProfile, "pdf");
        downloadBlob(blob, `${career.profile.personal.fullName.trim().replace(/\s+/gu, "-") || "resume"}.pdf`);
        toast("Exported ATS PDF from your Career Profile.", "success");
      } catch (cause) {
        toast(safeErrorMessage(cause, "Could not export PDF."), "error");
      } finally {
        setBusy("");
      }
    }
  }

  const checklistItems = [
    {
      label: "Contact info",
      done: Boolean(career.profile?.personal.fullName && career.profile?.personal.email && career.profile?.personal.phone),
    },
    {
      label: "Experience",
      done: Boolean((career.profile?.experience.length ?? 0) > 0 || (career.profile?.projects.length ?? 0) > 0),
    },
    {
      label: "Canonical skills",
      done: (career.profile?.skills.length ?? 0) >= 3,
    },
    {
      label: "ATS audit run",
      done: Boolean(activeResume && xray),
    },
  ];

  const stages = [
    { label: "Profile Ready", done: Boolean(career.isCompleted) },
    { label: "Resume Parsed", done: Boolean(activeResume) },
    { label: "Role Benchmarked", done: Boolean(dreamJob || roles?.roles.length) },
    { label: "Interview Ready", done: Boolean(activeResume && xray && (xray.atsParsabilityScore >= 70)) },
  ];

  const categories = xray?.scoreBreakdown.categories ?? [];
  const previewName = activeRecord?.parsedProfile.contact.name || career.profile?.personal.fullName || "Your Name";
  const previewHeadline = career.profile?.personal.headline || dreamJob?.targetRole || "Target Role";
  const previewSummary = activeRecord?.parsedProfile.summary || career.profile?.summary || "Your professional summary will appear here once synced or uploaded.";
  const previewSkills = (activeRecord?.parsedProfile.skills.length ? activeRecord.parsedProfile.skills : career.profile?.skills) ?? [];
  const previewExp = activeRecord?.parsedProfile.experience[0]
    ? {
        role: activeRecord.parsedProfile.experience[0].title,
        org: activeRecord.parsedProfile.experience[0].organization,
        bullets: activeRecord.parsedProfile.experience[0].bullets,
      }
    : career.profile?.experience[0]
      ? {
          role: career.profile.experience[0].role,
          org: career.profile.experience[0].organization,
          bullets: career.profile.experience[0].bullets,
        }
      : null;

  return (
    <main className="page-shell">
      {error && (
        <p className="error-note mb-4" role="alert">
          {error}
        </p>
      )}

      {/* Top Greeting + 4-Stage Career Readiness Tracker + Primary CTAs */}
      <section className="card p-5 mb-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[#1F1F1F]">
              Build your next opportunity
            </h1>
            <p className="mt-1 text-xs text-[#4D4B4B]">
              {career.profile?.personal.fullName
                ? `Active workspace for ${career.profile.personal.fullName} · Target: ${dreamJob?.targetRole || career.profile.workingStatus.targetDreamRole || "Select a role"}`
                : "Track your ATS readiness, role fit, and resume drafts in one place."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="button button-primary" onClick={() => triggerAnalyzeModal()} type="button">
              <Plus size={15} />
              Analyze Resume
            </button>
            <Link className="button" href="/creator">
              <FileEdit size={15} />
              Create Resume
            </Link>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {stages.map((stage, index) => (
            <div
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${
                stage.done ? "border-[#A7F3D0] bg-[#ECFDF5]" : "border-[#E3E3E3] bg-[#F7F7F9]"
              }`}
              key={stage.label}
            >
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                  stage.done ? "bg-[#37BB40] text-white" : "bg-[#E3E3E3] text-[#4D4B4B]"
                }`}
              >
                {stage.done ? "✓" : index + 1}
              </span>
              <span className={`text-[11px] leading-tight font-semibold ${stage.done ? "text-[#065F46]" : "text-[#4D4B4B]"}`}>
                {stage.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 3-Zone Main Dashboard Grid */}
      <div className="grid items-start gap-5 lg:grid-cols-[290px_minmax(0,1.4fr)] xl:grid-cols-[280px_minmax(0,1.4fr)_330px]">
        {/* Left Column: Dark Profile Card + Career Readiness Checklist */}
        <aside className="grid gap-4">
          <section className="card-dark p-5">
            {!career.loaded ? (
              <ProfileCardSkeleton />
            ) : career.profile && !career.isLocked ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {career.profile.personal.photoUrl ? (
                      <img
                        alt={career.profile.personal.fullName || "Profile photo"}
                        className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-[#0A66C2]/40"
                        src={career.profile.personal.photoUrl}
                      />
                    ) : (
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#0A66C2] text-base font-bold text-white ring-2 ring-[#0A66C2]/40">
                        {initials}
                      </span>
                    )}
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-white">
                        {career.profile.personal.fullName || "Career Profile"}
                      </h2>
                      <p className="truncate text-xs text-[#D2D2D2]">
                        {career.profile.personal.headline || "Add a headline"}
                      </p>
                    </div>
                  </div>
                  <Link
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#404040] bg-[#2C2B2B] px-2.5 py-1.5 text-xs font-semibold text-white hover:border-[#0A66C2]"
                    href="/profile"
                  >
                    <PencilLine size={12} />
                    Edit
                  </Link>
                </div>

                <div className="mt-4 grid gap-1.5 text-xs text-[#D2D2D2]">
                  {career.profile.personal.location && (
                    <p className="flex items-center gap-2 truncate">
                      <MapPin className="shrink-0 text-[#0A66C2]" size={13} />
                      <span className="truncate">{career.profile.personal.location}</span>
                    </p>
                  )}
                  {career.profile.personal.email && (
                    <p className="flex items-center gap-2 truncate">
                      <Mail className="shrink-0 text-[#0A66C2]" size={13} />
                      <span className="truncate">{career.profile.personal.email}</span>
                    </p>
                  )}
                </div>

                <div className="mt-4 border-t border-[#393939] pt-4">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-[#D2D2D2]">Profile Completeness</span>
                    <span className="tabular-nums text-[#37BB40]">{completeness}%</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#393939]">
                    <div
                      className="h-full rounded-full bg-[#37BB40]"
                      style={{ width: `${completeness}%` }}
                    />
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#37BB40]">
                  <ShieldCheck size={14} />
                  <span>{career.pinEnabled ? "SHA-256 PIN Active" : "Local Browser Storage"}</span>
                </div>
              </>
            ) : (
              <div className="grid gap-3">
                <h2 className="text-base font-bold text-white">Career Profile Locked</h2>
                <p className="text-xs text-[#D2D2D2]">Unlock your PIN-protected profile in Settings to view details.</p>
                <Link className="button button-primary text-xs" href="/settings">
                  Unlock in Settings
                </Link>
              </div>
            )}
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#1F1F1F]">Career Readiness Checklist</h2>
              <span className="tabular-nums text-xs font-bold text-[#0A66C2]">
                {checklistItems.filter((item) => item.done).length}/{checklistItems.length}
              </span>
            </div>
            <ul className="mt-4 grid gap-2">
              {checklistItems.map((item) => (
                <li
                  className="flex items-center justify-between gap-2 rounded-lg bg-[#F7F7F9] px-3 py-2.5"
                  key={item.label}
                >
                  <span className="text-xs font-semibold text-[#1F1F1F]">{item.label}</span>
                  {item.done ? (
                    <CheckCircle2 className="shrink-0 text-[#37BB40]" size={16} />
                  ) : (
                    <Circle className="shrink-0 text-[#979797]" size={16} />
                  )}
                </li>
              ))}
            </ul>
            <Link className="text-link mt-3 text-xs" href="/profile">
              Complete profile details <ArrowRight size={13} />
            </Link>
          </section>
        </aside>

        {/* Center Column: Tabbed Resumes / ATS Reports / Creator Drafts + Score Breakdown */}
        <div className="grid gap-4 min-w-0">
          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3E3E3] pb-4">
              <div aria-label="Workspace items" className="inline-flex rounded-xl bg-[#F7F7F9] p-1 border border-[#E3E3E3]" role="tablist">
                {(
                  [
                    { id: "resumes", label: `My Resumes (${ownedResumes.length})` },
                    { id: "reports", label: `ATS Reports (${savedReports.length})` },
                    { id: "drafts", label: "Creator Drafts" },
                  ] as Array<{ id: DashboardTab; label: string }>
                ).map((tab) => (
                  <button
                    aria-selected={activeTab === tab.id}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activeTab === tab.id
                        ? "bg-white text-[#1F1F1F] shadow-sm"
                        : "text-[#4D4B4B] hover:text-[#1F1F1F]"
                    }`}
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    role="tab"
                    type="button"
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <Link className="text-link text-xs" href="/activity">
                All Activity <ArrowRight size={13} />
              </Link>
            </div>

            {activeTab === "resumes" && (
              <div className="mt-4 grid gap-3">
                {resumesLoading ? (
                  <div className="activity-skeleton-list">
                    <ActivityRowSkeleton />
                    <ActivityRowSkeleton />
                  </div>
                ) : ownedResumes.length > 0 ? (
                  ownedResumes.slice(0, 5).map((item) => {
                    const scoreVal = resumeScores[item.id];
                    const meetsTarget = (scoreVal ?? 0) >= settings.targetAtsScore;
                    return (
                      <article
                        className="flex flex-col gap-3 rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4 transition-colors hover:border-[#0A66C2]"
                        key={item.id}
                      >
                        <div className="flex items-center justify-between gap-3 min-w-0">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EFF6FF] text-[#0A66C2]">
                              <FileText size={19} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-bold text-[#1F1F1F]">{item.fileName}</p>
                              <p className="mt-0.5 truncate text-xs text-[#4D4B4B]">
                                {item.selectedDreamJob || "General ATS Audit"} · Updated {formatUpdatedAt(item.updatedAt)}
                              </p>
                            </div>
                          </div>
                          <span className={`pill shrink-0 ${meetsTarget ? "pill-green" : "pill-accent"} tabular-nums`}>
                            ATS {scoreVal !== undefined ? `${scoreVal}/100` : "—"}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E3E3E3] pt-3">
                          <Link className="button min-h-9 px-3 py-1.5 text-xs" href={`/workspace/${item.id}/report`}>
                            <BarChart3 size={13} />
                            View Report
                          </Link>
                          <Link className="button button-primary min-h-9 px-3 py-1.5 text-xs" href={`/workspace/${item.id}`}>
                            Open Analyzer
                          </Link>
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <div className="rounded-xl border border-dashed border-[#D2D2D2] bg-[#F7F7F9] p-6 text-center">
                    <p className="text-sm font-bold text-[#1F1F1F]">No resumes uploaded in this browser yet</p>
                    <p className="mt-1 text-xs text-[#4D4B4B]">
                      Upload a PDF, DOCX, or image resume—or sync your Career Profile—to run an ATS audit.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <button className="button button-primary text-xs" onClick={() => triggerAnalyzeModal()} type="button">
                        <FileUp size={14} />
                        Analyze Resume
                      </button>
                      <Link className="button text-xs" href="/creator">
                        Open Resume Builder
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "reports" && (
              <div className="mt-4 grid gap-3">
                {savedReports.length > 0 ? (
                  savedReports.map((report) => (
                    <article
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4"
                      key={report.id}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#1F1F1F]">{report.fileName}</p>
                        <p className="mt-0.5 text-xs text-[#4D4B4B]">
                          Target: {report.targetRole} · Saved {formatUpdatedAt(report.savedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="pill pill-accent tabular-nums">Readiness {report.overallScore}/100</span>
                        <Link className="button button-primary min-h-9 px-3 py-1.5 text-xs" href={`/workspace/${report.resumeId}/report`}>
                          View Report
                        </Link>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="rounded-xl border border-dashed border-[#D2D2D2] bg-[#F7F7F9] p-6 text-center">
                    <p className="text-sm font-bold text-[#1F1F1F]">No saved Intelligence Reports yet</p>
                    <p className="mt-1 text-xs text-[#4D4B4B]">
                      Open your active Resume Report and click Save Report to bookmark a readiness snapshot here.
                    </p>
                    <button
                      className="button button-primary mt-4 text-xs"
                      disabled={Boolean(busy)}
                      onClick={() => void openWorkspace("/report")}
                      type="button"
                    >
                      {busy === "workspace" ? <LoaderCircle className="animate-spin" size={14} /> : <BarChart3 size={14} />}
                      Generate Resume Report
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === "drafts" && (
              <div className="mt-4 grid gap-3">
                {creatorDraft && (creatorDraft.personal.fullName || creatorDraft.summary || creatorDraft.experience.length > 0) ? (
                  <article className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#EFF6FF] p-4">
                    <div className="min-w-0 flex-1">
                      <span className="pill pill-green mb-1.5">Local Autosave Draft</span>
                      <p className="truncate text-sm font-bold text-[#1F1F1F]">
                        {creatorDraft.personal.fullName || "Untitled Draft"}
                      </p>
                      <p className="mt-0.5 text-xs text-[#4D4B4B]">
                        {creatorDraft.personal.headline || "Smart Resume Builder"} · {creatorDraft.experience.length} experience · {creatorDraft.projects.length} projects
                      </p>
                    </div>
                    <Link className="button button-primary text-xs" href="/creator">
                      <FileEdit size={14} />
                      Continue Editing
                    </Link>
                  </article>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#D2D2D2] bg-[#F7F7F9] p-6 text-center">
                    <p className="text-sm font-bold text-[#1F1F1F]">No active builder draft yet</p>
                    <p className="mt-1 text-xs text-[#4D4B4B]">
                      Launch the Smart Resume Builder to compose from your Career Profile and export ATS-clean PDF or DOCX.
                    </p>
                    <Link className="button button-primary mt-4 text-xs" href="/creator">
                      Open Resume Builder
                    </Link>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Active ATS Category Breakdown Card */}
          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="eyebrow">Active ATS Optimization</p>
                <h2 className="mt-1 text-base font-bold text-[#1F1F1F]">
                  {activeResume ? activeResume.fileName : "Sync or upload a resume"}
                </h2>
              </div>
              {xray && (
                <span className={`pill ${xray.atsParsabilityScore >= settings.targetAtsScore ? "pill-green" : "pill-accent"} tabular-nums`}>
                  ATS Score {xray.atsParsabilityScore}/100 · {xray.parserTraps.length} Traps
                </span>
              )}
            </div>

            {activeResume ? (
              !xray ? (
                <ScoreCardSkeleton />
              ) : (
                <>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {scoreBars.map(({ key, label }) => {
                      const score = categories.find((cat) => cat.key === key)?.score ?? 0;
                      return (
                        <div key={key}>
                          <div className="mb-1.5 flex justify-between text-xs">
                            <span className="font-medium text-[#4D4B4B]">{label}</span>
                            <strong className="tabular-nums text-[#1F1F1F]">{score}%</strong>
                          </div>
                          <div className="progress-track">
                            <div
                              className={`progress-fill ${score >= 80 ? "progress-fill-success" : ""}`}
                              style={{ width: `${score}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button className="button button-primary text-xs" onClick={() => void openWorkspace("")} type="button">
                      Open ATS Analyzer <ArrowRight size={14} />
                    </button>
                    <button className="button text-xs" onClick={() => void openWorkspace("/report")} type="button">
                      Open Resume Report
                    </button>
                  </div>
                </>
              )
            ) : (
              <p className="mt-3 text-xs text-[#4D4B4B]">
                Run an ATS analysis on your Career Profile or upload a file to inspect your 4-category ATS score.
              </p>
            )}
          </section>
        </div>

        {/* Right Column: Live Resume Preview Card + Target Role & Mock Interview Quick Actions */}
        <aside className="grid gap-4 lg:col-span-2 xl:col-span-1">
          <section className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#1F1F1F]">Resume Preview</h2>
              <span className="pill pill-green text-xs">Single-Column</span>
            </div>

            <div className="mt-4 rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4 text-[#1F1F1F]">
              <p className="text-sm font-bold text-[#1F1F1F]">{previewName}</p>
              <p className="mt-0.5 text-xs font-semibold text-[#0A66C2]">{previewHeadline}</p>
              <div className="mt-3 border-t border-[#E3E3E3] pt-3">
                <p className="text-xs font-bold text-[#4D4B4B]">Summary</p>
                <p className="mt-1 line-clamp-3 text-xs leading-5 text-[#4D4B4B]">{previewSummary}</p>
              </div>
              {previewExp && (
                <div className="mt-3 border-t border-[#E3E3E3] pt-3">
                  <p className="text-xs font-bold text-[#4D4B4B]">Experience</p>
                  <p className="mt-1 truncate text-xs font-semibold text-[#1F1F1F]">
                    {[previewExp.role, previewExp.org].filter(Boolean).join(" · ")}
                  </p>
                  {previewExp.bullets[0] && (
                    <p className="mt-1 line-clamp-2 text-xs leading-4 text-[#4D4B4B]">• {previewExp.bullets[0]}</p>
                  )}
                </div>
              )}
              {previewSkills.length > 0 && (
                <div className="mt-3 border-t border-[#E3E3E3] pt-3">
                  <p className="text-xs font-bold text-[#4D4B4B]">Skills</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {previewSkills.slice(0, 6).map((skill) => (
                      <span className="rounded bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#004182]" key={skill}>
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button className="button text-xs" disabled={Boolean(busy)} onClick={() => void openWorkspace("/xray")} type="button">
                <Eye size={14} />
                Preview
              </button>
              <button
                className="button button-soft-accent text-xs"
                disabled={busy === "download"}
                onClick={() => void handleDownloadActivePdf()}
                type="button"
              >
                {busy === "download" ? <LoaderCircle className="animate-spin" size={14} /> : <Download size={14} />}
                Download PDF
              </button>
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="eyebrow">Target Role Fit</span>
              <Target className="text-[#0A66C2]" size={16} />
            </div>
            <h2 className="mt-1 text-base font-bold text-[#1F1F1F]">
              {dreamJob?.targetRole || career.profile?.workingStatus.targetDreamRole || roles?.roles[0]?.roleTitle || "Choose a target role"}
            </h2>
            <div className="mt-3 flex items-center justify-between rounded-xl bg-[#F7F7F9] p-3">
              <div>
                <p className="tabular-nums text-2xl font-bold text-[#1F1F1F]">
                  {dreamJob ? `${dreamJob.hiringProbability}%` : "—"}
                </p>
                <p className="text-xs text-[#4D4B4B]">Shortlist Probability</p>
              </div>
              <span className={`pill ${dreamJob?.probabilityBand === "High" ? "pill-green" : "pill-amber"}`}>
                {dreamJob?.probabilityBand || "Pending"}
              </span>
            </div>
            {(dreamJob?.missingTrendingSkills ?? []).length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {dreamJob?.missingTrendingSkills.slice(0, 4).map((skill) => (
                  <span className="pill pill-amber text-xs" key={skill}>
                    + {skill}
                  </span>
                ))}
              </div>
            )}
            <div className="mt-4 grid gap-2">
              <button className="button text-xs w-full" onClick={() => void openWorkspace("/dream-job")} type="button">
                Explore Skills Roadmap <ArrowRight size={13} />
              </button>
              <button className="button button-primary text-xs w-full" onClick={() => void openWorkspace("/interview")} type="button">
                <MessageSquareText size={14} />
                Start Mock Interview
              </button>
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}
