"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, FileUp, LoaderCircle, PencilLine, Plus, X } from "lucide-react";
import type { UserCareerProfile, WorkingStatusType, WorkModeType } from "@resume-screening/shared/types";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "@/lib/uploadLimits";
import { autoFillProfile, safeErrorMessage, suggestRoles, syncCareerProfile, uploadResume } from "@/lib/apiClient";
import { useCareerProfile } from "@/lib/profileStore";
import { PICK_RESUME_EVENT } from "@/lib/navigation";
import { profileCompleteness } from "@/lib/profileCompleteness";
import { useToast } from "@/components/layout/ToastProvider";

const STEPS = ["Personal", "Working Status", "Summary & Skills", "Background", "Review"] as const;
type StepIndex = 0 | 1 | 2 | 3 | 4;
type BackgroundTab = "experience" | "projects" | "education" | "credentials";
type EntryKind = "experience" | "projects" | "education" | "certifications" | "achievements";
type MissingItem = { key: string; label: string; step: StepIndex };
type EditingEntry = { kind: EntryKind; id: string; isNew: boolean } | null;

const WORKING_STATUSES: WorkingStatusType[] = [
  "student_fresher",
  "employed_fulltime",
  "employed_parttime",
  "internship",
  "freelance",
  "actively_looking",
  "career_break",
];
const WORK_MODES: WorkModeType[] = ["On-site", "Hybrid", "Remote", "Open to All"];

function emptyProfile(): UserCareerProfile {
  return {
    id: crypto.randomUUID(),
    personal: {
      fullName: "",
      headline: "",
      dateOfBirth: "",
      age: null,
      gender: "",
      email: "",
      phone: "",
      location: "",
      nationality: "",
      workAuthorization: "",
      languages: [],
      portfolioUrl: "",
    },
    workingStatus: {
      status: "",
      currentRole: "",
      currentOrganization: "",
      totalExperienceYears: null,
      noticePeriod: "",
      workMode: "",
      targetDreamRole: "",
      expectedCompensation: "",
    },
    summary: "",
    skills: [],
    experience: [],
    projects: [],
    education: [],
    certifications: [],
    achievements: [],
    linkedResumeId: null,
    updatedAt: new Date().toISOString(),
  };
}

function calculateAge(dateOfBirth: string): number | null {
  const date = new Date(`${dateOfBirth}T00:00:00`);
  if (!dateOfBirth || Number.isNaN(date.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - date.getFullYear();
  if (today.getMonth() < date.getMonth() || (today.getMonth() === date.getMonth() && today.getDate() < date.getDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

function splitList(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function getMissingFields(profile: UserCareerProfile): MissingItem[] {
  const missing: MissingItem[] = [];
  const requiredPersonal: Array<[keyof UserCareerProfile["personal"], string]> = [
    ["fullName", "Full Name"],
    ["dateOfBirth", "Date of Birth"],
    ["email", "Email"],
    ["phone", "Phone"],
    ["location", "Current Location"],
  ];
  requiredPersonal.forEach(([key, label]) => {
    if (!String(profile.personal[key] ?? "").trim()) missing.push({ key: `personal.${key}`, label, step: 0 });
  });
  if (!profile.workingStatus.status) missing.push({ key: "workingStatus.status", label: "Working Status", step: 1 });
  if (!profile.workingStatus.targetDreamRole.trim()) {
    missing.push({ key: "workingStatus.targetDreamRole", label: "Target Dream Role", step: 1 });
  }
  if (!profile.summary.trim()) missing.push({ key: "summary", label: "Professional Summary", step: 2 });
  if (!profile.skills.length) missing.push({ key: "skills", label: "At least one skill", step: 2 });
  if (!profile.experience.length && !profile.projects.length && !profile.education.length) {
    missing.push({ key: "background", label: "Experience, project, or education", step: 3 });
  }
  return missing;
}

function labelFor(value: string): string {
  return value.replaceAll("_", " ").replace(/\b\w/gu, (letter) => letter.toUpperCase());
}

function TextField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  missing = false,
  autoComplete,
  onFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  missing?: boolean;
  autoComplete?: string;
  onFocus?: () => void;
}) {
  return (
    <label className="field-label">
      <span className="field-label-row">
        {label}
        {missing && <small className="missing-label">Missing</small>}
      </span>
      <input
        aria-invalid={missing || undefined}
        autoComplete={autoComplete}
        className={`field ${missing ? "field-invalid" : ""}`}
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        placeholder={placeholder}
        type={type}
        value={value}
      />
    </label>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  rows = 4,
  missing = false,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  missing?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="field-label">
      <span className="field-label-row">
        {label}
        {missing && <small className="missing-label">Missing</small>}
      </span>
      <textarea
        aria-invalid={missing || undefined}
        className={`field ${missing ? "field-invalid" : ""}`}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={rows}
        value={value}
      />
    </label>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
  missing = false,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  missing?: boolean;
}) {
  return (
    <label className="field-label">
      <span className="field-label-row">
        {label}
        {missing && <small className="missing-label">Missing</small>}
      </span>
      <select
        aria-invalid={missing || undefined}
        className={`field ${missing ? "field-invalid" : ""}`}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        <option value="">Select…</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {labelFor(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

function ReviewGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="review-group">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function ProfileWizard() {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const career = useCareerProfile();
  const { toast } = useToast();

  const [draft, setDraft] = useState<UserCareerProfile>(() => emptyProfile());
  const [step, setStep] = useState<StepIndex>(0);
  const [stepWarnings, setStepWarnings] = useState<MissingItem[]>([]);
  const [pendingKeys, setPendingKeys] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [slowWake, setSlowWake] = useState(false);
  const [error, setError] = useState("");
  const [skillInput, setSkillInput] = useState("");
  const [roleSuggestions, setRoleSuggestions] = useState<string[]>([]);
  const [showRoleSuggestions, setShowRoleSuggestions] = useState(false);
  const [backgroundTab, setBackgroundTab] = useState<BackgroundTab>("experience");
  const [editingEntry, setEditingEntry] = useState<EditingEntry>(null);

  useEffect(() => {
    if (!busy) {
      setSlowWake(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowWake(true), 6_000);
    return () => window.clearTimeout(timer);
  }, [busy]);

  useEffect(() => {
    if (career.loaded && career.profile) setDraft(career.profile);
  }, [career.loaded, career.profile?.id]);

  useEffect(() => {
    const openPicker = () => picker.current?.click();
    window.addEventListener(PICK_RESUME_EVENT, openPicker);
    return () => window.removeEventListener(PICK_RESUME_EVENT, openPicker);
  }, []);

  useEffect(() => {
    const role = draft.workingStatus.targetDreamRole.trim();
    if (role.length < 2 || !showRoleSuggestions) {
      setRoleSuggestions([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void suggestRoles(role)
        .then((result) => {
          if (active) setRoleSuggestions(result.suggestions.map((suggestion) => suggestion.title));
        })
        .catch(() => {
          if (active) setRoleSuggestions([]);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [draft.workingStatus.targetDreamRole, showRoleSuggestions]);

  const missingFields = useMemo(() => getMissingFields(draft), [draft]);
  const completeness = profileCompleteness(draft);
  const activeMissing = missingFields.filter((item) => item.step === step);
  const warningFields = stepWarnings.filter((warning) => missingFields.some((item) => item.key === warning.key));
  const missingKeys = new Set((step === 4 ? missingFields : warningFields).map((item) => item.key));

  function stepHasNoMissing(index: StepIndex): boolean {
    if (index === 4) return missingFields.length === 0;
    return !missingFields.some((item) => item.step === index);
  }

  function persist(next: UserCareerProfile) {
    const updated = { ...next, updatedAt: new Date().toISOString() };
    setDraft(updated);
    career.saveProfile(updated);
  }

  function setPersonal<K extends keyof UserCareerProfile["personal"]>(key: K, value: UserCareerProfile["personal"][K]) {
    persist({ ...draft, personal: { ...draft.personal, [key]: value } });
  }

  function setWorking<K extends keyof UserCareerProfile["workingStatus"]>(key: K, value: UserCareerProfile["workingStatus"][K]) {
    persist({ ...draft, workingStatus: { ...draft.workingStatus, [key]: value } });
  }

  function chooseStep(nextStep: StepIndex) {
    setStep(nextStep);
    setStepWarnings([]);
  }

  function continueFromStep() {
    if (step === 4) return;
    if (activeMissing.length) {
      setStepWarnings(activeMissing);
      return;
    }
    setStepWarnings([]);
    setStep((current) => Math.min(current + 1, 4) as StepIndex);
  }

  function continueAnyway() {
    setPendingKeys((current) => Array.from(new Set([...current, ...warningFields.map((item) => item.key)])));
    setStepWarnings([]);
    setStep((current) => Math.min(current + 1, 4) as StepIndex);
  }

  async function uploadAndFill(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.(?:pdf|docx|png|jpe?g|webp)$/iu.test(file.name)) {
      setError("Choose a PDF, DOCX, PNG, JPG, JPEG, or WEBP file.");
      return;
    }
    if (file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
      setError(`Choose a file no larger than ${MAX_DOCUMENT_UPLOAD_LABEL}.`);
      return;
    }
    setBusy("upload");
    setError("");
    try {
      const { resume } = await uploadResume(file);
      const result = await autoFillProfile(resume.id, career.profile && !career.isLocked ? career.profile : undefined);
      career.saveProfile(result.profile);
      setDraft(result.profile);
      setStep(0);
      setStepWarnings([]);
      toast(`Profile filled from ${file.name}. Review each step before completing.`, "success");
    } catch (cause) {
      const message = safeErrorMessage(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  async function completeProfile() {
    setBusy("sync");
    setError("");
    try {
      const result = await syncCareerProfile(draft);
      const linkedProfile = { ...result.profile, linkedResumeId: result.resumeId };
      career.saveProfile(linkedProfile, true);
      setDraft(linkedProfile);
      toast("Career profile complete. Your ATS workspace is ready.", "success");
      router.push("/home");
    } catch (cause) {
      const message = safeErrorMessage(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  function addSkill(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" && event.key !== ",") return;
    event.preventDefault();
    const additions = splitList(skillInput.replace(/,$/u, ""));
    const skills = [...draft.skills];
    additions.forEach((skill) => {
      if (!skills.some((item) => item.toLowerCase() === skill.toLowerCase())) skills.push(skill);
    });
    if (skills.length !== draft.skills.length) persist({ ...draft, skills });
    setSkillInput("");
  }

  function addEntry(kind: EntryKind) {
    const id = crypto.randomUUID();
    if (kind === "experience") {
      persist({ ...draft, experience: [...draft.experience, { id, role: "", organization: "", location: "", startDate: "", endDate: "", current: false, bullets: [] }] });
    }
    if (kind === "projects") {
      persist({ ...draft, projects: [...draft.projects, { id, name: "", role: "", techStack: [], link: "", bullets: [] }] });
    }
    if (kind === "education") {
      persist({ ...draft, education: [...draft.education, { id, degree: "", institution: "", location: "", startDate: "", endDate: "", score: "", coursework: [] }] });
    }
    if (kind === "certifications") {
      persist({ ...draft, certifications: [...draft.certifications, { id, name: "", issuer: "", date: "", credentialId: "" }] });
    }
    if (kind === "achievements") {
      persist({ ...draft, achievements: [...draft.achievements, { id, title: "", organizer: "", date: "", category: "other", description: "" }] });
    }
    setEditingEntry({ kind, id, isNew: true });
  }

  function removeEntry(kind: EntryKind, id: string) {
    if (kind === "experience") persist({ ...draft, experience: draft.experience.filter((item) => item.id !== id) });
    if (kind === "projects") persist({ ...draft, projects: draft.projects.filter((item) => item.id !== id) });
    if (kind === "education") persist({ ...draft, education: draft.education.filter((item) => item.id !== id) });
    if (kind === "certifications") persist({ ...draft, certifications: draft.certifications.filter((item) => item.id !== id) });
    if (kind === "achievements") persist({ ...draft, achievements: draft.achievements.filter((item) => item.id !== id) });
  }

  function cancelEntryEdit() {
    if (editingEntry?.isNew) removeEntry(editingEntry.kind, editingEntry.id);
    setEditingEntry(null);
  }

  function updateExperience(id: string, patch: Partial<UserCareerProfile["experience"][number]>) {
    persist({ ...draft, experience: draft.experience.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  }

  function updateProject(id: string, patch: Partial<UserCareerProfile["projects"][number]>) {
    persist({ ...draft, projects: draft.projects.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  }

  function updateEducation(id: string, patch: Partial<UserCareerProfile["education"][number]>) {
    persist({ ...draft, education: draft.education.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  }

  function updateCertification(id: string, patch: Partial<UserCareerProfile["certifications"][number]>) {
    persist({ ...draft, certifications: draft.certifications.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  }

  function updateAchievement(id: string, patch: Partial<UserCareerProfile["achievements"][number]>) {
    persist({ ...draft, achievements: draft.achievements.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  }

  if (!career.loaded) {
    return (
      <main className="profile-wizard-shell">
        <div className="profile-wizard-card p-6">
          <div className="skeleton-line skeleton-score" />
          <div className="skeleton-line mt-4" />
        </div>
      </main>
    );
  }

  if (career.isLocked) {
    return (
      <main className="profile-wizard-shell">
        <section className="profile-wizard-card p-7">
          <h1 className="page-title">Your profile is locked</h1>
          <p className="page-subtitle">Unlock it from Security &amp; Privacy in Settings before editing your career details.</p>
          <Link className="button button-primary mt-5" href="/settings">
            Open Security &amp; Privacy <ArrowRight size={15} />
          </Link>
        </section>
      </main>
    );
  }

  const backgroundEntries = (() => {
    if (backgroundTab === "experience") {
      return draft.experience.map((item) => ({
        id: item.id,
        kind: "experience" as const,
        label: item.role || "Untitled role",
        detail: [item.organization, item.startDate, item.current ? "Present" : item.endDate].filter(Boolean).join(" · "),
      }));
    }
    if (backgroundTab === "projects") {
      return draft.projects.map((item) => ({
        id: item.id,
        kind: "projects" as const,
        label: item.name || "Untitled project",
        detail: item.techStack.join(" · "),
      }));
    }
    if (backgroundTab === "education") {
      return draft.education.map((item) => ({
        id: item.id,
        kind: "education" as const,
        label: item.degree || "Education",
        detail: [item.institution, item.endDate].filter(Boolean).join(" · "),
      }));
    }
    return [
      ...draft.certifications.map((item) => ({ id: item.id, kind: "certifications" as const, label: item.name || "Certification", detail: item.issuer })),
      ...draft.achievements.map((item) => ({ id: item.id, kind: "achievements" as const, label: item.title || "Achievement", detail: item.organizer })),
    ];
  })();

  return (
    <main className="profile-wizard-shell">
      <input
        ref={picker}
        accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(event) => void uploadAndFill(event)}
        type="file"
      />

      <header className="profile-wizard-heading">
        <div>
          <p className="eyebrow">Career profile · 5-step onboarding</p>
          <h1 className="page-title mt-1">Build your career profile</h1>
        </div>
        <button className="button button-soft-accent" disabled={Boolean(busy)} onClick={() => picker.current?.click()} type="button">
          {busy === "upload" ? <LoaderCircle className="animate-spin" size={16} /> : <FileUp size={16} />}
          Auto-Fill from Resume
        </button>
      </header>

      <nav aria-label="Profile setup progress" className="profile-stepper">
        {STEPS.map((label, index) => {
          const stepIndex = index as StepIndex;
          const isComplete = stepHasNoMissing(stepIndex);
          return (
            <button
              aria-current={step === index ? "step" : undefined}
              className={`profile-step ${step === index ? "active" : ""} ${isComplete ? "done" : ""}`}
              key={label}
              onClick={() => chooseStep(stepIndex)}
              type="button"
            >
              <span className="profile-step-number">
                {isComplete && step !== index ? <CheckCircle2 size={14} /> : index + 1}
              </span>
              <span className="truncate">{label}</span>
            </button>
          );
        })}
        <span className="profile-completeness" aria-label={`${completeness}% complete`}>
          {completeness}% complete
        </span>
      </nav>

      {Boolean(busy) && slowWake && (
        <p className="mb-4 rounded-xl border border-[#E4CFFD] bg-[#F5EEFE] px-4 py-2.5 text-xs font-medium text-[#5B21B6]" role="status">
          Analyzing document (first request may take ~30s while the server wakes up)…
        </p>
      )}

      {error && <p className="error-note mb-4" role="alert">{error}</p>}

      <section aria-labelledby="profile-step-title" className="profile-wizard-card">
        <div className="profile-step-content">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5 border-b border-[#E3E3E3] pb-4">
            <div>
              <p className="eyebrow">Step {step + 1} of 5</p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1F1F1F]" id="profile-step-title">
                {STEPS[step]}
              </h2>
            </div>
            <span className="pill pill-accent">Local Browser Draft</span>
          </div>

          {step === 0 && (
            <div className="profile-form-grid">
              <TextField autoComplete="name" label="Full Name" missing={missingKeys.has("personal.fullName")} onChange={(value) => setPersonal("fullName", value)} value={draft.personal.fullName} />
              <TextField label="Headline" onChange={(value) => setPersonal("headline", value)} placeholder="e.g. Backend engineer focused on TypeScript APIs" value={draft.personal.headline} />
              <div className="age-field">
                <TextField label="Date of Birth" missing={missingKeys.has("personal.dateOfBirth")} onChange={(value) => setPersonal("dateOfBirth", value)} type="date" value={draft.personal.dateOfBirth} />
                {draft.personal.dateOfBirth && <span className="age-pill">Age {calculateAge(draft.personal.dateOfBirth) ?? "—"}</span>}
              </div>
              <TextField autoComplete="email" label="Email" missing={missingKeys.has("personal.email")} onChange={(value) => setPersonal("email", value)} type="email" value={draft.personal.email} />
              <TextField autoComplete="tel" label="Phone" missing={missingKeys.has("personal.phone")} onChange={(value) => setPersonal("phone", value)} type="tel" value={draft.personal.phone} />
              <TextField autoComplete="address-level2" label="Current Location" missing={missingKeys.has("personal.location")} onChange={(value) => setPersonal("location", value)} placeholder="City, Country" value={draft.personal.location} />
              <TextField label="Nationality" onChange={(value) => setPersonal("nationality", value)} value={draft.personal.nationality} />
              <TextField label="Work Authorization" onChange={(value) => setPersonal("workAuthorization", value)} placeholder="e.g. Authorized to work in India" value={draft.personal.workAuthorization} />
              <TextField label="Languages" onChange={(value) => setPersonal("languages", splitList(value))} placeholder="English, Hindi" value={draft.personal.languages.join(", ")} />
              <TextField label="Portfolio URL" onChange={(value) => setPersonal("portfolioUrl", value)} placeholder="https://your-site.example" type="url" value={draft.personal.portfolioUrl} />
            </div>
          )}

          {step === 1 && (
            <div className="profile-form-grid">
              <SelectField label="Working Status" missing={missingKeys.has("workingStatus.status")} onChange={(value) => setWorking("status", value as WorkingStatusType | "")} options={WORKING_STATUSES} value={draft.workingStatus.status} />
              <TextField label="Current Role" onChange={(value) => setWorking("currentRole", value)} value={draft.workingStatus.currentRole} />
              <TextField label="Current Organization / College" onChange={(value) => setWorking("currentOrganization", value)} value={draft.workingStatus.currentOrganization} />
              <TextField label="Total Experience (years)" onChange={(value) => setWorking("totalExperienceYears", value === "" ? null : Number(value))} type="number" value={draft.workingStatus.totalExperienceYears?.toString() ?? ""} />
              <TextField label="Notice Period" onChange={(value) => setWorking("noticePeriod", value)} placeholder="e.g. 30 days or Immediate" value={draft.workingStatus.noticePeriod} />
              <SelectField label="Preferred Work Mode" onChange={(value) => setWorking("workMode", value as WorkModeType | "")} options={WORK_MODES} value={draft.workingStatus.workMode} />
              <div className="role-autocomplete">
                <TextField
                  label="Target Dream Role"
                  missing={missingKeys.has("workingStatus.targetDreamRole")}
                  onChange={(value) => {
                    setWorking("targetDreamRole", value);
                    setShowRoleSuggestions(true);
                  }}
                  onFocus={() => setShowRoleSuggestions(true)}
                  placeholder="e.g. Backend Developer"
                  value={draft.workingStatus.targetDreamRole}
                />
                {showRoleSuggestions && roleSuggestions.length > 0 && (
                  <ul className="role-suggestion-list">
                    {roleSuggestions.slice(0, 5).map((role) => (
                      <li key={role}>
                        <button
                          onClick={() => {
                            setWorking("targetDreamRole", role);
                            setRoleSuggestions([]);
                            setShowRoleSuggestions(false);
                          }}
                          type="button"
                        >
                          {role}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <TextField label="Expected Compensation (optional)" onChange={(value) => setWorking("expectedCompensation", value)} value={draft.workingStatus.expectedCompensation} />
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-5">
              <TextAreaField
                label="Professional Summary"
                missing={missingKeys.has("summary")}
                onChange={(value) => persist({ ...draft, summary: value })}
                placeholder="Describe your focus, technical strengths, and verifiable accomplishments."
                rows={6}
                value={draft.summary}
              />
              <div className="field-label">
                <span className="field-label-row">
                  Canonical Skills
                  {missingKeys.has("skills") && <small className="missing-label">Missing</small>}
                </span>
                <div className={`skill-editor ${missingKeys.has("skills") ? "field-invalid" : ""}`}>
                  <div className="skill-chip-list">
                    {draft.skills.map((skill) => (
                      <span className="skill-chip" key={skill}>
                        {skill}
                        <button
                          aria-label={`Remove ${skill}`}
                          onClick={() => persist({ ...draft, skills: draft.skills.filter((item) => item !== skill) })}
                          type="button"
                        >
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <input
                    aria-label="Add a skill"
                    className="skill-input"
                    onChange={(event) => setSkillInput(event.target.value)}
                    onKeyDown={addSkill}
                    placeholder="Type a skill and press Enter"
                    value={skillInput}
                  />
                </div>
                <small className="field-hint">Add one skill at a time. Press Enter or comma to add a tag.</small>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="background-editor">
              <div aria-label="Background sections" className="background-tabs" role="tablist">
                {(["experience", "projects", "education", "credentials"] as BackgroundTab[]).map((tab) => (
                  <button
                    aria-selected={backgroundTab === tab}
                    className={backgroundTab === tab ? "background-tab active" : "background-tab"}
                    key={tab}
                    onClick={() => setBackgroundTab(tab)}
                    role="tab"
                    type="button"
                  >
                    {tab === "credentials" ? "Certifications & Achievements" : labelFor(tab)}
                  </button>
                ))}
              </div>
              {missingKeys.has("background") && (
                <p className="rounded-lg border border-[#FDE68A] bg-[#FEF3C7] px-3 py-2 text-xs font-medium text-[#92400E]">
                  Add at least one experience, project, or education entry, or continue anyway.
                </p>
              )}
              <div className="background-list">
                {backgroundEntries.length ? (
                  backgroundEntries.map((entry) => (
                    <article className="background-row" key={`${entry.kind}-${entry.id}`}>
                      <div>
                        <strong>{entry.label}</strong>
                        <small>{entry.detail || "Details not added yet"}</small>
                      </div>
                      <div className="background-row-actions">
                        <button
                          aria-label={`Edit ${entry.label}`}
                          className="icon-button"
                          onClick={() => setEditingEntry({ kind: entry.kind, id: entry.id, isNew: false })}
                          type="button"
                        >
                          <PencilLine size={15} />
                        </button>
                        <button
                          aria-label={`Remove ${entry.label}`}
                          className="icon-button danger-icon"
                          onClick={() => removeEntry(entry.kind, entry.id)}
                          type="button"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    </article>
                  ))
                ) : (
                  <p className="py-3 text-sm text-[#4D4B4B]">
                    No entries in {backgroundTab === "credentials" ? "this section" : backgroundTab} yet.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {backgroundTab === "credentials" ? (
                  <>
                    <button className="button" onClick={() => addEntry("certifications")} type="button">
                      <Plus size={15} /> Add Certification
                    </button>
                    <button className="button" onClick={() => addEntry("achievements")} type="button">
                      <Plus size={15} /> Add Achievement
                    </button>
                  </>
                ) : (
                  <button className="button" onClick={() => addEntry(backgroundTab)} type="button">
                    <Plus size={15} /> Add {backgroundTab === "experience" ? "Experience" : backgroundTab === "projects" ? "Project" : "Education"}
                  </button>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="grid gap-5">
              {missingFields.length > 0 && (
                <div className="review-missing">
                  <strong>
                    {missingFields.length} item{missingFields.length === 1 ? "" : "s"} still need attention
                  </strong>
                  <ul>
                    {missingFields.map((item) => (
                      <li className={pendingKeys.includes(item.key) ? "font-semibold" : ""} key={item.key}>
                        <span>
                          {item.label}
                          {pendingKeys.includes(item.key) ? " · Pending" : ""}
                        </span>
                        <button onClick={() => chooseStep(item.step)} type="button">
                          Jump to fix
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="review-groups">
                <ReviewGroup title="Personal">
                  <p>
                    {draft.personal.fullName || "Name not provided"}
                    {draft.personal.headline ? ` · ${draft.personal.headline}` : ""}
                  </p>
                  <small>{[draft.personal.email, draft.personal.phone, draft.personal.location].filter(Boolean).join(" · ") || "Contact details not added"}</small>
                </ReviewGroup>
                <ReviewGroup title="Working Status">
                  <p>{draft.workingStatus.targetDreamRole || "Target role not selected"}</p>
                  <small>{[draft.workingStatus.status && labelFor(draft.workingStatus.status), draft.workingStatus.currentRole, draft.workingStatus.currentOrganization].filter(Boolean).join(" · ") || "Career details not added"}</small>
                </ReviewGroup>
                <ReviewGroup title="Summary & Skills">
                  <p>{draft.summary || "Professional summary not added"}</p>
                  <small>{draft.skills.length ? draft.skills.join(" · ") : "No skills added"}</small>
                </ReviewGroup>
                <ReviewGroup title="Background">
                  <p>
                    {draft.experience.length} experience · {draft.projects.length} projects · {draft.education.length} education ·{" "}
                    {draft.certifications.length + draft.achievements.length} credentials
                  </p>
                  <small>{draft.certifications.map((item) => item.name).filter(Boolean).join(" · ") || "No certifications or achievements added"}</small>
                </ReviewGroup>
              </div>
            </div>
          )}
        </div>

        {warningFields.length > 0 && step < 4 && (
          <div className="step-warning" role="status">
            <p>
              <strong>Missing in this step:</strong> {warningFields.map((item) => item.label).join(", ")}
            </p>
            <span>Fill these details now, or keep them pending for your final review.</span>
            <button className="button" onClick={continueAnyway} type="button">
              Continue Anyway <ArrowRight size={14} />
            </button>
          </div>
        )}

        <footer className="profile-wizard-footer">
          <button
            className="button"
            disabled={step === 0 || Boolean(busy)}
            onClick={() => chooseStep((step - 1) as StepIndex)}
            type="button"
          >
            <ArrowLeft size={15} /> Previous
          </button>
          {step < 4 ? (
            <button className="button button-primary" disabled={Boolean(busy)} onClick={continueFromStep} type="button">
              Next <ArrowRight size={15} />
            </button>
          ) : (
            <button className="button button-primary" disabled={Boolean(busy)} onClick={() => void completeProfile()} type="button">
              {busy === "sync" ? <LoaderCircle className="animate-spin" size={16} /> : null}
              Complete Profile &amp; Enter Home <ArrowRight size={15} />
            </button>
          )}
        </footer>
      </section>

      {editingEntry && (
        <BackgroundEntryModal
          draft={draft}
          entry={editingEntry}
          onAchievement={updateAchievement}
          onCancel={cancelEntryEdit}
          onCertification={updateCertification}
          onEducation={updateEducation}
          onExperience={updateExperience}
          onProject={updateProject}
          onSave={() => setEditingEntry(null)}
        />
      )}
    </main>
  );
}

function BackgroundEntryModal({
  draft,
  entry,
  onCancel,
  onSave,
  onExperience,
  onProject,
  onEducation,
  onCertification,
  onAchievement,
}: {
  draft: UserCareerProfile;
  entry: NonNullable<EditingEntry>;
  onCancel: () => void;
  onSave: () => void;
  onExperience: (id: string, patch: Partial<UserCareerProfile["experience"][number]>) => void;
  onProject: (id: string, patch: Partial<UserCareerProfile["projects"][number]>) => void;
  onEducation: (id: string, patch: Partial<UserCareerProfile["education"][number]>) => void;
  onCertification: (id: string, patch: Partial<UserCareerProfile["certifications"][number]>) => void;
  onAchievement: (id: string, patch: Partial<UserCareerProfile["achievements"][number]>) => void;
}) {
  const experience = draft.experience.find((item) => item.id === entry.id);
  const project = draft.projects.find((item) => item.id === entry.id);
  const education = draft.education.find((item) => item.id === entry.id);
  const certification = draft.certifications.find((item) => item.id === entry.id);
  const achievement = draft.achievements.find((item) => item.id === entry.id);
  const title =
    entry.kind === "experience"
      ? "Experience"
      : entry.kind === "projects"
        ? "Project"
        : entry.kind === "education"
          ? "Education"
          : entry.kind === "certifications"
            ? "Certification"
            : "Achievement";

  return (
    <div
      className="entry-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section aria-labelledby="entry-modal-title" aria-modal="true" className="entry-modal" role="dialog">
        <header>
          <div>
            <p className="eyebrow">Profile background</p>
            <h2 id="entry-modal-title">{entry.isNew ? `Add ${title}` : `Edit ${title}`}</h2>
          </div>
          <button aria-label="Close dialog" className="icon-button" onClick={onCancel} type="button">
            <X size={17} />
          </button>
        </header>

        {experience && (
          <div className="entry-modal-fields">
            <TextField label="Role" onChange={(value) => onExperience(entry.id, { role: value })} value={experience.role} />
            <TextField label="Organization" onChange={(value) => onExperience(entry.id, { organization: value })} value={experience.organization} />
            <TextField label="Location" onChange={(value) => onExperience(entry.id, { location: value })} value={experience.location} />
            <TextField label="Start Date" onChange={(value) => onExperience(entry.id, { startDate: value })} value={experience.startDate} />
            <TextField label="End Date" onChange={(value) => onExperience(entry.id, { endDate: value })} value={experience.endDate} />
            <label className="flex items-center gap-2 text-xs font-semibold text-[#4D4B4B]">
              <input
                checked={experience.current}
                className="accent-[#7C3AED]"
                onChange={(event) => onExperience(entry.id, { current: event.target.checked })}
                type="checkbox"
              />
              Current role
            </label>
            <TextAreaField
              label="Impact bullets (one per line)"
              onChange={(value) => onExperience(entry.id, { bullets: value.split("\n").map((item) => item.trim()).filter(Boolean) })}
              rows={4}
              value={experience.bullets.join("\n")}
            />
          </div>
        )}

        {project && (
          <div className="entry-modal-fields">
            <TextField label="Project Name" onChange={(value) => onProject(entry.id, { name: value })} value={project.name} />
            <TextField label="Role" onChange={(value) => onProject(entry.id, { role: value })} value={project.role} />
            <TextField label="Tech Stack" onChange={(value) => onProject(entry.id, { techStack: splitList(value) })} value={project.techStack.join(", ")} />
            <TextField label="Project Link" onChange={(value) => onProject(entry.id, { link: value })} value={project.link} />
            <TextAreaField
              label="Highlights (one per line)"
              onChange={(value) => onProject(entry.id, { bullets: value.split("\n").map((item) => item.trim()).filter(Boolean) })}
              rows={4}
              value={project.bullets.join("\n")}
            />
          </div>
        )}

        {education && (
          <div className="entry-modal-fields">
            <TextField label="Degree" onChange={(value) => onEducation(entry.id, { degree: value })} value={education.degree} />
            <TextField label="Institution" onChange={(value) => onEducation(entry.id, { institution: value })} value={education.institution} />
            <TextField label="Location" onChange={(value) => onEducation(entry.id, { location: value })} value={education.location} />
            <TextField label="Start Date" onChange={(value) => onEducation(entry.id, { startDate: value })} value={education.startDate} />
            <TextField label="End Date" onChange={(value) => onEducation(entry.id, { endDate: value })} value={education.endDate} />
            <TextField label="Score" onChange={(value) => onEducation(entry.id, { score: value })} value={education.score} />
            <TextField label="Coursework" onChange={(value) => onEducation(entry.id, { coursework: splitList(value) })} value={education.coursework.join(", ")} />
          </div>
        )}

        {certification && (
          <div className="entry-modal-fields">
            <TextField label="Certification" onChange={(value) => onCertification(entry.id, { name: value })} value={certification.name} />
            <TextField label="Issuer" onChange={(value) => onCertification(entry.id, { issuer: value })} value={certification.issuer} />
            <TextField label="Date" onChange={(value) => onCertification(entry.id, { date: value })} value={certification.date} />
            <TextField label="Credential ID" onChange={(value) => onCertification(entry.id, { credentialId: value })} value={certification.credentialId} />
          </div>
        )}

        {achievement && (
          <div className="entry-modal-fields">
            <TextField label="Title" onChange={(value) => onAchievement(entry.id, { title: value })} value={achievement.title} />
            <TextField label="Organizer" onChange={(value) => onAchievement(entry.id, { organizer: value })} value={achievement.organizer} />
            <TextField label="Date" onChange={(value) => onAchievement(entry.id, { date: value })} value={achievement.date} />
            <SelectField
              label="Category"
              onChange={(value) => onAchievement(entry.id, { category: value as UserCareerProfile["achievements"][number]["category"] })}
              options={["hackathon", "award", "publication", "milestone", "other"]}
              value={achievement.category}
            />
            <TextAreaField label="Description" onChange={(value) => onAchievement(entry.id, { description: value })} rows={3} value={achievement.description} />
          </div>
        )}

        <footer>
          <button className="button" onClick={onCancel} type="button">
            Cancel
          </button>
          <button className="button button-primary" onClick={onSave} type="button">
            Save Entry
          </button>
        </footer>
      </section>
    </div>
  );
}
