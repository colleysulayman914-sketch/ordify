/**
 * Two stacked arrows for pill buttons: on hover the first slides out to the
 * right while the second slides in from the left (see .btn-arrow in theme.css).
 */
export function ArrowIcon() {
  return (
    <span className="btn-arrow" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path
          d="M4 12h15m0 0-6-6m6 6-6 6"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <svg viewBox="0 0 24 24" fill="none">
        <path
          d="M4 12h15m0 0-6-6m6 6-6 6"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
