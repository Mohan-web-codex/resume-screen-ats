export function ScoreCardSkeleton() {
  return (
    <div aria-label="Loading resume scores" aria-live="polite" className="score-skeleton" role="status">
      <span className="skeleton-line skeleton-score" />
      <span className="skeleton-line" />
      <span className="skeleton-line" />
      <span className="skeleton-line skeleton-short" />
    </div>
  );
}

export function ProfileCardSkeleton() {
  return (
    <div aria-label="Loading career profile" aria-live="polite" className="profile-skeleton" role="status">
      <span className="skeleton-line skeleton-avatar" />
      <span className="skeleton-line skeleton-profile-title" />
      <span className="skeleton-line" />
      <span className="skeleton-line skeleton-short" />
      <span className="skeleton-line skeleton-button" />
    </div>
  );
}

export function ActivityRowSkeleton() {
  return (
    <div aria-label="Loading resume activity" aria-live="polite" className="activity-skeleton card" role="status">
      <span className="skeleton-line skeleton-file-icon" />
      <span className="activity-skeleton-copy">
        <span className="skeleton-line" />
        <span className="skeleton-line skeleton-short" />
      </span>
      <span className="skeleton-line skeleton-button" />
    </div>
  );
}
