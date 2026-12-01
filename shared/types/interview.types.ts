export interface ExtractedClaim {
  id: string;
  claim: string;
  sourceText: string;
  category: string;
}

export interface InterviewQuestion {
  id: string;
  claimId: string;
  question: string;
}

export interface DefensibilityEvaluation {
  claimId: string;
  score: number;
  rationale: string;
  followUpQuestions: string[];
}
