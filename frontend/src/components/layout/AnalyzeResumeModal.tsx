"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileCheck2, FileUp, LoaderCircle, Sparkles, UserCheck, X } from "lucide-react";
import type { ResumeSummary } from "@resume-screening/shared/types";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "@/lib/uploadLimits";
import { getResumes, safeErrorMessage, syncCareerProfile, uploadResume } from "@/lib/apiClient";
import { useCareerProfile } from "@/lib/profileStore";
import { useAppSettings } from "@/lib/settingsStore";
import { useToast } from "./ToastProvider";

interface AnalyzeResumeModalProps {
  open: boolean;
  onClose: () => void;
  onAnalyzed?: (resumeId: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AnalyzeResumeModal({ open, onClose, onAnalyzed }: AnalyzeResumeModalProps) {
  const router = useRouter();
  const pickerRef = useRef<HTMLInputElement>(null);
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [selectedExistingId, setSelectedExistingId] = useState("");
  const [busy, setBusy] = useState<"upload" | "profile" | "">("");
  const [slowWake, setSlowWake] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!busy) {
      setSlowWake(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowWake(true), 6_000);
    return () => window.clearTimeout(timer);
  }, [busy]);

  useEffect(() => {
    if (!open) return;
    setError("");
    setSelectedFile(null);
    let active = true;
    void getResumes()
      .then((list) => {
        if (!active) return;
        const owned = list.filter((item) => settings.ownedResumeIds.includes(item.id));
        setResumes(owned);
        if (owned.length > 0) {
          setSelectedExistingId((current) => current || owned[0].id);
        }
      })
      .catch(() => {
        if (active) setResumes([]);
      });
    return () => {
      active = false;
    };
  }, [open, settings.ownedResumeIds]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  function acceptFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(?:pdf|docx|png|jpe?g|webp)$/iu.test(file.name)) {
      setError("Choose a PDF, DOCX, PNG, JPG, JPEG, or WEBP file.");
      return;
    }
    if (file.size === 0 || file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
      setError(`Choose a non-empty file up to ${MAX_DOCUMENT_UPLOAD_LABEL}.`);
      return;
    }
    setError("");
    setSelectedFile(file);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    acceptFile(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    acceptFile(event.dataTransfer.files[0]);
  }

  async function handleUploadAndAnalyze() {
    if (!selectedFile) return;
    setBusy("upload");
    setError("");
    try {
      const { resume } = await uploadResume(selectedFile);
      toast(`Analyzed ${resume.fileName}.`, "success");
      onClose();
      if (onAnalyzed) onAnalyzed(resume.id);
      else router.push(`/workspace/${resume.id}`);
    } catch (cause) {
      const msg = safeErrorMessage(cause, "Could not upload and analyze this resume.");
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy("");
    }
  }

  async function handleAnalyzeProfile() {
    if (!career.profile || career.isLocked) {
      toast(career.isLocked ? "Unlock your Career Profile in Settings first." : "Complete your Career Profile first.", "info");
      onClose();
      router.push(career.isLocked ? "/settings" : "/profile");
      return;
    }
    setBusy("profile");
    setError("");
    try {
      const result = await syncCareerProfile(career.profile);
      career.saveProfile({ ...result.profile, linkedResumeId: result.resumeId });
      toast("Career Profile synced and analyzed.", "success");
      onClose();
      if (onAnalyzed) onAnalyzed(result.resumeId);
      else router.push(`/workspace/${result.resumeId}`);
    } catch (cause) {
      const msg = safeErrorMessage(cause, "Could not sync Career Profile for ATS analysis.");
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy("");
    }
  }

  function handleOpenExisting() {
    if (!selectedExistingId) return;
    onClose();
    if (onAnalyzed) onAnalyzed(selectedExistingId);
    else router.push(`/workspace/${selectedExistingId}`);
  }

  return (
    <div
      className="entry-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        aria-labelledby="analyze-modal-title"
        aria-modal="true"
        className="w-full max-w-[540px] rounded-2xl border border-[#E3E3E3] bg-white p-6 shadow-xl"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-xl font-bold tracking-tight text-[#1F1F1F]" id="analyze-modal-title">
              Upload Your Resume
            </h2>
            <p className="mt-1 text-xs leading-5 text-[#4D4B4B]">
              Get instant ATS score, parser diagnostics, and role matching. Supported PDF, DOCX, PNG, JPG, WEBP up to {MAX_DOCUMENT_UPLOAD_LABEL}.
            </p>
          </div>
          <button
            aria-label="Close resume upload dialog"
            className="icon-button shrink-0"
            disabled={Boolean(busy)}
            onClick={onClose}
            type="button"
          >
            <X size={17} />
          </button>
        </div>

        {/* Option A: Existing Profile / Saved Resume */}
        <div className="mt-4 rounded-xl border border-[#E4CFFD] bg-[#F5EEFE] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#5B21B6]">
              <UserCheck size={15} />
              <span>Option A · Use Existing Profile or Saved Resume</span>
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              className="button button-soft-accent flex-1 text-xs"
              disabled={Boolean(busy)}
              onClick={() => void handleAnalyzeProfile()}
              type="button"
            >
              {busy === "profile" ? <LoaderCircle className="animate-spin" size={14} /> : <Sparkles size={14} />}
              {busy === "profile" ? "Syncing Profile…" : "Analyze My Career Profile Resume"}
            </button>
          </div>
          {resumes.length > 0 && (
            <div className="mt-2.5 flex items-center gap-2 border-t border-[#E4CFFD] pt-2.5">
              <select
                aria-label="Select a saved resume"
                className="field min-w-0 flex-1 bg-white py-1.5 text-xs"
                disabled={Boolean(busy)}
                onChange={(event) => setSelectedExistingId(event.target.value)}
                value={selectedExistingId}
              >
                {resumes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.fileName} ({new Date(item.updatedAt).toLocaleDateString()})
                  </option>
                ))}
              </select>
              <button
                className="button shrink-0 px-3 py-1.5 text-xs"
                disabled={Boolean(busy) || !selectedExistingId}
                onClick={handleOpenExisting}
                type="button"
              >
                Open
              </button>
            </div>
          )}
        </div>

        {/* Option B: Upload New Resume */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-[#1F1F1F]">Option B · Upload New Resume</span>
            <span className="text-xs font-medium text-[#4D4B4B]">Max {MAX_DOCUMENT_UPLOAD_LABEL}</span>
          </div>

          <input
            ref={pickerRef}
            accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp"
            aria-label="Choose resume file"
            className="sr-only"
            onChange={handleFileChange}
            type="file"
          />

          <div
            className={`upload-dropzone flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-7 text-center transition-colors ${
              selectedFile
                ? "border-[#37BB40] bg-[#EAF9EC]"
                : dragOver
                  ? "drag-over border-[#7C3AED] bg-[#F5EEFE]"
                  : "border-[#D2D2D2] bg-[#F7F7F9] hover:border-[#BA7DF2]"
            }`}
            onClick={() => !busy && pickerRef.current?.click()}
            onDragEnter={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
            onKeyDown={(event) => {
              if ((event.key === "Enter" || event.key === " ") && !busy) {
                event.preventDefault();
                pickerRef.current?.click();
              }
            }}
            role="button"
            tabIndex={0}
          >
            {selectedFile ? (
              <>
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#37BB40] text-white">
                  <CheckCircle2 size={22} />
                </span>
                <p className="mt-3 text-sm font-bold text-[#1F1F1F]">File Selected</p>
                <p className="mt-1 max-w-full truncate text-xs font-medium text-[#15803D]">
                  {selectedFile.name} · {formatBytes(selectedFile.size)}
                </p>
                <span className="mt-2 text-xs font-semibold text-[#4D4B4B] underline">
                  Click or drop to replace file
                </span>
              </>
            ) : (
              <>
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#F5EEFE] text-[#7C3AED]">
                  <FileUp size={22} />
                </span>
                <p className="mt-3 text-sm font-semibold text-[#1F1F1F]">
                  Drop your resume here or click to browse
                </p>
                <p className="mt-1 text-xs text-[#4D4B4B]">
                  PDF, DOCX, or scanned image (PNG, JPG, WEBP)
                </p>
              </>
            )}
          </div>
        </div>

        {/* What We'll Analyze */}
        <div className="mt-4 rounded-xl bg-[#F7F7F9] p-4">
          <p className="text-xs font-bold text-[#5B21B6]">What We&apos;ll Analyze</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <FileCheck2 className="mt-0.5 shrink-0 text-[#7C3AED]" size={15} />
              <div>
                <p className="text-xs font-semibold text-[#1F1F1F]">ATS Compatibility</p>
                <p className="mt-1 text-xs leading-4 text-[#4D4B4B]">
                  How cleanly your layout and sections parse across ATS engines.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Sparkles className="mt-0.5 shrink-0 text-[#37BB40]" size={15} />
              <div>
                <p className="text-xs font-semibold text-[#1F1F1F]">Keyword Matching</p>
                <p className="mt-1 text-xs leading-4 text-[#4D4B4B]">
                  Canonical skills extracted vs. target role requirements.
                </p>
              </div>
            </div>
          </div>
        </div>

        {Boolean(busy) && slowWake && (
          <p className="mt-3 rounded-xl border border-[#E4CFFD] bg-[#F5EEFE] px-3.5 py-2.5 text-xs font-medium text-[#5B21B6]" role="status">
            Analyzing document (first request may take ~30s while the server wakes up)…
          </p>
        )}

        {error && (
          <p className="error-note mt-3" role="alert">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
          <button
            className="button"
            disabled={Boolean(busy)}
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button
            className="button button-primary flex-1 sm:flex-none sm:min-w-[180px]"
            disabled={!selectedFile || Boolean(busy)}
            onClick={() => void handleUploadAndAnalyze()}
            type="button"
          >
            {busy === "upload" ? <LoaderCircle className="animate-spin" size={16} /> : <FileUp size={16} />}
            {busy === "upload" ? "Analyzing Resume…" : "Analyze Resume"}
          </button>
        </div>
      </section>
    </div>
  );
}
