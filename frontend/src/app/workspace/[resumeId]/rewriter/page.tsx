"use client";

import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { BulletRewriteResponse } from "@resume-screening/shared/types";
import { rewriteBullets, safeErrorMessage } from "@/lib/apiClient";
import { WorkspacePage } from "@/components/WorkspacePage";

function HighlightedRewrite({ text }: { text: string }) {
  const parts = text.split(/(\[add [^\]]+\])/giu);
  return <p className="text-sm leading-6 text-slate-700">{parts.map((part, index) =>
    /^\[add [^\]]+\]$/iu.test(part)
      ? <mark className="rounded bg-amber-200 px-1 text-amber-950" key={`${part}-${index}`}>{part}</mark>
      : <span key={`${part}-${index}`}>{part}</span>,
  )}</p>;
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
    try { setResult(await rewriteBullets(resumeId, { jobDescription })); }
    catch (cause) { setError(safeErrorMessage(cause, "Bullet rewrite failed.")); }
    finally { setBusy(false); }
  }

  return (
    <WorkspacePage title="Bullet Rewriter" description="Align resume bullets with a job description while preserving the original facts." data={result}>
      <form className="rounded-2xl border border-slate-200 bg-white p-5" onSubmit={submit}>
        <label className="block text-sm font-semibold text-slate-800" htmlFor="job-description">Job description</label>
        <textarea className="mt-2 min-h-48 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm leading-6" id="job-description" onChange={(event) => setJobDescription(event.target.value)} placeholder="Paste the target job description. Resume bullets will be selected automatically." required value={jobDescription} />
        <button className="mt-3 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50" disabled={busy || jobDescription.trim().length < 5} type="submit">{busy ? "Rewriting…" : "Rewrite Bullets"}</button>
      </form>
      {error && <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
      {result && <div className="mt-5 grid gap-4">
        {!result.rewrites.length && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">No experience or project bullets were found in this resume to rewrite.</p>}
        {result.rewrites.map((item, index) => <article className="rounded-2xl border border-slate-200 bg-white p-5" key={`${item.originalBullet}-${index}`}>
          <div className="grid gap-5 md:grid-cols-2">
            <div><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Original</p><p className="mt-2 text-sm leading-6 text-slate-700">{item.originalBullet}</p></div>
            <div><p className="text-xs font-bold uppercase tracking-wide text-indigo-600">Truth-locked rewrite</p><div className="mt-2"><HighlightedRewrite text={item.rewrittenBullet} /></div></div>
          </div>
          <p className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-500">{item.alignmentRationale}</p>
        </article>)}
      </div>}
    </WorkspacePage>
  );
}
