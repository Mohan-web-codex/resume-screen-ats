"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { KineticHeading, ScrollReveal, StaggerGroup, StaggerItem } from "./LandingMotion";

const TEMPLATE_STYLES = [
  {
    name: "Executive Clean",
    meta: "0 Parser Traps · High-Clarity Hierarchy",
    surfaceClass: "bg-[#37BB40] text-[#142616]",
    metaClass: "text-[#142616]/85",
    candidate: "Jordan Blake",
    role: "Staff Backend Engineer",
    accentBar: "bg-[#15803D]",
    tagText: "ATS 96/100",
    tagClass: "bg-[#EAF9EC] text-[#15803D]",
  },
  {
    name: "Tech-Friendly ATS",
    meta: "Canonical Skills · Stack Grouped",
    surfaceClass: "bg-[#7C3AED] text-white",
    metaClass: "text-white/85",
    candidate: "Priya Nair",
    role: "Full-Stack Platform Engineer",
    accentBar: "bg-[#7C3AED]",
    tagText: "Single-Column",
    tagClass: "bg-[#F5EEFE] text-[#5B21B6]",
  },
  {
    name: "Solid Project Impact",
    meta: "Truth-Locked Bullets · Project Proof",
    surfaceClass: "bg-[#393939] text-white border border-[#4D4B4B]",
    metaClass: "text-[#D2D2D2]",
    candidate: "Devon Morales",
    role: "Machine Learning Engineer",
    accentBar: "bg-[#1F1F1F]",
    tagText: "PDF & DOCX",
    tagClass: "bg-[#F2F2F5] text-[#1F1F1F]",
  },
  {
    name: "Minimalist Focus",
    meta: "6-Second F-Pattern Anchor",
    surfaceClass: "bg-[#BA7DF2] text-[#1F1F1F]",
    metaClass: "text-[#1F1F1F]/80",
    candidate: "Hannah Lin",
    role: "Product Infrastructure Lead",
    accentBar: "bg-[#BA7DF2]",
    tagText: "Recruiter-Tested",
    tagClass: "bg-[#F5EEFE] text-[#5B21B6]",
  },
];

export function LandingTemplates() {
  return (
    <section className="landing-dark-band py-16 text-white lg:py-24" id="templates">
      <div className="mx-auto grid w-[min(1240px,calc(100%-32px))] items-center gap-10 sm:w-[min(1240px,calc(100%-48px))] lg:grid-cols-[0.82fr_1.18fr] lg:gap-12">
        {/* Left Copy */}
        <div className="min-w-0">
          <KineticHeading
            as="h2"
            className="text-[clamp(1.9rem,3.6vw,2.85rem)] font-bold leading-[1.12] tracking-[-0.03em]"
            mode="inView"
            segments={[
              { text: "Build your Standout Resume", className: "text-white" },
              { text: "with a Recruiter-Tested Layout.", className: "text-[#A9A9A9]" },
            ]}
          />

          <ScrollReveal delay={0.08}>
            <p className="mt-4 max-w-[46ch] text-sm leading-relaxed text-[#D2D2D2] sm:text-base">
              Avoid brittle multi-column tables and floating textboxes that scramble applicant tracking parsers. Compose clean single-column hierarchy and export ready-to-submit PDF or DOCX files.
            </p>

            <div className="mt-7">
              <Link
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-[#1F1F1F] transition-colors duration-150 hover:bg-[#F5EEFE]"
                href="/profile"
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

                  <div className="mt-3 flex items-center justify-between border-t border-[#E3E3E3] pt-2.5 text-[11px] font-semibold text-[#15803D]">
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
