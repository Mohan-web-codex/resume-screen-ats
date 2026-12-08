"use client";

import { ArrowLeft, CheckCircle2, Circle, FileCheck2, Sparkles, WandSparkles } from "lucide-react";
import { KineticHeading, ScrollReveal, StaggerGroup, StaggerItem } from "./LandingMotion";

const PROFILE_STEPS = [
  { label: "Personal Details", detail: "Headline, contact & work auth", done: true },
  { label: "Working Status", detail: "Availability & target dream role", done: true },
  { label: "Summary & Canonical Skills", detail: "Verified stack inventory", done: false },
  { label: "Experience & Projects", detail: "Roles, dates & proof bullets", done: false },
  { label: "Review & Sync", detail: "Generate baseline ATS resume", done: false },
];

export function LandingWorkflowSplits() {
  return (
    <section className="bg-white py-16 lg:py-24" id="workflow">
      <div className="mx-auto grid w-[min(1240px,calc(100%-32px))] gap-8 sm:w-[min(1240px,calc(100%-48px))] lg:gap-10">
        {/* Band 5: Alternating Feature Split A (Text Left / Lavender App Frame Right) */}
        <div className="grid items-stretch gap-6 lg:grid-cols-2">
          <ScrollReveal className="flex">
            <div className="flex w-full flex-col justify-between rounded-[28px] border border-[#E3E3E3] bg-[#F7F7F9] p-6 sm:p-9">
              <div>
                <KineticHeading
                  as="h2"
                  className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-bold leading-[1.14] tracking-[-0.03em]"
                  mode="inView"
                  segments={[
                    { text: "Step-by-Step Career Profile", className: "text-[#1F1F1F]" },
                    { text: "for Smarter Resume Building", className: "text-[#6B6B6B]" },
                  ]}
                />
                <p className="mt-4 max-w-[48ch] text-sm leading-relaxed text-[#4D4B4B] sm:text-base">
                  Every diagnostic starts from a complete 5-step Career Profile—entered cleanly in minutes or hydrated straight from your existing resume file with zero manual re-typing.
                </p>
              </div>

              {/* Compact Progress Preview Card */}
              <div className="mt-8 flex items-center justify-between gap-4 rounded-2xl border border-[#E3E3E3] bg-white p-4 shadow-sm sm:p-5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#1F1F1F]">Career Profile</p>
                  <p className="mt-0.5 text-xs text-[#4D4B4B]">Guided 5-Step Sync</p>
                  <div className="mt-3 flex items-center justify-between text-xs font-semibold">
                    <span className="text-[#4D4B4B]">Completion</span>
                    <span className="tabular-nums font-bold text-[#7C3AED]">85% Ready</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#E3E3E3]">
                    <div className="h-full w-[85%] rounded-full bg-[#7C3AED]" />
                  </div>
                </div>

                <div
                  aria-hidden="true"
                  className="hidden w-20 shrink-0 rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-2.5 sm:block"
                >
                  <div className="h-2 w-10 rounded bg-[#1F1F1F]" />
                  <div className="mt-1 h-1.5 w-12 rounded bg-[#BA7DF2]" />
                  <div className="my-2 border-t border-[#E3E3E3]" />
                  <div className="space-y-1">
                    <div className="h-1 w-full rounded bg-[#D2D2D2]" />
                    <div className="h-1 w-4/5 rounded bg-[#D2D2D2]" />
                    <div className="h-1 w-3/4 rounded bg-[#D2D2D2]" />
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal className="flex" delay={0.08}>
            <div className="flex w-full items-end justify-center overflow-hidden rounded-[28px] border border-[#E4CFFD] bg-gradient-to-br from-[#E4CFFD] via-[#CFA2FA] to-[#F5EEFE] px-6 pt-8 pb-0 sm:px-10 sm:pt-10">
              <div className="w-full max-w-[360px] rounded-t-[28px] border-[6px] border-b-0 border-[#1F1F1F] bg-white p-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-[#E3E3E3] pb-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#1F1F1F]">
                    <ArrowLeft size={14} />
                    <span>Career Profile</span>
                  </div>
                  <span className="rounded-full border border-[#E4CFFD] bg-[#F5EEFE] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B21B6]">
                    5 Steps
                  </span>
                </div>

                <ul className="mt-3 divide-y divide-[#E3E3E3]">
                  {PROFILE_STEPS.map((step) => (
                    <li className="flex items-center justify-between gap-3 py-3" key={step.label}>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#1F1F1F]">{step.label}</p>
                        <p className="truncate text-[11px] text-[#4D4B4B]">{step.detail}</p>
                      </div>
                      {step.done ? (
                        <CheckCircle2 className="shrink-0 text-[#7C3AED]" size={17} />
                      ) : (
                        <Circle className="shrink-0 text-[#D2D2D2]" size={17} />
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </ScrollReveal>
        </div>

        {/* Band 6: Alternating Feature Split B (Flipped — Lavender App Frame Left / Text Right) */}
        <div className="grid items-stretch gap-6 lg:grid-cols-2" id="rewriter-spotlight">
          <ScrollReveal className="order-2 flex lg:order-1">
            <div className="flex w-full items-end justify-center overflow-hidden rounded-[28px] border border-[#E4CFFD] bg-gradient-to-br from-[#CFA2FA] via-[#E4CFFD] to-[#F5EEFE] px-6 pt-8 pb-0 sm:px-10 sm:pt-10">
              <div className="w-full max-w-[360px] rounded-t-[28px] border-[6px] border-b-0 border-[#1F1F1F] bg-white p-5 shadow-2xl">
                <div className="flex items-center justify-between gap-2 border-b border-[#E3E3E3] pb-3">
                  <span className="text-xs font-bold text-[#1F1F1F]">Truth-Locked Upgrader</span>
                  <span className="tabular-nums rounded-full border border-[#BCEBC0] bg-[#EAF9EC] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D]">
                    +12% ATS Lift
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="rounded-xl border border-[#E3E3E3] bg-[#F7F7F9] p-3">
                    <p className="text-[11px] font-semibold text-[#4D4B4B]">Original Bullet</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#4D4B4B]">
                      Worked on backend APIs and improved database queries for core services.
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#E4CFFD] bg-[#F5EEFE]/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5B21B6]">
                        <Sparkles size={12} />
                        Upgraded Bullet
                      </p>
                      <span className="text-[10px] font-semibold text-[#15803D]">Zero Hallucination</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#1F1F1F]">
                      Architected Node.js endpoints and indexed PostgreSQL queries, cutting latency by{" "}
                      <span className="inline-flex items-center rounded border border-[#FDE68A] bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#92400E]">
                        [add metric]
                      </span>
                      .
                    </p>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-[#E3E3E3] bg-white px-3 py-2.5 text-[11px]">
                    <span className="font-semibold text-[#1F1F1F]">Career Intelligence Report</span>
                    <span className="tabular-nums font-bold text-[#7C3AED]">PDF Snapshot</span>
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal className="order-1 flex lg:order-2" delay={0.08}>
            <div className="flex w-full flex-col justify-between rounded-[28px] border border-[#E3E3E3] bg-[#F7F7F9] p-6 sm:p-9">
              <div>
                <KineticHeading
                  as="h2"
                  className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-bold leading-[1.14] tracking-[-0.03em]"
                  mode="inView"
                  segments={[
                    { text: "Craft Truth-Locked Bullets", className: "text-[#1F1F1F]" },
                    { text: "& Career Reports in Minutes", className: "text-[#6B6B6B]" },
                  ]}
                />
                <p className="mt-4 max-w-[48ch] text-sm leading-relaxed text-[#4D4B4B] sm:text-base">
                  Upgrade weak passive bullets without fabricated metrics. Missing numbers become explicit editable placeholders, paired with exportable Career Intelligence Reports and clean PDF or DOCX templates.
                </p>
              </div>

              <StaggerGroup className="mt-8 grid gap-4 sm:grid-cols-2" itemCount={2}>
                <StaggerItem>
                  <div className="landing-card-hover h-full rounded-2xl border border-[#E3E3E3] bg-white p-5">
                    <span className="grid h-10 w-10 place-items-center rounded-xl border border-[#BCEBC0] bg-[#37BB40] text-[#142616]">
                      <WandSparkles size={18} />
                    </span>
                    <h3 className="mt-4 text-base font-bold text-[#1F1F1F]">Truth-Locked Rewrites</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#4D4B4B]">
                      Explicit metric slots protect interview credibility while strengthening impact verbs.
                    </p>
                  </div>
                </StaggerItem>

                <StaggerItem>
                  <div className="landing-card-hover h-full rounded-2xl border border-[#E3E3E3] bg-white p-5">
                    <span className="grid h-10 w-10 place-items-center rounded-xl border border-[#BCEBC0] bg-[#37BB40] text-[#142616]">
                      <FileCheck2 size={18} />
                    </span>
                    <h3 className="mt-4 text-base font-bold text-[#1F1F1F]">ATS-Clean Exports</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#4D4B4B]">
                      Download clean single-column PDF and DOCX files verified against parser traps.
                    </p>
                  </div>
                </StaggerItem>
              </StaggerGroup>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
