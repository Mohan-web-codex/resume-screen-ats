"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import type { StressInterviewEvaluation, StressInterviewStartResponse } from "@resume-screening/shared/types";
import { evaluateStressInterview, startStressInterview } from "@/lib/apiClient";
import { WorkspacePage } from "@/components/WorkspacePage";

export default function InterviewPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const [targetRole, setTargetRole] = useState("");
  const [session, setSession] = useState<StressInterviewStartResponse | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [evaluation, setEvaluation] = useState<StressInterviewEvaluation | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const data = { session, evaluation };

  async function start() {
    setBusy("start");
    setError("");
    setEvaluation(null);
    try {
      const next = await startStressInterview(resumeId, targetRole.trim() || undefined);
      setSession(next);
      setAnswers({});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start the interview.");
    } finally { setBusy(""); }
  }

  async function submit() {
    if (!session) return;
    setBusy("evaluate");
    setError("");
    try {
      setEvaluation(await evaluateStressInterview(resumeId, {
        sessionId: session.sessionId,
        answers: session.questions.map((question) => ({ questionId: question.questionId, answer: answers[question.questionId] ?? "" })),
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Interview evaluation failed.");
    } finally { setBusy(""); }
  }

  return (
    <WorkspacePage title="Stress Interview" description="Practice defending specific resume claims with targeted technical questions." data={data}>
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row">
        <input className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm" onChange={(event) => setTargetRole(event.target.value)} placeholder="Optional target role" value={targetRole} />
        <button className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50" disabled={Boolean(busy)} onClick={() => void start()} type="button">{busy === "start" ? "Preparing…" : "Start Stress Interview"}</button>
      </div>
      {error && <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
      {session && <section className="mt-5 space-y-4">
        {session.questions.map((question, index) => <article className="rounded-2xl border border-slate-200 bg-white p-5" key={question.questionId}>
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-slate-900">Question {index + 1}</h2><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{question.difficulty.replace("_", " ")}</span></div>
          <p className="mt-3 text-sm text-indigo-800"><strong>Claim being tested:</strong> {question.claim}</p>
          <p className="mt-3 text-slate-800">{question.question}</p>
          <textarea aria-label={`Answer to question ${index + 1}`} className="mt-3 min-h-28 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" onChange={(event) => setAnswers((current) => ({ ...current, [question.questionId]: event.target.value }))} placeholder="Describe your contribution, decisions, trade-offs, and evidence." value={answers[question.questionId] ?? ""} />
        </article>)}
        <button className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50" disabled={Boolean(busy)} onClick={() => void submit()} type="button">{busy === "evaluate" ? "Evaluating…" : "Submit Evaluation"}</button>
      </section>}
      {evaluation && <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-slate-900">Evaluation</h2>
        <div className="mt-4 space-y-3">{evaluation.evaluations.map((item) => <article className={`rounded-xl p-4 ${item.defensibility === "defensible" ? "bg-emerald-50" : item.defensibility === "red_flag" ? "bg-rose-50" : "bg-amber-50"}`} key={item.questionId}>
          <div className="flex flex-wrap justify-between gap-2"><strong className="text-sm text-slate-900">{item.defensibility.replace("_", " ")} · {item.technicalDepthScore}/100</strong><span className="text-xs text-slate-500">{item.claim}</span></div>
          <p className="mt-2 text-sm text-slate-700">{item.feedback}</p>
        </article>)}</div>
        <p className="mt-4 text-sm text-slate-600"><strong>Claims to revise or prepare:</strong> {evaluation.claimsToRevise.join(" · ") || "No low-confidence claims flagged."}</p>
      </section>}
    </WorkspacePage>
  );
}
