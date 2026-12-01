import { z } from "zod";
import { insertModuleRecord, listModuleRecords, newId, updateModuleRecord } from "../../config/db.js";
import { generateJson } from "../../config/llm.js";
import { HttpError } from "../../utils/http.js";
import { getResumeOrThrow } from "../resumes/resumes.service.js";

export const stressInterviewStartRequestSchema = z.object({ targetRole: z.string().trim().min(2).max(120).optional() });
export const stressInterviewEvaluateRequestSchema = z.object({
  sessionId: z.string().uuid(),
  answers: z.array(z.object({
    questionId: z.string().uuid(),
    answer: z.string().trim().max(8000),
  })).min(1).max(6),
});

const questionListSchema = z.array(z.object({
  claim: z.string(),
  question: z.string().min(10),
  difficulty: z.enum(["moderate", "challenging", "deep_dive"]),
})).length(6);
const evaluationSchema = z.object({
  evaluations: z.array(z.object({
    questionId: z.string().uuid(),
    claim: z.string(),
    technicalDepthScore: z.number().int().min(0).max(100),
    defensibility: z.enum(["defensible", "needs_depth", "red_flag"]),
    feedback: z.string().min(8),
  })),
  claimsToRevise: z.array(z.string()),
});
export const stressInterviewStartResponseSchema = z.object({
  sessionId: z.string().uuid(),
  questions: z.array(z.object({
    questionId: z.string().uuid(),
    claim: z.string(),
    question: z.string(),
    difficulty: z.enum(["moderate", "challenging", "deep_dive"]),
  })).length(6),
  executionMode: z.enum(["ai", "heuristic"]),
});
export const stressInterviewEvaluationResponseSchema = z.object({
  sessionId: z.string().uuid(),
  evaluations: evaluationSchema.shape.evaluations,
  claimsToRevise: z.array(z.string()),
  executionMode: z.enum(["ai", "heuristic"]),
});

function extractClaims(resumeText: string): string[] {
  const claims = resumeText.split(/\r?\n/u)
    .map((line) => line.replace(/^[\s•●▪*-]+/u, "").trim())
    .filter((line) => line.length > 18 && !/^(experience|education|skills|projects|summary)\b/iu.test(line));
  const unique = Array.from(new Set(claims));
  while (unique.length < 6) unique.push(`Resume claim ${unique.length + 1}: ${unique.length ? "explain your approach and evidence" : "describe a relevant achievement"}`);
  return unique.slice(0, 6);
}

export async function startStressInterview(resumeId: string, targetRole?: string) {
  const resume = await getResumeOrThrow(resumeId);
  const claims = extractClaims(resume.rawText);
  const generatedQuestions = await generateJson(
    `Create exactly six targeted technical stress interview questions to test these exact resume claims for target role ${targetRole ?? resume.selectedDreamJob ?? "the candidate's likely role"}. Preserve each claim verbatim in the claim field, ask how it was done and how it can be defended, include moderate/challenging/deep_dive difficulty. Claims: ${JSON.stringify(claims)}`,
    questionListSchema,
    () => claims.map((claim, index) => ({
      claim,
      question: [
        "Walk through your exact contribution and the technical decisions you made.",
        "What alternatives did you consider, and what trade-offs did you measure?",
        "How did you test this result and distinguish your contribution from the team's?",
        "What failed during implementation, and how did you diagnose it?",
        "Which technical constraint had the largest impact on your approach?",
        "What evidence would you show to substantiate this claim?",
      ][index],
      difficulty: index < 2 ? "moderate" as const : index < 4 ? "challenging" as const : "deep_dive" as const,
    })),
  );
  const drafted = generatedQuestions.data;
  const sessionId = newId();
  const questions = drafted.map((question, index) => ({ ...question, claim: claims[index], questionId: newId() }));
  await insertModuleRecord("interview_sessions", {
    id: sessionId, resumeId, targetRole: targetRole ?? null, questions, evaluations: null, createdAt: new Date().toISOString(),
  });
  return stressInterviewStartResponseSchema.parse({ sessionId, questions, executionMode: generatedQuestions.executionMode });
}

export async function evaluateStressInterview(
  resumeId: string,
  input: z.infer<typeof stressInterviewEvaluateRequestSchema>,
) {
  await getResumeOrThrow(resumeId);
  const sessions = await listModuleRecords("interview_sessions", resumeId);
  const session = sessions.find((record) => record.id === input.sessionId);
  if (!session) throw new HttpError(404, "Interview session not found for this resume.");
  const questions = session.questions as { questionId: string; claim: string; question: string }[];
  const answers = input.answers.filter((answer) => questions.some((question) => question.questionId === answer.questionId));
  if (answers.length !== input.answers.length) throw new HttpError(400, "One or more answers do not match questions in this session.");
  const answerById = new Map(answers.map((answer) => [answer.questionId, answer.answer]));
  const generatedEvaluation = await generateJson(
    `Evaluate candidate answers for technical depth and defensibility. Use only the questions and answers provided. Score 0-100. Classify as defensible, needs_depth, or red_flag. Give concrete feedback and list exact claims to revise or prepare. Input: ${JSON.stringify(questions.map((question) => ({ ...question, answer: answerById.get(question.questionId) ?? "" })))}`,
    evaluationSchema,
    () => ({
      evaluations: questions.map((question) => {
        const answer = answerById.get(question.questionId) ?? "";
        const wordCount = answer.split(/\s+/u).filter(Boolean).length;
        const hasDetail = /\b(because|trade-?off|test|measure|debug|implement|design|database|api|latency|decision|constraint)\b/iu.test(answer);
        const score = Math.min(100, Math.round(Math.min(wordCount / 35, 1) * 55 + (hasDetail ? 35 : 0) + (wordCount > 10 ? 10 : 0)));
        const defensibility = wordCount < 8 ? "red_flag" as const : score >= 70 ? "defensible" as const : "needs_depth" as const;
        return {
          questionId: question.questionId,
          claim: question.claim,
          technicalDepthScore: score,
          defensibility,
          feedback: wordCount < 8
            ? "Add a specific explanation of your individual contribution, technical choices, and evidence."
            : hasDetail
              ? "Good start. Make the answer more defensible by naming the evidence, constraints, and trade-offs."
              : "Add concrete implementation details, technical decisions, and how you verified the result.",
        };
      }),
      claimsToRevise: questions
        .filter((question) => (answerById.get(question.questionId) ?? "").split(/\s+/u).filter(Boolean).length < 8)
        .map((question) => question.claim),
    }),
  );
  const results = generatedEvaluation.data;
  const complete = stressInterviewEvaluationResponseSchema.parse({
    sessionId: input.sessionId,
    ...results,
    executionMode: generatedEvaluation.executionMode,
  });
  await updateModuleRecord("interview_sessions", input.sessionId, { evaluations: complete.evaluations });
  return complete;
}
