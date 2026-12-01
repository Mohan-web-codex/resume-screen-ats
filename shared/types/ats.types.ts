export type ParserTrapKind =
  | "columns"
  | "tables"
  | "headers-footers"
  | "graphics"
  | "unrecognized-text";

export interface AtsScoreBreakdown {
  overall: number;
  categories: {
    key: "parsabilityFormatting" | "sectionCompletenessContact" | "skillDensityIndexing" | "impactBulletQuality";
    label: string;
    weight: 30 | 20 | 25;
    score: number;
    weightedPoints: number;
  }[];
}

export type ScanZoneKind = "name" | "experience" | "skills" | "education" | "other";

export interface ScanZone {
  kind: ScanZoneKind;
  label: string;
  page: number;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  attentionWeight: number;
}
