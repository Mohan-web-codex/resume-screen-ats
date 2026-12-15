"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import type { UserCareerProfile, WorkingStatusType } from "@resume-screening/shared/types";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  FileUp,
  LoaderCircle,
  Lock,
  UserRound,
  X,
} from "lucide-react";
import {
  enrichProfileFromFile,
  safeErrorMessage,
  saveProfileVault,
} from "@/lib/apiClient";
import { getStoredProfilePinHash, useCareerProfile } from "@/lib/profileStore";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "@/lib/uploadLimits";
import { useToast } from "@/components/layout/ToastProvider";

type OnboardingStatusChoice = "student" | "working_professional" | "recent_graduate" | "freelancer";
type EntryMode = "autofill" | "manual";

const STATUS_OPTIONS: Array<{
  id: OnboardingStatusChoice;
  label: string;
  mappedStatus: WorkingStatusType;
}> = [
  { id: "student", label: "Student", mappedStatus: "student_fresher" },
  { id: "working_professional", label: "Working Professional", mappedStatus: "employed_fulltime" },
  { id: "recent_graduate", label: "Recent Graduate", mappedStatus: "actively_looking" },
  { id: "freelancer", label: "Freelancer / Career Switcher", mappedStatus: "freelance" },
];

function createEmptyProfile(): UserCareerProfile {
  return {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "00000000-0000-4000-8000-000000000001",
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
      photoUrl: "",
    },
    workingStatus: {
      status: "student_fresher",
      currentRole: "",
      currentOrganization: "",
      totalExperienceYears: 0,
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

function mapStatusToChoice(status: WorkingStatusType | ""): OnboardingStatusChoice {
  if (status === "student_fresher" || status === "internship") return "student";
  if (status === "employed_fulltime" || status === "employed_parttime") return "working_professional";
  if (status === "actively_looking") return "recent_graduate";
  if (status === "freelance" || status === "career_break") return "freelancer";
  return "student";
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/u).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function calculateAgeFromDob(dob: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(dob)) return null;
  const [y, m, d] = dob.split("-").map(Number);
  const birth = new Date(Date.UTC(y, m - 1, d));
  if (birth.getUTCFullYear() !== y || birth.getUTCMonth() !== m - 1 || birth.getUTCDate() !== d) return null;
  const today = new Date();
  let age = today.getUTCFullYear() - y;
  if (today.getUTCMonth() < m - 1 || (today.getUTCMonth() === m - 1 && today.getUTCDate() < d)) age -= 1;
  return age >= 0 && age <= 120 ? age : null;
}

async function resizeAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported image format."));
      img.onload = () => {
        const size = 180;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas not supported."));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function QuickProfileOnboarding() {
  const router = useRouter();
  const career = useCareerProfile();
  const { toast } = useToast();

  const resumeInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [entryMode, setEntryMode] = useState<EntryMode>("manual");
  const [step, setStep] = useState<1 | 2>(1);

  const [draft, setDraft] = useState<UserCareerProfile>(createEmptyProfile);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [statusChoice, setStatusChoice] = useState<OnboardingStatusChoice>("student");
  const [degreeField, setDegreeField] = useState("");
  const [institutionField, setInstitutionField] = useState("");
  const [graduationYearField, setGraduationYearField] = useState("");

  const [dragOver, setDragOver] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifiedSummary, setVerifiedSummary] = useState("");
  const [inlineError, setInlineError] = useState("");
  const [savingTarget, setSavingTarget] = useState<"dashboard" | "creator" | null>(null);
  const [unlockPin, setUnlockPin] = useState("");
  const [unlockError, setUnlockError] = useState("");

  useEffect(() => {
    if (!career.loaded || !career.profile) return;
    const p = career.profile;
    setDraft(p);
    const split = splitFullName(p.personal.fullName);
    setFirstName(split.firstName);
    setLastName(split.lastName);
    setStatusChoice(mapStatusToChoice(p.workingStatus.status));
    setDegreeField(p.education[0]?.degree ?? "");
    setInstitutionField(p.education[0]?.institution ?? "");
    setGraduationYearField(p.education[0]?.endDate ?? "");
  }, [career.loaded, career.profile?.id]);

  const age = useMemo(() => calculateAgeFromDob(draft.personal.dateOfBirth), [draft.personal.dateOfBirth]);
  const isStudent = statusChoice === "student";

  const liveProfile = useMemo<UserCareerProfile>(() => {
    const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
    const mappedStatus = STATUS_OPTIONS.find((item) => item.id === statusChoice)?.mappedStatus ?? "student_fresher";
    const primaryEdu = draft.education[0] ?? {
      id: "edu-1",
      degree: "",
      institution: "",
      location: "",
      startDate: "",
      endDate: "",
      score: "",
      coursework: [],
    };
    const updatedEdu = (degreeField.trim() || institutionField.trim() || graduationYearField.trim())
      ? [
        {
          ...primaryEdu,
          degree: degreeField.trim(),
          institution: institutionField.trim(),
          endDate: graduationYearField.trim(),
        },
        ...draft.education.slice(1),
      ]
      : draft.education;

    return {
      ...draft,
      personal: {
        ...draft.personal,
        fullName,
        age,
      },
      workingStatus: {
        ...draft.workingStatus,
        status: mappedStatus,
        totalExperienceYears: isStudent
          ? (draft.workingStatus.totalExperienceYears ?? 0)
          : (draft.workingStatus.totalExperienceYears ?? 1),
      },
      education: updatedEdu,
      updatedAt: new Date().toISOString(),
    };
  }, [age, degreeField, draft, firstName, graduationYearField, institutionField, isStudent, lastName, statusChoice]);

  async function handleResumeFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(?:pdf|docx|doc|png|jpe?g|webp)$/iu.test(file.name)) {
      setInlineError("Please choose a PDF, DOCX, PNG, JPG, JPEG, or WEBP file.");
      return;
    }
    if (file.size === 0 || file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
      setInlineError(`File must be non-empty and under ${MAX_DOCUMENT_UPLOAD_LABEL}.`);
      return;
    }
    setVerifying(true);
    setInlineError("");
    setVerifiedSummary("");
    try {
      const result = await enrichProfileFromFile(file, "create");
      const p = result.profile;
      const split = splitFullName(p.personal.fullName);
      setDraft({ ...p, personal: { ...p.personal, photoUrl: draft.personal.photoUrl || "" } });
      setFirstName(split.firstName);
      setLastName(split.lastName);
      setStatusChoice(mapStatusToChoice(p.workingStatus.status));
      setDegreeField(p.education[0]?.degree ?? "");
      setInstitutionField(p.education[0]?.institution ?? "");
      setGraduationYearField(p.education[0]?.endDate ?? "");
      setVerifiedSummary(`Verified "${file.name}" and auto-filled ${result.extractedFields.length} fields.`);
      setEntryMode("manual");
      setStep(1);
      toast("Resume verified and profile auto-filled.", "success");
    } catch (cause) {
      setInlineError(safeErrorMessage(cause, "Could not verify this file as a resume."));
    } finally {
      setVerifying(false);
    }
  }

  function handleResumeInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    void handleResumeFile(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    void handleResumeFile(event.dataTransfer.files[0]);
  }

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/^image\/(?:png|jpeg|jpg|webp)$/iu.test(file.type)) {
      setInlineError("Select a PNG, JPG, or WEBP photo.");
      return;
    }
    try {
      const dataUrl = await resizeAvatarToDataUrl(file);
      setDraft((prev) => ({
        ...prev,
        personal: { ...prev.personal, photoUrl: dataUrl },
      }));
    } catch (cause) {
      setInlineError(safeErrorMessage(cause, "Could not load photo."));
    }
  }

  function handleNextStep() {
    setInlineError("");
    if (!firstName.trim()) {
      setInlineError("Please enter your first name to continue.");
      return;
    }
    if (!draft.personal.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(draft.personal.email.trim())) {
      setInlineError("Please enter a valid email address.");
      return;
    }
    setStep(2);
  }

  async function handlePersistAndNavigate(target: "dashboard" | "creator") {
    setInlineError("");
    if (!firstName.trim() || !draft.personal.email.trim()) {
      setStep(1);
      setInlineError("Please complete your name and email before saving.");
      return;
    }
    setSavingTarget(target);
    try {
      career.saveProfile(liveProfile, true);
      const pinHash = getStoredProfilePinHash() ?? undefined;
      await saveProfileVault(liveProfile, pinHash).catch(() => undefined);
      toast("Profile saved.", "success");
      router.push(target === "creator" ? "/resume-creator" : "/dashboard");
    } catch (cause) {
      setInlineError(safeErrorMessage(cause, "Could not save your profile."));
    } finally {
      setSavingTarget(null);
    }
  }

  async function handleUnlock(event: FormEvent) {
    event.preventDefault();
    setUnlockError("");
    try {
      await career.unlock(unlockPin);
      setUnlockPin("");
      toast("Career profile unlocked.", "success");
    } catch (cause) {
      setUnlockError(safeErrorMessage(cause, "Incorrect PIN."));
    }
  }

  if (career.loaded && career.profile && career.isLocked) {
    return (
      <div
        className="flex min-h-[calc(100vh-72px)] items-center justify-center px-4 py-12"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(10, 102, 194, 0.10), transparent 70%), linear-gradient(180deg, #F8FAFC 0%, #EEF4FB 100%)",
        }}
      >
        <form className="glass-surface w-full max-w-[420px] rounded-2xl p-6" onSubmit={handleUnlock}>
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#EFF6FF] text-[#0A66C2]">
              <Lock size={18} />
            </span>
            <div>
              <h1 className="text-lg font-bold text-[#111827]">Unlock Your Profile</h1>
              <p className="text-xs text-[#4B5563]">Enter your 4–6 digit PIN to continue.</p>
            </div>
          </div>
          <input
            autoFocus
            className="mt-5 w-full rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-sm tracking-widest text-[#111827]"
            inputMode="numeric"
            maxLength={6}
            onChange={(e) => setUnlockPin(e.target.value)}
            placeholder="Enter PIN"
            type="password"
            value={unlockPin}
          />
          {unlockError && <p className="mt-2 text-xs font-medium text-[#DC2626]">{unlockError}</p>}
          <button
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#0A66C2] px-6 text-sm font-semibold text-white hover:bg-[#004182]"
            type="submit"
          >
            Unlock Profile
          </button>
        </form>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-[calc(100vh-72px)] items-center justify-center px-4 py-10 sm:py-14"
      style={{
        background:
          "radial-gradient(ellipse 75% 55% at 50% 0%, rgba(10, 102, 194, 0.09), transparent 70%), linear-gradient(180deg, #F8FAFC 0%, #EEF4FB 100%)",
      }}
    >
      <div className="glass-surface w-full max-w-[540px] rounded-2xl p-6 sm:p-8">
        {/* Card Header */}
        <div className="text-center">
          <h1 className="text-xl font-bold tracking-tight text-[#111827] sm:text-2xl">
            Set up your career profile
          </h1>
          <p className="mt-1 text-xs text-[#4B5563] sm:text-sm">
            Auto-fill from a verified resume or complete two quick steps.
          </p>
        </div>

        {/* Top Segmented Action Bar */}
        <div
          aria-label="Profile entry method"
          className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1"
          role="tablist"
        >
          <button
            aria-selected={entryMode === "autofill"}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all ${
              entryMode === "autofill"
                ? "bg-white text-[#0A66C2] shadow-sm"
                : "text-[#4B5563] hover:text-[#111827]"
            }`}
            onClick={() => setEntryMode("autofill")}
            role="tab"
            type="button"
          >
            <FileUp size={14} />
            <span>Upload Resume &amp; Auto-Fill</span>
          </button>
          <button
            aria-selected={entryMode === "manual"}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all ${
              entryMode === "manual"
                ? "bg-white text-[#111827] shadow-sm"
                : "text-[#4B5563] hover:text-[#111827]"
            }`}
            onClick={() => setEntryMode("manual")}
            role="tab"
            type="button"
          >
            <span>Manual Fill</span>
          </button>
        </div>

        <input
          accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.webp"
          className="sr-only"
          onChange={handleResumeInputChange}
          ref={resumeInputRef}
          type="file"
        />

        {/* Compact Dismissible Inline Error Banner */}
        {inlineError && (
          <div
            className="mt-4 flex items-start justify-between gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
            role="alert"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 shrink-0" size={14} />
              <span>{inlineError}</span>
            </div>
            <button
              aria-label="Dismiss message"
              className="shrink-0 rounded p-0.5 text-[#991B1B] hover:bg-[#FEE2E2]"
              onClick={() => setInlineError("")}
              type="button"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {verifiedSummary && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#065F46]">
            <CheckCircle2 className="mt-0.5 shrink-0" size={14} />
            <span>{verifiedSummary}</span>
          </div>
        )}

        {/* Auto-Fill Upload Panel */}
        {entryMode === "autofill" ? (
          <div className="mt-5">
            <div
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-8 text-center transition-colors ${
                dragOver
                  ? "border-[#0A66C2] bg-[#EFF6FF]"
                  : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#0A66C2]"
              }`}
              onClick={() => resumeInputRef.current?.click()}
              onDragEnter={(e) => {
                if (Array.from(e.dataTransfer.types).includes("Files")) setDragOver(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false);
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  resumeInputRef.current?.click();
                }
              }}
            >
              {verifying ? (
                <LoaderCircle className="animate-spin text-[#0A66C2]" size={28} />
              ) : (
                <FileUp className="text-[#0A66C2]" size={28} />
              )}
              <p className="mt-3 text-sm font-semibold text-[#111827]">
                {verifying ? "Verifying resume authenticity…" : "Drop your resume or click to browse"}
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                PDF, DOCX, PNG, JPG, or WEBP up to {MAX_DOCUMENT_UPLOAD_LABEL}
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs text-[#6B7280]">
              <span>Non-resume documents are blocked automatically.</span>
              <button
                className="font-semibold text-[#0A66C2] hover:underline"
                onClick={() => setEntryMode("manual")}
                type="button"
              >
                Fill manually instead
              </button>
            </div>
          </div>
        ) : (
          /* Manual Fill: Clean 2-Step Flow */
          <div className="mt-5">
            {/* Compact Step Indicator */}
            <div className="mb-5 flex items-center justify-between border-b border-[#E2E8F0] pb-3 text-xs">
              <span className="font-semibold text-[#111827]">
                Step {step} of 2 — {step === 1 ? "Identity & Status" : "Academic & Career Context"}
              </span>
              <div className="flex items-center gap-1.5">
                <span className={`h-1.5 w-6 rounded-full ${step === 1 ? "bg-[#0A66C2]" : "bg-[#057642]"}`} />
                <span className={`h-1.5 w-6 rounded-full ${step === 2 ? "bg-[#0A66C2]" : "bg-[#E2E8F0]"}`} />
              </div>
            </div>

            {step === 1 ? (
              <div className="grid gap-4">
                {/* Circular Photo Upload */}
                <div className="flex items-center gap-4">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border border-[#CBD5E1] bg-[#F8FAFC]">
                    {draft.personal.photoUrl ? (
                      <img alt="Profile preview" className="h-full w-full object-cover" src={draft.personal.photoUrl} />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-[#94A3B8]">
                        <UserRound size={22} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <input
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={handlePhotoChange}
                      ref={photoInputRef}
                      type="file"
                    />
                    <div className="flex items-center gap-3">
                      <button
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:border-[#0A66C2]"
                        onClick={() => photoInputRef.current?.click()}
                        type="button"
                      >
                        <Camera size={13} />
                        <span>{draft.personal.photoUrl ? "Change Photo" : "Add Photo"}</span>
                      </button>
                      {draft.personal.photoUrl && (
                        <button
                          className="text-xs font-medium text-[#6B7280] hover:text-[#DC2626]"
                          onClick={() => setDraft((prev) => ({ ...prev, personal: { ...prev.personal, photoUrl: "" } }))}
                          type="button"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-[#6B7280]">Optional circular avatar for your workspace.</p>
                  </div>
                </div>

                {/* First & Last Name */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-first-name">
                      First Name <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                      id="onboard-first-name"
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Aarav"
                      value={firstName}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-last-name">
                      Last Name
                    </label>
                    <input
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                      id="onboard-last-name"
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Sharma"
                      value={lastName}
                    />
                  </div>
                </div>

                {/* Email & DOB */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-email">
                      Email ID <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                      id="onboard-email"
                      onChange={(e) => setDraft((prev) => ({ ...prev, personal: { ...prev.personal, email: e.target.value } }))}
                      placeholder="aarav@example.com"
                      type="email"
                      value={draft.personal.email}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-dob">
                        Date of Birth
                      </label>
                      {age !== null && (
                        <span className="tabular-nums text-[11px] font-semibold text-[#0A66C2]">
                          Age {age}
                        </span>
                      )}
                    </div>
                    <input
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                      id="onboard-dob"
                      max={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setDraft((prev) => ({ ...prev, personal: { ...prev.personal, dateOfBirth: e.target.value } }))}
                      type="date"
                      value={draft.personal.dateOfBirth}
                    />
                  </div>
                </div>

                {/* Current Status */}
                <div>
                  <label className="block text-xs font-semibold text-[#111827]">Current Status</label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {STATUS_OPTIONS.map((option) => {
                      const selected = statusChoice === option.id;
                      return (
                        <button
                          className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                            selected
                              ? "border-[#0A66C2] bg-[#EFF6FF] text-[#004182]"
                              : "border-[#E2E8F0] bg-white text-[#111827] hover:border-[#CBD5E1]"
                          }`}
                          key={option.id}
                          onClick={() => setStatusChoice(option.id)}
                          type="button"
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0A66C2] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#004182]"
                  onClick={handleNextStep}
                  type="button"
                >
                  <span>Next</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            ) : (
              /* Step 2: Conditional Academic & Career Context */
              <div className="grid gap-4">
                {isStudent ? (
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-degree">
                        Degree / Program Pursuing
                      </label>
                      <input
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                        id="onboard-degree"
                        onChange={(e) => setDegreeField(e.target.value)}
                        placeholder="e.g. B.Tech in Computer Science"
                        value={degreeField}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-institution">
                        Institution / University
                      </label>
                      <input
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                        id="onboard-institution"
                        onChange={(e) => setInstitutionField(e.target.value)}
                        placeholder="e.g. NIT Surathkal"
                        value={institutionField}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-grad-year">
                        Expected Graduation Year
                      </label>
                      <input
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                        id="onboard-grad-year"
                        onChange={(e) => setGraduationYearField(e.target.value)}
                        placeholder="e.g. 2027"
                        value={graduationYearField}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-target-role">
                        Target Role
                      </label>
                      <input
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                        id="onboard-target-role"
                        onChange={(e) => setDraft((prev) => ({
                          ...prev,
                          workingStatus: { ...prev.workingStatus, targetDreamRole: e.target.value },
                        }))}
                        placeholder="e.g. Software Engineer Intern"
                        value={draft.workingStatus.targetDreamRole}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-city">
                        City
                      </label>
                      <input
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                        id="onboard-city"
                        onChange={(e) => setDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, location: e.target.value },
                        }))}
                        placeholder="e.g. Bengaluru"
                        value={draft.personal.location}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-highest-degree">
                        Highest Degree Completed
                      </label>
                      <input
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                        id="onboard-highest-degree"
                        onChange={(e) => setDegreeField(e.target.value)}
                        placeholder="e.g. B.E. Information Technology"
                        value={degreeField}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-grad-field">
                        Graduation Year / Field
                      </label>
                      <input
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                        id="onboard-grad-field"
                        onChange={(e) => setGraduationYearField(e.target.value)}
                        placeholder="e.g. 2022"
                        value={graduationYearField}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-current-role">
                        Current Role
                      </label>
                      <input
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                        id="onboard-current-role"
                        onChange={(e) => setDraft((prev) => ({
                          ...prev,
                          workingStatus: { ...prev.workingStatus, currentRole: e.target.value },
                        }))}
                        placeholder="e.g. Backend Engineer"
                        value={draft.workingStatus.currentRole}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-yoe">
                        Years of Experience
                      </label>
                      <input
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                        id="onboard-yoe"
                        max={60}
                        min={0}
                        onChange={(e) => setDraft((prev) => ({
                          ...prev,
                          workingStatus: {
                            ...prev.workingStatus,
                            totalExperienceYears: e.target.value === "" ? null : Number(e.target.value),
                          },
                        }))}
                        placeholder="e.g. 3"
                        type="number"
                        value={draft.workingStatus.totalExperienceYears ?? ""}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-pro-location">
                        Current Location
                      </label>
                      <input
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                        id="onboard-pro-location"
                        onChange={(e) => setDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, location: e.target.value },
                        }))}
                        placeholder="e.g. Austin, TX"
                        value={draft.personal.location}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111827]" htmlFor="onboard-linkedin">
                        Portfolio / LinkedIn URL
                      </label>
                      <input
                        className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#111827]"
                        id="onboard-linkedin"
                        onChange={(e) => setDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, portfolioUrl: e.target.value },
                        }))}
                        placeholder="https://linkedin.com/in/..."
                        value={draft.personal.portfolioUrl}
                      />
                    </div>
                  </div>
                )}

                <div className="mt-2 flex items-center gap-3">
                  <button
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-5 py-2.5 text-sm font-semibold text-[#111827] hover:bg-[#F8FAFC]"
                    onClick={() => setStep(1)}
                    type="button"
                  >
                    <ArrowLeft size={15} />
                    <span>Back</span>
                  </button>
                  <button
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#0A66C2] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#004182] disabled:opacity-60"
                    disabled={savingTarget !== null}
                    onClick={() => void handlePersistAndNavigate("dashboard")}
                    type="button"
                  >
                    {savingTarget === "dashboard" && <LoaderCircle className="animate-spin" size={16} />}
                    <span>Save &amp; Go to Dashboard</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-xs text-[#6B7280]">
                  <button
                    className="font-semibold text-[#0A66C2] hover:underline"
                    onClick={() => setEntryMode("autofill")}
                    type="button"
                  >
                    Upload Resume
                  </button>
                  <span>·</span>
                  <button
                    className="font-semibold text-[#0A66C2] hover:underline"
                    disabled={savingTarget !== null}
                    onClick={() => void handlePersistAndNavigate("creator")}
                    type="button"
                  >
                    Open 5-Stage Resume Creator
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
