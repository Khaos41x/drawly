/** The brand's blue scribble, small enough to stand for the AI. */
export function AiMark({ size = 18 }: { size?: number }) {
  return (
    <svg
      className="ai-mark"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M1.8 13.6C4.6 9 8.4 7 11.6 8.9C15.6 11.3 13.4 17.2 10.6 16.6C7.6 15.9 10 9.4 22.2 10.4" />
    </svg>
  );
}
