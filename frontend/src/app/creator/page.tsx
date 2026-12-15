"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FileImage,
  FileText,
  Globe,
  LoaderCircle,
  Plus,
  Redo2,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  WandSparkles,
} from "lucide-react";
import type {
  BulletRewriteItem,
  ResumeDraft,
  ResumeRecord,
  ScanAutofillResponse,
  UserCareerProfile,
} from "@resume-screening/shared/types";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "@/lib/uploadLimits";
import {
  evaluateCareerProfile,
  exportCreatedResume,
  getResume,
  rewriteBullets,
  safeErrorMessage,
  saveAndAnalyzeResume,
  scanCreatorImage,
  scanCreatorUrl,
} from "@/lib/apiClient";
import { sanitizeResumeText } from "@/lib/textSanitizer";
import { BuilderSkeleton } from "@/components/ui/SkeletonLoaders";
import { resolveActiveResumeId } from "@/lib/navigation";
import { useCareerProfile } from "@/lib/profileStore";
import { updateAppSettings, useAppSettings } from "@/lib/settingsStore";
import { useToast } from "@/components/layout/ToastProvider";

type SectionKey =
  | "summary"
  | "skills"
  | "experience"
  | "projects"
  | "education"
  | "certifications"
  | "achievements"
  | "activities";

type StudioFont = "sans" | "serif" | "mono";
type StudioDensity = "compact" | "standard" | "relaxed";
type StudioTemplate = "classic" | "modern" | "academic";

const DEFAULT_SECTION_ORDER: SectionKey[] = [
  "summary",
  "skills",
  "experience",
  "projects",
  "education",
  "certifications",
  "achievements",
  "activities",
];

const SECTION_LABELS: Record<SectionKey, string> = {
  summary: "SUMMARY",
  skills: "TECHNICAL SKILLS",
  experience: "WORK EXPERIENCE",
  projects: "PROJECTS",
  education: "EDUCATION",
  certifications: "CERTIFICATIONS",
  achievements: "ACHIEVEMENTS",
  activities: "LEADERSHIP & ACTIVITIES",
};

const CREATOR_STAGES = [
  { id: 1, label: "Contact & Header", accordion: "contacts" },
  { id: 2, label: "Summary & Role", accordion: "summary" },
  { id: 3, label: "Experience & Projects", accordion: "experience" },
  { id: 4, label: "Education & Certs", accordion: "education" },
  { id: 5, label: "Skills & ATS Check", accordion: "skills" },
] as const;

type CreatorStageId = (typeof CREATOR_STAGES)[number]["id"];

const fieldClass =
  "mt-1 min-h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#111827] outline-none focus:border-[#0A66C2] focus:ring-2 focus:ring-[#0A66C2]/15";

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
  summary:
    "Backend engineer focused on building reliable APIs and data services. Experienced with TypeScript, Node.js, PostgreSQL, and cloud-native delivery.",
  skills: [
    { category: "Languages", items: ["TypeScript", "JavaScript", "Python", "SQL"] },
    { category: "Backend & Data", items: ["Node.js", "PostgreSQL", "REST APIs", "Redis"] },
    { category: "Infrastructure", items: ["Docker", "AWS", "Kubernetes", "CI/CD"] },
  ],
  experience: [
    {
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
    },
  ],
  projects: [
    {
      id: "sample-project",
      name: "Service Health Dashboard",
      role: "Developer",
      techStack: ["Node.js", "PostgreSQL", "Docker"],
      link: "",
      bullets: ["Created a dashboard for service health, request errors, and deployment status."],
    },
  ],
  education: [
    {
      id: "sample-education",
      degree: "B.E. Computer Science",
      institution: "National Institute of Technology",
      location: "Karnataka, India",
      startDate: "2018",
      endDate: "2022",
      score: "",
      coursework: ["Data Structures", "Database Systems", "Computer Networks"],
    },
  ],
  certifications: [],
  achievements: [
    {
      id: "sample-achievement",
      title: "Finalist, Campus Buildathon",
      organizer: "Tech Society",
      date: "2021",
      category: "hackathon",
      description: "Presented a prototype for improving access to campus services.",
    },
  ],
  activities: [],
};

function isResumeDraft(value: unknown): value is ResumeDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Partial<ResumeDraft>;
  return Boolean(
    draft.personal &&
      typeof draft.personal.fullName === "string" &&
      typeof draft.summary === "string" &&
      Array.isArray(draft.skills) &&
      Array.isArray(draft.experience) &&
      Array.isArray(draft.projects) &&
      Array.isArray(draft.education) &&
      Array.isArray(draft.certifications) &&
      Array.isArray(draft.achievements) &&
      Array.isArray(draft.activities),
  );
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function Accordion({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  count?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="border-b border-[#E3E3E3] last:border-b-0">
      <button
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-bold text-[#1F1F1F] hover:bg-[#F7F7F9]"
        onClick={onToggle}
        type="button"
      >
        <span className="truncate">{title}</span>
        <span className="flex items-center gap-2 shrink-0">
          {count && <span className="tabular-nums text-[11px] font-semibold text-[#0A66C2]">{count}</span>}
          {open ? <ChevronDown size={15} className="text-[#4D4B4B]" /> : <ChevronRight size={15} className="text-[#4D4B4B]" />}
        </span>
      </button>
      {open && <div className="grid gap-3 bg-[#F7F7F9]/60 px-4 pb-4 pt-2">{children}</div>}
    </div>
  );
}

function TagEditor({
  label,
  items,
  onChange,
  placeholder,
}: {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
}) {
  const [value, setValue] = useState("");
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = value.split(",").map((item) => item.trim()).filter(Boolean);
    onChange(Array.from(new Set([...items, ...values])));
    setValue("");
  }
  return (
    <div>
      <p className="text-[11px] font-semibold text-[#4D4B4B]">{label}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((item) => (
          <button
            className="rounded-full border border-[#E2E8F0] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#004182] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#991B1B]"
            key={item}
            onClick={() => onChange(items.filter((candidate) => candidate !== item))}
            title={`Remove ${item}`}
            type="button"
          >
            {item} ×
          </button>
        ))}
      </div>
      <form className="mt-2 flex gap-1.5" onSubmit={add}>
        <input
          className={`${fieldClass} mt-0 flex-1`}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          value={value}
        />
        <button className="button min-h-9 px-3 py-1 text-xs" type="submit">
          <Plus size={13} /> Add
        </button>
      </form>
    </div>
  );
}

type SelectedTarget =
  | { kind: "summary"; text: string }
  | { kind: "experience"; expIndex: number; bulletIndex: number; text: string }
  | { kind: "project"; projIndex: number; bulletIndex: number; text: string };

function recordToResumeDraft(record: ResumeRecord): ResumeDraft {
  const p = record.parsedProfile;
  return {
    personal: {
      fullName: sanitizeResumeText(p.contact.name ?? ""),
      headline: sanitizeResumeText(record.selectedDreamJob ?? ""),
      email: sanitizeResumeText(p.contact.email ?? ""),
      phone: sanitizeResumeText(p.contact.phone ?? ""),
      location: sanitizeResumeText(p.contact.location ?? ""),
      portfolioUrl: p.contact.links[0] ?? "",
    },
    summary: sanitizeResumeText(p.summary ?? ""),
    skills: p.skills.length ? [{ category: "Skills", items: p.skills }] : [],
    experience: p.experience.map((exp, idx) => ({
      id: `exp-${idx}-${crypto.randomUUID().slice(0, 6)}`,
      role: sanitizeResumeText(exp.title),
      organization: sanitizeResumeText(exp.organization),
      location: "",
      startDate: exp.dates,
      endDate: "",
      current: /present|current/iu.test(exp.dates),
      bullets: exp.bullets.map((b) => sanitizeResumeText(b)).filter(Boolean),
    })),
    projects: p.projects.map((proj, idx) => ({
      id: `proj-${idx}-${crypto.randomUUID().slice(0, 6)}`,
      name: sanitizeResumeText(proj.name),
      role: "",
      techStack: [],
      link: "",
      bullets: proj.bullets.map((b) => sanitizeResumeText(b)).filter(Boolean),
    })),
    education: p.education.map((edu, idx) => ({
      id: `edu-${idx}-${crypto.randomUUID().slice(0, 6)}`,
      degree: sanitizeResumeText(edu.qualification),
      institution: sanitizeResumeText(edu.institution),
      location: "",
      startDate: "",
      endDate: edu.dates,
      score: "",
      coursework: [],
    })),
    certifications: [],
    achievements: [],
    activities: [],
  };
}

function ResumeCreatorStudio() {
  const searchParams = useSearchParams();
  const resumeIdParam = searchParams.get("resumeId");
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();

  const [draft, setDraft] = useState<ResumeDraft>(createEmptyDraft);
  const [history, setHistory] = useState<ResumeDraft[]>([]);
  const [future, setFuture] = useState<ResumeDraft[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [resumeTitle, setResumeTitle] = useState("ATS Resume Draft");

  const [leftTab, setLeftTab] = useState<"builder" | "templates">("builder");
  const [activeStage, setActiveStage] = useState<CreatorStageId>(1);
  const [openAccordion, setOpenAccordion] = useState<string>("contacts");
  const [mobilePane, setMobilePane] = useState<"edit" | "preview" | "style">("edit");

  const [studioFont, setStudioFont] = useState<StudioFont>("sans");
  const [fontSizePx, setFontSizePx] = useState<number>(13);
  const [density, setDensity] = useState<StudioDensity>("standard");
  const [template, setTemplate] = useState<StudioTemplate>("classic");
  const [sectionOrder, setSectionOrder] = useState<SectionKey[]>(DEFAULT_SECTION_ORDER);

  const [imageResult, setImageResult] = useState<ScanAutofillResponse | null>(null);
  const [urlResult, setUrlResult] = useState<ScanAutofillResponse | null>(null);
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [ignoredAlignment, setIgnoredAlignment] = useState(false);

  const [selectedTarget, setSelectedTarget] = useState<SelectedTarget | null>(null);
  const [jdPrompt, setJdPrompt] = useState("");
  const [showJdInput, setShowJdInput] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<BulletRewriteItem | null>(null);
  const [sessionResumeId, setSessionResumeId] = useState<string | null>(null);

  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const scanFileRef = useRef<HTMLInputElement>(null);

  const stageCompletion = useMemo(() => ({
    1: Boolean(draft.personal.fullName.trim() && draft.personal.email.trim()),
    2: Boolean(draft.summary.trim() && draft.personal.headline.trim()),
    3: draft.experience.length > 0 || draft.projects.length > 0,
    4: draft.education.length > 0 || draft.certifications.length > 0,
    5: draft.skills.some((group) => group.items.length > 0),
  }), [draft]);

  function selectStage(stageId: CreatorStageId) {
    const stage = CREATOR_STAGES.find((item) => item.id === stageId);
    if (!stage) return;
    setActiveStage(stageId);
    setLeftTab("builder");
    setOpenAccordion(stage.accordion);
  }

  useEffect(() => {
    if (resumeIdParam) {
      let active = true;
      setBusy("load");
      setError("");
      void getResume(resumeIdParam)
        .then((record) => {
          if (!active) return;
          const hydrated = recordToResumeDraft(record);
          setDraft(hydrated);
          setHistory([]);
          setFuture([]);
          setSessionResumeId(record.id);
          setResumeTitle(hydrated.personal.fullName ? `${hydrated.personal.fullName} Resume` : record.fileName);
          setNotice(`Loaded "${record.fileName}" into the 5-stage builder.`);
        })
        .catch((cause) => {
          if (active) setError(safeErrorMessage(cause, "Could not load the selected resume."));
        })
        .finally(() => {
          if (active) {
            setBusy("");
            setLoaded(true);
          }
        });
      return () => {
        active = false;
      };
    }

    try {
      const saved = localStorage.getItem("resume-creator-draft-v1");
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (isResumeDraft(parsed)) {
          setDraft(parsed);
          if (parsed.personal.fullName.trim()) setResumeTitle(`${parsed.personal.fullName.trim()} Resume`);
        }
      }
    } catch (cause) {
      setError(`Saved draft could not be loaded: ${safeErrorMessage(cause, "Invalid saved draft.")}`);
    } finally {
      setLoaded(true);
    }
  }, [resumeIdParam]);

  useEffect(() => {
    if (loaded) localStorage.setItem("resume-creator-draft-v1", JSON.stringify(draft));
  }, [draft, loaded]);

  function commitDraft(updater: (current: ResumeDraft) => ResumeDraft) {
    setDraft((current) => {
      const next = updater(current);
      setHistory((prev) => [...prev.slice(-19), current]);
      setFuture([]);
      return next;
    });
  }

  function undo() {
    if (!history.length) return;
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setFuture((prev) => [draft, ...prev.slice(0, 19)]);
    setDraft(previous);
  }

  function redo() {
    if (!future.length) return;
    const next = future[0];
    setFuture((prev) => prev.slice(1));
    setHistory((prev) => [...prev.slice(-19), draft]);
    setDraft(next);
  }

  const draftSkillKeys = useMemo(
    () => new Set(draft.skills.flatMap((group) => group.items.map((item) => item.trim().toLowerCase()))),
    [draft.skills],
  );

  const missingAlignmentSkills = useMemo(() => {
    const sourceSkills = career.profile?.skills ?? [];
    return sourceSkills.filter((skill) => skill.trim() && !draftSkillKeys.has(skill.trim().toLowerCase()));
  }, [career.profile?.skills, draftSkillKeys]);

  const previewSkills = useMemo(
    () => draft.skills.flatMap((group) => group.items).filter(Boolean),
    [draft.skills],
  );

  function addAlignedSkills() {
    if (!missingAlignmentSkills.length) return;
    commitDraft((current) => {
      const skills = [...current.skills];
      if (skills.length > 0) {
        skills[0] = {
          ...skills[0],
          items: Array.from(new Set([...skills[0].items, ...missingAlignmentSkills])),
        };
      } else {
        skills.push({ category: "Technical Skills", items: missingAlignmentSkills });
      }
      return { ...current, skills };
    });
    toast(`Added ${missingAlignmentSkills.length} skills from your Career Profile.`, "success");
  }

  function setPersonal(key: keyof ResumeDraft["personal"], value: string) {
    commitDraft((current) => ({ ...current, personal: { ...current.personal, [key]: value } }));
  }

  function updateExperience(index: number, patch: Partial<ResumeDraft["experience"][number]>) {
    commitDraft((current) => ({
      ...current,
      experience: current.experience.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    }));
  }

  function updateProject(index: number, patch: Partial<ResumeDraft["projects"][number]>) {
    commitDraft((current) => ({
      ...current,
      projects: current.projects.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    }));
  }

  function updateEducation(index: number, patch: Partial<ResumeDraft["education"][number]>) {
    commitDraft((current) => ({
      ...current,
      education: current.education.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    }));
  }

  function reorderExperience(index: number, direction: -1 | 1) {
    const target = index + direction;
    commitDraft((current) => {
      if (target < 0 || target >= current.experience.length) return current;
      const experience = current.experience.slice();
      [experience[index], experience[target]] = [experience[target], experience[index]];
      return { ...current, experience };
    });
  }

  function moveSection(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= sectionOrder.length) return;
    const next = sectionOrder.slice();
    [next[index], next[target]] = [next[target], next[index]];
    setSectionOrder(next);
  }

  function mergeScan(result: ScanAutofillResponse) {
    const patch = result.suggestedPatch;
    commitDraft((current) => {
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
        personal: patch.personal
          ? {
              ...current.personal,
              fullName: current.personal.fullName || patch.personal.fullName || "",
              headline: current.personal.headline || patch.personal.headline || "",
              email: current.personal.email || patch.personal.email || "",
              phone: current.personal.phone || patch.personal.phone || "",
              location: current.personal.location || patch.personal.location || "",
              portfolioUrl: current.personal.portfolioUrl || patch.personal.portfolioUrl || "",
            }
          : current.personal,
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
    setNotice("Suggested fields merged into your draft.");
  }

  async function submitImage(file: File | undefined) {
    if (!file) return;
    if (!/\.(?:pdf|docx|png|jpe?g|webp)$/iu.test(file.name)) {
      setError("Choose a PDF, DOCX, PNG, JPG, JPEG, or WEBP file.");
      return;
    }
    if (file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
      setError(`Choose a file no larger than ${MAX_DOCUMENT_UPLOAD_LABEL}.`);
      return;
    }
    setBusy("image");
    setError("");
    setNotice("");
    try {
      setImageResult(await scanCreatorImage(file));
    } catch (cause) {
      setError(safeErrorMessage(cause, "Document scan failed."));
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
      downloadBlob(blob, `${(draft.personal.fullName || resumeTitle).trim().replace(/\s+/gu, "-") || "resume"}.${format}`);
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
    } finally {
      setBusy("");
    }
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
      commitDraft((current) => ({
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
      if (profile.personal.fullName) setResumeTitle(`${profile.personal.fullName} Resume`);
      setNotice("Career profile synced into draft.");
      toast("Career profile synced into draft.", "success");
    } catch (cause) {
      const message = safeErrorMessage(cause, "Career profile could not be synced.");
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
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
    toast("Creator edits saved to your Career Profile.", "success");
  }

  function suggestSummary() {
    const identity = [draft.personal.headline, draft.personal.location].filter(Boolean).join(" based in ");
    const skills = previewSkills.slice(0, 6);
    const experience = draft.experience.filter((item) => item.role || item.organization);
    const projects = draft.projects.filter((item) => item.name);
    const clauses = [
      identity ? `${identity}.` : "",
      skills.length ? `Skilled in ${skills.join(", ")}.` : "",
      experience.length
        ? `Experience includes ${experience.slice(0, 2).map((item) => [item.role, item.organization].filter(Boolean).join(" at ")).join(" and ")}.`
        : "",
      projects.length ? `Selected work includes ${projects.slice(0, 2).map((item) => item.name).join(" and ")}.` : "",
    ].filter(Boolean);
    commitDraft((current) => ({ ...current, summary: clauses.join(" ") }));
  }

  async function runInlineAiAction(mode: "rewrite" | "match" | "clarity") {
    if (!selectedTarget || !selectedTarget.text.trim()) {
      toast("Select a summary or bullet on the resume preview first.", "info");
      return;
    }
    if (mode === "match" && !jdPrompt.trim()) {
      setShowJdInput(true);
      return;
    }
    setBusy("ai-inline");
    setError("");
    try {
      let targetResumeId = sessionResumeId || resolveActiveResumeId(career.profile, settings.ownedResumeIds);
      if (!targetResumeId) {
        const saved = await saveAndAnalyzeResume(draft);
        targetResumeId = saved.resume.id;
        setSessionResumeId(targetResumeId);
      }
      const roleContext = career.profile?.workingStatus.targetDreamRole || draft.personal.headline || "Software Engineer";
      const jobDescription =
        mode === "match"
          ? jdPrompt.trim()
          : mode === "clarity"
            ? `Improve clarity, active verb phrasing, and concise impact for a ${roleContext} resume while preserving every fact.`
            : `Align and strengthen bullet phrasing for a ${roleContext} role with skills: ${previewSkills.slice(0, 8).join(", ") || roleContext}.`;
      const result = await rewriteBullets(targetResumeId, {
        jobDescription,
        bullets: [selectedTarget.text.trim()],
      });
      if (result.rewrites[0]) {
        setAiSuggestion(result.rewrites[0]);
      }
    } catch (cause) {
      toast(safeErrorMessage(cause, "Could not rewrite this selection."), "error");
    } finally {
      setBusy("");
    }
  }

  function applyAiSuggestion() {
    if (!selectedTarget || !aiSuggestion) return;
    const text = aiSuggestion.rewrittenBullet;
    if (selectedTarget.kind === "summary") {
      commitDraft((current) => ({ ...current, summary: text }));
    } else if (selectedTarget.kind === "experience") {
      commitDraft((current) => ({
        ...current,
        experience: current.experience.map((item, idx) =>
          idx === selectedTarget.expIndex
            ? {
                ...item,
                bullets: item.bullets.map((b, bIdx) => (bIdx === selectedTarget.bulletIndex ? text : b)),
              }
            : item,
        ),
      }));
    } else {
      commitDraft((current) => ({
        ...current,
        projects: current.projects.map((item, idx) =>
          idx === selectedTarget.projIndex
            ? {
                ...item,
                bullets: item.bullets.map((b, bIdx) => (bIdx === selectedTarget.bulletIndex ? text : b)),
              }
            : item,
        ),
      }));
    }
    setSelectedTarget({ ...selectedTarget, text });
    setAiSuggestion(null);
    toast("Applied rewrite to your resume draft.", "success");
  }

  const fontStyleClass =
    studioFont === "serif" ? "font-serif" : studioFont === "mono" ? "font-mono" : "font-sans";
  const densitySpacingClass =
    density === "compact" ? "p-6 space-y-3" : density === "relaxed" ? "p-10 space-y-5" : "p-8 space-y-4";

  const contactLine = [
    draft.personal.email,
    draft.personal.phone,
    draft.personal.location,
    draft.personal.portfolioUrl,
  ]
    .filter(Boolean)
    .join(" | ");

  function renderPreviewSection(key: SectionKey) {
    if (key === "summary") {
      return (
        <section className="mt-3" key={key}>
          <h3 className="mb-1.5 border-b border-[#D2D2D2] pb-0.5 text-[11px] font-bold tracking-wider text-[#1F1F1F]">
            {SECTION_LABELS[key]}
          </h3>
          <div
            className={`cursor-pointer rounded-md p-1.5 transition-colors ${
              selectedTarget?.kind === "summary"
                ? "ring-2 ring-[#0A66C2] bg-[#EFF6FF]/60"
                : "hover:bg-[#F7F7F9]"
            }`}
            onClick={() => {
              setSelectedTarget({ kind: "summary", text: draft.summary });
              setAiSuggestion(null);
            }}
            role="button"
            tabIndex={0}
          >
            <p className="leading-relaxed text-[#1F1F1F]">
              {draft.summary || "Click here or use Professional Summary on the left to add your summary."}
            </p>
          </div>
        </section>
      );
    }

    if (key === "skills" && draft.skills.some((g) => g.items.length > 0)) {
      return (
        <section className="mt-3" key={key}>
          <h3 className="mb-1.5 border-b border-[#D2D2D2] pb-0.5 text-[11px] font-bold tracking-wider text-[#1F1F1F]">
            {SECTION_LABELS[key]}
          </h3>
          {draft.skills.map((group, idx) =>
            group.items.length ? (
              <p className="mb-1 leading-relaxed text-[#4D4B4B]" key={`${group.category}-${idx}`}>
                <strong className="text-[#1F1F1F]">{group.category || "Skills"}:</strong> {group.items.join(", ")}
              </p>
            ) : null,
          )}
        </section>
      );
    }

    if (key === "experience" && draft.experience.length > 0) {
      return (
        <section className="mt-3" key={key}>
          <h3 className="mb-1.5 border-b border-[#D2D2D2] pb-0.5 text-[11px] font-bold tracking-wider text-[#1F1F1F]">
            {SECTION_LABELS[key]}
          </h3>
          {draft.experience.map((item, expIndex) => (
            <div className="mb-2.5" key={item.id}>
              <p className="font-bold text-[#1F1F1F]">
                {[item.role || "Role", item.organization].filter(Boolean).join(" @ ")}
              </p>
              <p className="text-[11px] text-[#4D4B4B]">
                {[item.location, item.startDate, item.current ? "Present" : item.endDate].filter(Boolean).join(" · ")}
              </p>
              <ul className="ml-4 mt-1 list-disc space-y-1">
                {item.bullets
                  .filter((b) => b.trim())
                  .map((bullet, bulletIndex) => {
                    const isSelected =
                      selectedTarget?.kind === "experience" &&
                      selectedTarget.expIndex === expIndex &&
                      selectedTarget.bulletIndex === bulletIndex;
                    return (
                      <li
                        className={`cursor-pointer rounded px-1 py-0.5 transition-colors ${
                          isSelected ? "ring-2 ring-[#0A66C2] bg-[#EFF6FF]/60" : "hover:bg-[#F7F7F9]"
                        }`}
                        key={`${expIndex}-${bulletIndex}`}
                        onClick={() => {
                          setSelectedTarget({ kind: "experience", expIndex, bulletIndex, text: bullet });
                          setAiSuggestion(null);
                        }}
                      >
                        {bullet}
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </section>
      );
    }

    if (key === "projects" && draft.projects.length > 0) {
      return (
        <section className="mt-3" key={key}>
          <h3 className="mb-1.5 border-b border-[#D2D2D2] pb-0.5 text-[11px] font-bold tracking-wider text-[#1F1F1F]">
            {SECTION_LABELS[key]}
          </h3>
          {draft.projects.map((item, projIndex) => (
            <div className="mb-2.5" key={item.id}>
              <p className="font-bold text-[#1F1F1F]">{[item.name || "Project", item.role].filter(Boolean).join(" | ")}</p>
              <p className="text-[11px] text-[#4D4B4B]">{[item.techStack.join(", "), item.link].filter(Boolean).join(" | ")}</p>
              <ul className="ml-4 mt-1 list-disc space-y-1">
                {item.bullets
                  .filter((b) => b.trim())
                  .map((bullet, bulletIndex) => {
                    const isSelected =
                      selectedTarget?.kind === "project" &&
                      selectedTarget.projIndex === projIndex &&
                      selectedTarget.bulletIndex === bulletIndex;
                    return (
                      <li
                        className={`cursor-pointer rounded px-1 py-0.5 transition-colors ${
                          isSelected ? "ring-2 ring-[#0A66C2] bg-[#EFF6FF]/60" : "hover:bg-[#F7F7F9]"
                        }`}
                        key={`${projIndex}-${bulletIndex}`}
                        onClick={() => {
                          setSelectedTarget({ kind: "project", projIndex, bulletIndex, text: bullet });
                          setAiSuggestion(null);
                        }}
                      >
                        {bullet}
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </section>
      );
    }

    if (key === "education" && draft.education.length > 0) {
      return (
        <section className="mt-3" key={key}>
          <h3 className="mb-1.5 border-b border-[#D2D2D2] pb-0.5 text-[11px] font-bold tracking-wider text-[#1F1F1F]">
            {SECTION_LABELS[key]}
          </h3>
          {draft.education.map((item) => (
            <div className="mb-2" key={item.id}>
              <p className="font-bold text-[#1F1F1F]">{[item.degree || "Degree", item.institution].filter(Boolean).join(" | ")}</p>
              <p className="text-[11px] text-[#4D4B4B]">
                {[item.location, item.startDate, item.endDate, item.score].filter(Boolean).join(" · ")}
              </p>
              {item.coursework.length > 0 && (
                <p className="text-[11px] text-[#4D4B4B]">Relevant Coursework: {item.coursework.join(", ")}</p>
              )}
            </div>
          ))}
        </section>
      );
    }

    if (key === "certifications" && draft.certifications.length > 0) {
      return (
        <section className="mt-3" key={key}>
          <h3 className="mb-1.5 border-b border-[#D2D2D2] pb-0.5 text-[11px] font-bold tracking-wider text-[#1F1F1F]">
            {SECTION_LABELS[key]}
          </h3>
          {draft.certifications.map((item) => (
            <p className="mb-1 text-[#4D4B4B]" key={item.id}>
              {[item.name, item.issuer, item.date, item.credentialId].filter(Boolean).join(" | ")}
            </p>
          ))}
        </section>
      );
    }

    if (key === "achievements" && draft.achievements.length > 0) {
      return (
        <section className="mt-3" key={key}>
          <h3 className="mb-1.5 border-b border-[#D2D2D2] pb-0.5 text-[11px] font-bold tracking-wider text-[#1F1F1F]">
            {SECTION_LABELS[key]}
          </h3>
          {draft.achievements.map((item) => (
            <div className="mb-1.5" key={item.id}>
              <p className="font-semibold text-[#1F1F1F]">
                {[item.title, item.organizer, item.date].filter(Boolean).join(" | ")}
              </p>
              {item.description && <p className="text-[#4D4B4B]">{item.description}</p>}
            </div>
          ))}
        </section>
      );
    }

    if (key === "activities" && draft.activities.length > 0) {
      return (
        <section className="mt-3" key={key}>
          <h3 className="mb-1.5 border-b border-[#D2D2D2] pb-0.5 text-[11px] font-bold tracking-wider text-[#1F1F1F]">
            {SECTION_LABELS[key]}
          </h3>
          {draft.activities.map((item) => (
            <div className="mb-1.5" key={item.id}>
              <p className="font-semibold text-[#1F1F1F]">
                {[item.role, item.organization, item.dates].filter(Boolean).join(" | ")}
              </p>
              {item.description && <p className="text-[#4D4B4B]">{item.description}</p>}
            </div>
          ))}
        </section>
      );
    }

    return null;
  }

  return (
    <main className="page-shell">
      {/* Top Studio Bar */}
      <header className="card p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1">
            <button
              aria-label="Undo edit"
              className="icon-button"
              disabled={!history.length}
              onClick={undo}
              title="Undo"
              type="button"
            >
              <Undo2 size={15} />
            </button>
            <button
              aria-label="Redo edit"
              className="icon-button"
              disabled={!future.length}
              onClick={redo}
              title="Redo"
              type="button"
            >
              <Redo2 size={15} />
            </button>
          </div>
          <span className="pill pill-green text-xs">Autosaved locally</span>
          <input
            aria-label="Resume title"
            className="min-w-[160px] max-w-[260px] rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-bold text-[#1F1F1F] hover:border-[#D2D2D2] focus:border-[#0A66C2] focus:bg-white focus:outline-none"
            onChange={(event) => setResumeTitle(event.target.value)}
            value={resumeTitle}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            className="button text-xs"
            onClick={() => {
              commitDraft(() => sampleDraft);
              setResumeTitle(`${sampleDraft.personal.fullName} Resume`);
              setNotice("Sample draft loaded.");
            }}
            type="button"
          >
            Load Sample
          </button>
          <button
            className="button button-soft-accent text-xs"
            disabled={Boolean(busy)}
            onClick={() => void saveAnalyze()}
            type="button"
          >
            {busy === "save" ? <LoaderCircle className="animate-spin" size={14} /> : <Sparkles size={14} />}
            {busy === "save" ? "Analyzing…" : "Analyze"}
          </button>
          <button
            className="button button-primary text-xs"
            disabled={Boolean(busy)}
            onClick={() => void download("pdf")}
            type="button"
          >
            {busy === "pdf" ? <LoaderCircle className="animate-spin" size={14} /> : <Download size={14} />}
            Export PDF
          </button>
          <button
            className="button text-xs"
            disabled={Boolean(busy)}
            onClick={() => void download("docx")}
            type="button"
          >
            Export DOCX
          </button>
        </div>
      </header>

      {error && <p className="error-note mb-4" role="alert">{error}</p>}
      {notice && <p className="mb-4 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#065F46]" role="status">{notice}</p>}

      {/* 5-Stage Guided Builder Stepper */}
      <nav aria-label="5-stage resume builder" className="card mb-4 p-3 sm:px-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {CREATOR_STAGES.map((stage) => {
            const isCurrent = activeStage === stage.id;
            const isDone = stageCompletion[stage.id];
            return (
              <button
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                  isCurrent
                    ? "border-[#0A66C2] bg-[#EFF6FF] text-[#004182]"
                    : isDone
                      ? "border-[#A7F3D0] bg-[#ECFDF5]/60 text-[#065F46] hover:border-[#057642]"
                      : "border-[#E2E8F0] bg-white text-[#4B5563] hover:border-[#CBD5E1]"
                }`}
                key={stage.id}
                onClick={() => selectStage(stage.id)}
                type="button"
              >
                <span
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                    isCurrent
                      ? "bg-[#0A66C2] text-white"
                      : isDone
                        ? "bg-[#057642] text-white"
                        : "bg-[#F1F5F9] text-[#4B5563]"
                  }`}
                >
                  {isDone && !isCurrent ? <Check size={12} /> : stage.id}
                </span>
                <span className="truncate text-xs font-semibold">{stage.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile < 1024px 3-Pane Toggle */}
      <div aria-label="Resume builder view" className="creator-view-toggle mb-4" role="tablist">
        <button
          aria-selected={mobilePane === "edit"}
          className={mobilePane === "edit" ? "selected" : ""}
          onClick={() => setMobilePane("edit")}
          role="tab"
          type="button"
        >
          Edit Stage (1–5)
        </button>
        <button
          aria-selected={mobilePane === "preview"}
          className={mobilePane === "preview" ? "selected" : ""}
          onClick={() => setMobilePane("preview")}
          role="tab"
          type="button"
        >
          Live ATS Preview
        </button>
        <button
          aria-selected={mobilePane === "style"}
          className={mobilePane === "style" ? "selected" : ""}
          onClick={() => setMobilePane("style")}
          role="tab"
          type="button"
        >
          Style &amp; Skills
        </button>
      </div>

      {/* 3-Column Studio Workspace */}
      <div className="grid items-start gap-5 lg:grid-cols-[310px_minmax(0,1fr)_280px]">
        {/* LEFT COLUMN: Builder / Templates + Accordions + Scan Tools */}
        <aside className={`creator-mobile-pane grid gap-4 ${mobilePane !== "edit" ? "mobile-pane-hidden lg:grid" : ""}`}>
          <div className="card overflow-hidden">
            <div className="grid grid-cols-2 gap-1 bg-[#F7F7F9] p-1.5 border-b border-[#E3E3E3]">
              <button
                className={`rounded-lg py-2 text-xs font-bold transition-colors ${
                  leftTab === "builder" ? "bg-white text-[#1F1F1F] shadow-sm" : "text-[#4D4B4B]"
                }`}
                onClick={() => setLeftTab("builder")}
                type="button"
              >
                Builder
              </button>
              <button
                className={`rounded-lg py-2 text-xs font-bold transition-colors ${
                  leftTab === "templates" ? "bg-white text-[#1F1F1F] shadow-sm" : "text-[#4D4B4B]"
                }`}
                onClick={() => setLeftTab("templates")}
                type="button"
              >
                Templates
              </button>
            </div>

            {leftTab === "builder" ? (
              <div>
                <div className="border-b border-[#E3E3E3] bg-[#EFF6FF]/60 p-3 grid gap-2">
                  <button
                    className="button button-soft-accent w-full text-xs"
                    disabled={Boolean(busy) || !career.profile || career.isLocked}
                    onClick={() => void syncFromCareerProfile()}
                    type="button"
                  >
                    <FileText size={14} />
                    {busy === "profile" ? "Importing…" : "Import from Career Profile"}
                  </button>
                  <div className="flex gap-2">
                    <input
                      ref={scanFileRef}
                      accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(event) => {
                        void submitImage(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                      type="file"
                    />
                    <button
                      className="button flex-1 min-h-9 px-3 py-1.5 text-xs"
                      disabled={Boolean(busy)}
                      onClick={() => scanFileRef.current?.click()}
                      type="button"
                    >
                      {busy === "image" ? <LoaderCircle className="animate-spin" size={13} /> : <FileImage size={13} />}
                      Scan File/OCR
                    </button>
                    <button
                      className="button flex-1 min-h-9 px-3 py-1.5 text-xs"
                      onClick={() => setOpenAccordion("url")}
                      type="button"
                    >
                      <Globe size={13} />
                      Scan Site
                    </button>
                  </div>

                  {imageResult && (
                    <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-2.5 text-xs">
                      <p className="font-bold text-[#065F46]">Detected: {imageResult.detectedSection}</p>
                      <button
                        className="button button-primary mt-2 w-full min-h-8 py-1 text-xs"
                        onClick={() => mergeScan(imageResult)}
                        type="button"
                      >
                        Merge Extracted Fields
                      </button>
                    </div>
                  )}
                </div>

                {openAccordion === "url" && (
                  <div className="border-b border-[#E3E3E3] bg-[#F7F7F9] p-3 grid gap-2">
                    <p className="text-[11px] font-bold text-[#1F1F1F]">Scan Personal Website</p>
                    <form
                      className="flex gap-1.5"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void submitUrl();
                      }}
                    >
                      <input
                        className={`${fieldClass} mt-0 flex-1`}
                        onChange={(event) => setPortfolioUrl(event.target.value)}
                        placeholder="https://your-site.example"
                        type="url"
                        value={portfolioUrl}
                      />
                      <button className="button button-primary min-h-9 px-3 text-xs" disabled={!portfolioUrl.trim() || Boolean(busy)} type="submit">
                        Scan
                      </button>
                    </form>
                    {urlResult && (
                      <button className="button button-soft-accent text-xs" onClick={() => mergeScan(urlResult)} type="button">
                        Merge Website Details
                      </button>
                    )}
                  </div>
                )}

                <Accordion
                  open={openAccordion === "summary"}
                  onToggle={() => setOpenAccordion(openAccordion === "summary" ? "" : "summary")}
                  title="Professional Summary"
                >
                  <label className="field-label">
                    Target Role / Headline
                    <input
                      className={fieldClass}
                      onChange={(event) => setPersonal("headline", event.target.value)}
                      placeholder="e.g. Full-Stack Software Engineer"
                      value={draft.personal.headline}
                    />
                  </label>
                  <textarea
                    className={`${fieldClass} min-h-24`}
                    onChange={(event) => commitDraft((current) => ({ ...current, summary: event.target.value }))}
                    placeholder="Write a brief summary of your verifiable experience…"
                    value={draft.summary}
                  />
                  <button className="button button-primary text-xs" onClick={suggestSummary} type="button">
                    <Plus size={14} /> Add my summary
                  </button>
                </Accordion>

                <Accordion
                  count={String(draft.experience.length)}
                  open={openAccordion === "experience"}
                  onToggle={() => setOpenAccordion(openAccordion === "experience" ? "" : "experience")}
                  title="Work Experience"
                >
                  {draft.experience.map((item, idx) => (
                    <div className="rounded-xl border border-[#E3E3E3] bg-white p-3 grid gap-2" key={item.id}>
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex gap-1">
                          <button className="icon-button h-7 w-7" disabled={idx === 0} onClick={() => reorderExperience(idx, -1)} type="button">
                            <ArrowUp size={12} />
                          </button>
                          <button className="icon-button h-7 w-7" disabled={idx === draft.experience.length - 1} onClick={() => reorderExperience(idx, 1)} type="button">
                            <ArrowDown size={12} />
                          </button>
                        </div>
                        <button
                          className="icon-button danger-icon h-7 w-7"
                          onClick={() => commitDraft((c) => ({ ...c, experience: c.experience.filter((e) => e.id !== item.id) }))}
                          type="button"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <input className={fieldClass} onChange={(e) => updateExperience(idx, { role: e.target.value })} placeholder="Role" value={item.role} />
                      <input className={fieldClass} onChange={(e) => updateExperience(idx, { organization: e.target.value })} placeholder="Organization" value={item.organization} />
                      <div className="grid grid-cols-2 gap-1.5">
                        <input className={fieldClass} onChange={(e) => updateExperience(idx, { startDate: e.target.value })} placeholder="Start" value={item.startDate} />
                        <input className={fieldClass} onChange={(e) => updateExperience(idx, { endDate: e.target.value })} placeholder="End" value={item.endDate} />
                      </div>
                      <label className="flex items-center gap-2 text-[11px] text-[#4D4B4B]">
                        <input checked={item.current} className="accent-[#0A66C2]" onChange={(e) => updateExperience(idx, { current: e.target.checked })} type="checkbox" />
                        Current role
                      </label>
                      <textarea
                        className={`${fieldClass} min-h-20`}
                        onChange={(e) => updateExperience(idx, { bullets: e.target.value.split("\n") })}
                        placeholder="Impact bullets (one per line)"
                        value={item.bullets.join("\n")}
                      />
                    </div>
                  ))}
                  <button
                    className="button text-xs"
                    onClick={() =>
                      commitDraft((c) => ({
                        ...c,
                        experience: [...c.experience, { id: id(), role: "", organization: "", location: "", startDate: "", endDate: "", current: false, bullets: [""] }],
                      }))
                    }
                    type="button"
                  >
                    <Plus size={14} /> Add Experience
                  </button>
                </Accordion>

                <Accordion
                  count={String(draft.projects.length)}
                  open={openAccordion === "projects"}
                  onToggle={() => setOpenAccordion(openAccordion === "projects" ? "" : "projects")}
                  title="Projects"
                >
                  {draft.projects.map((item, idx) => (
                    <div className="rounded-xl border border-[#E3E3E3] bg-white p-3 grid gap-2" key={item.id}>
                      <div className="flex justify-end">
                        <button className="icon-button danger-icon h-7 w-7" onClick={() => commitDraft((c) => ({ ...c, projects: c.projects.filter((e) => e.id !== item.id) }))} type="button">
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <input className={fieldClass} onChange={(e) => updateProject(idx, { name: e.target.value })} placeholder="Project name" value={item.name} />
                      <input className={fieldClass} onChange={(e) => updateProject(idx, { role: e.target.value })} placeholder="Role" value={item.role} />
                      <TagEditor items={item.techStack} label="Tech stack" onChange={(techStack) => updateProject(idx, { techStack })} placeholder="TypeScript, Docker…" />
                      <textarea className={`${fieldClass} min-h-16`} onChange={(e) => updateProject(idx, { bullets: e.target.value.split("\n") })} placeholder="Highlights (one per line)" value={item.bullets.join("\n")} />
                    </div>
                  ))}
                  <button
                    className="button text-xs"
                    onClick={() =>
                      commitDraft((c) => ({
                        ...c,
                        projects: [...c.projects, { id: id(), name: "", role: "", techStack: [], link: "", bullets: [""] }],
                      }))
                    }
                    type="button"
                  >
                    <Plus size={14} /> Add Project
                  </button>
                </Accordion>

                <Accordion
                  count={String(draft.education.length)}
                  open={openAccordion === "education"}
                  onToggle={() => setOpenAccordion(openAccordion === "education" ? "" : "education")}
                  title="Education"
                >
                  {draft.education.map((item, idx) => (
                    <div className="rounded-xl border border-[#E3E3E3] bg-white p-3 grid gap-2" key={item.id}>
                      <div className="flex justify-end">
                        <button className="icon-button danger-icon h-7 w-7" onClick={() => commitDraft((c) => ({ ...c, education: c.education.filter((e) => e.id !== item.id) }))} type="button">
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <input className={fieldClass} onChange={(e) => updateEducation(idx, { degree: e.target.value })} placeholder="Degree" value={item.degree} />
                      <input className={fieldClass} onChange={(e) => updateEducation(idx, { institution: e.target.value })} placeholder="Institution" value={item.institution} />
                      <div className="grid grid-cols-2 gap-1.5">
                        <input className={fieldClass} onChange={(e) => updateEducation(idx, { startDate: e.target.value })} placeholder="Start" value={item.startDate} />
                        <input className={fieldClass} onChange={(e) => updateEducation(idx, { endDate: e.target.value })} placeholder="End" value={item.endDate} />
                      </div>
                      <input className={fieldClass} onChange={(e) => updateEducation(idx, { score: e.target.value })} placeholder="Score / GPA" value={item.score} />
                    </div>
                  ))}
                  <button
                    className="button text-xs"
                    onClick={() =>
                      commitDraft((c) => ({
                        ...c,
                        education: [...c.education, { id: id(), degree: "", institution: "", location: "", startDate: "", endDate: "", score: "", coursework: [] }],
                      }))
                    }
                    type="button"
                  >
                    <Plus size={14} /> Add Education
                  </button>
                </Accordion>

                <Accordion
                  count={String(draft.certifications.length)}
                  open={openAccordion === "certifications"}
                  onToggle={() => setOpenAccordion(openAccordion === "certifications" ? "" : "certifications")}
                  title="Certifications"
                >
                  {draft.certifications.map((item) => (
                    <div className="rounded-xl border border-[#E3E3E3] bg-white p-3 grid gap-2" key={item.id}>
                      <div className="flex justify-end">
                        <button className="icon-button danger-icon h-7 w-7" onClick={() => commitDraft((c) => ({ ...c, certifications: c.certifications.filter((e) => e.id !== item.id) }))} type="button">
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <input className={fieldClass} onChange={(e) => commitDraft((c) => ({ ...c, certifications: c.certifications.map((entry) => (entry.id === item.id ? { ...entry, name: e.target.value } : entry)) }))} placeholder="Certification name" value={item.name} />
                      <input className={fieldClass} onChange={(e) => commitDraft((c) => ({ ...c, certifications: c.certifications.map((entry) => (entry.id === item.id ? { ...entry, issuer: e.target.value } : entry)) }))} placeholder="Issuer" value={item.issuer} />
                      <input className={fieldClass} onChange={(e) => commitDraft((c) => ({ ...c, certifications: c.certifications.map((entry) => (entry.id === item.id ? { ...entry, date: e.target.value } : entry)) }))} placeholder="Date" value={item.date} />
                    </div>
                  ))}
                  <button
                    className="button text-xs"
                    onClick={() => commitDraft((c) => ({ ...c, certifications: [...c.certifications, { id: id(), name: "", issuer: "", date: "", credentialId: "" }] }))}
                    type="button"
                  >
                    <Plus size={14} /> Add Certification
                  </button>
                </Accordion>

                <Accordion
                  count={String(draft.achievements.length)}
                  open={openAccordion === "achievements"}
                  onToggle={() => setOpenAccordion(openAccordion === "achievements" ? "" : "achievements")}
                  title="Achievements"
                >
                  {draft.achievements.map((item) => (
                    <div className="rounded-xl border border-[#E3E3E3] bg-white p-3 grid gap-2" key={item.id}>
                      <div className="flex justify-end">
                        <button className="icon-button danger-icon h-7 w-7" onClick={() => commitDraft((c) => ({ ...c, achievements: c.achievements.filter((e) => e.id !== item.id) }))} type="button">
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <input className={fieldClass} onChange={(e) => commitDraft((c) => ({ ...c, achievements: c.achievements.map((entry) => (entry.id === item.id ? { ...entry, title: e.target.value } : entry)) }))} placeholder="Title" value={item.title} />
                      <input className={fieldClass} onChange={(e) => commitDraft((c) => ({ ...c, achievements: c.achievements.map((entry) => (entry.id === item.id ? { ...entry, organizer: e.target.value } : entry)) }))} placeholder="Organizer" value={item.organizer} />
                      <textarea className={fieldClass} onChange={(e) => commitDraft((c) => ({ ...c, achievements: c.achievements.map((entry) => (entry.id === item.id ? { ...entry, description: e.target.value } : entry)) }))} placeholder="Description" value={item.description} />
                    </div>
                  ))}
                  <button
                    className="button text-xs"
                    onClick={() => commitDraft((c) => ({ ...c, achievements: [...c.achievements, { id: id(), title: "", organizer: "", date: "", category: "other", description: "" }] }))}
                    type="button"
                  >
                    <Plus size={14} /> Add Achievement
                  </button>
                </Accordion>

                <Accordion
                  open={openAccordion === "contacts"}
                  onToggle={() => setOpenAccordion(openAccordion === "contacts" ? "" : "contacts")}
                  title="Contacts"
                >
                  <input className={fieldClass} onChange={(e) => setPersonal("fullName", e.target.value)} placeholder="Full Name" value={draft.personal.fullName} />
                  <input className={fieldClass} onChange={(e) => setPersonal("headline", e.target.value)} placeholder="Headline / Target Role" value={draft.personal.headline} />
                  <input className={fieldClass} onChange={(e) => setPersonal("email", e.target.value)} placeholder="Email" type="email" value={draft.personal.email} />
                  <input className={fieldClass} onChange={(e) => setPersonal("phone", e.target.value)} placeholder="Phone" type="tel" value={draft.personal.phone} />
                  <input className={fieldClass} onChange={(e) => setPersonal("location", e.target.value)} placeholder="Location" value={draft.personal.location} />
                </Accordion>

                <Accordion
                  open={openAccordion === "portfolio"}
                  onToggle={() => setOpenAccordion(openAccordion === "portfolio" ? "" : "portfolio")}
                  title="Portfolio URL"
                >
                  <input
                    className={fieldClass}
                    onChange={(e) => setPersonal("portfolioUrl", e.target.value)}
                    placeholder="https://your-portfolio.example"
                    type="url"
                    value={draft.personal.portfolioUrl}
                  />
                </Accordion>

                <Accordion
                  count={String(previewSkills.length)}
                  open={openAccordion === "skills"}
                  onToggle={() => setOpenAccordion(openAccordion === "skills" ? "" : "skills")}
                  title="Skills"
                >
                  {draft.skills.map((group, index) => (
                    <div className="rounded-xl border border-[#E3E3E3] bg-white p-3 grid gap-2" key={index}>
                      <div className="flex items-center gap-1.5">
                        <input
                          className={`${fieldClass} mt-0 flex-1`}
                          onChange={(e) =>
                            commitDraft((c) => ({
                              ...c,
                              skills: c.skills.map((item, idx) => (idx === index ? { ...item, category: e.target.value } : item)),
                            }))
                          }
                          placeholder="Category (e.g. Languages)"
                          value={group.category}
                        />
                        <button
                          className="icon-button danger-icon h-8 w-8"
                          onClick={() => commitDraft((c) => ({ ...c, skills: c.skills.filter((_, idx) => idx !== index) }))}
                          type="button"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <TagEditor
                        items={group.items}
                        label="Skills"
                        onChange={(items) =>
                          commitDraft((c) => ({
                            ...c,
                            skills: c.skills.map((item, idx) => (idx === index ? { ...item, items } : item)),
                          }))
                        }
                        placeholder="TypeScript, PostgreSQL…"
                      />
                    </div>
                  ))}
                  <button
                    className="button text-xs"
                    onClick={() => commitDraft((c) => ({ ...c, skills: [...c.skills, { category: "", items: [] }] }))}
                    type="button"
                  >
                    <Plus size={14} /> Add Skill Group
                  </button>
                </Accordion>

                <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      className="button min-h-9 px-3 text-xs"
                      disabled={activeStage === 1}
                      onClick={() => selectStage(Math.max(1, activeStage - 1) as CreatorStageId)}
                      type="button"
                    >
                      Previous Stage
                    </button>
                    {activeStage < 5 ? (
                      <button
                        className="button button-primary min-h-9 px-3 text-xs"
                        onClick={() => selectStage(Math.min(5, activeStage + 1) as CreatorStageId)}
                        type="button"
                      >
                        Next Stage
                      </button>
                    ) : (
                      <button
                        className="button button-primary min-h-9 px-3 text-xs"
                        disabled={Boolean(busy)}
                        onClick={() => void saveAnalyze()}
                        type="button"
                      >
                        {busy === "save" ? "Analyzing…" : "Run Final ATS Check"}
                      </button>
                    )}
                  </div>
                </div>

                <Accordion
                  count={String(draft.activities.length)}
                  open={openAccordion === "activities"}
                  onToggle={() => setOpenAccordion(openAccordion === "activities" ? "" : "activities")}
                  title="Leadership & Activities"
                >
                  {draft.activities.map((item) => (
                    <div className="rounded-xl border border-[#E3E3E3] bg-white p-3 grid gap-2" key={item.id}>
                      <div className="flex justify-end">
                        <button className="icon-button danger-icon h-7 w-7" onClick={() => commitDraft((c) => ({ ...c, activities: c.activities.filter((e) => e.id !== item.id) }))} type="button">
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <input className={fieldClass} onChange={(e) => commitDraft((c) => ({ ...c, activities: c.activities.map((entry) => (entry.id === item.id ? { ...entry, role: e.target.value } : entry)) }))} placeholder="Role" value={item.role} />
                      <input className={fieldClass} onChange={(e) => commitDraft((c) => ({ ...c, activities: c.activities.map((entry) => (entry.id === item.id ? { ...entry, organization: e.target.value } : entry)) }))} placeholder="Organization" value={item.organization} />
                      <input className={fieldClass} onChange={(e) => commitDraft((c) => ({ ...c, activities: c.activities.map((entry) => (entry.id === item.id ? { ...entry, dates: e.target.value } : entry)) }))} placeholder="Dates" value={item.dates} />
                    </div>
                  ))}
                  <button
                    className="button text-xs"
                    onClick={() => commitDraft((c) => ({ ...c, activities: [...c.activities, { id: id(), role: "", organization: "", dates: "", description: "" }] }))}
                    type="button"
                  >
                    <Plus size={14} /> Add Activity
                  </button>
                </Accordion>
              </div>
            ) : (
              <div className="p-4 grid gap-3">
                <p className="text-xs text-[#4D4B4B]">
                  Choose an ATS-safe single-column preset for the live preview. Exports always use clean machine-readable formatting.
                </p>
                {(
                  [
                    { id: "classic", title: "ATS Classic", desc: "Centered header, crisp rule dividers, maximum parser compatibility." },
                    { id: "modern", title: "Modern Engineer", desc: "Left-aligned header with violet accent rule and dense skill layout." },
                    { id: "academic", title: "Compact Early-Career", desc: "Tight vertical rhythm tailored for projects and education." },
                  ] as Array<{ id: StudioTemplate; title: string; desc: string }>
                ).map((preset) => (
                  <button
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      template === preset.id
                        ? "border-[#0A66C2] bg-[#EFF6FF]"
                        : "border-[#E3E3E3] bg-[#F7F7F9] hover:border-[#0A66C2]"
                    }`}
                    key={preset.id}
                    onClick={() => setTemplate(preset.id)}
                    type="button"
                  >
                    <div className="flex items-center justify-between">
                      <strong className="text-xs text-[#1F1F1F]">{preset.title}</strong>
                      {template === preset.id && <Check className="text-[#0A66C2]" size={14} />}
                    </div>
                    <p className="mt-1 text-xs text-[#4D4B4B]">{preset.desc}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* CENTER CANVAS: Formatting Bar + Paper Preview + Floating Inline AI Bar */}
        <section className={`creator-mobile-pane min-w-0 ${mobilePane !== "preview" ? "mobile-pane-hidden lg:block" : ""}`}>
          {/* Formatting Bar */}
          <div className="card mb-3 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Preview font family"
                className="rounded-lg border border-[#D2D2D2] bg-white px-2.5 py-1 text-xs font-semibold text-[#1F1F1F]"
                onChange={(event) => setStudioFont(event.target.value as StudioFont)}
                value={studioFont}
              >
                <option value="sans">Plus Jakarta Sans</option>
                <option value="serif">Serif Editorial</option>
                <option value="mono">IBM Plex Mono</option>
              </select>
              <select
                aria-label="Paper size"
                className="rounded-lg border border-[#D2D2D2] bg-white px-2.5 py-1 text-xs font-semibold text-[#1F1F1F]"
                onChange={(event) => updateAppSettings({ preferredPageSize: event.target.value as "letter" | "a4" })}
                value={settings.preferredPageSize}
              >
                <option value="letter">US Letter</option>
                <option value="a4">A4</option>
              </select>
              <select
                aria-label="Layout density"
                className="rounded-lg border border-[#D2D2D2] bg-white px-2.5 py-1 text-xs font-semibold text-[#1F1F1F]"
                onChange={(event) => setDensity(event.target.value as StudioDensity)}
                value={density}
              >
                <option value="compact">Compact</option>
                <option value="standard">Standard</option>
                <option value="relaxed">Relaxed</option>
              </select>
            </div>
            <span className="pill pill-green text-[11px]">Click any bullet to AI-rewrite</span>
          </div>

          {/* Floating Inline AI Action Bar */}
          {selectedTarget && (
            <div className="mb-3 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#004182]">
                  <WandSparkles size={14} />
                  <span>Selected {selectedTarget.kind === "summary" ? "Summary" : "Bullet"}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    className="button button-soft-accent min-h-8 px-2.5 py-1 text-xs"
                    disabled={busy === "ai-inline"}
                    onClick={() => void runInlineAiAction("rewrite")}
                    type="button"
                  >
                    Rewrite
                  </button>
                  <button
                    className="button min-h-8 px-2.5 py-1 text-xs"
                    disabled={busy === "ai-inline"}
                    onClick={() => void runInlineAiAction("match")}
                    type="button"
                  >
                    Match Job Description
                  </button>
                  <button
                    className="button min-h-8 px-2.5 py-1 text-xs"
                    disabled={busy === "ai-inline"}
                    onClick={() => void runInlineAiAction("clarity")}
                    type="button"
                  >
                    Improve Clarity
                  </button>
                </div>
              </div>

              {showJdInput && (
                <div className="mt-2.5 flex flex-wrap gap-2 border-t border-[#E3E3E3] pt-2.5">
                  <input
                    className={`${fieldClass} mt-0 flex-1`}
                    onChange={(e) => setJdPrompt(e.target.value)}
                    placeholder="Paste job description or target skills to align against…"
                    value={jdPrompt}
                  />
                  <button
                    className="button button-primary min-h-8 px-3 py-1 text-xs"
                    disabled={!jdPrompt.trim() || busy === "ai-inline"}
                    onClick={() => void runInlineAiAction("match")}
                    type="button"
                  >
                    Align Now
                  </button>
                </div>
              )}

              {busy === "ai-inline" && (
                <p className="mt-2 flex items-center gap-2 text-xs text-[#0A66C2]">
                  <LoaderCircle className="animate-spin" size={14} /> Generating truth-locked rewrite…
                </p>
              )}

              {aiSuggestion && (
                <div className="mt-2.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-3">
                  <p className="text-xs font-bold text-[#065F46]">Truth-Locked Suggestion</p>
                  <p className="mt-1 text-xs leading-5 text-[#1F1F1F]">{aiSuggestion.rewrittenBullet}</p>
                  <p className="mt-1 text-xs text-[#4D4B4B]">{aiSuggestion.alignmentRationale}</p>
                  <div className="mt-2 flex gap-2">
                    <button className="button button-primary min-h-9 px-3 py-1.5 text-xs" onClick={applyAiSuggestion} type="button">
                      Apply to Draft
                    </button>
                    <button className="button min-h-9 px-3 py-1.5 text-xs" onClick={() => setAiSuggestion(null)} type="button">
                      Dismiss
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Crisp Single-Column Live Paper Preview */}
          <article
            className={`creator-paper creator-paper-${settings.preferredPageSize} ${fontStyleClass} ${densitySpacingClass} rounded-xl border border-[#D2D2D2] bg-white shadow-sm min-h-[560px]`}
            style={{ fontSize: `${fontSizePx}px` }}
          >
            <header
              className={`border-b pb-3 ${
                template === "modern"
                  ? "border-[#0A66C2] text-left"
                  : "border-[#1F1F1F] text-center"
              }`}
            >
              <h2 className="text-xl font-bold uppercase tracking-wide text-[#1F1F1F]">
                {draft.personal.fullName.trim() || "Your Name"}
              </h2>
              {draft.personal.headline && (
                <p className={`mt-0.5 font-semibold ${template === "modern" ? "text-[#0A66C2]" : "text-[#4D4B4B]"}`}>
                  {draft.personal.headline}
                </p>
              )}
              <p className="mt-1 break-all text-[11px] text-[#4D4B4B]">
                {contactLine || "Email · Phone · Location · Portfolio"}
              </p>
            </header>

            {sectionOrder.map((key) => renderPreviewSection(key))}
          </article>
        </section>

        {/* RIGHT COLUMN: Skill Alignment + Typography, Spacing & Section Order */}
        <aside className={`creator-mobile-pane grid gap-4 ${mobilePane !== "style" ? "mobile-pane-hidden lg:grid" : ""}`}>
          {!ignoredAlignment && (
            <section className="card border-[#E2E8F0] bg-[#EFF6FF] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#004182]">
                  <Sparkles size={14} />
                  Skill Alignment
                </span>
                <span className="tabular-nums text-[11px] font-semibold text-[#0A66C2]">
                  {missingAlignmentSkills.length} missing
                </span>
              </div>
              <p className="mt-2 text-xs leading-5 text-[#4D4B4B]">
                {missingAlignmentSkills.length > 0
                  ? `${missingAlignmentSkills.length} skill${missingAlignmentSkills.length === 1 ? "" : "s"} from your Career Profile are not listed in this draft yet (${missingAlignmentSkills.slice(0, 4).join(", ")}).`
                  : "Your draft includes all skills from your Career Profile."}
              </p>
              {missingAlignmentSkills.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button className="button min-h-9 px-2 py-1 text-xs" onClick={() => setIgnoredAlignment(true)} type="button">
                    Ignore
                  </button>
                  <button className="button button-primary min-h-9 px-2 py-1 text-xs" onClick={addAlignedSkills} type="button">
                    Add skills
                  </button>
                </div>
              )}
            </section>
          )}

          <section className="card p-4 grid gap-4">
            <div>
              <h2 className="text-xs font-bold text-[#4D4B4B]">Typography &amp; Spacing</h2>
              <label className="field-label mt-3">
                Text Size ({fontSizePx}px)
                <input
                  className="accent-[#0A66C2]"
                  max={15}
                  min={11}
                  onChange={(event) => setFontSizePx(Number(event.target.value))}
                  type="range"
                  value={fontSizePx}
                />
              </label>
            </div>

            <div className="border-t border-[#E3E3E3] pt-3">
              <h2 className="text-xs font-bold text-[#4D4B4B] mb-2">Section Order</h2>
              <ul className="grid gap-1.5">
                {sectionOrder.map((key, index) => (
                  <li
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E3E3E3] bg-[#F7F7F9] px-2.5 py-1.5 text-[11px] font-semibold text-[#1F1F1F]"
                    key={key}
                  >
                    <span className="truncate">{SECTION_LABELS[key]}</span>
                    <span className="flex gap-1 shrink-0">
                      <button
                        aria-label={`Move ${SECTION_LABELS[key]} up`}
                        className="icon-button h-6 w-6"
                        disabled={index === 0}
                        onClick={() => moveSection(index, -1)}
                        type="button"
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        aria-label={`Move ${SECTION_LABELS[key]} down`}
                        className="icon-button h-6 w-6"
                        disabled={index === sectionOrder.length - 1}
                        onClick={() => moveSection(index, 1)}
                        type="button"
                      >
                        <ArrowDown size={11} />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[#E3E3E3] pt-3 grid gap-2">
              <button
                className="button w-full text-xs"
                disabled={Boolean(busy) || career.isLocked}
                onClick={saveDraftToCareerProfile}
                type="button"
              >
                <Save size={14} />
                Save to Career Profile
              </button>
              <button
                className="button button-danger w-full text-xs"
                onClick={() => {
                  if (!window.confirm("Clear all resume draft fields?")) return;
                  commitDraft(() => createEmptyDraft());
                  localStorage.removeItem("resume-creator-draft-v1");
                }}
                type="button"
              >
                <Trash2 size={14} />
                Clear Draft
              </button>
            </div>
          </section>
        </aside>
      </div>

      {/* Mobile Floating Preview / Edit Toggle */}
      <button
        className="fixed bottom-5 right-5 z-30 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#0A66C2] px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition-transform active:scale-95 lg:hidden"
        onClick={() => setMobilePane((prev) => (prev === "preview" ? "edit" : "preview"))}
        type="button"
      >
        <FileText size={14} />
        <span>{mobilePane === "preview" ? "Back to Edit Stage" : "Live ATS Preview"}</span>
      </button>
    </main>
  );
}

export default function ResumeCreatorPage() {
  return (
    <Suspense fallback={<main className="page-shell"><BuilderSkeleton /></main>}>
      <ResumeCreatorStudio />
    </Suspense>
  );
}
