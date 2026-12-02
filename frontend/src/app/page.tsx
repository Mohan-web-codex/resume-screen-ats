"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  ArrowRight, BriefcaseBusiness, FileCheck2, FileUp, LoaderCircle,
  MessageSquareText, ScanEye, ShieldCheck, Sparkles, Target, WandSparkles,
} from "lucide-react";
import type { DreamJobResponse, ResumeSummary, RoleMatchResponse } from "@resume-screening/shared/types";
import { analyzeDreamJob, autoFillProfile, getHealth, getResumes, matchRoles, uploadResume, type HealthResponse } from "@/lib/apiClient";
import { useCareerProfile } from "@/lib/profileStore";
import { PICK_RESUME_EVENT, PROFILE_SKIPPED_KEY, setProfileSkipped } from "@/lib/navigation";
import { useAppSettings, updateAppSettings } from "@/lib/settingsStore";
import { useToast } from "@/components/layout/ToastProvider";

const roles = [
  "Machine Learning Engineer", "Backend Developer", "Full-Stack Developer", "Data Scientist",
  "AI / GenAI Engineer", "Frontend Engineer", "DevOps / Cloud Engineer", "Cybersecurity Analyst",
  "Data Analyst", "Product Manager", "QA Automation Engineer", "Mobile Engineer",
];
const engines = [
  { title: "Real-Time ATS Score & X-Ray", description: "Parser traps, text extraction, and layout risks.", icon: ScanEye, path: "xray" },
  { title: "Shortlist Probability Engine", description: "Compare best-fit roles and dream-job readiness.", icon: Target, path: "role" },
  { title: "Truth-Locked Bullet Rewriter", description: "Strengthen phrasing without inventing evidence.", icon: WandSparkles, path: "rewriter" },
  { title: "6-Second Recruiter Scan", description: "Check anchors, dense text, and metric coverage.", icon: Sparkles, path: "scan" },
  { title: "3–7 Day Micro-Project Generator", description: "Turn a skill gap into scoped proof of ability.", icon: BriefcaseBusiness, path: "dream-job" },
  { title: "Stress-Test Mock Interview", description: "Practice defending claims from your resume.", icon: MessageSquareText, path: "interview" },
  { title: "OCR & Portfolio Resume Creator", description: "Scan certificates and export ATS-clean files.", icon: FileCheck2, path: "creator" },
  { title: "Workspace Settings & History", description: "Browser-scoped activity, profile privacy, and AI controls.", icon: ShieldCheck, path: "settings" },
];

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

function profileCompleteness(profile: NonNullable<ReturnType<typeof useCareerProfile>["profile"]>): number {
  const values: unknown[] = [
    profile.personal.fullName, profile.personal.headline, profile.personal.dateOfBirth, profile.personal.gender,
    profile.personal.email, profile.personal.phone, profile.personal.location, profile.personal.nationality,
    profile.personal.workAuthorization, profile.personal.languages.length, profile.personal.portfolioUrl,
    profile.workingStatus.status, profile.workingStatus.currentRole, profile.workingStatus.currentOrganization,
    profile.workingStatus.totalExperienceYears, profile.workingStatus.noticePeriod, profile.workingStatus.workMode,
    profile.workingStatus.targetDreamRole, profile.workingStatus.expectedCompensation,
    profile.summary, profile.skills.length, profile.experience.length, profile.projects.length,
    profile.education.length, profile.certifications.length, profile.achievements.length,
  ];
  return Math.round(values.filter((value) => value !== null && value !== "").length / values.length * 100);
}

function engineHref(path: string, resumeId?: string): string {
  if (path === "creator") return "/creator";
  if (path === "settings") return "/settings";
  if (!resumeId) return "/home";
  if (path === "role") return `/workspace/${resumeId}#role-matcher`;
  return path === "xray" ? `/workspace/${resumeId}` : `/workspace/${resumeId}/${path}`;
}

export default function CareerIntelligenceLandingPage() {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [matches, setMatches] = useState<RoleMatchResponse | null>(null);
  const [dreamJob, setDreamJob] = useState<DreamJobResponse | null>(null);
  const [visibleRoles, setVisibleRoles] = useState(10);
  const [previewRole, setPreviewRole] = useState("Backend Developer");
  const [skipped, setSkipped] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const ownedResumes = useMemo(
    () => resumes.filter((resume) => settings.ownedResumeIds.includes(resume.id)),
    [resumes, settings.ownedResumeIds],
  );
  const activeResume = ownedResumes[0];
  const completeness = career.profile ? profileCompleteness(career.profile) : 0;
  const requiredSkills = matches?.roles.find((role) => role.roleTitle === previewRole)?.realtimeRequiredSkills.core.slice(0, 3) ?? [];

  useEffect(() => {
    let active = true;
    const readSkipped = () => {
      try { setSkipped(localStorage.getItem(PROFILE_SKIPPED_KEY) === "true"); }
      catch (cause) { console.error("Could not read the profile setup preference.", cause); }
    };
    readSkipped();
    window.addEventListener("storage", readSkipped);
    window.addEventListener("resumescreen:profile-skipped", readSkipped);
    const openPicker = () => picker.current?.click();
    window.addEventListener(PICK_RESUME_EVENT, openPicker);
    void Promise.allSettled([getHealth(), getResumes()]).then(([healthResult, resumesResult]) => {
      if (!active) return;
      if (healthResult.status === "fulfilled") setHealth(healthResult.value);
      else setError(messageOf(healthResult.reason));
      if (resumesResult.status === "fulfilled") setResumes(resumesResult.value);
      else setError(messageOf(resumesResult.reason));
    });
    return () => {
      active = false;
      window.removeEventListener("storage", readSkipped);
      window.removeEventListener("resumescreen:profile-skipped", readSkipped);
      window.removeEventListener(PICK_RESUME_EVENT, openPicker);
    };
  }, []);

  useEffect(() => {
    if (!activeResume) {
      setMatches(null);
      setDreamJob(null);
      return;
    }
    let active = true;
    void matchRoles(activeResume.id).then(async (result) => {
      if (!active) return;
      setMatches(result);
      const target = career.profile?.workingStatus.targetDreamRole || activeResume.selectedDreamJob ||
        settings.defaultDreamRole || result.roles[0]?.roleTitle;
      if (target) {
        try {
          const gap = await analyzeDreamJob(activeResume.id, { targetRole: target });
          if (active) setDreamJob(gap);
        } catch (cause) {
          if (active) setError(messageOf(cause));
        }
      }
    }).catch((cause: unknown) => { if (active) setError(messageOf(cause)); });
    return () => { active = false; };
  }, [activeResume?.id, career.profile?.workingStatus.targetDreamRole, settings.defaultDreamRole]);

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    await uploadFile(file);
  }

  async function uploadFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(?:pdf|docx|png|jpe?g|webp)$/iu.test(file.name)) {
      setError("Choose a PDF, DOCX, PNG, JPG, JPEG, or WEBP file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Choose a resume no larger than 5 MB.");
      return;
    }
    if (career.profile && career.isLocked) {
      setError("Unlock your Career Profile before uploading a resume for profile auto-fill.");
      router.push("/profile");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const { resume } = await uploadResume(file);
      const evaluation = await autoFillProfile(resume.id, career.profile ?? undefined);
      career.saveProfile(evaluation.profile);
      setProfileSkipped(false);
      toast("Resume uploaded and Career Profile filled. Review the missing details.", "success");
      router.push("/profile?wizard=1");
    } catch (cause) {
      const message = messageOf(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setUploading(false);
    }
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragOver(false);
    void uploadFile(event.dataTransfer.files[0]);
  }

  function chooseRole(role: string) {
    updateAppSettings({ defaultDreamRole: role });
    if (career.profile && !career.isLocked) router.push("/home");
    else router.push("/profile?mode=manual");
  }

  function skipProfileSetup() {
    try {
      setProfileSkipped(true);
      router.push("/home");
    } catch (cause) {
      const message = messageOf(cause);
      setError(message);
      toast(message, "error");
    }
  }

  return (
    <main>
      <input ref={picker} accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp" aria-label="Upload a PDF, DOCX, or image resume" className="sr-only" onChange={(event) => void handleUpload(event)} type="file" />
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
        onDrop={onDrop}
      >
        <div className="landing-hero-inner">
          <div className="landing-copy">
            <p className="eyebrow">Your career intelligence hub</p>
            <h1 className="editorial">Welcome to your<br />career intelligence hub</h1>
            <p>Build a complete, locally secured career profile from your resume or from scratch—then audit ATS traps, shortlist probability, and interview readiness.</p>
            <div className="landing-actions">
              <button className="button button-primary" disabled={uploading || !health} onClick={() => picker.current?.click()} type="button">
                {uploading ? <><LoaderCircle className="animate-spin" size={16} /> Uploading…</> : <><FileUp size={16} /> Upload Resume & Auto-Fill Profile</>}
              </button>
              <Link className="button" href="/profile?mode=manual">Create Profile Manually</Link>
              {career.profile && <Link className="button button-soft-blue" href="/profile">Open Secured Profile ({career.profile.personal.fullName || "Career Profile"} · {completeness}%)</Link>}
              <button className="skip-profile-link" onClick={skipProfileSetup} type="button">{skipped ? "Continue to Workspace" : "Skip profile setup for now — Continue to Workspace"} <ArrowRight size={14} /></button>
              {error && <p className="error-note" role="alert">{error}</p>}
              <p className="privacy-note"><ShieldCheck size={15} /> Zero account signup · Stored privately in your browser · Protected with optional PIN lock.</p>
            </div>
          </div>
          <CareerIllustration />
        </div>
      </section>

      <section className="role-band" id="roles">
        <div className="role-band-inner">
          <div><h2>Find the right role or<br />internship for your skills</h2><p>Choose a target to benchmark skill alignment and shortlist probability.</p></div>
          <div className="role-pill-list">
            {roles.slice(0, visibleRoles).map((role) => <button className={`button role-pill ${role === settings.defaultDreamRole ? "role-pill-selected" : ""}`} key={role} onClick={() => chooseRole(role)} type="button">{role}</button>)}
            {visibleRoles < roles.length && <button className="button role-pill" onClick={() => setVisibleRoles(roles.length)} type="button">+ Show more</button>}
          </div>
        </div>
      </section>

      <section className="engine-section page-shell" id="engines">
        <div className="engine-intro"><h2>Analyze and upgrade every part of your application</h2><p>Eight precision engines working together on your resume and profile.</p></div>
        <div className="engine-grid">{engines.map(({ title, description, icon: Icon, path }) => <Link className="engine-card" href={engineHref(path, activeResume?.id)} key={title} onClick={(event) => {
          if (!activeResume && path !== "creator" && path !== "settings") {
            event.preventDefault();
            toast("Upload or sync a resume first to open this tool.", "info");
          }
        }}><span className="engine-icon"><Icon size={18} /></span><span><strong>{title}</strong><small>{description}</small></span></Link>)}</div>
      </section>

      <section className="probability-spotlight">
        <div><p className="eyebrow">Transparent role benchmarking</p><h2>Know your real shortlist probability before you apply</h2><p>ATS parsability, canonical skill coverage, and quantified impact help explain what supports a strong application.</p></div>
        <div className="probability-showcase">
          <div className="flex-row"><strong>{dreamJob?.targetRole || settings.defaultDreamRole || "Backend Developer"}</strong><span className={`pill ${dreamJob?.probabilityBand === "High" ? "pill-green" : "pill-amber"}`}>{dreamJob?.probabilityBand ?? (activeResume ? "Analyzing" : "Sample preview")}</span></div>
          <p className="tabular-nums">{dreamJob ? `${dreamJob.hiringProbability}%` : "88%"}</p>
          <div className="progress-track"><div className="progress-fill" style={{ width: `${dreamJob?.hiringProbability ?? 88}%`, background: "#15803d" }} /></div>
          <small className="fine-print">{dreamJob ? "Calculated from your resume and target-role skills." : "Illustrative 88% preview; your score is calculated after resume analysis."}</small>
        </div>
      </section>

      <section className="two-feature-section page-shell" id="interview">
        <article className="card feature-spot-card"><div className="feature-illustration claim-art"><span /><i /><b /></div><h2>Defend every claim before the real interview</h2><p>Get six targeted questions grounded in your experience and project claims.</p><button className="button" onClick={() => activeResume ? router.push(`/workspace/${activeResume.id}/interview`) : toast("Upload or sync a resume first to start the interview audit.", "info")} type="button">Try Stress-Test Interview <ArrowRight size={14} /></button></article>
        <article className="card feature-spot-card"><div className="feature-illustration skill-art"><span /><i /><b /></div><h2>Learn the exact skills required for your dream role</h2><label className="field-label mt-3">Live role skill preview<select className="field" onChange={(event) => setPreviewRole(event.target.value)} value={previewRole}>{roles.slice(0, 10).map((role) => <option key={role}>{role}</option>)}</select></label><div className="chip-row mt-3">{requiredSkills.length ? requiredSkills.map((skill) => <span className="pill pill-blue" key={skill}>{skill}</span>) : <span className="fine-print">{activeResume ? "No role requirements loaded yet." : "Upload or sync a resume to see live role requirements."}</span>}</div></article>
      </section>

      <section className="audience-section">
        <div className="audience-inner"><div><h2>Who is ResumeScreen for?</h2><p>Anyone navigating their next career milestone.</p><div className="audience-list"><div>Students & Freshers building an ATS-clean profile from scratch <ArrowRight size={14} /></div><div>Engineers & Analysts switching into AI, ML, or Cloud roles <ArrowRight size={14} /></div><div>Experienced candidates fixing hidden PDF/DOCX parser traps <ArrowRight size={14} /></div></div></div><div className="audience-art"><span /><i /><b /><em /></div></div>
      </section>

      <section className="bottom-cta"><h2>Complete your secured career<br />profile and launch your workspace</h2><Link className="button button-primary" href={career.profile ? "/home" : "/profile?mode=manual"}>{career.profile ? "Continue to Home" : "Create Profile"} <ArrowRight size={14} /></Link><div className="cta-blocks"><span /><span /><span /><i /><b /></div></section>
      <footer className="site-footer"><div><Link className="brand footer-brand" href="/"><span className="brand-mark"><FileCheck2 size={18} /></span>ResumeScreen</Link><p>Local-first ATS & career intelligence.</p></div><div><strong>Profile Builder</strong><Link href="/profile">Auto-Fill from Resume</Link><Link href="/profile?mode=manual">Manual Setup</Link></div><div><strong>Resume Creator</strong><Link href="/creator">Certificate OCR</Link><Link href="/creator">ATS PDF / DOCX Export</Link></div><div><strong>Recent Activity</strong><Link href="/activity">Saved Resumes</Link><Link href="/activity">Role Benchmarks</Link></div><div><strong>Settings</strong><Link href="/settings">PIN Security</Link><Link href="/settings">Browser Data Controls</Link></div></footer>
    </main>
  );
}

function CareerIllustration() {
  return <div aria-hidden="true" className="career-illustration">
    <div className="illustration-sheet"><div className="illus-avatar" /><span className="illus-line line-long" /><span className="illus-line" /><span className="illus-line line-short" /><div className="illus-cards"><i /><i /></div></div>
    <div className="illustration-float"><span /><b /><i /></div><div className="illustration-person person-left"><i /><b /></div><div className="illustration-person person-right"><i /><b /></div>
  </div>;
}
