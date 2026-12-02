"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type DragEvent, type ChangeEvent } from "react";
import {
  ArrowRight, BriefcaseBusiness, FileCheck2, FileUp, LoaderCircle, LockKeyhole,
  MessageSquareText, ShieldCheck,
} from "lucide-react";
import type { DreamJobResponse, ParserXrayResponse, ResumeSummary, RoleMatchResponse } from "@resume-screening/shared/types";
import {
  analyzeDreamJob, autoFillProfile, getHealth, getParserXray, getResumes, matchRoles,
  uploadResume, type HealthResponse,
} from "@/lib/apiClient";
import { useCareerProfile } from "@/lib/profileStore";
import { PICK_RESUME_EVENT, setProfileSkipped } from "@/lib/navigation";
import { useAppSettings } from "@/lib/settingsStore";
import { useToast } from "@/components/layout/ToastProvider";
import { ActivityRowSkeleton, ProfileCardSkeleton, ScoreCardSkeleton } from "@/components/layout/Skeletons";

const scoreBars = [
  { key: "parsabilityFormatting", label: "Parsability" },
  { key: "sectionCompletenessContact", label: "Completeness" },
  { key: "skillDensityIndexing", label: "Canonical Skills" },
  { key: "impactBulletQuality", label: "Quantified Impact" },
] as const;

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

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Recently updated" : date.toLocaleDateString();
}

export default function ActiveHomeDashboardPage() {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [xray, setXray] = useState<ParserXrayResponse | null>(null);
  const [roles, setRoles] = useState<RoleMatchResponse | null>(null);
  const [dreamJob, setDreamJob] = useState<DreamJobResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resumesLoading, setResumesLoading] = useState(true);
  const [dragOver, setDragOver] = useState(false);

  const ownedResumes = useMemo(
    () => resumes.filter((resume) => settings.ownedResumeIds.includes(resume.id)),
    [resumes, settings.ownedResumeIds],
  );
  const activeResume = ownedResumes[0];
  const completeness = career.profile ? profileCompleteness(career.profile) : 0;
  const initials = career.profile?.personal.fullName.trim().split(/\s+/u).map((part) => part[0]).slice(0, 2).join("").toUpperCase() || "CP";

  useEffect(() => {
    let active = true;
    void Promise.allSettled([getHealth(), getResumes()]).then(([healthResult, resumesResult]) => {
      if (!active) return;
      if (healthResult.status === "fulfilled") setHealth(healthResult.value);
      else setError(messageOf(healthResult.reason));
      if (resumesResult.status === "fulfilled") setResumes(resumesResult.value);
      else setError(messageOf(resumesResult.reason));
      setResumesLoading(false);
    });
    const openPicker = () => picker.current?.click();
    window.addEventListener(PICK_RESUME_EVENT, openPicker);
    if (new URLSearchParams(window.location.search).get("upload") === "1") {
      window.setTimeout(openPicker, 0);
      window.history.replaceState(null, "", "/home");
    }
    return () => {
      active = false;
      window.removeEventListener(PICK_RESUME_EVENT, openPicker);
    };
  }, []);

  useEffect(() => {
    if (!activeResume) {
      setXray(null);
      setRoles(null);
      setDreamJob(null);
      return;
    }
    let active = true;
    void Promise.allSettled([getParserXray(activeResume.id), matchRoles(activeResume.id)]).then(async ([xrayResult, rolesResult]) => {
      if (!active) return;
      if (xrayResult.status === "fulfilled") setXray(xrayResult.value);
      if (rolesResult.status === "fulfilled") {
        setRoles(rolesResult.value);
        const target = career.profile?.workingStatus.targetDreamRole || activeResume.selectedDreamJob ||
          settings.defaultDreamRole || rolesResult.value.roles[0]?.roleTitle;
        if (target) {
          try {
            const result = await analyzeDreamJob(activeResume.id, { targetRole: target });
            if (active) setDreamJob(result);
          } catch (cause) {
            if (active) setError(messageOf(cause));
          }
        }
      } else {
        setError(messageOf(rolesResult.reason));
      }
    });
    return () => { active = false; };
  }, [activeResume?.id, career.profile?.workingStatus.targetDreamRole, settings.defaultDreamRole]);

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
    setBusy(true);
    setError("");
    try {
      const { resume } = await uploadResume(file);
      const evaluation = await autoFillProfile(resume.id, career.profile ?? undefined);
      career.saveProfile(evaluation.profile);
      setResumes((current) => [resume, ...current.filter((item) => item.id !== resume.id)]);
      setProfileSkipped(false);
      toast("Resume uploaded and Career Profile filled. Review the missing details.", "success");
      router.push("/profile?wizard=1");
    } catch (cause) {
      const message = messageOf(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
      if (picker.current) picker.current.value = "";
    }
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragOver(false);
    void uploadFile(event.dataTransfer.files[0]);
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    void uploadFile(file);
  }

  const categories = xray?.scoreBreakdown.categories ?? [];
  const claimsAvailable = Boolean(activeResume);

  return (
    <main className="page-shell">
      <input ref={picker} accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp" aria-label="Upload a PDF, DOCX, or image resume" className="sr-only" onChange={onFileChange} type="file" />
      {error && <p className="error-note mb-4" role="alert">{error}</p>}
      <div className="dashboard-grid">
        <aside className="card profile-summary-card">
          {!career.loaded ? <ProfileCardSkeleton /> : career.profile && !career.isLocked ? <>
            <div className="profile-summary-cover" />
            <div className="profile-avatar">{initials}</div>
            <h1 className="profile-summary-name">{career.profile.personal.fullName || "Career Profile"}</h1>
            <p className="profile-summary-headline">{career.profile.personal.headline || "Add a professional headline"}</p>
            <div className="profile-status-line">{career.profile.workingStatus.status.replaceAll("_", " ") || "Status not set"} · {career.profile.workingStatus.workMode || "Work mode open"}{career.profile.workingStatus.noticePeriod ? ` · ${career.profile.workingStatus.noticePeriod}` : ""}</div>
            <div className="mt-5 flex justify-between text-sm font-semibold"><span>Profile Completeness</span><strong className="tabular-nums text-green-700">{completeness}%</strong></div>
            <div className="progress-track mt-2"><div className="progress-fill" style={{ width: `${completeness}%`, background: "#15803d" }} /></div>
            <Link className="button mt-5 w-full" href="/profile">Edit Career Profile <ArrowRight size={15} /></Link>
            <div className="pin-status"><ShieldCheck size={16} /> {career.pinEnabled ? "SHA-256 PIN Active" : "Stored in this browser"}</div>
          </> : career.isLocked ? <div className="guest-workspace-card">
            <span className="guest-avatar"><LockKeyhole size={24} /></span>
            <p className="eyebrow">Secured profile</p><h1>Your Career Profile is locked</h1>
            <p>Unlock it to see profile details and use resume auto-fill.</p>
            <Link className="button button-primary w-full" href="/profile">Unlock Career Profile <ArrowRight size={15} /></Link>
          </div> : <div className="guest-workspace-card">
            <span className="guest-avatar">GS</span>
            <p className="eyebrow">Guest Workspace Mode</p><h1>Welcome to your workspace</h1>
            <p>Your profile is optional. Complete it whenever you’re ready to personalize role matching and resume auto-fill.</p>
            <div className="guest-completeness"><span>Profile Setup</span><strong>0%</strong></div>
            <div className="progress-track"><div className="progress-fill" style={{ width: "0%" }} /></div>
            <Link className="button button-primary w-full" href="/profile?mode=manual">Complete Career Profile <ArrowRight size={15} /></Link>
            <small>Guest mode works without a profile or account.</small>
          </div>}
        </aside>

        <div className="dashboard-main" id="upload">
          <section className="card dashboard-quick-actions">
            <div
              className={`quick-action-box upload-dropzone ${dragOver ? "drag-over" : ""}`}
              onDragEnter={() => setDragOver(true)}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={onDrop}
            >
              <span className="quick-icon"><FileUp size={21} /></span>
              <h2>Upload New Resume (PDF, DOCX, or Image)</h2>
              <p>Drop a file here or choose it from your device.</p>
              <button className="button button-primary" disabled={busy || !health} onClick={() => picker.current?.click()} type="button">
                {busy ? <><LoaderCircle className="animate-spin" size={16} /> Uploading…</> : "Select File"}
              </button>
            </div>
            <div className="quick-action-box">
              <span className="quick-icon neutral"><FileCheck2 size={21} /></span>
              <h2>Build ATS-Clean Resume</h2>
              <p>Create a new single-column PDF or DOCX from your details.</p>
              <Link className="button" href="/creator">Open Resume Creator <ArrowRight size={15} /></Link>
            </div>
          </section>

          {resumesLoading ? <section aria-label="Resume analysis loading" className="card dashboard-latest"><ScoreCardSkeleton /></section> : activeResume ? <section className="card dashboard-latest">
            <div className="dashboard-section-heading">
              <div><p className="eyebrow">Latest analyzed resume</p><h2>{activeResume.fileName}</h2></div>
              <span className="pill pill-green">ATS Score: {xray?.atsParsabilityScore ?? "—"} / 100 · {xray?.parserTraps.length ?? "—"} Traps</span>
            </div>
            {!xray ? <ScoreCardSkeleton /> : <div className="score-bars dashboard-score-bars">
              {scoreBars.map(({ key, label }) => {
                const score = categories.find((category) => category.key === key)?.score;
                return <div key={key}>
                  <div className="bar-label"><span>{label}</span><strong className="tabular-nums">{score === undefined ? "—" : `${score}%`}</strong></div>
                  <div className="progress-track"><div className="progress-fill" style={{ width: `${score ?? 0}%` }} /></div>
                </div>;
              })}
            </div>}
            <Link className="button button-primary dashboard-open-link" href={`/workspace/${activeResume.id}`}>Open Full Analyzer & Upgrader <ArrowRight size={16} /></Link>
          </section> : <section className="card dashboard-latest empty-state">
            <p className="eyebrow">Your first analysis</p><h2>Upload a resume to see its ATS score and role fit.</h2>
            <p className="muted-copy">You can also start with an ATS-clean resume in Resume Creator.</p>
            <div className="flex-row mt-4">
              <button className="button button-primary" disabled={busy || !health} onClick={() => picker.current?.click()} type="button">Choose a resume</button>
              <Link className="button" href="/creator">Create a resume</Link>
            </div>
          </section>}

          <section className="card dashboard-activity">
            <div className="dashboard-section-heading"><h2>Recent Workspace Activity</h2><Link href="/activity">View All <ArrowRight size={14} /></Link></div>
            {resumesLoading && <div className="activity-skeleton-list"><ActivityRowSkeleton /><ActivityRowSkeleton /><ActivityRowSkeleton /></div>}
            {!resumesLoading && ownedResumes.slice(0, 3).map((resume) => <Link className="activity-row" href={`/workspace/${resume.id}`} key={resume.id}>
              <span><strong>{resume.fileName}</strong><small>{resume.selectedDreamJob || "Resume analysis"} · {formatUpdatedAt(resume.updatedAt)}</small></span>
              <span className="pill pill-blue">{resume.fileType.toLowerCase().includes("pdf") ? "PDF" : "DOCX"}</span>
            </Link>)}
            {!resumesLoading && !ownedResumes.length && <p className="muted-copy">Activity stays scoped to resumes uploaded in this browser.</p>}
          </section>
        </div>

        <aside className="dashboard-right">
          <section className="card target-role-card" id="roles">
            <p className="eyebrow">Target dream role</p>
            <h2>{dreamJob?.targetRole || career.profile?.workingStatus.targetDreamRole || activeResume?.selectedDreamJob || settings.defaultDreamRole || roles?.roles[0]?.roleTitle || "Choose a role"}</h2>
            <div className="probability-tile">
              <strong className="tabular-nums">{dreamJob ? `${dreamJob.hiringProbability}%` : "—"}</strong>
              <span className={`pill ${dreamJob?.probabilityBand === "High" ? "pill-green" : "pill-amber"}`}>{dreamJob?.probabilityBand || "No analysis"}</span>
              <small>Shortlist Probability</small>
            </div>
            <h3>Missing Trending Skills</h3>
            <div className="chip-row">{(dreamJob?.missingTrendingSkills ?? []).slice(0, 5).map((skill) => <span className="pill pill-amber" key={skill}>{skill}</span>)}</div>
            <Link className="text-link mt-4" href={activeResume ? `/workspace/${activeResume.id}/dream-job` : "/profile?mode=manual"}>Generate 5-Day Micro-Projects <ArrowRight size={14} /></Link>
          </section>
          <section className="card interview-audit" id="interview">
            <div className="icon-heading"><MessageSquareText size={20} /><h2>Interview Readiness Audit</h2></div>
            <p>{claimsAvailable ? "Six claim-targeted questions can be generated from this resume." : "Upload or sync a resume to audit the claims you’ll need to defend."}</p>
            <Link aria-disabled={!activeResume} className={`button w-full ${activeResume ? "" : "button-disabled"}`} href={activeResume ? `/workspace/${activeResume.id}/interview` : "/home#upload"} onClick={(event) => { if (!activeResume) { event.preventDefault(); toast("Upload or sync a resume first to start the interview audit.", "info"); } }}>Start Stress-Test Interview</Link>
          </section>
        </aside>
      </div>
    </main>
  );
}
