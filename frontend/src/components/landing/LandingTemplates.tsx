"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { KineticHeading, ScrollReveal, StaggerGroup, StaggerItem } from "./LandingMotion";

const TEMPLATE_STYLES = [
  {
    name: "Executive Clean",
    meta: "0 Parser Traps · High-Clarity Hierarchy",
    surfaceClass: "bg-[#FFFFFF] text-[#111827] border border-[#E2E8F0]",
    metaClass: "text-[#4B5563]",
    candidate: "Jordan Blake",
    role: "Staff Backend Engineer",
    accentBar: "bg-[#057642]",
    tagText: "ATS 96/100",
    tagClass: "bg-[#ECFDF5] text-[#065F46]",
  },
  {
    name: "Tech-Friendly ATS",
    meta: "Canonical Skills · Stack Grouped",
    surfaceClass: "bg-[#FFFFFF] text-[#111827] border border-[#E2E8F0]",
    metaClass: "text-[#4B5563]",
    candidate: "Priya Nair",
    role: "Full-Stack Platform Engineer",
    accentBar: "bg-[#0A66C2]",
    tagText: "Single-Column",
    tagClass: "bg-[#EFF6FF] text-[#004182]",
  },
  {
    name: "Solid Project Impact",
    meta: "Truth-Locked Bullets · Project Proof",
    surfaceClass: "bg-[#FFFFFF] text-[#111827] border border-[#E2E8F0]",
    metaClass: "text-[#4B5563]",
    candidate: "Devon Morales",
    role: "Machine Learning Engineer",
    accentBar: "bg-[#111827]",
    tagText: "PDF & DOCX",
    tagClass: "bg-[#F1F5F9] text-[#111827]",
  },
  {
    name: "Minimalist Focus",
    meta: "6-Second F-Pattern Anchor",
    surfaceClass: "bg-[#FFFFFF] text-[#111827] border border-[#E2E8F0]",
    metaClass: "text-[#4B5563]",
    candidate: "Hannah Lin",
    role: "Product Infrastructure Lead",
    accentBar: "bg-[#0A66C2]",
    tagText: "Recruiter-Tested",
    tagClass: "bg-[#EFF6FF] text-[#004182]",
  },
];

export function LandingTemplates() {
  return (
    <section className="landing-dark-band py-16 lg:py-20" id="templates">
      <div className="mx-auto grid w-[min(1200px,calc(100%-32px))] items-center gap-10 sm:w-[min(1200px,calc(100%-48px))] lg:grid-cols-[0.82fr_1.18fr] lg:gap-12">
        {/* Left Copy */}
        <div className="min-w-0">
          <KineticHeading
            as="h2"
            className="text-[clamp(1.85rem,3.4vw,2.65rem)] font-bold leading-[1.15] tracking-[-0.03em]"
            mode="inView"
            segments={[
              { text: "Build an ATS-clean resume", className: "text-[#111827]" },
              { text: "with recruiter-tested hierarchy.", className: "text-[#4B5563]" },
            ]}
          />

          <ScrollReveal delay={0.08}>
            <p className="mt-4 max-w-[46ch] text-sm leading-relaxed text-[#4B5563] sm:text-base">
              Avoid brittle multi-column tables and floating textboxes that scramble applicant tracking parsers. Compose clean single-column hierarchy in our 5-stage builder and export ready-to-submit PDF or DOCX files.
            </p>

            <div className="mt-7">
              <Link
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#0A66C2] px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#004182]"
                href="/resume-creator"
              >
                Open Resume Builder
                <ArrowRight size={15} />
              </Link>
            </div>
          </ScrollReveal>
        </div>

        {/* Right 2x2 Showcase Grid */}
        <StaggerGroup className="grid gap-4 sm:grid-cols-2" itemCount={4}>
          {TEMPLATE_STYLES.map((card) => (
            <StaggerItem key={card.name}>
              <article
                className={`landing-card-hover flex h-full flex-col justify-between rounded-[22px] p-5 ${card.surfaceClass}`}
              >
                <div>
                  <h3 className="text-lg font-bold leading-snug tracking-tight">{card.name}</h3>
                  <p className={`mt-1 text-xs font-medium ${card.metaClass}`}>{card.meta}</p>
                </div>

                {/* Coded Mini-Resume Wireframe Preview */}
                <div className="mt-5 rounded-xl border border-[#1F1F1F]/10 bg-white p-4 text-[#1F1F1F]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold tracking-tight text-[#1F1F1F]">
                        {card.candidate}
                      </p>
                      <p className="truncate text-[11px] font-medium text-[#4D4B4B]">{card.role}</p>
                    </div>
                    <span
                      className={`tabular-nums shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${card.tagClass}`}
                    >
                      {card.tagText}
                    </span>
                  </div>

                  <div className={`mt-3 h-1 w-12 rounded-full ${card.accentBar}`} />

                  <div className="mt-3 space-y-1.5">
                    <div className="h-1.5 w-full rounded bg-[#E3E3E3]" />
                    <div className="h-1.5 w-11/12 rounded bg-[#E3E3E3]" />
                    <div className="h-1.5 w-4/5 rounded bg-[#F2F2F5]" />
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[#E3E3E3] pt-2.5 text-[11px] font-semibold text-[#065F46]">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 size={12} />
                      Clean Extractable Text
                    </span>
                    <span className="tabular-nums text-[#4D4B4B]">1 Page</span>
                  </div>
                </div>
              </article>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </div>
    </section>
  );
}
