"use client";

import Link from "next/link";
import { ArrowRight, FileCheck2, FileUp, ShieldCheck } from "lucide-react";
import { KineticHeading, ScrollReveal } from "./LandingMotion";

export function LandingOutcomesAndFooter({
  uploading,
  onTriggerUpload,
}: {
  uploading: boolean;
  onTriggerUpload: () => void;
}) {
  return (
    <>
      {/* Band 7 (Pre-Footer Atmospheric CTA) + Band 8 (Structured Footer) */}
      <div className="landing-prefooter pt-16 pb-10 lg:pt-20 lg:pb-12">
        {/* Pre-Footer CTA */}
        <section className="mx-auto w-[min(1240px,calc(100%-32px))] pb-12 text-center sm:w-[min(1240px,calc(100%-48px))] lg:pb-16">
          <div className="mx-auto max-w-2xl">
            <KineticHeading
              as="h2"
              className="text-[clamp(1.9rem,4vw,3rem)] font-bold leading-[1.1] tracking-[-0.03em] text-[#1F1F1F]"
              mode="inView"
              text="Audit your resume and prepare for interviews locally"
            />
            <ScrollReveal delay={0.08}>
              <p className="mt-4 text-sm font-medium text-[#4D4B4B]">
                Zero accounts required · Browser-local privacy · Optional PIN lock
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1F1F1F] px-7 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#2C2B2B] sm:w-auto"
                  href="/profile"
                >
                  Create Career Profile
                  <ArrowRight size={16} />
                </Link>
                <button
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1F1F1F] px-7 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#2C2B2B] disabled:opacity-60 sm:w-auto"
                  disabled={uploading}
                  onClick={onTriggerUpload}
                  type="button"
                >
                  <FileUp size={16} />
                  {uploading ? "Parsing Resume…" : "Auto-Fill from Resume"}
                </button>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* Clean Structured Footer */}
        <footer className="mx-auto w-[min(1240px,calc(100%-32px))] rounded-[28px] border border-[#E4CFFD] bg-white px-6 py-8 shadow-sm sm:w-[min(1240px,calc(100%-48px))] sm:px-10 sm:py-10">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Link
                className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#1F1F1F]"
                href="/"
              >
                <span className="sidebar-brand-mark">
                  <FileCheck2 size={18} />
                </span>
                <span>ResumeScreen</span>
              </Link>
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#4D4B4B]">
                Local-first ATS resume screening, role probability benchmarking, and truth-locked resume creation.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#BCEBC0] bg-[#EAF9EC] px-3 py-1.5 text-xs font-semibold text-[#15803D]">
                <ShieldCheck size={14} />
                <span>Browser-Local Privacy · Zero OAuth</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
              <div className="grid content-start gap-2.5">
                <h3 className="text-sm font-bold text-[#1F1F1F]">Workflow</h3>
                <Link className="text-xs font-medium text-[#4D4B4B] transition-colors hover:text-[#7C3AED]" href="/profile">
                  Create Career Profile
                </Link>
                <button
                  className="text-left text-xs font-medium text-[#4D4B4B] transition-colors hover:text-[#7C3AED]"
                  onClick={onTriggerUpload}
                  type="button"
                >
                  Auto-Fill from Resume
                </button>
                <a className="text-xs font-medium text-[#4D4B4B] transition-colors hover:text-[#7C3AED]" href="#workflow">
                  5-Step Profile Flow
                </a>
              </div>

              <div className="grid content-start gap-2.5">
                <h3 className="text-sm font-bold text-[#1F1F1F]">Capabilities</h3>
                <a className="text-xs font-medium text-[#4D4B4B] transition-colors hover:text-[#7C3AED]" href="#features">
                  ATS Parser X-Ray
                </a>
                <a className="text-xs font-medium text-[#4D4B4B] transition-colors hover:text-[#7C3AED]" href="#templates">
                  Template Layouts
                </a>
                <a className="text-xs font-medium text-[#4D4B4B] transition-colors hover:text-[#7C3AED]" href="#rewriter-spotlight">
                  Truth-Locked Rewrites
                </a>
              </div>

              <div className="grid content-start gap-2.5">
                <h3 className="text-sm font-bold text-[#1F1F1F]">Project</h3>
                <a className="text-xs font-medium text-[#4D4B4B] transition-colors hover:text-[#7C3AED]" href="#top">
                  Overview &amp; Privacy
                </a>
                <a className="text-xs font-medium text-[#4D4B4B] transition-colors hover:text-[#7C3AED]" href="#features">
                  PDF, DOCX &amp; Image OCR
                </a>
                <Link className="text-xs font-medium text-[#4D4B4B] transition-colors hover:text-[#7C3AED]" href="/profile">
                  Start Free Audit
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E3E3E3] pt-5 text-xs text-[#4D4B4B]">
            <p>© 2026 ResumeScreen · Browser-local career intelligence.</p>
            <p>Zero account walls · Optional SHA-256 PIN lock</p>
          </div>
        </footer>
      </div>
    </>
  );
}
