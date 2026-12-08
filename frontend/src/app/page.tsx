"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  CheckCircle2,
  FileCheck2,
  FileEdit,
  FileUp,
  LoaderCircle,
  MessageSquareText,
  ScanEye,
  ShieldCheck,
  Sparkles,
  Target,
  WandSparkles,
} from "lucide-react";
import type { DreamJobResponse, ResumeSummary, RoleMatchResponse } from "@resume-screening/shared/types";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "@/lib/uploadLimits";
import {
  analyzeDreamJob,
  autoFillProfile,
  getResumes,
  matchRoles,
  safeErrorMessage,
  syncCareerProfile,
  uploadResume,
} from "@/lib/apiClient";
import { PICK_RESUME_EVENT, resolveActiveResumeId } from "@/lib/navigation";
import { profileCompleteness } from "@/lib/profileCompleteness";
import { useCareerProfile } from "@/lib/profileStore";
import { updateAppSettings, useAppSettings } from "@/lib/settingsStore";
import { useToast } from "@/components/layout/ToastProvider";

const TARGET_ROLES = [
  "Machine Learning Engineer",
  "Backend Developer",
  "Full-Stack Developer",
  "Data Scientist",
  "AI / GenAI Engineer",
  "Frontend Engineer",
  "DevOps / Cloud Engineer",
  "Cybersecurity Analyst",
  "Data Analyst",
  "Product Manager",
  "QA Automation Engineer",
  "Mobile Engineer",
];

const CAPABILITY_ENGINES = [
  {
    title: "Real-Time ATS Score & X-Ray",
    description: "Inspect parser blocks, extraction fidelity, and layout risks.",
    icon: ScanEye,
    path: "xray",
  },
  {
    title: "Career Intelligence Report",
    description: "Full readiness outlook, skill gaps, and exportable PDF snapshot.",
    icon: BarChart3,
    path: "report",
  },
  {
    title: "Shortlist Probability Engine",
    description: "Benchmark role matches and dream-job skill gaps instantly.",
    icon: Target,
    path: "role",
  },
  {
    title: "Truth-Locked Bullet Rewriter",
    description: "Strengthen impact phrasing with editable metric placeholders.",
    icon: WandSparkles,
    path: "rewriter",
  },
  {
    title: "6-Second Recruiter Scan",
    description: "Audit top-third visual anchors and dense wall-of-text blocks.",
    icon: Sparkles,
    path: "scan",
  },
  {
    title: "3–7 Day Micro-Project Plan",
    description: "Turn missing skills into scoped portfolio proof-of-work.",
    icon: BriefcaseBusiness,
    path: "dream-job",
  },
  {
    title: "Claim-Grounded Mock Interview",
    description: "Practice defending six exact technical claims from your resume.",
    icon: MessageSquareText,
    path: "interview",
  },
  {
    title: "Smart Single-Column Builder",
    description: "Compose, align skills, and export ATS-clean PDF or DOCX.",
    icon: FileEdit,
    path: "creator",
  },
];

const PROFILE_CHECKLIST = [
  { step: "01", label: "Personal Information", detail: "Contact details, headline, location, and work authorization", done: true },
  { step: "02", label: "Working Status", detail: "Availability, experience years, and target dream role", done: true },
  { step: "03", label: "Summary & Skills", detail: "Evidence-backed summary and canonical skills inventory", done: true },
  { step: "04", label: "Background & History", detail: "Experience, projects, education, certifications, and awards", done: false },
  { step: "05", label: "Review & Sync", detail: "One-click ATS resume generation into your workspace", done: false },
];

function engineHref(path: string, resumeId?: string): string {
  if (path === "creator") return "/creator";
  if (!resumeId) return "/profile";
  if (path === "role") return `/workspace/${resumeId}/dream-job`;
  return `/workspace/${resumeId}/${path}`;
}

export default function CareerIntelligenceLandingPage() {
  const router = useRouter();
  const pickerRef = useRef<HTMLInputElement>(null);
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();

  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [matches, setMatches] = useState<RoleMatchResponse | null>(null);
  const [dreamJob, setDreamJob] = useState<DreamJobResponse | null>(null);
  const [visibleRoles, setVisibleRoles] = useState(8);
  const [uploading, setUploading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const ownedResumes = useMemo(
    () => resumes.filter((resume) => settings.ownedResumeIds.includes(resume.id)),
    [resumes, settings.ownedResumeIds],
  );
  const activeResumeId = resolveActiveResumeId(career.profile, settings.ownedResumeIds);
  const activeResume = ownedResumes.find((resume) => resume.id === activeResumeId) ?? ownedResumes[0];
  const completeness = career.profile ? profileCompleteness(career.profile) : 0;

  useEffect(() => {
    let active = true;
    void getResumes()
      .then((list) => {
        if (active) setResumes(list);
      })
      .catch(() => {
        // Silent on landing if backend is cold-starting; hero remains interactive.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const openPicker = () => autoFillFromLanding();
    window.addEventListener(PICK_RESUME_EVENT, openPicker);
    return () => window.removeEventListener(PICK_RESUME_EVENT, openPicker);
  }, [career.isLocked, career.profile?.id]);

  useEffect(() => {
    if (!activeResume) {
      setMatches(null);
      setDreamJob(null);
      return;
    }
    let active = true;
    void matchRoles(activeResume.id)
      .then(async (result) => {
        if (!active) return;
        setMatches(result);
        const target =
          career.profile?.workingStatus.targetDreamRole ||
          activeResume.selectedDreamJob ||
          settings.defaultDreamRole ||
          result.roles[0]?.roleTitle;
        if (target) {
          try {
            const gap = await analyzeDreamJob(activeResume.id, { targetRole: target });
            if (active) setDreamJob(gap);
          } catch {
            // Ignore optional benchmark fetch on landing.
          }
        }
      })
      .catch(() => {
        // Ignore optional benchmark fetch on landing.
      });
    return () => {
      active = false;
    };
  }, [activeResume?.id, career.profile?.workingStatus.targetDreamRole, settings.defaultDreamRole]);

  async function uploadFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(?:pdf|docx|png|jpe?g|webp)$/iu.test(file.name)) {
      setError("Choose a PDF, DOCX, PNG, JPG, JPEG, or WEBP file.");
      return;
    }
    if (file.size === 0 || file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
      setError(`Choose a non-empty file up to ${MAX_DOCUMENT_UPLOAD_LABEL}.`);
      return;
    }
    if (career.profile && career.isLocked) {
      setError("Unlock your Career Profile in Settings before uploading for profile auto-fill.");
      router.push("/profile");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const { resume } = await uploadResume(file);
      const evaluation = await autoFillProfile(resume.id, career.profile ?? undefined);
      career.saveProfile(evaluation.profile);
      toast("Resume parsed and Career Profile auto-filled. Review each step to continue.", "success");
      router.push("/profile");
    } catch (cause) {
      const msg = safeErrorMessage(cause, "Could not upload and parse this resume.");
      setError(msg);
      toast(msg, "error");
    } finally {
      setUploading(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    void uploadFile(file);
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragOver(false);
    void uploadFile(event.dataTransfer.files[0]);
  }

  function autoFillFromLanding() {
    if (career.profile && career.isLocked) {
      router.push("/settings");
      return;
    }
    pickerRef.current?.click();
  }

  function chooseRole(role: string) {
    updateAppSettings({ defaultDreamRole: role });
    if (career.profile && !career.isLocked) {
      career.saveProfile({
        ...career.profile,
        workingStatus: { ...career.profile.workingStatus, targetDreamRole: role },
      });
    }
    router.push("/profile");
  }

  async function openEngine(path: string) {
    if (!career.isCompleted) {
      router.push("/profile");
      return;
    }
    if (path === "creator") {
      router.push("/creator");
      return;
    }
    let resumeId = resolveActiveResumeId(career.profile, settings.ownedResumeIds);
    if (!resumeId) {
      if (!career.profile || career.isLocked) {
        router.push(career.isLocked ? "/settings" : "/profile");
        return;
      }
      setPreparing(true);
      try {
        const result = await syncCareerProfile(career.profile);
        career.saveProfile({ ...result.profile, linkedResumeId: result.resumeId });
        resumeId = result.resumeId;
      } catch (cause) {
        toast(safeErrorMessage(cause, "Could not prepare workspace."), "error");
        return;
      } finally {
        setPreparing(false);
      }
    }
    router.push(engineHref(path, resumeId));
  }

  const previewScore = dreamJob?.hiringProbability ?? matches?.roles[0]?.matchScore ?? 84;
  const previewRole = dreamJob?.targetRole || settings.defaultDreamRole || "Backend Developer";

  return (
    <main className="bg-[#F7F7F9] text-[#1F1F1F]">
      <input
        ref={pickerRef}
        accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp"
        aria-label="Upload a PDF, DOCX, or image resume"
        className="sr-only"
        onChange={handleFileChange}
        type="file"
      />

      {/* Dark Atmospheric Hero */}
      <section
        className={`landing-hero ${dragOver ? "drag-over" : ""}`}
        id="upload"
        onDragEnter={(event) => {
          if (Array.from(event.dataTransfer.types).includes("Files")) setDragOver(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
      >
        <header className="landing-header">
          <Link className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white" href="/">
            <span className="sidebar-brand-mark">
              <FileCheck2 size={18} />
            </span>
            <span>ResumeScreen</span>
          </Link>
          <nav aria-label="Landing sections" className="landing-header-links">
            <a href="#capabilities">Capabilities</a>
            <a href="#templates">Templates</a>
            <a href="#workflow">Profile Flow</a>
            <a href="#privacy">Privacy</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#7C3AED] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#6D28D9]"
              href="/profile"
            >
              Create Profile
            </Link>
          </div>
        </header>

        <div className="landing-hero-inner">
          <div className="landing-copy">
            <h1 className="editorial">
              Build an ATS-Ready Resume Without Guesswork
            </h1>
            <p>
              Parse PDF, DOCX, or image resumes into a structured Career Profile, inspect every parser block, benchmark role probability, and prepare claim-grounded interview answers in one local-first workspace.
            </p>

            <div className="landing-trust-pills">
              <span className="landing-trust-pill">
                <ScanEye className="text-[#BA7DF2]" size={15} />
                Instant ATS Audit
              </span>
              <span className="landing-trust-pill">
                <FileCheck2 className="text-[#37BB40]" size={15} />
                Multi-Format OCR
              </span>
              <span className="landing-trust-pill">
                <ShieldCheck className="text-[#BA7DF2]" size={15} />
                Local Privacy
              </span>
            </div>

            <div className="landing-hero-cta">
              <Link
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-6 py-2.5 text-sm font-bold text-[#1F1F1F] transition hover:bg-[#F5EEFE]"
                href="/profile"
              >
                Create Profile
                <ArrowRight size={16} />
              </Link>
              <button
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#4D4B4B] bg-[#2C2B2B] px-5 py-2.5 text-sm font-semibold text-white transition hover:border-[#BA7DF2] hover:bg-[#393939] disabled:opacity-60"
                disabled={uploading}
                onClick={autoFillFromLanding}
                type="button"
              >
                {uploading ? <LoaderCircle className="animate-spin" size={16} /> : <FileUp size={16} />}
                {uploading ? "Parsing Resume…" : "Auto-Fill from Resume"}
              </button>
            </div>

            {career.profile && (
              <p className="mt-4 text-xs font-medium text-[#D2D2D2]">
                Saved local profile progress:{" "}
                <strong className="tabular-nums text-[#BA7DF2]">{completeness}% complete</strong> · Continue in your profile wizard.
              </p>
            )}

            {error && (
              <p className="mt-4 rounded-xl border border-red-400/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-100" role="alert">
                {error}
              </p>
            )}
          </div>

          {/* Floating Workspace Preview Card */}
          <div aria-label="ResumeScreen workspace preview" className="landing-preview-shell">
            <div className="landing-preview-card">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#1F1F1F] p-4 text-white">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#BA7DF2]">
                    ATS Intelligence Workspace
                  </p>
                  <p className="mt-1 truncate text-base font-bold">
                    {activeResume?.fileName || "Jordan_Blake_Resume.pdf"}
                  </p>
                  <p className="mt-0.5 text-xs text-[#D2D2D2]">
                    Target: {previewRole}
                  </p>
                </div>
                <div className="shrink-0 rounded-xl bg-[#2C2B2B] px-3.5 py-2 text-center border border-[#393939]">
                  <p className="tabular-nums text-2xl font-bold text-[#BA7DF2]">{previewScore}%</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#D2D2D2]">Readiness</p>
                </div>
              </div>

              <div className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-[#1F1F1F]">
                  <span>ATS Parsability &amp; Keyword Coverage</span>
                  <span className="tabular-nums text-[#15803D]">
                    {activeResume ? "Live Browser Data" : "Workspace Preview"}
                  </span>
                </div>
                <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-[#E3E3E3]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] via-[#BA7DF2] to-[#37BB40]"
                    style={{ width: `${previewScore}%` }}
                  />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-[#E3E3E3] bg-white p-2.5">
                    <p className="text-[10px] font-semibold uppercase text-[#4D4B4B]">Formats</p>
                    <p className="mt-0.5 text-xs font-bold text-[#1F1F1F]">PDF · DOCX · OCR</p>
                  </div>
                  <div className="rounded-lg border border-[#E3E3E3] bg-white p-2.5">
                    <p className="text-[10px] font-semibold uppercase text-[#4D4B4B]">Parser X-Ray</p>
                    <p className="mt-0.5 text-xs font-bold text-[#15803D]">Trap Checks</p>
                  </div>
                  <div className="rounded-lg border border-[#E3E3E3] bg-white p-2.5">
                    <p className="text-[10px] font-semibold uppercase text-[#4D4B4B]">Privacy</p>
                    <p className="mt-0.5 text-xs font-bold text-[#5B21B6]">No Account</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4CFFD] bg-[#F5EEFE] px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#5B21B6]">
                  <Sparkles size={15} />
                  <span>Truth-Locked Rewriter &amp; 6-Question Interview</span>
                </div>
                <Link
                  className="inline-flex items-center gap-1 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                  href="/profile"
                >
                  Start Free <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capability Engines + Interactive Role Target Strip */}
      <section className="mx-auto w-[min(1320px,calc(100%-36px))] py-16" id="capabilities">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-3xl font-bold tracking-tight text-[#1F1F1F] sm:text-4xl">
            Build Standout Resumes. Benchmark Every Role.
          </h2>
          <p className="mt-3 text-sm leading-6 text-[#4D4B4B]">
            Every ResumeScreen engine runs directly on your extracted profile and uploaded resume—deterministic heuristics locally, plus optional BYOK Gemini depth.
          </p>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
          {TARGET_ROLES.slice(0, visibleRoles).map((role) => (
            <button
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                settings.defaultDreamRole === role
                  ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                  : "border-[#E3E3E3] bg-white text-[#1F1F1F] hover:border-[#BA7DF2] hover:bg-[#F5EEFE]"
              }`}
              key={role}
              onClick={() => chooseRole(role)}
              type="button"
            >
              {role}
            </button>
          ))}
          {visibleRoles < TARGET_ROLES.length && (
            <button
              className="rounded-full border border-[#D2D2D2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#4D4B4B] hover:border-[#7C3AED]"
              onClick={() => setVisibleRoles(TARGET_ROLES.length)}
              type="button"
            >
              + More Roles
            </button>
          )}
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CAPABILITY_ENGINES.map(({ title, description, icon: Icon, path }) => (
            <Link
              className="group rounded-2xl border border-[#E3E3E3] bg-white p-5 transition hover:border-[#BA7DF2] hover:-translate-y-0.5"
              href={engineHref(path, activeResumeId ?? activeResume?.id)}
              key={title}
              onClick={(event) => {
                if (!career.isCompleted || (!activeResumeId && path !== "creator")) {
                  event.preventDefault();
                  void openEngine(path);
                }
              }}
            >
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#F5EEFE] text-[#7C3AED] transition group-hover:bg-[#7C3AED] group-hover:text-white">
                <Icon size={19} />
              </span>
              <h3 className="mt-4 text-sm font-bold text-[#1F1F1F]">{title}</h3>
              <p className="mt-1.5 text-xs leading-5 text-[#4D4B4B]">{description}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Dark Showcase Band: Templates & ATS Report Preview Cards */}
      <section className="bg-[#1F1F1F] py-16 text-white" id="templates">
        <div className="mx-auto grid w-[min(1320px,calc(100%-36px))] items-center gap-10 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Single-Column ATS Clarity &amp; Intelligence Reports
            </h2>
            <p className="mt-4 text-sm leading-6 text-[#D2D2D2]">
              Skip brittle multi-column templates that scramble ATS text extraction. Inspect every block in X-Ray, review your Career Intelligence Report, and export crisp single-column PDF or DOCX files.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#7C3AED] px-5 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                href="/profile"
              >
                Build Career Profile <ArrowRight size={14} />
              </Link>
              <button
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#4D4B4B] bg-[#2C2B2B] px-5 py-2 text-xs font-semibold text-white hover:border-[#BA7DF2]"
                disabled={preparing}
                onClick={autoFillFromLanding}
                type="button"
              >
                Upload Existing Resume
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <article className="rounded-2xl border border-[#393939] bg-[#2C2B2B] p-5">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#37BB40]/20 px-2.5 py-1 text-[11px] font-bold text-[#37BB40]">
                  ATS Classic
                </span>
                <span className="tabular-nums text-xs text-[#D2D2D2]">0 Parser Traps</span>
              </div>
              <div className="mt-4 rounded-xl bg-white p-4 text-[#1F1F1F]">
                <p className="text-xs font-bold uppercase tracking-wide">Jordan Blake</p>
                <p className="text-[11px] text-[#4D4B4B]">Full-Stack Engineer · Remote</p>
                <div className="mt-3 space-y-1.5">
                  <div className="h-2 w-full rounded bg-[#E3E3E3]" />
                  <div className="h-2 w-5/6 rounded bg-[#E3E3E3]" />
                  <div className="h-2 w-4/6 rounded bg-[#F5EEFE]" />
                </div>
              </div>
            </article>

            <article className="rounded-2xl border border-[#393939] bg-[#2C2B2B] p-5">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#BA7DF2]/20 px-2.5 py-1 text-[11px] font-bold text-[#BA7DF2]">
                  Intelligence Report
                </span>
                <span className="tabular-nums text-xs text-[#D2D2D2]">PDF Export</span>
              </div>
              <div className="mt-4 rounded-xl bg-white p-4 text-[#1F1F1F]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">Readiness Outlook</span>
                  <span className="tabular-nums text-sm font-bold text-[#7C3AED]">88 / 100</span>
                </div>
                <div className="mt-3 flex gap-1.5">
                  <span className="h-2 flex-1 rounded-full bg-[#7C3AED]" />
                  <span className="h-2 flex-1 rounded-full bg-[#BA7DF2]" />
                  <span className="h-2 flex-1 rounded-full bg-[#37BB40]" />
                </div>
                <p className="mt-2.5 text-[11px] text-[#4D4B4B]">
                  Core gaps &amp; 3–7 day project roadmap included.
                </p>
              </div>
            </article>

            <article className="rounded-2xl border border-[#393939] bg-[#2C2B2B] p-5">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#BA7DF2]/20 px-2.5 py-1 text-[11px] font-bold text-[#BA7DF2]">
                  6-Second Scan
                </span>
                <span className="tabular-nums text-xs text-[#D2D2D2]">F-Pattern</span>
              </div>
              <div className="mt-4 rounded-xl bg-white p-4 text-[#1F1F1F]">
                <p className="text-xs font-bold">Top-Third Anchor Audit</p>
                <p className="mt-1 text-[11px] text-[#4D4B4B]">
                  Flags dense paragraphs and measures quantified metrics per bullet.
                </p>
              </div>
            </article>

            <article className="rounded-2xl border border-[#393939] bg-[#2C2B2B] p-5">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#37BB40]/20 px-2.5 py-1 text-[11px] font-bold text-[#37BB40]">
                  Mock Interview
                </span>
                <span className="tabular-nums text-xs text-[#D2D2D2]">6 Claims</span>
              </div>
              <div className="mt-4 rounded-xl bg-white p-4 text-[#1F1F1F]">
                <p className="text-xs font-bold">Claim-Defensibility Quiz</p>
                <p className="mt-1 text-[11px] text-[#4D4B4B]">
                  Defend architecture trade-offs and measurable impact before interviews.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Career Stage & 5-Step Profile Stepper Preview */}
      <section className="mx-auto w-[min(1320px,calc(100%-36px))] py-16" id="workflow">
        <div className="grid gap-6 lg:grid-cols-2">
          <article className="rounded-2xl border border-[#E3E3E3] bg-white p-7 flex flex-col justify-between">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[#1F1F1F] sm:text-3xl">
                Choose Your Career Stage for Smarter Resume Analysis
              </h2>
              <p className="mt-3 text-sm leading-6 text-[#4D4B4B]">
                Start with our guided 5-step Career Profile wizard—from scratch or auto-filled from PDF, DOCX, or image OCR—so every score and role recommendation reflects your real background.
              </p>
            </div>
            <div className="mt-7 rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-5">
              <div className="flex items-center justify-between text-xs font-bold text-[#1F1F1F]">
                <span>Career Profile Readiness</span>
                <span className="tabular-nums text-[#7C3AED]">5 Focused Steps</span>
              </div>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#E3E3E3]">
                <div className="h-full w-4/5 rounded-full bg-[#7C3AED]" />
              </div>
              <p className="mt-3 text-xs text-[#4D4B4B]">
                Automatically generates an ATS-clean baseline resume and unlocks your full workspace on completion.
              </p>
            </div>
          </article>

          <article className="rounded-2xl border border-[#E4CFFD] bg-[#F5EEFE] p-7">
            <div className="rounded-2xl border border-[#E3E3E3] bg-white p-5">
              <div className="flex items-center justify-between border-b border-[#E3E3E3] pb-3">
                <span className="text-sm font-bold text-[#1F1F1F]">Career Profile Checklist</span>
                <span className="pill pill-accent">Step-by-Step</span>
              </div>
              <ul className="mt-3 divide-y divide-[#E3E3E3]">
                {PROFILE_CHECKLIST.map((item) => (
                  <li className="flex items-center justify-between gap-3 py-3" key={item.step}>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1F1F1F]">
                        {item.step} · {item.label}
                      </p>
                      <p className="truncate text-[11px] text-[#4D4B4B]">{item.detail}</p>
                    </div>
                    <CheckCircle2
                      className={item.done ? "shrink-0 text-[#37BB40]" : "shrink-0 text-[#D2D2D2]"}
                      size={18}
                    />
                  </li>
                ))}
              </ul>
            </div>
          </article>
        </div>
      </section>

      {/* Local-First Privacy & Truth-Locked Architecture */}
      <section className="border-y border-[#E3E3E3] bg-white py-14" id="privacy">
        <div className="mx-auto w-[min(1320px,calc(100%-36px))]">
          <div className="grid gap-6 md:grid-cols-3">
            <article className="rounded-2xl border border-[#E3E3E3] bg-[#F7F7F9] p-6">
              <ShieldCheck className="text-[#37BB40]" size={22} />
              <h3 className="mt-3 text-base font-bold text-[#1F1F1F]">Zero Accounts or OAuth</h3>
              <p className="mt-1.5 text-xs leading-5 text-[#4D4B4B]">
                No login walls or third-party social scrapers. Your Career Profile and owned resume IDs stay scoped to this browser with optional SHA-256 PIN protection.
              </p>
            </article>
            <article className="rounded-2xl border border-[#E3E3E3] bg-[#F7F7F9] p-6">
              <WandSparkles className="text-[#7C3AED]" size={22} />
              <h3 className="mt-3 text-base font-bold text-[#1F1F1F]">Truth-Locked Bullet Upgrader</h3>
              <p className="mt-1.5 text-xs leading-5 text-[#4D4B4B]">
                Never fabricates metrics or unverified claims. Missing numbers stay explicit editable placeholders so every bullet remains defensible in interviews.
              </p>
            </article>
            <article className="rounded-2xl border border-[#E3E3E3] bg-[#F7F7F9] p-6">
              <FileUp className="text-[#7C3AED]" size={22} />
              <h3 className="mt-3 text-base font-bold text-[#1F1F1F]">Multi-Format Ingestion</h3>
              <p className="mt-1.5 text-xs leading-5 text-[#4D4B4B]">
                Upload PDF, DOCX, PNG, JPG, or WEBP files up to {MAX_DOCUMENT_UPLOAD_LABEL} for text extraction, OCR, parser trap detection, and role benchmarking.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="mx-auto w-[min(1320px,calc(100%-36px))] py-16 text-center">
        <div className="rounded-3xl bg-[#1F1F1F] px-6 py-14 text-white">
          <h2 className="mx-auto max-w-xl text-3xl font-bold tracking-tight sm:text-4xl">
            Build a Career Profile Ready for Your Next Role
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-sm text-[#D2D2D2]">
            Start from scratch in five guided steps or auto-fill from an existing resume in seconds.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#7C3AED] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#6D28D9]"
              href="/profile"
            >
              Create Profile <ArrowRight size={16} />
            </Link>
            <button
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#4D4B4B] bg-[#2C2B2B] px-5 py-2.5 text-sm font-semibold text-white hover:border-[#BA7DF2]"
              disabled={uploading}
              onClick={autoFillFromLanding}
              type="button"
            >
              <FileUp size={16} /> Auto-Fill from Resume
            </button>
          </div>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="border-t border-[#E3E3E3] bg-white py-10">
        <div className="mx-auto grid w-[min(1320px,calc(100%-36px))] gap-8 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <Link className="flex items-center gap-2.5 text-base font-bold text-[#1F1F1F]" href="/">
              <span className="sidebar-brand-mark">
                <FileCheck2 size={17} />
              </span>
              <span>ResumeScreen</span>
            </Link>
            <p className="mt-3 max-w-xs text-xs leading-5 text-[#4D4B4B]">
              Local-first ATS diagnostics, role probability benchmarking, and smart resume creation.
            </p>
          </div>
          <div className="grid content-start gap-2 text-xs">
            <strong className="text-[#1F1F1F]">Onboarding</strong>
            <Link className="text-[#4D4B4B] hover:text-[#7C3AED]" href="/profile">Create Career Profile</Link>
            <button className="text-left text-[#4D4B4B] hover:text-[#7C3AED]" onClick={autoFillFromLanding} type="button">
              Auto-Fill from Resume
            </button>
          </div>
          <div className="grid content-start gap-2 text-xs">
            <strong className="text-[#1F1F1F]">Workspace</strong>
            <Link className="text-[#4D4B4B] hover:text-[#7C3AED]" href="/home">Dashboard</Link>
            <Link className="text-[#4D4B4B] hover:text-[#7C3AED]" href="/creator">Resume Builder</Link>
          </div>
          <div className="grid content-start gap-2 text-xs">
            <strong className="text-[#1F1F1F]">Controls</strong>
            <Link className="text-[#4D4B4B] hover:text-[#7C3AED]" href="/activity">Recent Activity</Link>
            <Link className="text-[#4D4B4B] hover:text-[#7C3AED]" href="/settings">Settings &amp; PIN Lock</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
