"use client";

import { useCallback, useEffect, useState } from "react";
import type { UserCareerProfile } from "@resume-screening/shared/types";

const PROFILE_KEY = "resumescreen-career-profile-v1";
const PIN_HASH_KEY = "resumescreen-profile-pin-sha256-v1";
const CHANGE_EVENT = "resumescreen-profile-change";
let profileIsLocked = true;

export interface CareerProfileState {
  profile: UserCareerProfile | null;
  isCompleted: boolean;
  loaded: boolean;
  pinEnabled: boolean;
  isLocked: boolean;
}

interface StoredCareerProfile extends UserCareerProfile {
  isCompleted?: boolean;
}

function readState(): CareerProfileState {
  let profile: UserCareerProfile | null = null;
  let isCompleted = false;
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
    if (typeof value === "object" && value !== null && "personal" in value && "workingStatus" in value) {
      const stored = value as StoredCareerProfile;
      const { isCompleted: completionMarker, ...profileData } = stored;
      profile = profileData;
      isCompleted = completionMarker === true;
    }
  } catch (error) {
    console.error("Could not load the saved career profile.", error);
  }
  const pinEnabled = Boolean(localStorage.getItem(PIN_HASH_KEY));
  return { profile, isCompleted, loaded: true, pinEnabled, isLocked: pinEnabled && profileIsLocked };
}

function publishProfileChange(): void {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export async function hashProfilePin(pin: string): Promise<string> {
  if (!/^\d{4,6}$/u.test(pin)) throw new Error("Use a PIN containing 4 to 6 digits.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pin));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function saveLocalProfile(profile: UserCareerProfile, isCompleted: boolean): void {
  try {
    const stored: StoredCareerProfile = { ...profile, isCompleted };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(stored));
    publishProfileChange();
  } catch (error) {
    console.error("Could not save the career profile locally.", error);
    throw new Error("Your browser could not save this profile. Check available local storage.");
  }
}

export function getStoredProfilePinHash(): string | null {
  return typeof window === "undefined" ? null : localStorage.getItem(PIN_HASH_KEY);
}

export function useCareerProfile() {
  const [state, setState] = useState<CareerProfileState>({
    profile: null,
    isCompleted: false,
    loaded: false,
    pinEnabled: false,
    isLocked: false,
  });

  useEffect(() => {
    const refresh = () => {
      const next = readState();
      setState(next);
    };
    const onStorage = (event: StorageEvent) => {
      if (!event.key || [PROFILE_KEY, PIN_HASH_KEY].includes(event.key)) {
        if (event.key === PIN_HASH_KEY) profileIsLocked = Boolean(localStorage.getItem(PIN_HASH_KEY));
        refresh();
      }
    };
    setState(readState());
    window.addEventListener(CHANGE_EVENT, refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const saveProfile = useCallback((profile: UserCareerProfile, completed?: boolean) => {
    const isCompleted = completed ?? readState().isCompleted;
    saveLocalProfile(profile, isCompleted);
    setState((current) => ({ ...current, profile, isCompleted, loaded: true, isLocked: false }));
  }, []);

  const setPin = useCallback(async (pin: string) => {
    const hash = await hashProfilePin(pin);
    localStorage.setItem(PIN_HASH_KEY, hash);
    profileIsLocked = false;
    publishProfileChange();
    setState((current) => ({ ...current, pinEnabled: true, isLocked: false }));
    return hash;
  }, []);

  const unlock = useCallback(async (pin: string) => {
    const hash = await hashProfilePin(pin);
    if (hash !== localStorage.getItem(PIN_HASH_KEY)) throw new Error("That PIN is incorrect.");
    profileIsLocked = false;
    publishProfileChange();
    setState((current) => ({ ...current, isLocked: false }));
    return hash;
  }, []);

  const lock = useCallback(() => {
    profileIsLocked = true;
    setState((current) => ({ ...current, isLocked: current.pinEnabled }));
    publishProfileChange();
  }, []);

  const disablePin = useCallback(() => {
    localStorage.removeItem(PIN_HASH_KEY);
    profileIsLocked = false;
    publishProfileChange();
    setState((current) => ({ ...current, pinEnabled: false, isLocked: false }));
  }, []);

  const wipeProfile = useCallback(() => {
    localStorage.removeItem(PROFILE_KEY);
    localStorage.removeItem(PIN_HASH_KEY);
    profileIsLocked = true;
    publishProfileChange();
    setState({ profile: null, isCompleted: false, loaded: true, pinEnabled: false, isLocked: false });
  }, []);

  return { ...state, saveProfile, setPin, unlock, lock, disablePin, wipeProfile };
}
