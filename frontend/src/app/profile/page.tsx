"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, BadgeCheck, BriefcaseBusiness, FileUp, LoaderCircle, LockKeyhole,
  Plus, ShieldCheck, Trash2, UnlockKeyhole,
} from "lucide-react";
import type {
  MissingProfileField, ProfileEvaluationResult, UserCareerProfile, WorkingStatusType, WorkModeType,
} from "@resume-screening/shared/types";
import {
  autoFillProfile, deleteProfileVault, enrichProfileFromFile, evaluateCareerProfile, loadProfileVault,
  safeErrorMessage, saveProfileVault, syncCareerProfile, uploadResume,
} from "@/lib/apiClient";
import { getStoredProfilePinHash, useCareerProfile } from "@/lib/profileStore";
import { setProfileSkipped } from "@/lib/navigation";
import { useToast } from "@/components/layout/ToastProvider";
import { ProfileCardSkeleton } from "@/components/layout/Skeletons";

function emptyProfile(): UserCareerProfile {
  return {
    id: crypto.randomUUID(),
    personal: { fullName: "", headline: "", dateOfBirth: "", age: null, gender: "", email: "", phone: "", location: "", nationality: "", workAuthorization: "", languages: [], portfolioUrl: "" },
    workingStatus: { status: "", currentRole: "", currentOrganization: "", totalExperienceYears: null, noticePeriod: "", workMode: "", targetDreamRole: "", expectedCompensation: "" },
    summary: "", skills: [], experience: [], projects: [], education: [], certifications: [], achievements: [], linkedResumeId: null, updatedAt: new Date().toISOString(),
  };
}

function displayError(error: unknown): string {
  return safeErrorMessage(error);
}

function hasProfileContent(profile: UserCareerProfile): boolean {
  const values = [
    ...Object.values(profile.personal),
    ...Object.values(profile.workingStatus),
    profile.summary,
    profile.skills,
    profile.experience,
    profile.projects,
    profile.education,
    profile.certifications,
    profile.achievements,
    profile.linkedResumeId,
  ];
  return values.some((value) => Array.isArray(value) ? value.length > 0 : value !== null && value !== "");
}

function downloadJson(value: unknown, name: string) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = name; anchor.click();
  URL.revokeObjectURL(url);
}

function commaList(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function TextField({ label, value, onChange, type = "text", id, placeholder }: { label: string; value: string; onChange: (value: string) => void; type?: string; id?: string; placeholder?: string }) {
  return <label className="field-label">{label}<input className="field" id={id} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} type={type} value={value} /></label>;
}

function TextAreaField({ label, value, onChange, id, rows = 4 }: { label: string; value: string; onChange: (value: string) => void; id?: string; rows?: number }) {
  return <label className="field-label">{label}<textarea className="field" id={id} onChange={(event) => onChange(event.target.value)} rows={rows} value={value} /></label>;
}

function ProfileSection({ title, badge, children }: { title: string; badge?: string; children: ReactNode }) {
  return <section className="card profile-section"><div className="profile-section-title"><h2>{title}</h2>{badge && <span className="pill pill-green">{badge}</span>}</div>{children}</section>;
}

export default function CareerProfilePage() {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const mergePicker = useRef<HTMLInputElement>(null);
  const career = useCareerProfile();
  const { toast } = useToast();
  const [draft, setDraft] = useState<UserCareerProfile>(() => emptyProfile());
  const [evaluation, setEvaluation] = useState<ProfileEvaluationResult | null>(null);
  const [selectedMissing, setSelectedMissing] = useState(0);
  const [pinInput, setPinInput] = useState("");
  const [mergeSummary, setMergeSummary] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [manualMode, setManualMode] = useState(false);

  useEffect(() => {
    if (!career.loaded) return;
    if (career.profile) {
      setDraft(career.profile);
      setManualMode(true);
      if (!career.isLocked && hasProfileContent(career.profile)) {
        let active = true;
        void evaluateCareerProfile(career.profile).then((result) => { if (active) setEvaluation(result); }).catch((cause: unknown) => { if (active) setError(displayError(cause)); });
        return () => { active = false; };
      }
    } else {
      let active = true;
      if (new URLSearchParams(window.location.search).get("mode") === "manual") {
        const fresh = emptyProfile();
        setDraft(fresh); setManualMode(true); career.saveProfile(fresh);
        try { setProfileSkipped(false); }
        catch (cause) { setError(displayError(cause)); }
      }
      return () => { active = false; };
    }
    return undefined;
  }, [career.loaded, career.profile?.id, career.isLocked]);

  function persist(next: UserCareerProfile) {
    const updated = { ...next, updatedAt: new Date().toISOString() };
    setDraft(updated);
    if (career.profile || manualMode) career.saveProfile(updated);
  }

  function setPersonal<K extends keyof UserCareerProfile["personal"]>(key: K, value: UserCareerProfile["personal"][K]) {
    persist({ ...draft, personal: { ...draft.personal, [key]: value } });
  }
  function setWorking<K extends keyof UserCareerProfile["workingStatus"]>(key: K, value: UserCareerProfile["workingStatus"][K]) {
    persist({ ...draft, workingStatus: { ...draft.workingStatus, [key]: value } });
  }

  async function uploadAndFill(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file) return;
    setBusy("upload"); setError("");
    try {
      const { resume } = await uploadResume(file);
      const result = await autoFillProfile(resume.id, career.profile && !career.isLocked ? career.profile : undefined);
      career.saveProfile(result.profile); setDraft(result.profile); setEvaluation(result);
      setProfileSkipped(false);
      setManualMode(true); setSelectedMissing(0);
      toast(`Profile filled from ${file.name}. Review the highlighted details.`, "success");
    } catch (cause) {
      const message = displayError(cause); setError(message); toast(message, "error");
    } finally { setBusy(""); }
  }

  async function mergeFromFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.(?:pdf|docx|png|jpe?g|webp)$/iu.test(file.name)) {
      setError("Choose a PDF, DOCX, PNG, JPG, JPEG, or WEBP file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Choose a file no larger than 5 MB.");
      return;
    }
    setBusy("merge"); setError(""); setMergeSummary("");
    try {
      const previous = career.profile ?? draft;
      const result = await enrichProfileFromFile(file, "merge", previous);
      career.saveProfile(result.profile); setDraft(result.profile); setEvaluation(result);
      const skillsAdded = result.profile.skills.filter((skill) => !previous.skills.some((value) => value.toLowerCase() === skill.toLowerCase())).length;
      const newValues = [
        ...result.profile.skills.filter((skill) => !previous.skills.some((value) => value.toLowerCase() === skill.toLowerCase())).map((skill) => `skill: ${skill}`),
        ...result.profile.certifications.filter((item) => !previous.certifications.some((value) => value.name.toLowerCase() === item.name.toLowerCase())).map((item) => `credential: ${item.name}`),
        ...result.profile.projects.filter((item) => !previous.projects.some((value) => value.name.toLowerCase() === item.name.toLowerCase())).map((item) => `project: ${item.name}`),
        ...result.profile.achievements.filter((item) => !previous.achievements.some((value) => value.title.toLowerCase() === item.title.toLowerCase())).map((item) => `achievement: ${item.title}`),
      ];
      const summary = `Profile updated from ${file.name}. Added ${skillsAdded} skill${skillsAdded === 1 ? "" : "s"}${newValues.length ? `: ${newValues.slice(0, 5).join(", ")}` : ""}. Completeness ${result.completenessPercent}%.`;
      setMergeSummary(summary);
      toast(summary, "success");
    } catch (cause) {
      const message = displayError(cause); setError(message); toast(message, "error");
    } finally { setBusy(""); }
  }

  async function evaluateAndSave(): Promise<ProfileEvaluationResult | null> {
    setBusy("evaluate"); setError("");
    try {
      const result = await evaluateCareerProfile(draft);
      setEvaluation(result); setDraft(result.profile); career.saveProfile(result.profile); setManualMode(true);
      setProfileSkipped(false);
      setSelectedMissing(0); toast("Career profile evaluated and saved in this browser.", "success");
      return result;
    } catch (cause) { const message = displayError(cause); setError(message); toast(message, "error"); return null; }
    finally { setBusy(""); }
  }

  async function saveNextMissing() {
    const result = await evaluateAndSave();
    const fields = result?.missingFields ?? [];
    if (fields.length > 1) {
      const next = (selectedMissing + 1) % fields.length;
      setSelectedMissing(next);
      window.setTimeout(() => document.getElementById(`profile-${fields[next]?.key}`)?.focus(), 0);
    }
  }

  async function syncToAnalyzer() {
    const hasContent = Boolean(draft.personal.fullName.trim() || draft.summary.trim() || draft.skills.length ||
      draft.experience.length || draft.projects.length || draft.education.length || draft.certifications.length ||
      draft.achievements.length);
    if (!hasContent) {
      const message = "Add profile details before syncing to the ATS Analyzer.";
      setError(message);
      toast(message, "info");
      return;
    }
    setBusy("sync"); setError("");
    try {
      const result = await syncCareerProfile(draft);
      const linked = { ...result.profile, linkedResumeId: result.resumeId };
      career.saveProfile(linked); setDraft(linked);
      setProfileSkipped(false);
      toast(`Profile synced. ATS score: ${result.atsScore}/100.`, "success");
      router.push(`/workspace/${result.resumeId}`);
    } catch (cause) { const message = displayError(cause); setError(message); toast(message, "error"); }
    finally { setBusy(""); }
  }

  async function setOrChangePin() {
    const pin = window.prompt("Choose a 4–6 digit PIN for this browser profile.");
    if (pin === null) return;
    setBusy("pin");
    try {
      const hash = await career.setPin(pin);
      career.saveProfile(draft);
      await saveProfileVault(draft, hash);
      setPinInput("");
      toast("Profile PIN enabled and encrypted digest saved to the server vault.", "success");
    } catch (cause) {
      const message = displayError(cause); setError(message); toast(message, "error");
    } finally { setBusy(""); }
  }

  async function unlockProfile() {
    setBusy("unlock");
    try {
      const hash = await career.unlock(pinInput);
      setPinInput("");
      try {
        const remote = await loadProfileVault(career.profile?.id ?? draft.id, hash);
        career.saveProfile(remote.profile); setDraft(remote.profile);
      } catch (cause) {
        if (!(cause instanceof Error) || !cause.message.includes("404")) throw cause;
      }
      toast("Career profile unlocked.", "success");
    } catch (cause) { const message = displayError(cause); setError(message); }
    finally { setBusy(""); }
  }

  async function disableProfilePin() {
    const hash = getStoredProfilePinHash();
    if (hash) {
      try { await deleteProfileVault(draft.id, hash); }
      catch (cause) {
        if (!(cause instanceof Error) || !cause.message.includes("404")) {
          const message = displayError(cause); setError(message); toast(message, "error"); return;
        }
      }
    }
    career.disablePin(); toast("PIN protection disabled for this browser profile.", "success");
  }

  async function wipeProfile() {
    if (!window.confirm("Delete the saved profile from this browser? This cannot be undone.")) return;
    const hash = getStoredProfilePinHash();
    if (hash) {
      try { await deleteProfileVault(draft.id, hash); }
      catch (cause) {
        if (!(cause instanceof Error) || !cause.message.includes("404")) {
          const message = displayError(cause); setError(message); toast(message, "error"); return;
        }
      }
    }
    career.wipeProfile(); setEvaluation(null); setDraft(emptyProfile()); setManualMode(false);
    toast("Local profile removed.", "success");
  }

  async function fetchVault() {
    const profileId = draft.id;
    const pinHash = getStoredProfilePinHash() ?? undefined;
    setBusy("vault"); setError("");
    try {
      const result = await loadProfileVault(profileId, pinHash);
      career.saveProfile(result.profile); setDraft(result.profile); toast("Profile loaded from the server vault.", "success");
    } catch (cause) { const message = displayError(cause); setError(message); }
    finally { setBusy(""); }
  }

  async function saveVault() {
    setBusy("vault"); setError("");
    try {
      const result = await saveProfileVault(draft, getStoredProfilePinHash() ?? undefined);
      career.saveProfile(result.profile); toast("Profile saved to the optional server vault.", "success");
    } catch (cause) { const message = displayError(cause); setError(message); toast(message, "error"); }
    finally { setBusy(""); }
  }

  function startManualProfile() {
    const fresh = emptyProfile();
    setDraft(fresh);
    setManualMode(true);
    setProfileSkipped(false);
    career.saveProfile(fresh);
  }

  if (!career.loaded) return <main aria-label="Career profile loading" className="page-narrow"><div className="card"><ProfileCardSkeleton /></div></main>;
  if (career.pinEnabled && career.isLocked) {
    return <main className="page-narrow">
      <section className="card lock-screen">
        <div className="lock-emblem"><LockKeyhole size={25} /></div>
        <p className="eyebrow">Secured career profile</p><h1 className="page-title">Your profile is locked</h1>
        <p className="page-subtitle">Unlock it with the local PIN. The PIN is never sent; only its SHA-256 digest is used for the optional server vault.</p>
        <form className="lock-form" onSubmit={(event) => { event.preventDefault(); void unlockProfile(); }}>
          <label className="field-label">4–6 digit PIN<input autoComplete="current-password" className="field" inputMode="numeric" maxLength={6} onChange={(event) => setPinInput(event.target.value)} type="password" value={pinInput} /></label>
          <button className="button button-primary" disabled={busy === "unlock"} type="submit">{busy === "unlock" ? <LoaderCircle className="animate-spin" size={16} /> : <UnlockKeyhole size={16} />} Unlock Profile</button>
        </form>
        {error && <p className="error-note mt-4" role="alert">{error}</p>}
        <button className="text-link mt-5" onClick={fetchVault} type="button">Load from server vault</button>
      </section>
    </main>;
  }

  if (!career.profile && !manualMode) {
    return <main className="page-narrow">
      <input ref={picker} accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => void uploadAndFill(event)} type="file" />
      <input ref={mergePicker} accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => void mergeFromFile(event)} type="file" />
      <section className="card profile-onboarding">
        <p className="eyebrow">Secured Career Profile</p>
        <h1 className="page-title">Start with your resume or build your profile manually</h1>
        <p className="page-subtitle">Your profile stays in this browser unless you choose to sync it to ATS analysis. No account is required.</p>
        {error && <p className="error-note mt-4" role="alert">{error}</p>}
        <div className="profile-onboarding-options">
          <article className="card">
            <FileUp size={23} />
            <h2>Auto-fill from a resume</h2>
            <p>Upload a PDF, DOCX, or resume image. We’ll extract your experience, skills, projects, and missing details.</p>
            <button className="button button-primary" disabled={Boolean(busy)} onClick={() => picker.current?.click()} type="button">{busy === "upload" ? <LoaderCircle className="animate-spin" size={15} /> : null}Upload Resume & Auto-Fill</button>
          </article>
          <article className="card">
            <BriefcaseBusiness size={23} />
            <h2>Build it yourself</h2>
            <p>Add identity, work preferences, skills, experience, projects, education, and credentials at your own pace.</p>
            <button className="button" onClick={startManualProfile} type="button">Create Profile Manually</button>
          </article>
        </div>
        <Link className="text-link mt-5" href="/home">Continue to Guest Workspace <ArrowRight size={14} /></Link>
      </section>
    </main>;
  }

  const missing = evaluation?.missingFields ?? [];
  const nextMissing: MissingProfileField | undefined = missing[selectedMissing];
  const completeness = evaluation?.completenessPercent ?? 0;

  return (
    <main className="page-shell">
      <input ref={picker} accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => void uploadAndFill(event)} type="file" />
      <input ref={mergePicker} accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => void mergeFromFile(event)} type="file" />
      <header className="profile-topbar">
        <div><p className="eyebrow">ResumeScreen / Secured Career Profile</p><h1 className="page-title">{draft.personal.fullName || "Your Career Profile"}</h1></div>
        <span className="pill pill-green"><ShieldCheck size={15} />{career.pinEnabled ? "SHA-256 PIN Active" : "Private in this browser"}</span>
        <div className="profile-header-actions">
          <button className="button" disabled={Boolean(busy)} onClick={() => picker.current?.click()} type="button"><FileUp size={15} />{busy === "upload" ? "Filling…" : "Upload Resume to Auto-Fill"}</button>
          <button className="button" disabled={Boolean(busy)} onClick={() => mergePicker.current?.click()} type="button"><FileUp size={15} />{busy === "merge" ? "Merging file…" : "Upload PDF / DOCX / Certificate Image to Update Profile"}</button>
          <button className="button button-primary" disabled={Boolean(busy)} onClick={() => void syncToAnalyzer()} type="button">{busy === "sync" ? <LoaderCircle className="animate-spin" size={15} /> : null}Sync Profile to ATS Analyzer <ArrowRight size={15} /></button>
          <Link className="button" href="/home">Save & Go to Home Dashboard <ArrowRight size={15} /></Link>
        </div>
      </header>

      {mergeSummary && <p className="success-note mb-4" role="status">{mergeSummary}</p>}
      {nextMissing && <section className="missing-wizard">
        <div className="wizard-heading"><div><p className="eyebrow">Complete your missing details</p><h2>{missing.length} field{missing.length === 1 ? "" : "s"} to improve accuracy</h2><p>{nextMissing.prompt}</p></div><span className="pill pill-amber">{selectedMissing + 1} of {missing.length}</span></div>
        <div className="wizard-steps">{missing.slice(0, 7).map((field, index) => <button aria-current={index === selectedMissing ? "step" : undefined} className={index === selectedMissing ? "wizard-step active" : "wizard-step"} key={field.key} onClick={() => { setSelectedMissing(index); document.getElementById(`profile-${field.key}`)?.focus(); }} type="button">{index + 1}. {field.label}</button>)}</div>
        <div className="wizard-controls">
          {nextMissing.key === "personal.dateOfBirth" && <TextField id={`profile-${nextMissing.key}`} label="Date of Birth" onChange={(value) => setPersonal("dateOfBirth", value)} type="date" value={draft.personal.dateOfBirth} />}
          {nextMissing.key === "workingStatus.status" && <SelectField id={`profile-${nextMissing.key}`} label={nextMissing.label} onChange={(value) => setWorking("status", value as WorkingStatusType | "")} options={["student_fresher", "employed_fulltime", "employed_parttime", "internship", "freelance", "actively_looking", "career_break"]} value={draft.workingStatus.status} />}
          {nextMissing.key === "personal.gender" && <SelectField id={`profile-${nextMissing.key}`} label={nextMissing.label} onChange={(value) => setPersonal("gender", value)} options={["Woman", "Man", "Non-binary", "Prefer not to say", "Self-describe"]} value={draft.personal.gender} />}
          {nextMissing.key === "workingStatus.totalExperienceYears" && <TextField id={`profile-${nextMissing.key}`} label={nextMissing.label} onChange={(value) => setWorking("totalExperienceYears", value === "" ? null : Number(value))} type="number" value={draft.workingStatus.totalExperienceYears?.toString() ?? ""} />}
          {nextMissing.key === "workingStatus.noticePeriod" && <TextField id={`profile-${nextMissing.key}`} label={nextMissing.label} onChange={(value) => setWorking("noticePeriod", value)} placeholder="e.g. 30 days or Immediate" value={draft.workingStatus.noticePeriod} />}
          {nextMissing.key === "workingStatus.workMode" && <SelectField id={`profile-${nextMissing.key}`} label={nextMissing.label} onChange={(value) => setWorking("workMode", value as WorkModeType | "")} options={["On-site", "Hybrid", "Remote", "Open to All"]} value={draft.workingStatus.workMode} />}
          {nextMissing.key === "personal.languages" && <TextField id={`profile-${nextMissing.key}`} label={nextMissing.label} onChange={(value) => setPersonal("languages", commaList(value))} placeholder="English, Hindi" value={draft.personal.languages.join(", ")} />}
          {nextMissing.key === "workingStatus.targetDreamRole" && <TextField id={`profile-${nextMissing.key}`} label={nextMissing.label} onChange={(value) => setWorking("targetDreamRole", value)} placeholder="e.g. Backend Developer" value={draft.workingStatus.targetDreamRole} />}
          {nextMissing.key === "summary" && <TextAreaField id={`profile-${nextMissing.key}`} label={nextMissing.label} onChange={(value) => persist({ ...draft, summary: value })} value={draft.summary} />}
          {nextMissing.key === "skills" && <TextField id={`profile-${nextMissing.key}`} label={nextMissing.label} onChange={(value) => persist({ ...draft, skills: commaList(value) })} value={draft.skills.join(", ")} />}
          {["experience", "projects", "education", "certifications", "achievements"].includes(nextMissing.key) && <TextAreaField id={`profile-${nextMissing.key}`} label={nextMissing.label} onChange={(value) => updateMissingCollection(draft, nextMissing.key, value, persist)} value={missingCollectionValue(draft, nextMissing.key)} />}
          {!["personal.dateOfBirth", "workingStatus.status", "personal.gender", "workingStatus.totalExperienceYears", "workingStatus.noticePeriod", "workingStatus.workMode", "personal.languages", "workingStatus.targetDreamRole", "summary", "skills", "experience", "projects", "education", "certifications", "achievements"].includes(nextMissing.key) && <TextField id={`profile-${nextMissing.key}`} label={nextMissing.label} onChange={(value) => setDraftValue(nextMissing.key, value, draft, persist)} value={getProfileValue(draft, nextMissing.key)} />}
          {draft.personal.dateOfBirth && <span className="pill pill-blue">Age {calculateAge(draft.personal.dateOfBirth) ?? "—"}</span>}
          <button className="button button-primary" disabled={Boolean(busy)} onClick={() => void saveNextMissing()} type="button">Save & Next Field <ArrowRight size={15} /></button>
        </div>
      </section>}

      <div className="profile-layout">
        <div className="profile-main-column">
          {error && <p className="error-note" role="alert">{error}</p>}
          <ProfileSection title="1. Personal & Identity Details" badge={evaluation?.extractedFields.some((field) => field.startsWith("personal.")) ? "Auto-Filled" : undefined}>
            <div className="form-grid">
              <TextField label="Full Name" onChange={(value) => setPersonal("fullName", value)} value={draft.personal.fullName} />
              <TextField label="Headline" onChange={(value) => setPersonal("headline", value)} value={draft.personal.headline} />
              <TextField id="profile-personal-dob" label="Date of Birth" onChange={(value) => setPersonal("dateOfBirth", value)} type="date" value={draft.personal.dateOfBirth} />
              <div><TextField label="Current Location" onChange={(value) => setPersonal("location", value)} value={draft.personal.location} />{draft.personal.dateOfBirth && <span className="pill pill-blue mt-2">Age {calculateAge(draft.personal.dateOfBirth) ?? "—"}</span>}</div>
              <TextField label="Email" onChange={(value) => setPersonal("email", value)} type="email" value={draft.personal.email} />
              <TextField label="Phone" onChange={(value) => setPersonal("phone", value)} type="tel" value={draft.personal.phone} />
              <TextField label="Nationality" onChange={(value) => setPersonal("nationality", value)} value={draft.personal.nationality} />
              <TextField label="Work Authorization" onChange={(value) => setPersonal("workAuthorization", value)} value={draft.personal.workAuthorization} />
              <TextField label="Gender (optional)" onChange={(value) => setPersonal("gender", value)} value={draft.personal.gender} />
              <TextField label="Languages Known" onChange={(value) => setPersonal("languages", commaList(value))} value={draft.personal.languages.join(", ")} />
              <TextField label="Portfolio Website URL" onChange={(value) => setPersonal("portfolioUrl", value)} type="url" value={draft.personal.portfolioUrl} />
            </div>
          </ProfileSection>

          <ProfileSection title="2. Working Status & Career Preferences">
            <div className="form-grid">
              <SelectField label="Working Status" onChange={(value) => setWorking("status", value as WorkingStatusType | "")} options={["student_fresher", "employed_fulltime", "employed_parttime", "internship", "freelance", "actively_looking", "career_break"]} value={draft.workingStatus.status} />
              <TextField label="Current Role" onChange={(value) => setWorking("currentRole", value)} value={draft.workingStatus.currentRole} />
              <TextField label="Current Organization" onChange={(value) => setWorking("currentOrganization", value)} value={draft.workingStatus.currentOrganization} />
              <TextField label="Total Experience (years)" onChange={(value) => setWorking("totalExperienceYears", value === "" ? null : Number(value))} type="number" value={draft.workingStatus.totalExperienceYears?.toString() ?? ""} />
              <TextField label="Notice Period / Availability" onChange={(value) => setWorking("noticePeriod", value)} value={draft.workingStatus.noticePeriod} />
              <SelectField label="Preferred Work Mode" onChange={(value) => setWorking("workMode", value as WorkModeType | "")} options={["On-site", "Hybrid", "Remote", "Open to All"]} value={draft.workingStatus.workMode} />
              <TextField label="Target Dream Role" onChange={(value) => setWorking("targetDreamRole", value)} value={draft.workingStatus.targetDreamRole} />
              <TextField label="Expected Compensation (optional)" onChange={(value) => setWorking("expectedCompensation", value)} value={draft.workingStatus.expectedCompensation} />
            </div>
          </ProfileSection>

          <ProfileSection title="3. Summary & Canonical Skills" badge={`${draft.skills.length} skills`}>
            <TextAreaField label="Professional Summary" onChange={(value) => persist({ ...draft, summary: value })} rows={5} value={draft.summary} />
            <TextAreaField label="Skills (one per line)" onChange={(value) => persist({ ...draft, skills: value.split("\n").map((skill) => skill.trim()).filter(Boolean) })} rows={4} value={draft.skills.join("\n")} />
          </ProfileSection>

          <ProfileSection title="4. Experience, Projects & Credentials">
            <div className="profile-items-heading"><BriefcaseBusiness size={17} /><strong>Experience</strong><button className="text-link" onClick={() => persist({ ...draft, experience: [...draft.experience, { id: crypto.randomUUID(), role: "", organization: "", location: "", startDate: "", endDate: "", current: false, bullets: [] }] })} type="button"><Plus size={14} /> Add experience</button></div>
            {draft.experience.map((item, index) => <article className="profile-item-card" key={item.id}>
              <div className="profile-item-title"><strong>{item.role || "New role"}{item.organization ? ` · ${item.organization}` : ""}</strong><button aria-label="Remove experience" className="icon-button danger-icon" onClick={() => persist({ ...draft, experience: draft.experience.filter((entry) => entry.id !== item.id) })} type="button"><Trash2 size={15} /></button></div>
              <div className="form-grid">
                <TextField label="Role" onChange={(value) => patchExperience(draft, index, { role: value }, persist)} value={item.role} />
                <TextField label="Organization" onChange={(value) => patchExperience(draft, index, { organization: value }, persist)} value={item.organization} />
                <TextField label="Location" onChange={(value) => patchExperience(draft, index, { location: value }, persist)} value={item.location} />
                <TextField label="Start Date" onChange={(value) => patchExperience(draft, index, { startDate: value }, persist)} value={item.startDate} />
                <TextField label="End Date" onChange={(value) => patchExperience(draft, index, { endDate: value }, persist)} value={item.endDate} />
                <label className="checkbox-field"><input checked={item.current} onChange={(event) => patchExperience(draft, index, { current: event.target.checked }, persist)} type="checkbox" /> Current role</label>
                <TextAreaField label="Impact bullets (one per line)" onChange={(value) => patchExperience(draft, index, { bullets: value.split("\n").filter(Boolean) }, persist)} rows={3} value={item.bullets.join("\n")} />
              </div>
            </article>)}
            <SimpleCollection title="Projects" items={draft.projects.map((item) => ({ id: item.id, title: item.name, subtitle: item.techStack.join(" · ") }))} onAdd={() => persist({ ...draft, projects: [...draft.projects, { id: crypto.randomUUID(), name: "", role: "", techStack: [], link: "", bullets: [] }] })} onRemove={(id) => persist({ ...draft, projects: draft.projects.filter((item) => item.id !== id) })} />
            {draft.projects.map((item, index) => <div className="profile-item-card form-grid" key={item.id}>
              <TextField label="Project Name" onChange={(value) => patchProject(draft, index, { name: value }, persist)} value={item.name} />
              <TextField label="Role" onChange={(value) => patchProject(draft, index, { role: value }, persist)} value={item.role} />
              <TextField label="Tech Stack (comma-separated)" onChange={(value) => patchProject(draft, index, { techStack: commaList(value) }, persist)} value={item.techStack.join(", ")} />
              <TextField label="Project Link" onChange={(value) => patchProject(draft, index, { link: value }, persist)} value={item.link} />
              <TextAreaField label="Highlights (one per line)" onChange={(value) => patchProject(draft, index, { bullets: value.split("\n").filter(Boolean) }, persist)} value={item.bullets.join("\n")} />
            </div>)}
            <SimpleCollection title="Education" items={draft.education.map((item) => ({ id: item.id, title: item.degree, subtitle: item.institution }))} onAdd={() => persist({ ...draft, education: [...draft.education, { id: crypto.randomUUID(), degree: "", institution: "", location: "", startDate: "", endDate: "", score: "", coursework: [] }] })} onRemove={(id) => persist({ ...draft, education: draft.education.filter((item) => item.id !== id) })} />
            {draft.education.map((item, index) => <div className="profile-item-card form-grid" key={item.id}>
              <TextField label="Degree" onChange={(value) => patchEducation(draft, index, { degree: value }, persist)} value={item.degree} />
              <TextField label="Institution" onChange={(value) => patchEducation(draft, index, { institution: value }, persist)} value={item.institution} />
              <TextField label="Location" onChange={(value) => patchEducation(draft, index, { location: value }, persist)} value={item.location} />
              <TextField label="Start Date" onChange={(value) => patchEducation(draft, index, { startDate: value }, persist)} value={item.startDate} />
              <TextField label="End Date" onChange={(value) => patchEducation(draft, index, { endDate: value }, persist)} value={item.endDate} />
              <TextField label="Score" onChange={(value) => patchEducation(draft, index, { score: value }, persist)} value={item.score} />
              <TextField label="Coursework (comma-separated)" onChange={(value) => patchEducation(draft, index, { coursework: commaList(value) }, persist)} value={item.coursework.join(", ")} />
            </div>)}
            <SimpleCollection title="Certifications" items={draft.certifications.map((item) => ({ id: item.id, title: item.name, subtitle: item.issuer }))} onAdd={() => persist({ ...draft, certifications: [...draft.certifications, { id: crypto.randomUUID(), name: "", issuer: "", date: "", credentialId: "" }] })} onRemove={(id) => persist({ ...draft, certifications: draft.certifications.filter((item) => item.id !== id) })} />
            {draft.certifications.map((item, index) => <div className="profile-item-card form-grid" key={item.id}>
              <TextField label="Certification" onChange={(value) => patchCertification(draft, index, { name: value }, persist)} value={item.name} />
              <TextField label="Issuer" onChange={(value) => patchCertification(draft, index, { issuer: value }, persist)} value={item.issuer} />
              <TextField label="Date" onChange={(value) => patchCertification(draft, index, { date: value }, persist)} value={item.date} />
              <TextField label="Credential ID" onChange={(value) => patchCertification(draft, index, { credentialId: value }, persist)} value={item.credentialId} />
            </div>)}
            <SimpleCollection title="Achievements" items={draft.achievements.map((item) => ({ id: item.id, title: item.title, subtitle: item.category }))} onAdd={() => persist({ ...draft, achievements: [...draft.achievements, { id: crypto.randomUUID(), title: "", organizer: "", date: "", category: "other", description: "" }] })} onRemove={(id) => persist({ ...draft, achievements: draft.achievements.filter((item) => item.id !== id) })} />
            {draft.achievements.map((item, index) => <div className="profile-item-card form-grid" key={item.id}>
              <TextField label="Title" onChange={(value) => patchAchievement(draft, index, { title: value }, persist)} value={item.title} />
              <TextField label="Organizer" onChange={(value) => patchAchievement(draft, index, { organizer: value }, persist)} value={item.organizer} />
              <TextField label="Date" onChange={(value) => patchAchievement(draft, index, { date: value }, persist)} value={item.date} />
              <SelectField label="Category" onChange={(value) => patchAchievement(draft, index, { category: value as UserCareerProfile["achievements"][number]["category"] }, persist)} options={["hackathon", "award", "publication", "milestone", "other"]} value={item.category} />
              <TextAreaField label="Description" onChange={(value) => patchAchievement(draft, index, { description: value }, persist)} value={item.description} />
            </div>)}
          </ProfileSection>

          <div className="profile-footer-actions">
            <button className="button" disabled={Boolean(busy)} onClick={() => void evaluateAndSave()} type="button">{busy === "evaluate" ? <LoaderCircle className="animate-spin" size={15} /> : null}Save & Evaluate Gaps</button>
            <button className="button button-primary" disabled={Boolean(busy)} onClick={() => void syncToAnalyzer()} type="button">Sync Profile to ATS Analyzer <ArrowRight size={15} /></button>
          </div>
        </div>

        <aside className="profile-sidebar">
          <section className="card completeness-card">
            <div className="card-heading"><h2>Profile Completeness</h2><strong className="tabular-nums">{completeness}%</strong></div>
            <div className="progress-track mt-3"><div className="progress-fill" style={{ width: `${completeness}%` }} /></div>
            <div className="completeness-lines"><span>Personal & Identity <b>{profileGroupCount(draft, "personal")}</b></span><span>Working Status <b>{profileGroupCount(draft, "working")}</b></span><span>Resume Content <b>{draft.skills.length + draft.experience.length + draft.projects.length + draft.education.length}</b></span></div>
          </section>
          <section className="card security-card">
            <div className="icon-heading"><ShieldCheck size={18} /><h2>Local PIN Security</h2></div>
            <p>Your profile is stored in this browser. PINs are hashed with SHA-256; there is no account or cloud password.</p>
            {career.pinEnabled ? <>
              <button className="button button-primary w-full" onClick={career.lock} type="button"><LockKeyhole size={15} /> Lock Profile Now</button>
              <button className="button w-full mt-2" onClick={() => void setOrChangePin()} type="button">Change 4–6 Digit PIN</button>
              <button className="button button-danger w-full mt-2" onClick={() => void disableProfilePin()} type="button">Disable PIN</button>
            </> : <button className="button button-primary w-full mt-3" onClick={() => void setOrChangePin()} type="button"><LockKeyhole size={15} /> Set a 4–6 Digit PIN</button>}
            <button className="button w-full mt-2" onClick={() => downloadJson(draft, "career-profile.json")} type="button">Export Profile JSON</button>
            <div className="vault-actions">
              <p>Optional server vault</p>
              <button className="button w-full" disabled={Boolean(busy)} onClick={() => void saveVault()} type="button">Save Profile to Vault</button>
              <button className="button w-full mt-2" disabled={Boolean(busy)} onClick={() => void fetchVault()} type="button">Load Profile from Vault</button>
            </div>
            <button className="button button-danger w-full mt-4" onClick={() => void wipeProfile()} type="button"><Trash2 size={15} /> Delete Local Profile</button>
          </section>
          <section className="card profile-actions-card">
            <button className="button w-full" disabled={Boolean(busy)} onClick={() => void evaluateAndSave()} type="button">Re-evaluate missing details</button>
            {evaluation?.extractedFields.length ? <details className="mt-4"><summary className="cursor-pointer text-xs font-semibold text-slate-600">Fields auto-filled from resume</summary><p className="mt-2 text-xs leading-5 text-slate-500">{evaluation.extractedFields.join(" · ")}</p></details> : null}
          </section>
        </aside>
      </div>
      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500"><Link className="text-link" href="/home">← Home Dashboard</Link><span>Profile updates stay in your browser unless you choose to sync to the ATS analyzer.</span></footer>
    </main>
  );
}

function SelectField({ label, value, options, onChange, id }: { label: string; value: string; options: string[]; onChange: (value: string) => void; id?: string }) {
  return <label className="field-label">{label}<select className="field" id={id} onChange={(event) => onChange(event.target.value)} value={value}><option value="">Select…</option>{options.map((option) => <option key={option} value={option}>{option.replaceAll("_", " ")}</option>)}</select></label>;
}

function SimpleCollection({ title, items, onAdd, onRemove }: { title: string; items: { id: string; title: string; subtitle: string }[]; onAdd: () => void; onRemove: (id: string) => void }) {
  return <div className="profile-items-heading collection-heading"><strong>{title}</strong><button className="text-link" onClick={onAdd} type="button"><Plus size={14} /> Add {title.slice(0, -1)}</button><div className="collection-summary">{items.map((item) => <div className="collection-summary-row" key={item.id}><span><b>{item.title || `New ${title.slice(0, -1)}`}</b><small>{item.subtitle}</small></span><button aria-label={`Remove ${title.slice(0, -1)}`} className="icon-button danger-icon" onClick={() => onRemove(item.id)} type="button"><Trash2 size={14} /></button></div>)}</div></div>;
}

function calculateAge(dateOfBirth: string): number | null {
  const date = new Date(`${dateOfBirth}T00:00:00`);
  if (!dateOfBirth || Number.isNaN(date.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - date.getFullYear();
  if (today.getMonth() < date.getMonth() || (today.getMonth() === date.getMonth() && today.getDate() < date.getDate())) age -= 1;
  return age >= 0 ? age : null;
}

function getProfileValue(profile: UserCareerProfile, path: string): string {
  const keys = path.split(".");
  let value: unknown = profile;
  for (const key of keys) {
    if (typeof value !== "object" || value === null || !(key in value)) return "";
    value = (value as Record<string, unknown>)[key];
  }
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function setDraftValue(path: string, value: string, profile: UserCareerProfile, persist: (profile: UserCareerProfile) => void) {
  const [group, field] = path.split(".");
  if (group === "personal" && field in profile.personal) persist({ ...profile, personal: { ...profile.personal, [field]: value } });
  else if (group === "workingStatus" && field in profile.workingStatus) persist({ ...profile, workingStatus: { ...profile.workingStatus, [field]: value } });
  else if (group === "summary") persist({ ...profile, summary: value });
}

function missingCollectionValue(profile: UserCareerProfile, key: string): string {
  if (key === "experience") return profile.experience.flatMap((item) => item.bullets).join("\n");
  if (key === "projects") return profile.projects.map((item) => item.name).filter(Boolean).join("\n");
  if (key === "education") return profile.education.map((item) => [item.degree, item.institution].filter(Boolean).join(" — ")).join("\n");
  if (key === "certifications") return profile.certifications.map((item) => item.name).filter(Boolean).join("\n");
  if (key === "achievements") return profile.achievements.map((item) => item.title).filter(Boolean).join("\n");
  return "";
}

function updateMissingCollection(profile: UserCareerProfile, key: string, value: string, persist: (profile: UserCareerProfile) => void) {
  const lines = value.split("\n").map((line) => line.trim()).filter(Boolean);
  if (key === "experience") {
    const base = profile.experience[0] ?? { id: crypto.randomUUID(), role: "", organization: "", location: "", startDate: "", endDate: "", current: false, bullets: [] };
    persist({ ...profile, experience: lines.length ? [{ ...base, bullets: lines }, ...profile.experience.slice(1)] : profile.experience.slice(1) });
  } else if (key === "projects") {
    const existing = profile.projects[0];
    persist({ ...profile, projects: lines.length ? [{ ...(existing ?? { id: crypto.randomUUID(), role: "", techStack: [], link: "", bullets: [] }), name: lines[0] }, ...profile.projects.slice(1)] : profile.projects.slice(1) });
  } else if (key === "education") {
    const existing = profile.education[0];
    const [degree, institution] = (lines[0] ?? "").split(/\s+[—-]\s+/u);
    persist({ ...profile, education: lines.length ? [{ ...(existing ?? { id: crypto.randomUUID(), location: "", startDate: "", endDate: "", score: "", coursework: [] }), degree: degree ?? "", institution: institution ?? "" }, ...profile.education.slice(1)] : profile.education.slice(1) });
  } else if (key === "certifications") {
    const existing = profile.certifications[0];
    persist({ ...profile, certifications: lines.length ? [{ ...(existing ?? { id: crypto.randomUUID(), issuer: "", date: "", credentialId: "" }), name: lines[0] }, ...profile.certifications.slice(1)] : profile.certifications.slice(1) });
  } else if (key === "achievements") {
    const existing = profile.achievements[0];
    persist({ ...profile, achievements: lines.length ? [{ ...(existing ?? { id: crypto.randomUUID(), organizer: "", date: "", category: "other" as const, description: "" }), title: lines[0] }, ...profile.achievements.slice(1)] : profile.achievements.slice(1) });
  }
}

function profileGroupCount(profile: UserCareerProfile, group: "personal" | "working"): string {
  if (group === "personal") {
    const values = [profile.personal.fullName, profile.personal.headline, profile.personal.dateOfBirth, profile.personal.email, profile.personal.phone, profile.personal.location, profile.personal.languages.length];
    return `${values.filter(Boolean).length} / ${values.length}`;
  }
  const values = [profile.workingStatus.status, profile.workingStatus.currentRole, profile.workingStatus.noticePeriod, profile.workingStatus.workMode, profile.workingStatus.targetDreamRole];
  return `${values.filter(Boolean).length} / ${values.length}`;
}

function patchExperience(profile: UserCareerProfile, index: number, patch: Partial<UserCareerProfile["experience"][number]>, persist: (profile: UserCareerProfile) => void) {
  persist({ ...profile, experience: profile.experience.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
}
function patchProject(profile: UserCareerProfile, index: number, patch: Partial<UserCareerProfile["projects"][number]>, persist: (profile: UserCareerProfile) => void) {
  persist({ ...profile, projects: profile.projects.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
}
function patchEducation(profile: UserCareerProfile, index: number, patch: Partial<UserCareerProfile["education"][number]>, persist: (profile: UserCareerProfile) => void) {
  persist({ ...profile, education: profile.education.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
}
function patchCertification(profile: UserCareerProfile, index: number, patch: Partial<UserCareerProfile["certifications"][number]>, persist: (profile: UserCareerProfile) => void) {
  persist({ ...profile, certifications: profile.certifications.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
}
function patchAchievement(profile: UserCareerProfile, index: number, patch: Partial<UserCareerProfile["achievements"][number]>, persist: (profile: UserCareerProfile) => void) {
  persist({ ...profile, achievements: profile.achievements.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
}
