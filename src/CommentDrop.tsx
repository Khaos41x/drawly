/** The same drop that pins a conversation to the drawing. */
export const CommentDrop = ({ size }: { size: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 17v-7a7 7 0 1 1 7 7Z" />
  </svg>
);
