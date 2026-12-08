"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, FileEdit, ScanEye, ShieldAlert, Sparkles } from "lucide-react";
import { KineticHeading, ScrollReveal, StaggerGroup, StaggerItem } from "./LandingMotion";

const SPOTLIGHT_PILLS = [
  "Customize career profiles with canonical skills",
  "Detect ATS tables & multi-column traps",
  "Generate truth-locked impact bullets",
];

export function LandingSpotlightBand() {
  return (
    <section className="bg-white py-16 lg:py-24">
      <div className="mx-auto grid w-[min(1240px,calc(100%-32px))] items-center gap-10 sm:w-[min(1240px,calc(100%-48px))] lg:grid-cols-[0.94fr_1.06fr] lg:gap-14">
        {/* Left Lavender Visual Showcase Card */}
        <ScrollReveal>
          <div className="relative overflow-hidden rounded-[28px] border border-[#E4CFFD] bg-gradient-to-br from-[#D2A3F8] via-[#BA7DF2] to-[#EFE4FD] p-6 sm:p-8">
            {/* Coded Product X-Ray Visual */}
            <div className="rounded-2xl border border-white/60 bg-white/95 p-5 shadow-md">
              <div className="flex items-center justify-between gap-3 border-b border-[#E3E3E3] pb-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#1F1F1F] text-xs font-bold text-white">
                    RS
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#1F1F1F]">ATS Parser Diagnostic</p>
                    <p className="truncate text-xs text-[#4D4B4B]">Canonical Skills &amp; Section Order</p>
                  </div>
                </div>
                <span className="tabular-nums shrink-0 rounded-full border border-[#BCEBC0] bg-[#EAF9EC] px-2.5 py-1 text-[11px] font-bold text-[#15803D]">
                  94 / 100
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-3">
                  <p className="text-[11px] font-semibold text-[#4D4B4B]">Layout Fidelity</p>
                  <p className="mt-1 flex items-center gap-1.5 font-bold text-[#15803D]">
                    <CheckCircle2 size={14} />
                    Single-Column
                  </p>
                </div>
                <div className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-3">
                  <p className="text-[11px] font-semibold text-[#4D4B4B]">Hidden Traps</p>
                  <p className="mt-1 flex items-center gap-1.5 font-bold text-[#1F1F1F]">
                    <ShieldAlert className="text-[#7C3AED]" size={14} />
                    0 Tables Found
                  </p>
                </div>
              </div>
            </div>

            {/* 3 Staggered Floating Dark-Glass Status Pills */}
            <StaggerGroup className="mt-5 grid gap-2.5" itemCount={3}>
              {SPOTLIGHT_PILLS.map((pillText, idx) => (
                <StaggerItem
                  className={idx === 1 ? "sm:pl-6" : idx === 2 ? "sm:pl-12" : ""}
                  key={pillText}
                >
                  <div className="flex items-center gap-2.5 rounded-full border border-white/15 bg-[#1F1F1F]/92 px-4 py-2.5 text-xs font-semibold text-white shadow-lg backdrop-blur-sm">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#2C2B2B] text-[#BA7DF2]">
                      <Sparkles size={12} />
                    </span>
                    <span className="leading-snug">{pillText}</span>
                  </div>
                </StaggerItem>
              ))}
            </StaggerGroup>
          </div>
        </ScrollReveal>

        {/* Right Copy + 2 Mini Feature Cards */}
        <div className="min-w-0">
          <KineticHeading
            as="h2"
            className="text-[clamp(1.85rem,3.4vw,2.75rem)] font-bold leading-[1.12] tracking-[-0.03em]"
            mode="inView"
            segments={[
              { text: "Let’s Build Smarter Resumes,", className: "text-[#1F1F1F]" },
              { text: "Together With AI", className: "text-[#6B6B6B]" },
            ]}
          />

          <ScrollReveal delay={0.08}>
            <p className="mt-4 max-w-[54ch] text-sm leading-relaxed text-[#4D4B4B] sm:text-base">
              Build recruiter-ready resumes grounded in your verified experience. ResumeScreen runs deterministic parser diagnostics locally and layers optional AI precision without ever inventing claims.
            </p>

            <div className="mt-6">
              <Link
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#1F1F1F] px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#393939]"
                href="/profile"
              >
                Get Started
                <ArrowRight size={15} />
              </Link>
            </div>
          </ScrollReveal>

          <StaggerGroup className="mt-8 grid gap-4 sm:grid-cols-2" itemCount={2}>
            <StaggerItem>
              <div className="landing-card-hover h-full rounded-2xl border border-[#E3E3E3] bg-[#F7F7F9] p-5">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-[#BCEBC0] bg-[#37BB40] text-[#142616]">
                  <ScanEye size={19} />
                </span>
                <h3 className="mt-4 text-base font-bold text-[#1F1F1F]">Smarter ATS Audit</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4D4B4B]">
                  Expose multi-column reading errors, image-only resumes, and missing target keywords before submitting.
                </p>
              </div>
            </StaggerItem>

            <StaggerItem>
              <div className="landing-card-hover h-full rounded-2xl border border-[#E3E3E3] bg-[#F7F7F9] p-5">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-[#BCEBC0] bg-[#37BB40] text-[#142616]">
                  <FileEdit size={19} />
                </span>
                <h3 className="mt-4 text-base font-bold text-[#1F1F1F]">Faster Creation</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4D4B4B]">
                  Convert your 5-step Career Profile into a clean single-column PDF or DOCX resume in one click.
                </p>
              </div>
            </StaggerItem>
          </StaggerGroup>
        </div>
      </div>
    </section>
  );
}
