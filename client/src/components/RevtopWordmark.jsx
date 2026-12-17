/**
 * Renders the REVTOP wordmark with a custom SVG checkmark-V badge
 * matching the visual style of RevLogo.png, colored by active polarity tokens.
 */
export default function RevtopWordmark() {
  return (
    <h1 className="revtop-title" aria-label="REVTOP">
      <span className="brand-rev">RE</span>
      <span className="brand-v-badge" aria-hidden="true">
        <svg
          className="brand-v-svg"
          viewBox="0 0 68 56"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect x="4" y="10" width="40" height="40" rx="2" className="v-tile" />
          <path
            d="M8 25L18 22L24.5 33.5C33.5 22 47 10 64 4C49 14.5 36.5 28 25 46L8 25Z"
            className="v-check-fill"
          />
        </svg>
        <span className="sr-only">V</span>
      </span>
      <span className="brand-top">TOP</span>
    </h1>
  );
}
