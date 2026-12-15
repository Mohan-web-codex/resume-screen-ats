"use client";

import Link from "next/link";
import { useEffect, useState, type DragEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileUp,
  Layers,
  LoaderCircle,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";

const NAV_LINKS = [
  { href: "#features", label: "Capabilities" },
  { href: "#templates", label: "ATS Layouts" },
  { href: "#workflow", label: "Workflow" },
];

export interface LandingHeroProps {
  uploading: boolean;
  slowWake?: boolean;
  error: string;
  completeness: number;
  hasProfile: boolean;
  activeFileName?: string;
  targetRole: string;
  readinessScore: number;
  hasLiveResume: boolean;
  onTriggerUpload: () => void;
  onFileDrop: (file: File | undefined) => void;
}

export function LandingHero({
  uploading,
  slowWake = false,
  error,
  completeness,
  hasProfile,
  activeFileName,
  targetRole,
  readinessScore,
  hasLiveResume,
  onTriggerUpload,
  onFileDrop,
}: LandingHeroProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragOver(false);
    onFileDrop(event.dataTransfer.files[0]);
  }

  return (
    <section
      className={`landing-hero ${dragOver ? "drag-over" : ""}`}
      id="top"
      onDragEnter={(event) => {
        if (Array.from(event.dataTransfer.types).includes("Files")) setDragOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
    >
      {/* Clean Editorial Navigation Bar */}
      <header className="relative z-20 mx-auto flex h-[72px] w-[min(1200px,calc(100%-32px))] items-center justify-between gap-4 border-b border-[#E2E8F0] sm:w-[min(1200px,calc(100%-48px))]">
        <Link
          className="inline-flex min-h-11 items-center gap-2.5 text-lg font-bold tracking-tight text-[#111827]"
          href="/"
        >
          <span className="sidebar-brand-mark">
            <FileCheck2 size={18} />
          </span>
          <span>ResumeScreen</span>
        </Link>

        <nav aria-label="Landing navigation" className="hidden items-center gap-8 lg:flex">
          {NAV_LINKS.map((item) => (
            <a
              className="inline-flex min-h-10 items-center text-sm font-medium text-[#4B5563] transition-colors duration-150 hover:text-[#111827]"
              href={item.href}
              key={item.href}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          {hasProfile && (
            <Link
              className="hidden min-h-10 items-center px-3 text-sm font-semibold text-[#4B5563] transition-colors hover:text-[#0A66C2] sm:inline-flex"
              href="/dashboard"
            >
              Dashboard
            </Link>
          )}
          <Link
            className="hidden min-h-10 items-center justify-center rounded-full bg-[#0A66C2] px-5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#004182] sm:inline-flex"
            href="/profile"
          >
            {hasProfile ? "Edit Profile" : "Get Started"}
          </Link>
          <button
            aria-controls="landing-mobile-drawer"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#111827] transition-colors duration-150 hover:bg-[#F8FAFC] lg:hidden"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            type="button"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="relative z-20 mx-auto my-3 w-[min(1200px,calc(100%-32px))] rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-lg lg:hidden"
          id="landing-mobile-drawer"
        >
          <nav aria-label="Mobile landing navigation" className="grid gap-1">
            {NAV_LINKS.map((item) => (
              <a
                className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-[#111827] hover:bg-[#F1F5F9]"
                href={item.href}
                key={item.href}
                onClick={() => setMobileMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 grid gap-2 border-t border-[#E2E8F0] pt-3">
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#0A66C2] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#004182]"
              href="/profile"
              onClick={() => setMobileMenuOpen(false)}
            >
              {hasProfile ? "Continue to Profile" : "Start Quick Profile"}
              <ArrowRight size={15} />
            </Link>
            {hasProfile && (
              <Link
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#CBD5E1] bg-white px-5 py-2.5 text-sm font-semibold text-[#111827] hover:bg-[#F8FAFC]"
                href="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
              >
                Open Dashboard
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Hero Split Content */}
      <div className="mx-auto grid w-[min(1200px,calc(100%-32px))] items-center gap-10 py-12 sm:w-[min(1200px,calc(100%-48px))] lg:grid-cols-[1.08fr_0.92fr] lg:gap-12 lg:py-16">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#004182]">
            <ShieldCheck size={14} />
            <span>Verified Resume Parsing & ATS Intelligence</span>
          </div>

          <h1 className="mt-4 text-[clamp(2rem,4vw,3.1rem)] font-bold leading-[1.12] tracking-[-0.03em] text-[#111827]">
            Screen your resume, verify every section, and build an ATS-ready profile.
          </h1>

          <p className="mt-4 max-w-[54ch] text-base leading-relaxed text-[#4B5563]">
            Upload your existing resume for strict line-by-line verification and instant profile auto-fill, or start a clean 5-stage resume build with live ATS scoring and claim-based interview prep.
          </p>

          {/* Primary & Secondary Actions */}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#0A66C2] px-7 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#004182]"
              href={hasProfile ? "/dashboard" : "/profile"}
            >
              {hasProfile ? "Go to Dashboard" : "Start Quick Profile"}
              <ArrowRight size={16} />
            </Link>

            <button
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#CBD5E1] bg-white px-6 py-3 text-sm font-semibold text-[#111827] transition-colors duration-150 hover:border-[#0A66C2] hover:bg-[#F8FAFC] disabled:opacity-60"
              disabled={uploading}
              onClick={onTriggerUpload}
              type="button"
            >
              {uploading ? <LoaderCircle className="animate-spin" size={16} /> : <FileUp size={16} />}
              {uploading ? "Verifying Resume…" : "Auto-Fill from Resume"}
            </button>
          </div>

          {hasProfile && (
            <p className="mt-3 text-xs font-medium text-[#4B5563]">
              Profile {completeness}% complete ·{" "}
              <Link className="font-semibold text-[#0A66C2] hover:underline" href="/resume-creator">
                Open 5-Stage Resume Creator
              </Link>
            </p>
          )}

          {slowWake && (
            <p className="mt-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs font-medium text-[#92400E]">
              Warming up the backend parser and verification service. This can take a few seconds on first request.
            </p>
          )}

          {error && (
            <p className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]" role="alert">
              {error}
            </p>
          )}

          <div className="mt-8 grid gap-2.5 border-t border-[#E2E8F0] pt-6 sm:grid-cols-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#4B5563]">
              <CheckCircle2 className="shrink-0 text-[#057642]" size={15} />
              <span>Line-by-line resume check</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#4B5563]">
              <CheckCircle2 className="shrink-0 text-[#057642]" size={15} />
              <span>5-stage live ATS preview</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#4B5563]">
              <CheckCircle2 className="shrink-0 text-[#057642]" size={15} />
              <span>PDF, DOCX & OCR support</span>
            </div>
          </div>
        </div>

        {/* Right Live Product Preview Card */}
        <div className="min-w-0">
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#6B7280]">
                  {hasLiveResume ? "Active Verified Resume" : "Sample ATS Readiness Snapshot"}
                </p>
                <p className="mt-0.5 truncate text-sm font-bold text-[#111827]">
                  {activeFileName || targetRole}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#065F46]">
                <ShieldCheck size={13} />
                Verified
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-xs font-medium text-[#6B7280]">ATS Readiness</p>
                <p className="tabular-nums mt-1 text-3xl font-bold text-[#111827]">{readinessScore}%</p>
                <p className="mt-1 text-xs font-medium text-[#057642]">Single-column clean</p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-xs font-medium text-[#6B7280]">Target Role Fit</p>
                <p className="mt-1 truncate text-sm font-bold text-[#111827]">{targetRole}</p>
                <p className="mt-2 text-xs text-[#4B5563]">0 layout parser traps</p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#111827]">
                <span className="inline-flex items-center gap-1.5">
                  <Layers size={14} className="text-[#0A66C2]" />
                  <span>Verification Gate Checks</span>
                </span>
                <span className="text-[#057642]">Passed</span>
              </div>
              <div className="mt-3 grid gap-2">
                {[
                  "Contact & profile links verified",
                  "Experience & skills sections indexed",
                  "Non-resume & noise filter passed",
                ].map((label) => (
                  <div className="flex items-center gap-2 text-xs text-[#4B5563]" key={label}>
                    <CheckCircle2 className="shrink-0 text-[#057642]" size={14} />
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-dashed border-[#CBD5E1] bg-white px-4 py-3 text-xs text-[#4B5563]">
              <span>Drop a PDF, DOCX, or resume image anywhere here to verify & auto-fill.</span>
              <button
                className="shrink-0 font-semibold text-[#0A66C2] hover:underline"
                disabled={uploading}
                onClick={onTriggerUpload}
                type="button"
              >
                Browse
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
