"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Download, FileImage, FileText, LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
import type { ResumeDraft, ScanAutofillResponse, UserCareerProfile } from "@resume-screening/shared/types";
import { evaluateCareerProfile, exportCreatedResume, safeErrorMessage, saveAndAnalyzeResume, scanCreatorImage, scanCreatorUrl } from "@/lib/apiClient";
import { useCareerProfile } from "@/lib/profileStore";
import { useAppSettings } from "@/lib/settingsStore";
import { useToast } from "@/components/layout/ToastProvider";
import { setProfileSkipped } from "@/lib/navigation";

const cardClass = "rounded-xl border border-slate-200 bg-white p-4";
const fieldClass = "mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

function createEmptyDraft(): ResumeDraft {
  return {
    personal: { fullName: "", headline: "", email: "", phone: "", location: "", portfolioUrl: "" },
    summary: "",
    skills: [],
    experience: [],
    projects: [],
    education: [],
    certifications: [],
    achievements: [],
    activities: [],
  };
}

function id(): string {
  return crypto.randomUUID();
}

const sampleDraft: ResumeDraft = {
  personal: {
    fullName: "Aarav Sharma",
    headline: "Backend Engineer",
    email: "aarav.sharma@example.com",
    phone: "+91 98450 11223",
    location: "Bengaluru, India",
    portfolioUrl: "https://aarav.example.com",
  },
  summary: "Backend engineer focused on building reliable APIs and data services. Experienced with TypeScript, Node.js, PostgreSQL, and cloud-native delivery.",
  skills: [
    { category: "Languages", items: ["TypeScript", "JavaScript", "Python", "SQL"] },
    { category: "Backend & Data", items: ["Node.js", "PostgreSQL", "REST APIs", "Redis"] },
    { category: "Infrastructure", items: ["Docker", "AWS", "Kubernetes", "CI/CD"] },
  ],
  experience: [{
    id: "sample-role",
    role: "Backend Engineer",
    organization: "Northstar Labs",
    location: "Bengaluru, India",
    startDate: "2022",
    endDate: "",
    current: true,
    bullets: [
      "Built and maintained TypeScript REST APIs for internal product workflows.",
      "Improved database query performance through indexing and query-plan analysis.",
    ],
  }],
  projects: [{
    id: "sample-project",
    name: "Service Health Dashboard",
    role: "Developer",
    techStack: ["Node.js", "PostgreSQL", "Docker"],
    link: "",
    bullets: ["Created a dashboard for service health, request errors, and deployment status."],
  }],
  education: [{
    id: "sample-education",
    degree: "B.E. Computer Science",
    institution: "National Institute of Technology",
    location: "Karnataka, India",
    startDate: "2018",
    endDate: "2022",
    score: "",
    coursework: ["Data Structures", "Database Systems", "Computer Networks"],
  }],
  certifications: [],
  achievements: [{
    id: "sample-achievement",
    title: "Finalist, Campus Buildathon",
    organizer: "Tech Society",
    date: "2021",
    category: "hackathon",
    description: "Presented a prototype for improving access to campus services.",
  }],
  activities: [],
};

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return <label className="block text-xs font-semibold text-slate-600">{label}<input className={fieldClass} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} type={type} value={value} /></label>;
}

function TextArea({
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return <label className="block text-xs font-semibold text-slate-600">{label}<textarea className={`${fieldClass} resize-y`} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} rows={rows} value={value} /></label>;
}

function Section({
  title,
  description,
  children,
  defaultOpen = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details className="rounded-2xl border border-slate-200 bg-white" open={defaultOpen}>
      <summary className="cursor-pointer list-none px-4 py-4 [&::-webkit-details-marker]:hidden">
        <span className="font-semibold text-slate-900">{title}</span>
        {description && <span className="mt-1 block text-xs text-slate-500">{description}</span>}
      </summary>
      <div className="grid gap-4 border-t border-slate-100 p-4">{children}</div>
    </details>
  );
}

function ActionButton({
  children,
  onClick,
  disabled,
  variant = "muted",
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "primary" | "muted" | "danger";
  type?: "button" | "submit";
}) {
  const styles = variant === "primary"
    ? "bg-indigo-600 text-white hover:bg-indigo-700"
    : variant === "danger"
      ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
      : "bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700";
  return <button className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles}`} disabled={disabled} onClick={onClick} type={type}>{children}</button>;
}

function TagEditor({ label, items, onChange, placeholder }: { label: string; items: string[]; onChange: (items: string[]) => void; placeholder: string }) {
  const [value, setValue] = useState("");
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = value.split(",").map((item) => item.trim()).filter(Boolean);
    onChange(Array.from(new Set([...items, ...values])));
    setValue("");
  }
  return <div>
    <p className="text-xs font-semibold text-slate-600">{label}</p>
    <div className="mt-2 flex flex-wrap gap-1.5">{items.map((item) => <button className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs text-indigo-800 hover:bg-rose-50 hover:text-rose-700" key={item} onClick={() => onChange(items.filter((candidate) => candidate !== item))} title={`Remove ${item}`} type="button">{item} ×</button>)}</div>
    <form className="mt-2 flex gap-2" onSubmit={add}><input className={`${fieldClass} mt-0`} onChange={(event) => setValue(event.target.value)} placeholder={placeholder} value={value} /><ActionButton type="submit"><Plus className="h-3.5 w-3.5" /> Add</ActionButton></form>
  </div>;
}

function EditorCard({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  return <article className={cardClass}><div className="mb-3 flex justify-end"><ActionButton onClick={onRemove} variant="danger"><Trash2 className="h-3.5 w-3.5" /> Remove</ActionButton></div>{children}</article>;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function isResumeDraft(value: unknown): value is ResumeDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Partial<ResumeDraft>;
  return Boolean(draft.personal && typeof draft.personal.fullName === "string" &&
    typeof draft.summary === "string" && Array.isArray(draft.skills) &&
    Array.isArray(draft.experience) && Array.isArray(draft.projects) &&
    Array.isArray(draft.education) && Array.isArray(draft.certifications) &&
    Array.isArray(draft.achievements) && Array.isArray(draft.activities));
}

export default function ResumeCreatorPage() {
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();
  const [draft, setDraft] = useState<ResumeDraft>(createEmptyDraft);
  const [loaded, setLoaded] = useState(false);
  const [imageResult, setImageResult] = useState<ScanAutofillResponse | null>(null);
  const [urlResult, setUrlResult] = useState<ScanAutofillResponse | null>(null);
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mobilePane, setMobilePane] = useState<"edit" | "preview">("edit");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("resume-creator-draft-v1");
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (isResumeDraft(parsed)) setDraft(parsed);
      }
    } catch (cause) {
      setError(`Saved draft could not be loaded: ${safeErrorMessage(cause, "Invalid saved draft.")}`);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem("resume-creator-draft-v1", JSON.stringify(draft));
  }, [draft, loaded]);

  const previewSkills = useMemo(() => draft.skills.flatMap((group) => group.items).filter(Boolean), [draft.skills]);

  function setPersonal(key: keyof ResumeDraft["personal"], value: string) {
    setDraft((current) => ({ ...current, personal: { ...current.personal, [key]: value } }));
  }

  function updateExperience(index: number, patch: Partial<ResumeDraft["experience"][number]>) {
    setDraft((current) => ({ ...current, experience: current.experience.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) }));
  }

  function updateProject(index: number, patch: Partial<ResumeDraft["projects"][number]>) {
    setDraft((current) => ({ ...current, projects: current.projects.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) }));
  }

  function updateEducation(index: number, patch: Partial<ResumeDraft["education"][number]>) {
    setDraft((current) => ({ ...current, education: current.education.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) }));
  }

  function reorderExperience(index: number, direction: -1 | 1) {
    const target = index + direction;
    setDraft((current) => {
      if (target < 0 || target >= current.experience.length) return current;
      const experience = current.experience.slice();
      [experience[index], experience[target]] = [experience[target], experience[index]];
      return { ...current, experience };
    });
  }

  function mergeScan(result: ScanAutofillResponse) {
    const patch = result.suggestedPatch;
    setDraft((current) => {
      const skills = [...current.skills];
      for (const incoming of patch.skills ?? []) {
        const existing = skills.find((group) => group.category.toLowerCase() === incoming.category.toLowerCase());
        if (existing) existing.items = Array.from(new Set([...existing.items, ...incoming.items]));
        else skills.push({ ...incoming, items: Array.from(new Set(incoming.items)) });
      }
      const combine = <T extends { id: string }>(existing: T[], incoming: T[] | undefined) => {
        if (!incoming) return existing;
        const seen = new Set(existing.map((item) => item.id));
        return [...existing, ...incoming.filter((item) => !seen.has(item.id))];
      };
      return {
        ...current,
        personal: patch.personal ? {
          ...current.personal,
          fullName: current.personal.fullName || patch.personal.fullName || "",
          headline: current.personal.headline || patch.personal.headline || "",
          email: current.personal.email || patch.personal.email || "",
          phone: current.personal.phone || patch.personal.phone || "",
          location: current.personal.location || patch.personal.location || "",
          portfolioUrl: current.personal.portfolioUrl || patch.personal.portfolioUrl || "",
        } : current.personal,
        summary: current.summary || patch.summary || "",
        skills,
        experience: combine(current.experience, patch.experience),
        projects: combine(current.projects, patch.projects),
        education: combine(current.education, patch.education),
        certifications: combine(current.certifications, patch.certifications),
        achievements: combine(current.achievements, patch.achievements),
        activities: combine(current.activities, patch.activities),
      };
    });
    setNotice("Suggested fields merged into the draft. Review each detail before exporting.");
  }

  async function submitImage(file: File | undefined) {
    if (!file) return;
    if (!/\.(?:pdf|docx|png|jpe?g|webp)$/iu.test(file.name)) {
      setError("Choose a PDF, DOCX, PNG, JPG, JPEG, or WEBP file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Choose a file no larger than 5 MB.");
      return;
    }
    setBusy("image");
    setError("");
    setNotice("");
    try {
      setImageResult(await scanCreatorImage(file));
    } catch (cause) {
      setError(safeErrorMessage(cause, "Image scan failed."));
    } finally {
      setBusy("");
    }
  }

  async function submitUrl() {
    setBusy("url");
    setError("");
    setNotice("");
    try {
      setUrlResult(await scanCreatorUrl(portfolioUrl));
    } catch (cause) {
      setError(safeErrorMessage(cause, "Portfolio scan failed."));
    } finally {
      setBusy("");
    }
  }

  async function download(format: "pdf" | "docx") {
    setBusy(format);
    setError("");
    try {
      const blob = await exportCreatedResume(draft, format);
      downloadBlob(blob, `${draft.personal.fullName.trim().replace(/\s+/gu, "-") || "resume"}.${format}`);
      toast(`Your ${format.toUpperCase()} export is ready.`, "success");
    } catch (cause) {
      const message = safeErrorMessage(cause, "Resume export failed.");
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  async function saveAnalyze() {
    setBusy("save");
    setError("");
    try {
      const result = await saveAndAnalyzeResume(draft);
      toast("Resume saved and analyzed.", "success");
      window.location.assign(`/workspace/${result.resume.id}`);
    } catch (cause) {
      setError(safeErrorMessage(cause, "Resume could not be saved and analyzed."));
    } finally { setBusy(""); }
  }

  async function syncFromCareerProfile() {
    if (!career.profile || career.isLocked) {
      setError(career.isLocked ? "Unlock your career profile before syncing it here." : "Create or auto-fill your career profile first.");
      return;
    }
    setBusy("profile");
    setError("");
    try {
      const { profile } = await evaluateCareerProfile(career.profile);
      setDraft((current) => ({
        ...current,
        personal: {
          ...current.personal,
          fullName: current.personal.fullName || profile.personal.fullName,
          headline: current.personal.headline || profile.personal.headline,
          email: current.personal.email || profile.personal.email,
          phone: current.personal.phone || profile.personal.phone,
          location: current.personal.location || profile.personal.location,
          portfolioUrl: current.personal.portfolioUrl || profile.personal.portfolioUrl,
        },
        summary: current.summary || profile.summary,
        skills: current.skills.length ? current.skills : profile.skills.length ? [{ category: "Skills", items: profile.skills }] : [],
        experience: current.experience.length ? current.experience : profile.experience,
        projects: current.projects.length ? current.projects : profile.projects,
        education: current.education.length ? current.education : profile.education,
        certifications: current.certifications.length ? current.certifications : profile.certifications,
        achievements: current.achievements.length ? current.achievements : profile.achievements,
      }));
      setNotice("Career profile details synced into the creator draft. Review them before export.");
      toast("Career profile synced into the draft.", "success");
    } catch (cause) {
      const message = safeErrorMessage(cause, "Career profile could not be synced.");
      setError(message); toast(message, "error");
    } finally { setBusy(""); }
  }

  function saveDraftToCareerProfile() {
    const previous = career.profile;
    const profile: UserCareerProfile = {
      id: previous?.id ?? crypto.randomUUID(),
      personal: {
        fullName: draft.personal.fullName,
        headline: draft.personal.headline,
        dateOfBirth: previous?.personal.dateOfBirth ?? "",
        age: previous?.personal.age ?? null,
        gender: previous?.personal.gender ?? "",
        email: draft.personal.email,
        phone: draft.personal.phone,
        location: draft.personal.location,
        nationality: previous?.personal.nationality ?? "",
        workAuthorization: previous?.personal.workAuthorization ?? "",
        languages: previous?.personal.languages ?? [],
        portfolioUrl: draft.personal.portfolioUrl,
      },
      workingStatus: previous?.workingStatus ?? {
        status: "",
        currentRole: "",
        currentOrganization: "",
        totalExperienceYears: null,
        noticePeriod: "",
        workMode: "",
        targetDreamRole: "",
        expectedCompensation: "",
      },
      summary: draft.summary,
      skills: Array.from(new Set(draft.skills.flatMap((group) => group.items.map((skill) => skill.trim()).filter(Boolean)))),
      experience: draft.experience,
      projects: draft.projects,
      education: draft.education,
      certifications: draft.certifications,
      achievements: draft.achievements,
      linkedResumeId: previous?.linkedResumeId ?? null,
      updatedAt: new Date().toISOString(),
    };
    career.saveProfile(profile);
    try { setProfileSkipped(false); }
    catch (cause) { setError(safeErrorMessage(cause, "The profile was saved, but workspace preferences could not be updated.")); }
    setNotice("Creator details saved to your local Career Profile. Identity and work-preference details were preserved.");
    toast("Creator edits saved to the Career Profile in this browser.", "success");
  }

  function clearDraft() {
    if (!window.confirm("Clear all resume draft fields? This cannot be undone.")) return;
    const empty = createEmptyDraft();
    setDraft(empty);
    localStorage.removeItem("resume-creator-draft-v1");
    setImageResult(null);
    setUrlResult(null);
    setNotice("Draft cleared.");
  }

  function suggestSummary() {
    const identity = [draft.personal.headline, draft.personal.location].filter(Boolean).join(" based in ");
    const skills = previewSkills.slice(0, 6);
    const experience = draft.experience.filter((item) => item.role || item.organization);
    const projects = draft.projects.filter((item) => item.name);
    const clauses = [
      identity ? `${identity}.` : "",
      skills.length ? `Skilled in ${skills.join(", ")}.` : "",
      experience.length ? `Experience includes ${experience.slice(0, 2).map((item) => [item.role, item.organization].filter(Boolean).join(" at ")).join(" and ")}.` : "",
      projects.length ? `Selected work includes ${projects.slice(0, 2).map((item) => item.name).join(" and ")}.` : "",
    ].filter(Boolean);
    setDraft((current) => ({ ...current, summary: clauses.join(" ") }));
  }

  function addSkillCategory() {
    setDraft((current) => ({ ...current, skills: [...current.skills, { category: "", items: [] }] }));
  }

  const sectionName = draft.personal.fullName.trim();
  const contactLine = [draft.personal.email, draft.personal.phone, draft.personal.location, draft.personal.portfolioUrl].filter(Boolean).join(" | ");

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-7 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1500px]">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link className="text-sm font-semibold text-indigo-700 hover:text-indigo-900" href="/">← Home / Upload</Link>
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Smart Resume Creator</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Build an ATS-clean resume</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Create a focused, single-column resume from your details, projects, courses, and achievements. Draft changes save automatically in this browser.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ActionButton onClick={() => { setDraft(sampleDraft); setNotice("Sample draft loaded. Replace it with your own verified details."); }}><FileText className="h-3.5 w-3.5" /> Load Sample Draft</ActionButton>
            <ActionButton onClick={clearDraft} variant="danger"><Trash2 className="h-3.5 w-3.5" /> Clear Draft</ActionButton>
          </div>
        </header>

        <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold text-indigo-950">Auto-fill tools</h2>
          <p className="mt-1 text-xs text-indigo-900/70">Scan a certificate, award, resume image, or your personal website. Review detected values and merge only what you want.</p>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <article className="rounded-xl border border-slate-200 bg-white p-4 xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="font-semibold text-slate-900">Career Profile</p><p className="mt-1 text-xs text-slate-500">{career.profile && !career.isLocked ? `Ready to sync ${career.profile.personal.fullName || "your profile"} into this draft.` : career.isLocked ? "Unlock your PIN-protected profile to use it here." : "Create or auto-fill a profile to bring its details into the draft."}</p></div>
                <div className="flex flex-wrap gap-2">
                  <ActionButton disabled={busy !== "" || !career.profile || career.isLocked} onClick={() => void syncFromCareerProfile()}><FileText className="h-3.5 w-3.5" />{busy === "profile" ? "Syncing…" : "Import from Career Profile"}</ActionButton>
                  <ActionButton disabled={busy !== "" || career.isLocked} onClick={saveDraftToCareerProfile}><Save className="h-3.5 w-3.5" />Save & Update Career Profile</ActionButton>
                </div>
              </div>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 font-semibold text-slate-900"><FileImage className="h-4 w-4 text-indigo-600" /> Scan image / certificate</div>
              <label className="mt-3 block text-xs text-slate-600">PDF, DOCX, PNG, JPG, JPEG, or WEBP · maximum 5 MB
                <input accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp" className="mt-2 block w-full rounded-lg border border-slate-300 p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-indigo-700" disabled={Boolean(busy)} onChange={(event) => void submitImage(event.target.files?.[0])} type="file" />
              </label>
              {busy === "image" && <p className="mt-3 flex items-center gap-2 text-xs text-indigo-700"><LoaderCircle className="h-4 w-4 animate-spin" /> Reading document text…</p>}
              {imageResult && <ScanResult result={imageResult} onMerge={() => mergeScan(imageResult)} showJson={settings.showDeveloperJson} />}
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 font-semibold text-slate-900"><FileText className="h-4 w-4 text-indigo-600" /> Scan portfolio / personal website</div>
              <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); void submitUrl(); }}>
                <input className={`${fieldClass} mt-0 min-w-0 flex-1`} onChange={(event) => setPortfolioUrl(event.target.value)} placeholder="https://your-personal-site.example" type="url" value={portfolioUrl} />
                <ActionButton disabled={!portfolioUrl.trim() || Boolean(busy)} type="submit"><FileText className="h-3.5 w-3.5" /> Scan URL</ActionButton>
              </form>
              <p className="mt-2 text-[11px] leading-4 text-slate-500">Only public HTTP(S) pages are scanned; local/private hosts and social-code platform scrapers are not supported.</p>
              {busy === "url" && <p className="mt-3 flex items-center gap-2 text-xs text-indigo-700"><LoaderCircle className="h-4 w-4 animate-spin" /> Scanning webpage…</p>}
              {urlResult && <ScanResult result={urlResult} onMerge={() => mergeScan(urlResult)} showJson={settings.showDeveloperJson} />}
            </article>
          </div>
        </section>

        {error && <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
        {notice && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{notice}</p>}

        <div aria-label="Resume creator view" className="creator-view-toggle" role="tablist">
          <button aria-selected={mobilePane === "edit"} className={mobilePane === "edit" ? "selected" : ""} onClick={() => setMobilePane("edit")} role="tab" type="button">Edit Sections</button>
          <button aria-selected={mobilePane === "preview"} className={mobilePane === "preview" ? "selected" : ""} onClick={() => setMobilePane("preview")} role="tab" type="button">Live Paper Preview</button>
        </div>

        <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
          <section aria-label="Resume details builder" className={`creator-mobile-pane creator-editor-pane grid gap-3 ${mobilePane === "preview" ? "mobile-pane-hidden" : ""}`}>
            <Section defaultOpen title="1. Personal & Contact Details">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Full name" onChange={(value) => setPersonal("fullName", value)} value={draft.personal.fullName} />
                <Field label="Headline / target role" onChange={(value) => setPersonal("headline", value)} value={draft.personal.headline} />
                <Field label="Email" onChange={(value) => setPersonal("email", value)} type="email" value={draft.personal.email} />
                <Field label="Phone" onChange={(value) => setPersonal("phone", value)} type="tel" value={draft.personal.phone} />
                <Field label="Location" onChange={(value) => setPersonal("location", value)} value={draft.personal.location} />
                <Field label="Portfolio / personal website" onChange={(value) => setPersonal("portfolioUrl", value)} type="url" value={draft.personal.portfolioUrl} />
              </div>
            </Section>

            <Section description="Keep the summary specific to experience and skills you can support." title="2. Professional Summary">
              <TextArea label="Summary" onChange={(value) => setDraft((current) => ({ ...current, summary: value }))} rows={5} value={draft.summary} />
              <div><ActionButton onClick={suggestSummary}><Plus className="h-3.5 w-3.5" /> Draft Summary from My Details</ActionButton></div>
            </Section>

            <Section description="Group related skills; click a chip to remove it." title="3. Technical & Domain Skills">
              {draft.skills.map((group, index) => <div className="rounded-xl border border-slate-200 p-3" key={index}>
                <div className="flex items-end gap-2"><Field label="Category" onChange={(category) => setDraft((current) => ({ ...current, skills: current.skills.map((item, itemIndex) => itemIndex === index ? { ...item, category } : item) }))} value={group.category} /><ActionButton onClick={() => setDraft((current) => ({ ...current, skills: current.skills.filter((_item, itemIndex) => itemIndex !== index) }))} variant="danger"><Trash2 className="h-3.5 w-3.5" /></ActionButton></div>
                <div className="mt-3"><TagEditor label="Skills" onChange={(items) => setDraft((current) => ({ ...current, skills: current.skills.map((item, itemIndex) => itemIndex === index ? { ...item, items } : item) }))} items={group.items} placeholder="TypeScript, PostgreSQL…" /></div>
              </div>)}
              <div><ActionButton onClick={addSkillCategory}><Plus className="h-3.5 w-3.5" /> Add skill category</ActionButton></div>
            </Section>

            <Section description="Add internships and roles; use arrows to change their order." title="4. Work Experience & Internships">
              {draft.experience.map((item, index) => <EditorCard key={item.id} onRemove={() => setDraft((current) => ({ ...current, experience: current.experience.filter((entry) => entry.id !== item.id) }))}>
                <div className="mb-3 flex gap-2"><ActionButton disabled={index === 0} onClick={() => reorderExperience(index, -1)}><ArrowUp className="h-3.5 w-3.5" /> Earlier</ActionButton><ActionButton disabled={index === draft.experience.length - 1} onClick={() => reorderExperience(index, 1)}><ArrowDown className="h-3.5 w-3.5" /> Later</ActionButton></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Role" onChange={(role) => updateExperience(index, { role })} value={item.role} />
                  <Field label="Organization" onChange={(organization) => updateExperience(index, { organization })} value={item.organization} />
                  <Field label="Location" onChange={(location) => updateExperience(index, { location })} value={item.location} />
                  <div className="grid grid-cols-2 gap-2"><Field label="Start date" onChange={(startDate) => updateExperience(index, { startDate })} value={item.startDate} /><Field label="End date" onChange={(endDate) => updateExperience(index, { endDate })} value={item.endDate} /></div>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-600 sm:col-span-2"><input checked={item.current} onChange={(event) => updateExperience(index, { current: event.target.checked })} type="checkbox" /> This is my current role</label>
                  <TextArea label="Impact bullets (one per line)" onChange={(value) => updateExperience(index, { bullets: value.split("\n") })} rows={4} value={item.bullets.join("\n")} />
                </div>
              </EditorCard>)}
              <div><ActionButton onClick={() => setDraft((current) => ({ ...current, experience: [...current.experience, { id: id(), role: "", organization: "", location: "", startDate: "", endDate: "", current: false, bullets: [""] }] }))}><Plus className="h-3.5 w-3.5" /> Add experience / internship</ActionButton></div>
            </Section>

            <Section description="Capture personal, academic, and professional projects." title="5. Projects">
              {draft.projects.map((item, index) => <EditorCard key={item.id} onRemove={() => setDraft((current) => ({ ...current, projects: current.projects.filter((entry) => entry.id !== item.id) }))}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Project name" onChange={(name) => updateProject(index, { name })} value={item.name} />
                  <Field label="Your role" onChange={(role) => updateProject(index, { role })} value={item.role} />
                  <Field label="Project link (optional)" onChange={(link) => updateProject(index, { link })} type="url" value={item.link} />
                  <div className="sm:col-span-2"><TagEditor label="Tech stack" onChange={(techStack) => updateProject(index, { techStack })} items={item.techStack} placeholder="React, Node.js…" /></div>
                  <div className="sm:col-span-2"><TextArea label="Project highlights (one per line)" onChange={(value) => updateProject(index, { bullets: value.split("\n") })} rows={3} value={item.bullets.join("\n")} /></div>
                </div>
              </EditorCard>)}
              <div><ActionButton onClick={() => setDraft((current) => ({ ...current, projects: [...current.projects, { id: id(), name: "", role: "", techStack: [], link: "", bullets: [""] }] }))}><Plus className="h-3.5 w-3.5" /> Add project</ActionButton></div>
            </Section>

            <Section description="Degrees, diplomas, and relevant coursework." title="6. Education">
              {draft.education.map((item, index) => <EditorCard key={item.id} onRemove={() => setDraft((current) => ({ ...current, education: current.education.filter((entry) => entry.id !== item.id) }))}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Degree / qualification" onChange={(degree) => updateEducation(index, { degree })} value={item.degree} />
                  <Field label="Institution" onChange={(institution) => updateEducation(index, { institution })} value={item.institution} />
                  <Field label="Location" onChange={(location) => updateEducation(index, { location })} value={item.location} />
                  <div className="grid grid-cols-2 gap-2"><Field label="Start date" onChange={(startDate) => updateEducation(index, { startDate })} value={item.startDate} /><Field label="End date" onChange={(endDate) => updateEducation(index, { endDate })} value={item.endDate} /></div>
                  <Field label="Score / CGPA (optional)" onChange={(score) => updateEducation(index, { score })} value={item.score} />
                  <div className="sm:col-span-2"><TagEditor label="Relevant coursework" onChange={(coursework) => updateEducation(index, { coursework })} items={item.coursework} placeholder="Databases, Algorithms…" /></div>
                </div>
              </EditorCard>)}
              <div><ActionButton onClick={() => setDraft((current) => ({ ...current, education: [...current.education, { id: id(), degree: "", institution: "", location: "", startDate: "", endDate: "", score: "", coursework: [] }] }))}><Plus className="h-3.5 w-3.5" /> Add education</ActionButton></div>
            </Section>

            <Section description="Include relevant credentials, short courses, and training." title="7. Certifications & Courses">
              {draft.certifications.map((item) => <EditorCard key={item.id} onRemove={() => setDraft((current) => ({ ...current, certifications: current.certifications.filter((entry) => entry.id !== item.id) }))}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Certification / course" onChange={(name) => setDraft((current) => ({ ...current, certifications: current.certifications.map((entry) => entry.id === item.id ? { ...entry, name } : entry) }))} value={item.name} />
                  <Field label="Issuer" onChange={(issuer) => setDraft((current) => ({ ...current, certifications: current.certifications.map((entry) => entry.id === item.id ? { ...entry, issuer } : entry) }))} value={item.issuer} />
                  <Field label="Date" onChange={(date) => setDraft((current) => ({ ...current, certifications: current.certifications.map((entry) => entry.id === item.id ? { ...entry, date } : entry) }))} value={item.date} />
                  <Field label="Credential ID (optional)" onChange={(credentialId) => setDraft((current) => ({ ...current, certifications: current.certifications.map((entry) => entry.id === item.id ? { ...entry, credentialId } : entry) }))} value={item.credentialId} />
                </div>
              </EditorCard>)}
              <div><ActionButton onClick={() => setDraft((current) => ({ ...current, certifications: [...current.certifications, { id: id(), name: "", issuer: "", date: "", credentialId: "" }] }))}><Plus className="h-3.5 w-3.5" /> Add certification or course</ActionButton></div>
            </Section>

            <Section description="Record wins big and small: hackathons, awards, publications, and milestones." title="8. Achievements, Hackathons & Awards">
              {draft.achievements.map((item) => <EditorCard key={item.id} onRemove={() => setDraft((current) => ({ ...current, achievements: current.achievements.filter((entry) => entry.id !== item.id) }))}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Title" onChange={(title) => setDraft((current) => ({ ...current, achievements: current.achievements.map((entry) => entry.id === item.id ? { ...entry, title } : entry) }))} value={item.title} />
                  <Field label="Organizer" onChange={(organizer) => setDraft((current) => ({ ...current, achievements: current.achievements.map((entry) => entry.id === item.id ? { ...entry, organizer } : entry) }))} value={item.organizer} />
                  <Field label="Date" onChange={(date) => setDraft((current) => ({ ...current, achievements: current.achievements.map((entry) => entry.id === item.id ? { ...entry, date } : entry) }))} value={item.date} />
                  <label className="block text-xs font-semibold text-slate-600">Category<select className={fieldClass} onChange={(event) => setDraft((current) => ({ ...current, achievements: current.achievements.map((entry) => entry.id === item.id ? { ...entry, category: event.target.value as ResumeDraft["achievements"][number]["category"] } : entry) }))} value={item.category}>{["hackathon", "award", "publication", "milestone", "other"].map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
                  <div className="sm:col-span-2"><TextArea label="Description" onChange={(description) => setDraft((current) => ({ ...current, achievements: current.achievements.map((entry) => entry.id === item.id ? { ...entry, description } : entry) }))} value={item.description} /></div>
                </div>
              </EditorCard>)}
              <div><ActionButton onClick={() => setDraft((current) => ({ ...current, achievements: [...current.achievements, { id: id(), title: "", organizer: "", date: "", category: "other", description: "" }] }))}><Plus className="h-3.5 w-3.5" /> Add achievement</ActionButton></div>
            </Section>

            <Section description="Leadership, volunteering, clubs, and community contributions." title="9. Leadership, Volunteering & Activities">
              {draft.activities.map((item) => <EditorCard key={item.id} onRemove={() => setDraft((current) => ({ ...current, activities: current.activities.filter((entry) => entry.id !== item.id) }))}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Role" onChange={(role) => setDraft((current) => ({ ...current, activities: current.activities.map((entry) => entry.id === item.id ? { ...entry, role } : entry) }))} value={item.role} />
                  <Field label="Organization" onChange={(organization) => setDraft((current) => ({ ...current, activities: current.activities.map((entry) => entry.id === item.id ? { ...entry, organization } : entry) }))} value={item.organization} />
                  <Field label="Dates" onChange={(dates) => setDraft((current) => ({ ...current, activities: current.activities.map((entry) => entry.id === item.id ? { ...entry, dates } : entry) }))} value={item.dates} />
                  <div className="sm:col-span-2"><TextArea label="Description" onChange={(description) => setDraft((current) => ({ ...current, activities: current.activities.map((entry) => entry.id === item.id ? { ...entry, description } : entry) }))} value={item.description} /></div>
                </div>
              </EditorCard>)}
              <div><ActionButton onClick={() => setDraft((current) => ({ ...current, activities: [...current.activities, { id: id(), role: "", organization: "", dates: "", description: "" }] }))}><Plus className="h-3.5 w-3.5" /> Add activity</ActionButton></div>
            </Section>
          </section>

          <aside className={`creator-mobile-pane creator-preview-pane xl:sticky xl:top-5 ${mobilePane === "edit" ? "mobile-pane-hidden" : ""}`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="font-semibold text-slate-900">Live ATS preview</h2><p className="text-xs text-slate-500">Single column · standard section headings · updates as you type</p></div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">ATS-clean layout</span>
            </div>
            <article className={`creator-paper creator-paper-${settings.preferredPageSize} max-h-[calc(100vh-190px)] min-h-[480px] overflow-y-auto rounded-lg border border-slate-200 bg-white p-7 sm:p-10`}>
              <div className="border-b border-slate-300 pb-3 text-center">
                <h2 className="break-words text-2xl font-bold uppercase tracking-wide text-slate-900">{sectionName || "Your Name"}</h2>
                {draft.personal.headline && <p className="mt-1 text-sm font-semibold text-slate-700">{draft.personal.headline}</p>}
                <p className="mt-1 break-all text-xs text-slate-600">{contactLine || "Email · Phone · Location · Portfolio"}</p>
              </div>
              <PreviewSection title="SUMMARY">{draft.summary || "A concise, evidence-based professional summary will appear here."}</PreviewSection>
              <PreviewSection title="TECHNICAL SKILLS">{draft.skills.map((group) => group.items.length ? <p className="mb-1 text-xs leading-5 text-slate-700" key={group.category}><strong>{group.category || "Skills"}:</strong> {group.items.join(", ")}</p> : null)}</PreviewSection>
              <PreviewSection title="WORK EXPERIENCE">{draft.experience.map((item) => <div className="mb-3" key={item.id}><p className="text-sm font-semibold text-slate-900">{[item.role || "Role", item.organization].filter(Boolean).join(" | ")}</p><p className="text-xs text-slate-500">{[item.location, item.startDate, item.current ? "Present" : item.endDate].filter(Boolean).join(" | ")}</p><PreviewBullets bullets={item.bullets} /></div>)}</PreviewSection>
              <PreviewSection title="PROJECTS">{draft.projects.map((item) => <div className="mb-3" key={item.id}><p className="text-sm font-semibold text-slate-900">{[item.name || "Project", item.role].filter(Boolean).join(" | ")}</p><p className="text-xs text-slate-500">{[item.techStack.join(", "), item.link].filter(Boolean).join(" | ")}</p><PreviewBullets bullets={item.bullets} /></div>)}</PreviewSection>
              <PreviewSection title="EDUCATION">{draft.education.map((item) => <div className="mb-2" key={item.id}><p className="text-sm font-semibold text-slate-900">{[item.degree || "Degree", item.institution].filter(Boolean).join(" | ")}</p><p className="text-xs text-slate-500">{[item.location, item.startDate, item.endDate, item.score].filter(Boolean).join(" | ")}</p>{item.coursework.length > 0 && <p className="text-xs text-slate-600">Relevant Coursework: {item.coursework.join(", ")}</p>}</div>)}</PreviewSection>
              <PreviewSection title="CERTIFICATIONS">{draft.certifications.map((item) => <p className="mb-1 text-xs text-slate-700" key={item.id}>{[item.name, item.issuer, item.date, item.credentialId].filter(Boolean).join(" | ")}</p>)}</PreviewSection>
              <PreviewSection title="ACHIEVEMENTS">{draft.achievements.map((item) => <div className="mb-2" key={item.id}><p className="text-xs font-semibold text-slate-800">{[item.title, item.organizer, item.date].filter(Boolean).join(" | ")}</p>{item.description && <p className="text-xs text-slate-600">{item.description}</p>}</div>)}</PreviewSection>
              <PreviewSection title="LEADERSHIP & ACTIVITIES">{draft.activities.map((item) => <div className="mb-2" key={item.id}><p className="text-xs font-semibold text-slate-800">{[item.role, item.organization, item.dates].filter(Boolean).join(" | ")}</p>{item.description && <p className="text-xs text-slate-600">{item.description}</p>}</div>)}</PreviewSection>
            </article>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <ActionButton disabled={Boolean(busy)} onClick={() => void download("pdf")}><Download className="h-3.5 w-3.5" /> {busy === "pdf" ? "Preparing…" : `Download PDF${settings.preferredExportFormat === "pdf" ? " · Default" : ""}`}</ActionButton>
              <ActionButton disabled={Boolean(busy)} onClick={() => void download("docx")}><Download className="h-3.5 w-3.5" /> {busy === "docx" ? "Preparing…" : `Download DOCX${settings.preferredExportFormat === "docx" ? " · Default" : ""}`}</ActionButton>
              <ActionButton disabled={Boolean(busy)} onClick={() => void saveAnalyze()} variant="primary"><Save className="h-3.5 w-3.5" /> {busy === "save" ? "Analyzing…" : "Save & Analyze Now"}</ActionButton>
            </div>
            <p className="mt-2 text-center text-[11px] text-slate-500">Preview: {settings.preferredPageSize.toUpperCase()}. Exports use the backend’s current US Letter, single-column layout.</p>
          </aside>
        </div>
      </div>
    </main>
  );
}

function ScanResult({ result, onMerge, showJson }: { result: ScanAutofillResponse; onMerge: () => void; showJson: boolean }) {
  return <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-slate-800">Detected: {result.detectedSection} · {result.executionMode} mode</p><ActionButton onClick={onMerge} variant="primary"><Plus className="h-3.5 w-3.5" /> Merge into Draft</ActionButton></div>
    <details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-indigo-700">Preview extracted text{showJson ? " & suggested fields" : ""}</summary><p className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap rounded bg-white p-2 text-[11px] text-slate-600">{result.extractedText || "No readable text detected."}</p>{showJson && <pre className="mt-2 max-h-32 overflow-auto rounded bg-white p-2 text-[10px] text-slate-600">{JSON.stringify(result.suggestedPatch, null, 2)}</pre>}</details>
  </div>;
}

function PreviewSection({ title, children }: { title: string; children: ReactNode }) {
  if (!children || Array.isArray(children) && children.length === 0) return null;
  return <section className="mt-4"><h3 className="mb-2 border-b border-slate-300 pb-1 text-xs font-bold tracking-wide text-slate-900">{title}</h3><div className="text-xs leading-5 text-slate-700">{children}</div></section>;
}

function PreviewBullets({ bullets }: { bullets: string[] }) {
  const visible = bullets.filter((bullet) => bullet.trim());
  if (!visible.length) return null;
  return <ul className="ml-4 mt-1 list-disc space-y-0.5 text-xs leading-4 text-slate-700">{visible.map((bullet, index) => <li key={`${index}-${bullet}`}>{bullet}</li>)}</ul>;
}
