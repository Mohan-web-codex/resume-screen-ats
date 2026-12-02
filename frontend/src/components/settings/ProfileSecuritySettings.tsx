"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, LockKeyhole, ShieldCheck, Trash2, UnlockKeyhole } from "lucide-react";
import { deleteProfileVault, loadProfileVault, safeErrorMessage, saveProfileVault } from "@/lib/apiClient";
import { getStoredProfilePinHash, useCareerProfile } from "@/lib/profileStore";
import { useToast } from "@/components/layout/ToastProvider";

function downloadProfile(value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "career-profile.json";
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ProfileSecuritySettings() {
  const career = useCareerProfile();
  const { toast } = useToast();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function enablePin() {
    setBusy("pin");
    setError("");
    try {
      const digest = await career.setPin(pin);
      setPin("");
      if (career.profile) await saveProfileVault(career.profile, digest);
      toast("PIN protection enabled for this browser profile.", "success");
    } catch (cause) {
      const message = safeErrorMessage(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  async function unlockProfile() {
    setBusy("unlock");
    setError("");
    try {
      const digest = await career.unlock(pin);
      setPin("");
      if (career.profile) {
        try {
          const remote = await loadProfileVault(career.profile.id, digest);
          career.saveProfile(remote.profile);
          toast("Profile unlocked and synced from the optional vault.", "success");
        } catch (cause) {
          const message = safeErrorMessage(cause);
          setError(message);
          toast(`Profile unlocked locally. ${message}`, "info");
          return;
        }
      } else {
        toast("Profile unlocked.", "success");
      }
    } catch (cause) {
      const message = safeErrorMessage(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  async function disablePin() {
    const digest = getStoredProfilePinHash();
    if (digest && career.profile) {
      try {
        await deleteProfileVault(career.profile.id, digest);
      } catch (cause) {
        const message = safeErrorMessage(cause);
        setError(message);
        toast(message, "error");
        return;
      }
    }
    career.disablePin();
    toast("PIN protection disabled for this browser profile.", "success");
  }

  async function deleteProfile() {
    if (!window.confirm("Delete the career profile and its optional server-vault copy? This cannot be undone.")) return;
    const digest = getStoredProfilePinHash();
    if (digest && career.profile) {
      try {
        await deleteProfileVault(career.profile.id, digest);
      } catch (cause) {
        const message = safeErrorMessage(cause);
        setError(message);
        toast(message, "error");
        return;
      }
    }
    career.wipeProfile();
    toast("Career profile removed from this browser.", "success");
    window.location.assign("/profile");
  }

  async function saveVault() {
    if (!career.profile) return;
    setBusy("vault");
    setError("");
    try {
      await saveProfileVault(career.profile, getStoredProfilePinHash() ?? undefined);
      toast("Profile saved to the optional server vault.", "success");
    } catch (cause) {
      const message = safeErrorMessage(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  async function loadVault() {
    if (!career.profile) return;
    setBusy("vault");
    setError("");
    try {
      const result = await loadProfileVault(career.profile.id, getStoredProfilePinHash() ?? undefined);
      career.saveProfile(result.profile);
      toast("Profile loaded from the optional server vault.", "success");
    } catch (cause) {
      const message = safeErrorMessage(cause);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy("");
    }
  }

  if (!career.loaded) return null;

  return (
    <section aria-labelledby="security-privacy-heading" className="card security-settings-card">
      <div className="security-settings-heading">
        <div><p className="eyebrow"><ShieldCheck size={14} /> Security &amp; Privacy</p><h2 id="security-privacy-heading">Career profile protection</h2></div>
        <span className="security-state">{career.pinEnabled ? "PIN protected" : "Browser only"}</span>
      </div>
      {career.profile
        ? <>
          <p className="settings-description">Your profile remains in this browser unless you choose the optional server vault. PINs are hashed locally; the PIN itself is never sent.</p>
          {career.isLocked
            ? <form className="security-pin-form" onSubmit={(event) => { event.preventDefault(); void unlockProfile(); }}>
              <label className="field-label">Unlock with your 4–6 digit PIN<input autoComplete="current-password" className="field" inputMode="numeric" maxLength={6} onChange={(event) => setPin(event.target.value)} type="password" value={pin} /></label>
              <button className="button button-primary" disabled={busy === "unlock"} type="submit"><UnlockKeyhole size={15} /> Unlock Profile</button>
            </form>
            : <div className="security-controls">
              <label className="field-label">New 4–6 digit PIN<input autoComplete="new-password" className="field" inputMode="numeric" maxLength={6} onChange={(event) => setPin(event.target.value)} type="password" value={pin} /></label>
              <div className="security-action-row">
                <button className="button button-primary" disabled={busy === "pin"} onClick={() => void enablePin()} type="button"><LockKeyhole size={15} />{career.pinEnabled ? "Change PIN" : "Enable PIN"}</button>
                {career.pinEnabled && <button className="button" onClick={career.lock} type="button">Lock Profile</button>}
                {career.pinEnabled && <button className="button" onClick={() => void disablePin()} type="button">Disable PIN</button>}
              </div>
              <div className="security-action-row">
                <button className="button" disabled={Boolean(busy)} onClick={() => void saveVault()} type="button">Save to Server Vault</button>
                <button className="button" disabled={Boolean(busy)} onClick={() => void loadVault()} type="button">Load from Server Vault</button>
              </div>
              <div className="security-action-row">
                <button className="button" onClick={() => downloadProfile(career.profile)} type="button"><Download size={15} />Export Profile JSON</button>
                <button className="button button-danger" disabled={Boolean(busy)} onClick={() => void deleteProfile()} type="button"><Trash2 size={15} />Delete Profile</button>
              </div>
            </div>}
        </>
        : <div className="security-empty"><p>Create a career profile to configure local PIN protection and privacy controls.</p><Link className="button" href="/profile">Create Profile</Link></div>}
      {error && <p className="error-note mt-4" role="alert">{error}</p>}
    </section>
  );
}
