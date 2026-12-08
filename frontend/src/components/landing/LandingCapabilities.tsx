"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  BarChart3,
  FileEdit,
  FileUp,
  MessageSquareText,
  ScanEye,
  Sparkles,
  Target,
  WandSparkles,
} from "lucide-react";
import { updateAppSettings } from "@/lib/settingsStore";
import { useCareerProfile } from "@/lib/profileStore";
import { KineticHeading, ScrollReveal, StaggerGroup, StaggerItem } from "./LandingMotion";

const CAPABILITIES = [
  {
    title: "Smart Resume Creator",
    description: "Compose structured experience and export ATS-clean PDF & DOCX files.",
    icon: FileEdit,
    badgeClass: "bg-[#EAF9EC] text-[#15803D] border border-[#BCEBC0]",
    colSpan: "lg:col-span-3",
    action: "profile" as const,
  },
  {
    title: "Multi-Format Upload",
    description: "Ingest PDF, DOCX, & PNG/JPG/WEBP OCR up to 4 MB in seconds.",
    icon: FileUp,
    badgeClass: "bg-[#F5EEFE] text-[#7C3AED] border border-[#E4CFFD]",
    colSpan: "lg:col-span-3",
    action: "upload" as const,
  },
  {
    title: "ATS Parser X-Ray",
    description: "Catch hidden tables, textboxes, and multi-column layout traps.",
    icon: ScanEye,
    badgeClass: "bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]",
    colSpan: "lg:col-span-3",
    action: "profile" as const,
  },
  {
    title: "Role & Dream Job Matcher",
    description: "Benchmark shortlist odds and pinpoint core skill gaps by role.",
    icon: Target,
    badgeClass: "bg-[#F5EEFE] text-[#5B21B6] border border-[#E4CFFD]",
    colSpan: "lg:col-span-3",
    action: "profile" as const,
  },
  {
    title: "Truth-Locked Bullet Upgrader",
    description: "Strengthen bullet clarity with zero invented metrics or claims.",
    icon: WandSparkles,
    badgeClass: "bg-[#EAF9EC] text-[#15803D] border border-[#BCEBC0]",
    colSpan: "lg:col-span-4",
    action: "profile" as const,
  },
  {
    title: "Resume Intelligence Report",
    description: "Get executive readiness scoring, rubric breakdowns, and a 3–7 day roadmap.",
    icon: BarChart3,
    badgeClass: "bg-[#F2F2F5] text-[#1F1F1F] border border-[#D2D2D2]",
    colSpan: "lg:col-span-4",
    action: "profile" as const,
  },
  {
    title: "Stress-Test Mock Interview",
    description: "Defend 6 claim-targeted questions drawn straight from your resume.",
    icon: MessageSquareText,
    badgeClass: "bg-[#F5EEFE] text-[#7C3AED] border border-[#E4CFFD]",
    colSpan: "sm:col-span-2 lg:col-span-4",
    action: "profile" as const,
  },
];

export function LandingCapabilities({
  onTriggerUpload,
}: {
  onTriggerUpload: () => void;
}) {
  const router = useRouter();
  const career = useCareerProfile();
  const [roleDraft, setRoleDraft] = useState("");

  function handleLauncherSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = roleDraft.trim();
    if (cleaned) {
      updateAppSettings({ defaultDreamRole: cleaned });
      if (career.profile && !career.isLocked) {
        career.saveProfile({
          ...career.profile,
          workingStatus: { ...career.profile.workingStatus, targetDreamRole: cleaned },
        });
      }
    }
    router.push("/profile");
  }

  return (
    <section className="bg-[#F7F7F9] py-16 lg:py-24" id="features">
      <div className="mx-auto w-[min(1240px,calc(100%-32px))] sm:w-[min(1240px,calc(100%-48px))]">
        <div className="mx-auto max-w-2xl text-center">
          <KineticHeading
            as="h2"
            className="text-[clamp(1.85rem,3.6vw,2.85rem)] font-bold leading-[1.12] tracking-[-0.03em]"
            mode="inView"
            segments={[
              { text: "Build Standout Resumes.", className: "text-[#1F1F1F]" },
              { text: "Land Your Dream Job Faster.", className: "text-[#6B6B6B]" },
            ]}
          />

          <ScrollReveal delay={0.06}>
            <p className="mx-auto mt-3.5 max-w-[54ch] text-sm leading-relaxed text-[#4D4B4B] sm:text-base">
              Set your target role or drop an existing resume to inspect parser fidelity, close skill gaps, and build an ATS-ready profile.
            </p>

            {/* Interactive Pill Launcher Bar */}
            <form
              className="mx-auto mt-7 flex max-w-[600px] items-center gap-2 rounded-full border border-[#D2D2D2] bg-white p-1.5 pl-4 shadow-sm transition-colors duration-150 focus-within:border-[#7C3AED] focus-within:ring-2 focus-within:ring-[#7C3AED]/15"
              onSubmit={handleLauncherSubmit}
            >
              <Sparkles aria-hidden="true" className="shrink-0 text-[#7C3AED]" size={17} />
              <input
                aria-label="Enter your target dream role"
                className="min-h-10 min-w-0 flex-1 bg-transparent text-base text-[#1F1F1F] placeholder:text-[#6B6B6B] focus:outline-none sm:text-sm"
                onChange={(event) => setRoleDraft(event.target.value)}
                placeholder="Target dream role (e.g., Backend Engineer)..."
                type="text"
                value={roleDraft}
              />
              <button
                aria-label="Upload existing resume file"
                className="hidden min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#E3E3E3] bg-[#F7F7F9] px-3.5 py-1.5 text-xs font-semibold text-[#1F1F1F] transition-colors duration-150 hover:border-[#BA7DF2] hover:bg-[#F5EEFE] sm:inline-flex"
                onClick={onTriggerUpload}
                type="button"
              >
                <FileUp size={14} />
                Upload
              </button>
              <button
                aria-label="Start Career Profile with target role"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7C3AED] text-white transition-colors duration-150 hover:bg-[#6D28D9]"
                type="submit"
              >
                <ArrowRight size={17} />
              </button>
            </form>
          </ScrollReveal>
        </div>

        {/* 7-Card Staggered Bento Grid (4 Row 1 + 3 Row 2 on Desktop) */}
        <StaggerGroup
          className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-12"
          itemCount={CAPABILITIES.length}
        >
          {CAPABILITIES.map((item) => {
            const Icon = item.icon;
            const cardBody = (
              <>
                <span className={`grid h-10 w-10 place-items-center rounded-xl ${item.badgeClass}`}>
                  <Icon size={18} />
                </span>
                <div className="mt-5">
                  <h3 className="text-base font-bold leading-snug text-[#1F1F1F]">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4D4B4B] sm:text-sm">
                    {item.description}
                  </p>
                </div>
              </>
            );

            return (
              <StaggerItem className={item.colSpan} key={item.title}>
                {item.action === "upload" ? (
                  <button
                    className="landing-card-hover flex h-full w-full flex-col justify-between rounded-2xl border border-[#E3E3E3] bg-white p-5 text-left hover:border-[#BA7DF2]"
                    onClick={onTriggerUpload}
                    type="button"
                  >
                    {cardBody}
                  </button>
                ) : (
                  <Link
                    className="landing-card-hover flex h-full flex-col justify-between rounded-2xl border border-[#E3E3E3] bg-white p-5 hover:border-[#BA7DF2]"
                    href="/profile"
                  >
                    {cardBody}
                  </Link>
                )}
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      </div>
    </section>
  );
}
