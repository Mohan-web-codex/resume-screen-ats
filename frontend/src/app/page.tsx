"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  ArrowRight, BriefcaseBusiness, FileCheck2, FileUp, LoaderCircle,
  MessageSquareText, ScanEye, ShieldCheck, Sparkles, Target, WandSparkles,
} from "lucide-react";
import type { DreamJobResponse, ResumeSummary, RoleMatchResponse } from "@resume-screening/shared/types";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "@resume-screening/shared/uploadLimits";
import { analyzeDreamJob, autoFillProfile, getResumes, matchRoles, safeErrorMessage, syncCareerProfile, uploadResume } from "@/lib/apiClient";
import { useCareerProfile } from "@/lib/profileStore";
import { PICK_RESUME_EVENT, resolveActiveResumeId } from "@/lib/navigation";
import { profileCompleteness } from "@/lib/profileCompleteness";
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
  return safeErrorMessage(error);
}

function engineHref(path: string, resumeId?: string): string {
  if (path === "creator") return "/creator";
  if (path === "settings") return "/settings";
  if (!resumeId) return "/profile";
  if (path === "role") return `/workspace/${resumeId}/dream-job`;
  return `/workspace/${resumeId}/${path}`;
}

export default function CareerIntelligenceLandingPage() {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [matches, setMatches] = useState<RoleMatchResponse | null>(null);
  const [dreamJob, setDreamJob] = useState<DreamJobResponse | null>(null);
  const [visibleRoles, setVisibleRoles] = useState(10);
  const [previewRole, setPreviewRole] = useState("Backend Developer");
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
  const requiredSkills = matches?.roles.find((role) => role.roleTitle === previewRole)?.realtimeRequiredSkills.core.slice(0, 3) ?? [];

  useEffect(() => {
    let active = true;
    void getResumes().then((resumesResult) => {
      if (!active) return;
      setResumes(resumesResult);
    }).catch((cause: unknown) => {
      if (active) setError(messageOf(cause));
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
    if (file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
      setError(`Choose a resume no larger than ${MAX_DOCUMENT_UPLOAD_LABEL}.`);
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
      toast("Resume uploaded and Career Profile filled. Review the missing details.", "success");
      router.push("/profile");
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
    if (career.profile && !career.isLocked) {
      career.saveProfile({ ...career.profile, workingStatus: { ...career.profile.workingStatus, targetDreamRole: role } });
      router.push(career.isCompleted ? "/home" : "/profile");
    } else router.push("/profile");
  }

  async function openEngine(path: string) {
    if (path === "creator" || path === "settings") {
      router.push(engineHref(path));
      return;
    }
    if (!career.isCompleted) {
      router.push("/profile");
      return;
    }
    let resumeId = resolveActiveResumeId(career.profile, settings.ownedResumeIds);
    if (!resumeId) {
      if (!career.profile || career.isLocked) {
        router.push(career.isLocked ? "/settings" : "/profile");
        return;
      }
      setPreparing(true);
      toast("Preparing your ATS workspace...", "info");
      try {
        const result = await syncCareerProfile(career.profile);
        career.saveProfile({ ...result.profile, linkedResumeId: result.resumeId });
        resumeId = result.resumeId;
      } catch (cause) {
        const message = messageOf(cause);
        setError(message);
        toast(message, "error");
        return;
      } finally {
        setPreparing(false);
      }
    }
    router.push(engineHref(path, resumeId));
  }

  function autoFillFromLanding() {
    if (career.profile && career.isLocked) {
      router.push("/settings");
      return;
    }
    picker.current?.click();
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
            <h1 className="editorial">Read your resume the way a recruiter will.</h1>
            <p>Build a profile from your resume or from scratch, then inspect ATS extraction, role fit, and the claims behind your experience.</p>
            <div className="landing-actions">
              <button className="button button-primary" disabled={uploading} onClick={autoFillFromLanding} type="button">
                {uploading ? <><LoaderCircle className="animate-spin" size={16} /> Uploading…</> : <><FileUp size={16} /> Upload Resume & Auto-Fill Profile</>}
              </button>
              <Link className="button" href="/profile">{career.isCompleted ? "Review Career Profile" : "Create Profile"}</Link>
              {career.profile && <p className="fine-print">Profile completeness: <span className="tabular-nums">{completeness}%</span></p>}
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
        <div className="engine-grid">{engines.map(({ title, description, icon: Icon, path }) => <Link className="engine-card" href={engineHref(path, activeResumeId ?? activeResume?.id)} key={title} onClick={(event) => {
          if (!activeResumeId && path !== "creator" && path !== "settings") {
            event.preventDefault();
            void openEngine(path);
          }
        }}><span className="engine-icon"><Icon size={18} /></span><span><strong>{title}</strong><small>{description}</small></span></Link>)}</div>
      </section>

      <section className="probability-spotlight">
        <div><p className="eyebrow">Transparent role benchmarking</p><h2>Know your real shortlist probability before you apply</h2><p>ATS parsability, canonical skill coverage, and quantified impact help explain what supports a strong application.</p></div>
        <div className="probability-showcase">
        <div className="flex-row"><strong>{dreamJob?.targetRole || settings.defaultDreamRole || "Target role"}</strong><span className={`pill ${dreamJob?.probabilityBand === "High" ? "pill-green" : "pill-amber"}`}>{dreamJob?.probabilityBand ?? (activeResume ? "Analyzing" : "Ready to analyze")}</span></div>
        <p className="tabular-nums">{dreamJob ? `${dreamJob.hiringProbability}%` : "—"}</p>
        <div className="progress-track"><div className="progress-fill" style={{ width: `${dreamJob?.hiringProbability ?? 0}%` }} /></div>
        <small className="fine-print">{dreamJob ? "Calculated from your resume and target-role skills." : "Upload a resume to calculate a role-specific estimate."}</small>
        </div>
      </section>

      <section className="two-feature-section page-shell" id="interview">
        <article className="card feature-spot-card"><p className="feature-label">MOCK INTERVIEW · 6 QUESTIONS</p><h2>Defend every claim before the real interview</h2><p>Get targeted questions grounded in your experience and project claims.</p><button className="button" onClick={() => void openEngine("interview")} type="button">Try Stress-Test Interview <ArrowRight size={14} /></button></article>
        <article className="card feature-spot-card"><p className="feature-label">ROLE READINESS · SKILL COVERAGE</p><h2>Learn the exact skills required for your dream role</h2><label className="field-label mt-3">Role skill preview<select className="field" onChange={(event) => setPreviewRole(event.target.value)} value={previewRole}>{roles.slice(0, 10).map((role) => <option key={role}>{role}</option>)}</select></label><div className="chip-row mt-3">{requiredSkills.length ? requiredSkills.map((skill) => <span className="pill pill-blue" key={skill}>{skill}</span>) : <span className="fine-print">{activeResume ? "No role requirements loaded yet." : "Upload a resume to see role requirements."}</span>}</div></article>
      </section>

      <section className="audience-section">
        <div className="audience-inner"><div><h2>For the next step in your career</h2><p>Make your experience easier to parse, assess, and defend.</p><div className="audience-list"><div>Build an ATS-ready profile from a resume or from scratch <ArrowRight size={14} /></div><div>Benchmark your skills against a target role <ArrowRight size={14} /></div><div>Prepare evidence for recruiter and interview questions <ArrowRight size={14} /></div></div></div></div>
      </section>

      <section className="bottom-cta"><h2>Build a profile that’s ready for your next role</h2><Link className="button button-primary" href="/profile">{career.isCompleted ? "Review Career Profile" : "Create Profile"} <ArrowRight size={14} /></Link></section>
      <footer className="site-footer"><div><Link className="brand footer-brand" href="/"><span className="brand-mark"><FileCheck2 size={18} /></span>ResumeScreen</Link><p>Local-first ATS &amp; career intelligence.</p></div><div><strong>Profile Builder</strong><Link href="/profile">Auto-Fill from Resume</Link><Link href="/profile">Manual Setup</Link></div><div><strong>Resume Creator</strong><Link href="/creator">Certificate OCR</Link><Link href="/creator">ATS PDF / DOCX Export</Link></div><div><strong>Recent Activity</strong><Link href="/activity">Saved Resumes</Link><Link href="/activity">Role Benchmarks</Link></div><div><strong>Settings</strong><Link href="/settings">Security &amp; Privacy</Link><Link href="/settings">Browser Data Controls</Link></div></footer>
    </main>
  );
}

function CareerIllustration() {
  return <section aria-label="ResumeScreen workspace preview" className="hero-product-preview">
    <header className="preview-toolbar"><strong>RESUMESCREEN</strong><span>CAREER PROFILE</span></header>
    <div className="preview-score-card">
      <div className="preview-score-rail" />
      <div><small>ATS READINESS</small><strong>—</strong><span>Upload a resume to begin</span></div>
      <div className="preview-score-ring">—</div>
    </div>
    <div className="preview-metrics">
      <div><small>PARSABILITY</small><strong>Awaiting file</strong></div>
      <div><small>ROLE MATCH</small><strong>Choose a target</strong></div>
      <div><small>PROFILE</small><strong>Build step by step</strong></div>
    </div>
    <div className="preview-document">
      <span>RESUME ANALYSIS</span>
      <i /><i /><i /><i />
      <small>Parser X-Ray · Skill coverage · Recruiter scan</small>
    </div>
  </section>;
}
