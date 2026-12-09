"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import type { DreamJobResponse, ResumeSummary, RoleMatchResponse } from "@resume-screening/shared/types";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "@/lib/uploadLimits";
import {
  analyzeDreamJob,
  autoFillProfile,
  getResumes,
  matchRoles,
  safeErrorMessage,
  uploadResume,
} from "@/lib/apiClient";
import { PICK_RESUME_EVENT, resolveActiveResumeId } from "@/lib/navigation";
import { profileCompleteness } from "@/lib/profileCompleteness";
import { useCareerProfile } from "@/lib/profileStore";
import { useAppSettings } from "@/lib/settingsStore";
import { useToast } from "@/components/layout/ToastProvider";
import { LandingMotionRoot } from "@/components/landing/LandingMotion";
import { LandingHero } from "@/components/landing/LandingHero";
import { LandingSpotlightBand } from "@/components/landing/LandingSpotlights";
import { LandingCapabilities } from "@/components/landing/LandingCapabilities";
import { LandingTemplates } from "@/components/landing/LandingTemplates";
import { LandingWorkflowSplits } from "@/components/landing/LandingWorkflowSplits";
import { LandingOutcomesAndFooter } from "@/components/landing/LandingOutcomes";

export default function CareerIntelligenceLandingPage() {
  const router = useRouter();
  const pickerRef = useRef<HTMLInputElement>(null);
  const career = useCareerProfile();
  const settings = useAppSettings();
  const { toast } = useToast();

  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [matches, setMatches] = useState<RoleMatchResponse | null>(null);
  const [dreamJob, setDreamJob] = useState<DreamJobResponse | null>(null);
  const [uploading, setUploading] = useState(false);
  const [slowWake, setSlowWake] = useState(false);
  const [error, setError] = useState("");

  const ownedResumes = useMemo(
    () => resumes.filter((resume) => settings.ownedResumeIds.includes(resume.id)),
    [resumes, settings.ownedResumeIds],
  );
  const activeResumeId = resolveActiveResumeId(career.profile, settings.ownedResumeIds);
  const activeResume = ownedResumes.find((resume) => resume.id === activeResumeId) ?? ownedResumes[0];
  const completeness = career.profile ? profileCompleteness(career.profile) : 0;

  useEffect(() => {
    if (!settings.ownedResumeIds.length) return;
    let active = true;
    void getResumes()
      .then((list) => {
        if (active) setResumes(list);
      })
      .catch(() => {
        // Silent on landing if backend is cold-starting; hero remains interactive.
      });
    return () => {
      active = false;
    };
  }, [settings.ownedResumeIds]);

  useEffect(() => {
    if (!uploading) {
      setSlowWake(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowWake(true), 6_000);
    return () => window.clearTimeout(timer);
  }, [uploading]);

  useEffect(() => {
    const openPicker = () => autoFillFromLanding();
    window.addEventListener(PICK_RESUME_EVENT, openPicker);
    return () => window.removeEventListener(PICK_RESUME_EVENT, openPicker);
  }, [career.isLocked, career.profile?.id]);

  useEffect(() => {
    if (!activeResume) {
      setMatches(null);
      setDreamJob(null);
      return;
    }
    let active = true;
    void matchRoles(activeResume.id)
      .then(async (result) => {
        if (!active) return;
        setMatches(result);
        const target =
          career.profile?.workingStatus.targetDreamRole ||
          activeResume.selectedDreamJob ||
          settings.defaultDreamRole ||
          result.roles[0]?.roleTitle;
        if (target) {
          try {
            const gap = await analyzeDreamJob(activeResume.id, { targetRole: target });
            if (active) setDreamJob(gap);
          } catch {
            // Ignore optional benchmark fetch on landing.
          }
        }
      })
      .catch(() => {
        // Ignore optional benchmark fetch on landing.
      });
    return () => {
      active = false;
    };
  }, [activeResume?.id, career.profile?.workingStatus.targetDreamRole, settings.defaultDreamRole]);

  async function uploadFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(?:pdf|docx|png|jpe?g|webp)$/iu.test(file.name)) {
      setError("Choose a PDF, DOCX, PNG, JPG, JPEG, or WEBP file.");
      return;
    }
    if (file.size === 0 || file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
      setError(`Choose a non-empty file up to ${MAX_DOCUMENT_UPLOAD_LABEL}.`);
      return;
    }
    if (career.profile && career.isLocked) {
      setError("Unlock your Career Profile before uploading for profile auto-fill.");
      router.push("/profile");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const { resume } = await uploadResume(file);
      const evaluation = await autoFillProfile(resume.id, career.profile ?? undefined);
      career.saveProfile(evaluation.profile);
      toast("Resume parsed and Career Profile auto-filled. Review each step to continue.", "success");
      router.push("/profile");
    } catch (cause) {
      const msg = safeErrorMessage(cause, "Could not upload and parse this resume.");
      setError(msg);
      toast(msg, "error");
    } finally {
      setUploading(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    void uploadFile(file);
  }

  function autoFillFromLanding() {
    if (career.profile && career.isLocked) {
      router.push("/profile");
      return;
    }
    pickerRef.current?.click();
  }

  const previewScore = dreamJob?.hiringProbability ?? matches?.roles[0]?.matchScore ?? 88;
  const previewRole =
    dreamJob?.targetRole ||
    career.profile?.workingStatus.targetDreamRole ||
    settings.defaultDreamRole ||
    "Backend Developer";

  return (
    <LandingMotionRoot>
      <main className="bg-[#FFFFFF] text-[#1F1F1F]">
        <input
          ref={pickerRef}
          accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp"
          aria-label="Upload a PDF, DOCX, or image resume"
          className="sr-only"
          onChange={handleFileChange}
          type="file"
        />

        <LandingHero
          activeFileName={activeResume?.fileName}
          completeness={completeness}
          error={error}
          hasLiveResume={Boolean(activeResume)}
          hasProfile={Boolean(career.profile)}
          onFileDrop={(file) => void uploadFile(file)}
          onTriggerUpload={autoFillFromLanding}
          readinessScore={previewScore}
          slowWake={slowWake}
          targetRole={previewRole}
          uploading={uploading}
        />

        <LandingSpotlightBand />

        <LandingCapabilities onTriggerUpload={autoFillFromLanding} />

        <LandingTemplates />

        <LandingWorkflowSplits />

        <LandingOutcomesAndFooter
          onTriggerUpload={autoFillFromLanding}
          uploading={uploading}
        />
      </main>
    </LandingMotionRoot>
  );
}
