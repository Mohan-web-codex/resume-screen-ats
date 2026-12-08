"use client";

import Link from "next/link";
import { ArrowRight, FileCheck2, FileUp, ShieldCheck, Star } from "lucide-react";
import { KineticHeading, ScrollReveal, StaggerGroup, StaggerItem } from "./LandingMotion";

const CANDIDATE_REVIEWS = [
  {
    initials: "AR",
    name: "Ananya R.",
    role: "Backend Engineer",
    avatarClass: "bg-[#7C3AED] text-white",
    quote:
      "Parser X-Ray caught a hidden two-column table from my old template that was scrambling my skills section. Switching to single-column lifted my shortlist score immediately.",
    tag: "ATS Parser X-Ray",
  },
  {
    initials: "PK",
    name: "Pranav K.",
    role: "ML Engineer",
    avatarClass: "bg-[#15803D] text-white",
    quote:
      "I loved that the bullet upgrader refused to invent fake percentages and put clear [add metric] slots instead. Everything stayed honest during my technical screens.",
    tag: "Truth-Locked Rewriter",
  },
  {
    initials: "DM",
    name: "Daniel M.",
    role: "Full-Stack Developer",
    avatarClass: "bg-[#2C2B2B] text-white",
    quote:
      "Auto-filling the 5-step Career Profile from my existing DOCX took seconds, and the 6-question mock interview pressed directly on the trade-offs in my project bullets.",
    tag: "Mock Interview Prep",
  },
];

export function LandingOutcomesAndFooter({
  uploading,
  onTriggerUpload,
}: {
  uploading: boolean;
  onTriggerUpload: () => void;
}) {
  return (
    <>
      {/* Band 7: Candidate Outcomes & Reviews */}
      <section className="bg-[#F7F7F9] py-16 lg:py-24" id="reviews">
        <div className="mx-auto w-[min(1240px,calc(100%-32px))] sm:w-[min(1240px,calc(100%-48px))]">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <KineticHeading
              as="h2"
              className="max-w-lg text-[clamp(1.85rem,3.6vw,2.75rem)] font-bold leading-[1.12] tracking-[-0.03em]"
              mode="inView"
              segments={[
                { text: "Real Candidates.", className: "text-[#1F1F1F]" },
                { text: "Real ATS Clarity.", className: "text-[#6B6B6B]" },
              ]}
            />
            <ScrollReveal className="max-w-sm">
              <p className="text-sm leading-relaxed text-[#4D4B4B]">
                Built for candidates who want transparent parser checks, verifiable bullet improvements, and calm interview prep with zero account friction.
              </p>
            </ScrollReveal>
          </div>

          <StaggerGroup className="mt-10 grid gap-5 md:grid-cols-3" itemCount={3}>
            {CANDIDATE_REVIEWS.map((review) => (
              <StaggerItem key={review.name}>
                <article className="landing-card-hover flex h-full flex-col justify-between rounded-2xl border border-[#E3E3E3] bg-white p-6">
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold ${review.avatarClass}`}
                        >
                          {review.initials}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#1F1F1F]">{review.name}</p>
                          <p className="truncate text-xs text-[#4D4B4B]">{review.role}</p>
                        </div>
                      </div>
                    </div>

                    <div aria-label="5 out of 5 stars" className="mt-4 flex items-center gap-1 text-[#D97706]">
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star className="fill-current" key={idx} size={14} />
                      ))}
                    </div>

                    <p className="mt-3.5 text-sm leading-relaxed text-[#1F1F1F]">
                      “{review.quote}”
                    </p>
                  </div>

                  <p className="mt-5 border-t border-[#E3E3E3] pt-3 text-xs font-semibold text-[#4D4B4B]">
                    {review.tag}
                  </p>
                </article>
              </StaggerItem>
            ))}
          </StaggerGroup>

          {/* Bottom Summary Strip */}
          <ScrollReveal>
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#E3E3E3] pt-6">
              <div className="flex items-center gap-4">
                <span className="tabular-nums text-3xl font-bold tracking-tight text-[#1F1F1F] sm:text-4xl">
                  4.9/5
                </span>
                <p className="max-w-[28ch] text-xs leading-snug text-[#4D4B4B] sm:text-sm">
                  Candidate clarity score across ATS X-Ray, Role Matching, &amp; Interview Prep.
                </p>
              </div>
              <Link
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#1F1F1F] px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#393939]"
                href="/profile"
              >
                Audit Your Resume Now
                <ArrowRight size={15} />
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Band 8 (Pre-Footer Atmospheric CTA) + Band 9 (Structured Footer) */}
      <div className="landing-prefooter pt-16 pb-10 lg:pt-24 lg:pb-12">
        {/* Band 8: Pre-Footer CTA */}
        <section className="mx-auto w-[min(1240px,calc(100%-32px))] pb-14 text-center sm:w-[min(1240px,calc(100%-48px))] lg:pb-20">
          <div className="mx-auto max-w-2xl">
            <KineticHeading
              as="h2"
              className="text-[clamp(1.9rem,4vw,3rem)] font-bold leading-[1.1] tracking-[-0.03em] text-[#1F1F1F]"
              mode="inView"
              text="Audit your resume and prepare for interviews effortlessly"
            />
            <ScrollReveal delay={0.08}>
              <p className="mt-4 text-sm font-medium text-[#4D4B4B]">
                Zero accounts required · Browser-local privacy · Optional PIN lock
              </p>
              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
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

        {/* Band 9: Clean Structured Footer */}
        <footer className="mx-auto w-[min(1240px,calc(100%-32px))] rounded-[28px] border border-white/80 bg-white/88 px-6 py-9 shadow-sm backdrop-blur-sm sm:w-[min(1240px,calc(100%-48px))] sm:px-10 sm:py-11">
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
                <a className="text-xs font-medium text-[#4D4B4B] transition-colors hover:text-[#7C3AED]" href="#reviews">
                  Candidate Reviews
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

          <div className="mt-9 flex flex-wrap items-center justify-between gap-3 border-t border-[#E3E3E3] pt-5 text-xs text-[#4D4B4B]">
            <p>© 2026 ResumeScreen · Browser-local career intelligence.</p>
            <p>Zero account walls · Optional SHA-256 PIN lock</p>
          </div>
        </footer>
      </div>
    </>
  );
}
