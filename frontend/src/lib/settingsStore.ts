"use client";

import { useEffect, useState } from "react";

export type ExperienceLevel = "fresher" | "early" | "mid" | "senior";
export type ExportFormat = "pdf" | "docx";
export type PageSize = "letter" | "a4";

export interface AppSettings {
  defaultDreamRole: string;
  experienceLevel: ExperienceLevel;
  targetAtsScore: number;
  preferredExportFormat: ExportFormat;
  preferredPageSize: PageSize;
  showDeveloperJson: boolean;
  ownedResumeIds: string[];
  creatorResumeIds: string[];
}

const STORAGE_KEY = "resumescreen-settings-v1";
const CHANGE_EVENT = "resumescreen-settings-change";

export const defaultAppSettings: AppSettings = {
  defaultDreamRole: "",
  experienceLevel: "fresher",
  targetAtsScore: 85,
  preferredExportFormat: "pdf",
  preferredPageSize: "letter",
  showDeveloperJson: false,
  ownedResumeIds: [],
  creatorResumeIds: [],
};

function readSettings(): AppSettings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof saved !== "object" || saved === null) return defaultAppSettings;
    const candidate = saved as Partial<AppSettings>;
    return {
      ...defaultAppSettings,
      ...candidate,
      targetAtsScore: typeof candidate.targetAtsScore === "number"
        ? Math.min(100, Math.max(0, candidate.targetAtsScore))
        : defaultAppSettings.targetAtsScore,
      ownedResumeIds: Array.isArray(candidate.ownedResumeIds)
        ? candidate.ownedResumeIds.filter((id): id is string => typeof id === "string")
        : [],
      creatorResumeIds: Array.isArray(candidate.creatorResumeIds)
        ? candidate.creatorResumeIds.filter((id): id is string => typeof id === "string")
        : [],
    };
  } catch (error) {
    console.error("Could not read ResumeScreen settings.", error);
    return defaultAppSettings;
  }
}

export function updateAppSettings(update: Partial<AppSettings> | ((current: AppSettings) => AppSettings)): AppSettings {
  const current = readSettings();
  const next = typeof update === "function" ? update(current) : { ...current, ...update };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch (error) {
    console.error("Could not save ResumeScreen settings.", error);
    throw new Error("Your browser could not save this setting. Check available local storage.");
  }
  return next;
}

export function addOwnedResumeId(id: string): void {
  updateAppSettings((current) => current.ownedResumeIds.includes(id)
    ? current
    : { ...current, ownedResumeIds: [...current.ownedResumeIds, id] });
}

export function removeOwnedResumeId(id: string): void {
  updateAppSettings((current) => ({
    ...current,
    ownedResumeIds: current.ownedResumeIds.filter((ownedId) => ownedId !== id),
    creatorResumeIds: current.creatorResumeIds.filter((creatorId) => creatorId !== id),
  }));
}

export function addCreatorResumeId(id: string): void {
  updateAppSettings((current) => current.creatorResumeIds.includes(id)
    ? current
    : { ...current, creatorResumeIds: [...current.creatorResumeIds, id] });
}

export function useAppSettings(): AppSettings {
  const [settings, setSettings] = useState<AppSettings>(defaultAppSettings);

  useEffect(() => {
    const refresh = () => setSettings(readSettings());
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener(CHANGE_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(CHANGE_EVENT, refresh);
    };
  }, []);

  return settings;
}
