export interface TruthLockedPlaceholder {
  token: "[add metric]";
  prompt: string;
}

export interface RewrittenBullet {
  originalBullet: string;
  rewrittenBullet: string;
  placeholders: TruthLockedPlaceholder[];
}
