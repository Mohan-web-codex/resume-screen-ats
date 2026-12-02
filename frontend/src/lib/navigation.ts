export const PICK_RESUME_EVENT = "resumescreen:pick-resume";
export const PROFILE_SKIPPED_EVENT = "resumescreen:profile-skipped";
export const PROFILE_SKIPPED_KEY = "resumescreen_profile_skipped";

export function setProfileSkipped(skipped: boolean): void {
  try {
    if (skipped) localStorage.setItem(PROFILE_SKIPPED_KEY, "true");
    else localStorage.removeItem(PROFILE_SKIPPED_KEY);
    window.dispatchEvent(new Event(PROFILE_SKIPPED_EVENT));
  } catch (error) {
    console.error("Could not save the profile setup preference.", error);
    throw new Error("Your browser could not save this preference.");
  }
}
