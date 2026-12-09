"use client";

import Link from "next/link";
import { useEffect, useState, type DragEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileUp,
  LoaderCircle,
  Menu,
  ScanEye,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { KineticHeading } from "./LandingMotion";

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#templates", label: "Templates" },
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
      {/* Top Overlay Navigation Bar */}
      <header className="relative z-20 mx-auto flex h-[76px] w-[min(1240px,calc(100%-32px))] items-center justify-between gap-4 sm:w-[min(1240px,calc(100%-48px))]">
        <Link
          className="inline-flex min-h-11 items-center gap-2.5 text-lg font-bold tracking-tight text-white"
          href="/"
        >
          <span className="sidebar-brand-mark">
            <FileCheck2 size={18} />
          </span>
          <span>ResumeScreen</span>
        </Link>

        <nav aria-label="Landing navigation" className="hidden items-center gap-7 lg:flex">
          {NAV_LINKS.map((item) => (
            <a
              className="inline-flex min-h-10 items-center text-sm font-medium text-[#D2D2D2] transition-colors duration-150 hover:text-white"
              href={item.href}
              key={item.href}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            className="hidden min-h-10 items-center justify-center rounded-full bg-[#7C3AED] px-5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#6D28D9] sm:inline-flex"
            href="/profile"
          >
            Create Profile
          </Link>
          <button
            aria-controls="landing-mobile-drawer"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#404040] bg-[#2C2B2B] text-white transition-colors duration-150 hover:border-[#BA7DF2] lg:hidden"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            type="button"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </header>

      {/* Responsive Mobile Navigation Drawer (< 1024px) */}
      {mobileMenuOpen && (
        <div
          className="relative z-20 mx-auto mb-4 w-[min(1240px,calc(100%-32px))] rounded-2xl border border-[#393939] bg-[#2C2B2B] p-4 shadow-xl lg:hidden"
          id="landing-mobile-drawer"
        >
          <nav aria-label="Mobile landing navigation" className="grid gap-1">
            {NAV_LINKS.map((item) => (
              <a
                className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-[#E3E3E3] transition-colors duration-150 hover:bg-[#393939] hover:text-white"
                href={item.href}
                key={item.href}
                onClick={() => setMobileMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 grid gap-2 border-t border-[#393939] pt-3">
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6D28D9]"
              href="/profile"
              onClick={() => setMobileMenuOpen(false)}
            >
              Create Profile
              <ArrowRight size={15} />
            </Link>
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#4D4B4B] bg-[#1F1F1F] px-5 py-2.5 text-sm font-semibold text-white hover:border-[#BA7DF2]"
              disabled={uploading}
              onClick={() => {
                setMobileMenuOpen(false);
                onTriggerUpload();
              }}
              type="button"
            >
              <FileUp size={15} />
              {uploading ? "Parsing Resume…" : "Auto-Fill from Resume"}
            </button>
          </div>
        </div>
      )}

      {/* Band 1: Full-Bleed Dark Atmospheric Hero Grid */}
      <div className="relative z-10 mx-auto grid w-[min(1240px,calc(100%-32px))] items-center gap-10 pb-20 pt-6 sm:w-[min(1240px,calc(100%-48px))] lg:grid-cols-[1.03fr_0.97fr] lg:gap-12 lg:pb-28 lg:pt-10">
        {/* Left Column */}
        <div className="min-w-0">
          <KineticHeading
            as="h1"
            className="max-w-[14ch] text-[clamp(2.25rem,4.6vw,3.75rem)] font-bold leading-[1.05] tracking-[-0.035em] text-white"
            mode="mount"
            text="Build & Audit Resumes Using Smart AI"
          />

          <p className="mt-5 max-w-[50ch] text-base leading-relaxed text-[#D2D2D2]">
            Structure your career profile in five guided steps, extract PDF, DOCX, or image resumes via OCR, catch hidden ATS parser traps, and rehearse claim-grounded interview answers locally.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#393939] bg-[#2C2B2B] px-3.5 py-1.5 text-xs font-semibold text-[#F7F7F9]">
              <ScanEye className="text-[#BA7DF2]" size={14} />
              Instant ATS Score
            </span>
            <span className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#393939] bg-[#2C2B2B] px-3.5 py-1.5 text-xs font-semibold text-[#F7F7F9]">
              <FileCheck2 className="text-[#37BB40]" size={14} />
              Multi-Format OCR
            </span>
            <span className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#393939] bg-[#2C2B2B] px-3.5 py-1.5 text-xs font-semibold text-[#F7F7F9]">
              <ShieldCheck className="text-[#BA7DF2]" size={14} />
              100% Local Privacy
            </span>
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-7 py-3 text-sm font-bold text-[#1F1F1F] transition-colors duration-150 hover:bg-[#F5EEFE]"
              href="/profile"
            >
              Create Profile
              <ArrowRight size={16} />
            </Link>
            <button
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#4D4B4B] bg-[#2C2B2B] px-6 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:border-[#BA7DF2] hover:bg-[#393939] disabled:opacity-60"
              disabled={uploading}
              onClick={onTriggerUpload}
              type="button"
            >
              {uploading ? <LoaderCircle className="animate-spin" size={16} /> : <FileUp size={16} />}
              {uploading ? "Parsing Resume…" : "Auto-Fill from Resume"}
            </button>
          </div>

          {hasProfile && (
            <p className="mt-4 text-xs font-medium text-[#D2D2D2]">
              Saved local profile progress:{" "}
              <strong className="tabular-nums text-[#BA7DF2]">{completeness}% complete</strong> · Ready to resume in your profile wizard.
            </p>
          )}

          {uploading && slowWake && (
            <p className="mt-4 rounded-xl border border-[#404040] bg-[#2C2B2B] px-4 py-2.5 text-xs font-medium text-[#E4CFFD]" role="status">
              Analyzing document (first request may take ~30s while the server wakes up)…
            </p>
          )}

          {error && (
            <p
              className="mt-4 rounded-xl border border-red-400/40 bg-red-950/60 px-4 py-2.5 text-xs font-medium text-red-100"
              role="alert"
            >
              {error}
            </p>
          )}
        </div>

        {/* Right Column: Floating Product Card Stack */}
        <div
          aria-label="ResumeScreen interactive workspace preview"
          className="relative min-w-0 rounded-[24px] border border-[#393939] bg-[#2C2B2B] p-4 sm:p-5"
        >
          {/* Top Showcase Card */}
          <div className="relative overflow-hidden rounded-2xl border border-[#E4CFFD] bg-[#F5EEFE] p-5 text-[#1F1F1F]">
            <div className="grid items-center gap-4 sm:grid-cols-[1.15fr_0.85fr]">
              <div className="min-w-0">
                <p className="text-base font-bold leading-snug tracking-tight text-[#1F1F1F] sm:text-lg">
                  Audit Your Resume in Seconds
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#4D4B4B]">
                  Upload PDF, DOCX, or image scans to expose parser traps and skill gaps immediately.
                </p>
                <Link
                  className="mt-4 inline-flex min-h-10 items-center justify-center rounded-full bg-[#1F1F1F] px-5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#393939]"
                  href="/profile"
                >
                  Start Profile
                </Link>
              </div>

              {/* Crisp Angled Dark Resume Document Preview */}
              <div
                aria-hidden="true"
                className="hidden rounded-xl border border-[#393939] bg-[#1F1F1F] p-4 text-white sm:block sm:rotate-[3deg]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#393939] pb-2">
                  <div>
                    <p className="text-xs font-bold tracking-tight text-white">Alex Rivera</p>
                    <p className="text-[11px] text-[#BA7DF2]">Backend Engineer</p>
                  </div>
                  <span className="tabular-nums rounded-full bg-[#37BB40]/20 px-2 py-0.5 text-[11px] font-bold text-[#37BB40]">
                    92 ATS
                  </span>
                </div>
                <div className="mt-3 space-y-1.5">
                  <div className="h-1.5 w-4/5 rounded-full bg-[#4D4B4B]" />
                  <div className="h-1.5 w-full rounded-full bg-[#393939]" />
                  <div className="h-1.5 w-3/4 rounded-full bg-[#393939]" />
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  <span className="rounded bg-[#2C2B2B] px-1.5 py-0.5 text-[11px] font-medium text-[#E4CFFD]">
                    Node.js
                  </span>
                  <span className="rounded bg-[#2C2B2B] px-1.5 py-0.5 text-[11px] font-medium text-[#E4CFFD]">
                    PostgreSQL
                  </span>
                  <span className="rounded bg-[#2C2B2B] px-1.5 py-0.5 text-[11px] font-medium text-[#BCEBC0]">
                    Docker
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Middle My Workspace Row */}
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-[#E3E3E3]">My Workspace</span>
              <span className="text-[11px] font-medium text-[#A9A9A9]">
                {hasLiveResume ? "Live Browser Profile" : "ATS Readiness"}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-2xl bg-white p-4 text-[#1F1F1F]">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#1F1F1F]">
                  {activeFileName || "Backend Engineer Resume"}
                </p>
                <p className="mt-0.5 truncate text-xs text-[#4D4B4B]">
                  Target: {targetRole}
                </p>

                <div className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="text-[#4D4B4B]">Parser Readiness</span>
                  <span className="tabular-nums font-bold text-[#15803D]">
                    {readinessScore}% ATS Ready
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#E3E3E3]">
                  <div
                    className="h-full rounded-full bg-[#37BB40]"
                    style={{ width: `${Math.max(12, Math.min(100, readinessScore))}%` }}
                  />
                </div>
              </div>

              {/* Mini Single-Column Resume Thumbnail */}
              <div
                aria-hidden="true"
                className="hidden w-20 shrink-0 rounded-lg border border-[#E3E3E3] bg-[#F7F7F9] p-2 sm:block"
              >
                <div className="h-2 w-10 rounded-full bg-[#1F1F1F]" />
                <div className="mt-1 h-1.5 w-12 rounded-full bg-[#BA7DF2]" />
                <div className="my-2 border-t border-[#E3E3E3]" />
                <div className="space-y-1">
                  <div className="h-1 w-full rounded bg-[#D2D2D2]" />
                  <div className="h-1 w-5/6 rounded bg-[#D2D2D2]" />
                  <div className="h-1 w-4/6 rounded bg-[#D2D2D2]" />
                </div>
                <div className="mt-2 flex items-center gap-1 text-[9px] font-bold text-[#15803D]">
                  <CheckCircle2 size={10} />
                  <span>Clean</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Floating AI Engine Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#393939] bg-[#1F1F1F] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#BA7DF2]/20 text-[#BA7DF2]">
                <Sparkles size={16} />
              </span>
              <span className="truncate text-xs font-semibold text-white">
                Smart AI + Heuristic Fallback
              </span>
            </div>
            <Link
              className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-full bg-white px-4 py-1.5 text-xs font-bold text-[#1F1F1F] transition-colors duration-150 hover:bg-[#F5EEFE]"
              href="/profile"
            >
              Try Now
            </Link>
          </div>
        </div>
      </div>

      {/* Crisp Minimalist Layered Dark-Emerald / Charcoal Horizon Silhouette */}
      <svg
        aria-hidden="true"
        className="pointer-events-none block h-14 w-full sm:h-20 lg:h-24"
        preserveAspectRatio="none"
        viewBox="0 0 1440 120"
      >
        <path
          d="M0 78 C240 28 420 96 720 62 C1020 28 1200 84 1440 44 L1440 120 L0 120 Z"
          fill="#223024"
          opacity="0.7"
        />
        <path
          d="M0 94 C310 52 540 106 860 72 C1120 44 1280 88 1440 66 L1440 120 L0 120 Z"
          fill="#2B422E"
          opacity="0.85"
        />
        <path
          d="M0 106 C360 80 680 112 1040 88 C1220 76 1350 94 1440 90 L1440 120 L0 120 Z"
          fill="#FFFFFF"
        />
      </svg>
    </section>
  );
}
