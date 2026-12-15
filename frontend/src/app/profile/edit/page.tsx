"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import type { UserCareerProfile, WorkingStatusType } from "@resume-screening/shared/types";
import {
  ArrowLeft,
  Camera,
  Check,
  LoaderCircle,
  Plus,
  Save,
  UserRound,
  X,
} from "lucide-react";
import { safeErrorMessage, saveProfileVault } from "@/lib/apiClient";
import { profileCompleteness } from "@/lib/profileCompleteness";
import { getStoredProfilePinHash, useCareerProfile } from "@/lib/profileStore";
import { ProfileSkeleton } from "@/components/ui/SkeletonLoaders";
import { useToast } from "@/components/layout/ToastProvider";

type StatusChoice = "student" | "working_professional" | "recent_graduate" | "freelancer";

const STATUS_OPTIONS: Array<{ id: StatusChoice; label: string; mappedStatus: WorkingStatusType }> = [
  { id: "student", label: "Student", mappedStatus: "student_fresher" },
  { id: "working_professional", label: "Working Professional", mappedStatus: "employed_fulltime" },
  { id: "recent_graduate", label: "Recent Graduate", mappedStatus: "actively_looking" },
  { id: "freelancer", label: "Freelancer / Career Switcher", mappedStatus: "freelance" },
];

function mapStatusToChoice(status: WorkingStatusType | ""): StatusChoice {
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

export default function EditProfilePage() {
  const router = useRouter();
  const career = useCareerProfile();
  const { toast } = useToast();
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [draft, setDraft] = useState<UserCareerProfile | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [statusChoice, setStatusChoice] = useState<StatusChoice>("student");
  const [degreeField, setDegreeField] = useState("");
  const [institutionField, setInstitutionField] = useState("");
  const [graduationYearField, setGraduationYearField] = useState("");
  const [newSkill, setNewSkill] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!career.loaded) return;
    if (!career.profile) {
      router.replace("/profile");
      return;
    }
    const p = career.profile;
    setDraft(p);
    const split = splitFullName(p.personal.fullName);
    setFirstName(split.firstName);
    setLastName(split.lastName);
    setStatusChoice(mapStatusToChoice(p.workingStatus.status));
    setDegreeField(p.education[0]?.degree ?? "");
    setInstitutionField(p.education[0]?.institution ?? "");
    setGraduationYearField(p.education[0]?.endDate ?? "");
  }, [career.loaded, career.profile?.id, router]);

  const age = useMemo(
    () => (draft ? calculateAgeFromDob(draft.personal.dateOfBirth) : null),
    [draft?.personal.dateOfBirth],
  );
  const isStudent = statusChoice === "student";

  const updatedProfile = useMemo<UserCareerProfile | null>(() => {
    if (!draft) return null;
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
    const updatedEdu =
      degreeField.trim() || institutionField.trim() || graduationYearField.trim()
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
      },
      education: updatedEdu,
      updatedAt: new Date().toISOString(),
    };
  }, [age, degreeField, draft, firstName, graduationYearField, institutionField, lastName, statusChoice]);

  const completeness = useMemo(
    () => (updatedProfile ? profileCompleteness(updatedProfile) : 0),
    [updatedProfile],
  );

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !draft) return;
    if (!/^image\/(?:png|jpeg|jpg|webp)$/iu.test(file.type)) {
      toast("Select a PNG, JPG, or WEBP photo.", "error");
      return;
    }
    try {
      const dataUrl = await resizeAvatarToDataUrl(file);
      setDraft({ ...draft, personal: { ...draft.personal, photoUrl: dataUrl } });
      toast("Profile photo updated.", "success");
    } catch (cause) {
      toast(safeErrorMessage(cause, "Could not load photo."), "error");
    }
  }

  function addSkill() {
    if (!draft) return;
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    if (!draft.skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setDraft({ ...draft, skills: [...draft.skills, trimmed] });
    }
    setNewSkill("");
  }

  async function handleSave() {
    if (!updatedProfile) return;
    setError("");
    if (!firstName.trim()) {
      setError("First name is required.");
      return;
    }
    if (!updatedProfile.personal.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(updatedProfile.personal.email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    setSaving(true);
    try {
      career.saveProfile(updatedProfile, true);
      const pinHash = getStoredProfilePinHash() ?? undefined;
      await saveProfileVault(updatedProfile, pinHash).catch(() => undefined);
      toast("Profile changes saved.", "success");
    } catch (cause) {
      setError(safeErrorMessage(cause, "Could not save profile changes."));
    } finally {
      setSaving(false);
    }
  }

  if (!draft) return <ProfileSkeleton />;

  return (
    <main className="mx-auto w-[min(920px,calc(100%-32px))] py-8 pb-16">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-5">
        <div>
          <Link className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A66C2] hover:underline" href="/dashboard">
            <ArrowLeft size={14} />
            <span>Back to Dashboard</span>
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#111827]">Edit Career Profile</h1>
          <p className="mt-1 text-xs text-[#4B5563]">
            Keep your identity, academic/career context, and skills up to date across ATS screening and the Resume Builder.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto sm:justify-end">
          <span className="tabular-nums rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#004182]">
            {completeness}% complete
          </span>
          <button
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#0A66C2] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#004182] disabled:opacity-60"
            disabled={saving}
            onClick={() => void handleSave()}
            type="button"
          >
            {saving ? <LoaderCircle className="animate-spin" size={14} /> : <Save size={14} />}
            <span>Save Changes</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="mb-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]" role="alert">
          {error}
        </p>
      )}

      <div className="grid gap-6">
        {/* Identity & Contact */}
        <section className="glass-surface rounded-2xl p-6">
          <h2 className="text-sm font-bold text-[#111827]">Identity &amp; Contact</h2>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border border-[#CBD5E1] bg-[#F8FAFC]">
              {draft.personal.photoUrl ? (
                <img alt="Profile preview" className="h-full w-full object-cover" src={draft.personal.photoUrl} />
              ) : (
                <div className="grid h-full w-full place-items-center text-[#94A3B8]">
                  <UserRound size={24} />
                </div>
              )}
            </div>
            <div>
              <input accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handlePhotoChange} ref={photoInputRef} type="file" />
              <div className="flex items-center gap-3">
                <button
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:border-[#0A66C2]"
                  onClick={() => photoInputRef.current?.click()}
                  type="button"
                >
                  <Camera size={14} />
                  <span>{draft.personal.photoUrl ? "Change Photo" : "Upload Photo"}</span>
                </button>
                {draft.personal.photoUrl && (
                  <button
                    className="text-xs font-medium text-[#6B7280] hover:text-[#DC2626]"
                    onClick={() => setDraft({ ...draft, personal: { ...draft.personal, photoUrl: "" } })}
                    type="button"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-first-name">First Name</label>
              <input className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm" id="edit-first-name" onChange={(e) => setFirstName(e.target.value)} value={firstName} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-last-name">Last Name</label>
              <input className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm" id="edit-last-name" onChange={(e) => setLastName(e.target.value)} value={lastName} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-email">Email ID</label>
              <input className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm" id="edit-email" onChange={(e) => setDraft({ ...draft, personal: { ...draft.personal, email: e.target.value } })} type="email" value={draft.personal.email} />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-dob">Date of Birth</label>
                {age !== null && <span className="tabular-nums text-[11px] font-semibold text-[#0A66C2]">Age {age}</span>}
              </div>
              <input className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm" id="edit-dob" onChange={(e) => setDraft({ ...draft, personal: { ...draft.personal, dateOfBirth: e.target.value } })} type="date" value={draft.personal.dateOfBirth} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-phone">Phone</label>
              <input className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm" id="edit-phone" onChange={(e) => setDraft({ ...draft, personal: { ...draft.personal, phone: e.target.value } })} placeholder="+91 98765 43210" value={draft.personal.phone} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-location">Location</label>
              <input className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm" id="edit-location" onChange={(e) => setDraft({ ...draft, personal: { ...draft.personal, location: e.target.value } })} placeholder="Bengaluru, India" value={draft.personal.location} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-headline">Headline / Role</label>
              <input className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm" id="edit-headline" onChange={(e) => setDraft({ ...draft, personal: { ...draft.personal, headline: e.target.value } })} placeholder="Full-Stack Software Engineer" value={draft.personal.headline} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-portfolio">Portfolio / LinkedIn URL</label>
              <input className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm" id="edit-portfolio" onChange={(e) => setDraft({ ...draft, personal: { ...draft.personal, portfolioUrl: e.target.value } })} placeholder="https://linkedin.com/in/..." value={draft.personal.portfolioUrl} />
            </div>
          </div>
        </section>

        {/* Status & Conditional Education / Career */}
        <section className="glass-surface rounded-2xl p-6">
          <h2 className="text-sm font-bold text-[#111827]">Status &amp; Background</h2>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-degree">
                {isStudent ? "Degree / Program Pursuing" : "Highest Degree Completed"}
              </label>
              <input className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm" id="edit-degree" onChange={(e) => setDegreeField(e.target.value)} value={degreeField} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-institution">
                Institution / University
              </label>
              <input className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm" id="edit-institution" onChange={(e) => setInstitutionField(e.target.value)} value={institutionField} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-grad-year">
                {isStudent ? "Expected Graduation Year" : "Graduation Year"}
              </label>
              <input className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm" id="edit-grad-year" onChange={(e) => setGraduationYearField(e.target.value)} value={graduationYearField} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-target-role">
                Target Role
              </label>
              <input
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm"
                id="edit-target-role"
                onChange={(e) => setDraft({ ...draft, workingStatus: { ...draft.workingStatus, targetDreamRole: e.target.value } })}
                value={draft.workingStatus.targetDreamRole}
              />
            </div>
            {!isStudent && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-current-role">Current Role</label>
                  <input
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm"
                    id="edit-current-role"
                    onChange={(e) => setDraft({ ...draft, workingStatus: { ...draft.workingStatus, currentRole: e.target.value } })}
                    value={draft.workingStatus.currentRole}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-yoe">Years of Experience</label>
                  <input
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm"
                    id="edit-yoe"
                    max={60}
                    min={0}
                    onChange={(e) => setDraft({
                      ...draft,
                      workingStatus: {
                        ...draft.workingStatus,
                        totalExperienceYears: e.target.value === "" ? null : Number(e.target.value),
                      },
                    })}
                    type="number"
                    value={draft.workingStatus.totalExperienceYears ?? ""}
                  />
                </div>
              </>
            )}
          </div>
        </section>

        {/* Summary & Skills */}
        <section className="glass-surface rounded-2xl p-6">
          <h2 className="text-sm font-bold text-[#111827]">Summary &amp; Skills</h2>
          <div className="mt-4">
            <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-summary">Professional Summary</label>
            <textarea
              className="mt-1 min-h-24 w-full rounded-xl border border-[#CBD5E1] bg-white p-3 text-sm leading-relaxed"
              id="edit-summary"
              onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              placeholder="Concise overview of your experience and strengths…"
              value={draft.summary}
            />
          </div>

          <div className="mt-4">
            <label className="block text-xs font-semibold text-[#111827]" htmlFor="edit-skill-input">Skills</label>
            <div className="mt-1.5 flex gap-2">
              <input
                className="flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm"
                id="edit-skill-input"
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSkill();
                  }
                }}
                placeholder="Add a skill (e.g. TypeScript, React, PostgreSQL)"
                value={newSkill}
              />
              <button
                className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#111827] hover:border-[#0A66C2]"
                onClick={addSkill}
                type="button"
              >
                <Plus size={14} />
                <span>Add</span>
              </button>
            </div>
            {draft.skills.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {draft.skills.map((skill) => (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#004182]"
                    key={skill}
                  >
                    <span>{skill}</span>
                    <button
                      aria-label={`Remove ${skill}`}
                      className="text-[#004182] hover:text-[#DC2626]"
                      onClick={() => setDraft({ ...draft, skills: draft.skills.filter((s) => s !== skill) })}
                      type="button"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
            <Link className="text-xs font-semibold text-[#0A66C2] hover:underline" href="/resume-creator">
              Open 5-Stage Resume Creator →
            </Link>
            <button
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#0A66C2] px-6 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#004182] disabled:opacity-60"
              disabled={saving}
              onClick={() => void handleSave()}
              type="button"
            >
              {saving ? <LoaderCircle className="animate-spin" size={14} /> : <Check size={14} />}
              <span>Save Changes</span>
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
