"use client";

import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { BulletRewriteResponse } from "@resume-screening/shared/types";
import { rewriteBullets, safeErrorMessage } from "@/lib/apiClient";
import { WorkspacePage } from "@/components/WorkspacePage";

function HighlightedRewrite({ text }: { text: string }) {
  const parts = text.split(/(\[add [^\]]+\])/giu);
  return (
    <p className="text-xs leading-6 text-[#1F1F1F]">
      {parts.map((part, index) =>
        /^\[add [^\]]+\]$/iu.test(part) ? (
          <mark className="rounded bg-[#FEF3C7] px-1.5 py-0.5 font-semibold text-[#92400E]" key={`${part}-${index}`}>
            {part}
          </mark>
        ) : (
          <span key={`${part}-${index}`}>{part}</span>
        ),
      )}
    </p>
  );
}

export default function RewriterPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const [jobDescription, setJobDescription] = useState("");
  const [result, setResult] = useState<BulletRewriteResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      setResult(await rewriteBullets(resumeId, { jobDescription }));
    } catch (cause) {
      setError(safeErrorMessage(cause, "Bullet rewrite failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspacePage
      data={result}
      description="Align resume bullets with a job description while preserving the original verified facts."
      title="Bullet Rewriter"
    >
      <form className="card p-5" onSubmit={submit}>
        <label className="field-label" htmlFor="job-description">
          Job description
        </label>
        <textarea
          className="field mt-2 min-h-40 leading-6"
          id="job-description"
          onChange={(event) => setJobDescription(event.target.value)}
          placeholder="Paste the target job description. Resume bullets will be selected automatically."
          required
          value={jobDescription}
        />
        <button className="button button-primary mt-3 text-xs" disabled={busy || jobDescription.trim().length < 5} type="submit">
          {busy ? "Rewriting…" : "Rewrite Bullets"}
        </button>
      </form>

      {error && (
        <p className="error-note mt-4" role="alert">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-5 grid gap-4">
          {!result.rewrites.length && (
            <p className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] p-4 text-xs text-[#92400E]">
              No experience or project bullets were found in this resume to rewrite.
            </p>
          )}
          {result.rewrites.map((item, index) => (
            <article className="card p-5" key={`${item.originalBullet}-${index}`}>
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#4D4B4B]">Original</p>
                  <p className="mt-2 text-xs leading-6 text-[#4D4B4B]">{item.originalBullet}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#7C3AED]">Truth-locked rewrite</p>
                  <div className="mt-2">
                    <HighlightedRewrite text={item.rewrittenBullet} />
                  </div>
                </div>
              </div>
              <p className="mt-4 border-t border-[#E3E3E3] pt-3 text-xs text-[#4D4B4B]">{item.alignmentRationale}</p>
            </article>
          ))}
        </div>
      )}
    </WorkspacePage>
  );
}
