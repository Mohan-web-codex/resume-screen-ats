"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { resolveActiveResumeId } from "@/lib/navigation";
import { useCareerProfile } from "@/lib/profileStore";
import { useAppSettings } from "@/lib/settingsStore";

export default function AtsShortcutPage() {
  const router = useRouter();
  const career = useCareerProfile();
  const settings = useAppSettings();

  useEffect(() => {
    if (!career.loaded) return;
    const resumeId = resolveActiveResumeId(career.profile, settings.ownedResumeIds);
    if (resumeId) {
      router.replace(`/workspace/${resumeId}`);
    } else {
      router.replace("/dashboard?upload=1");
    }
  }, [career.loaded, career.profile, router, settings.ownedResumeIds]);

  return null;
}
