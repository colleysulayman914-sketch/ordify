/**
 * A hand-drawn double underline that draws itself in once its section is on
 * screen ([data-revealed] from RevealObserver) or straight away with `now`.
 * Wrap the words it underlines: <Scribble>WhatsApp</Scribble>.
 */
export function Scribble({
  children,
  now = false,
}: {
  children: React.ReactNode;
  now?: boolean;
}) {
  return (
    <span className="scribble" data-now={now ? 'true' : undefined}>
      {children}
      <svg
        className="scribble__line"
        viewBox="0 0 300 24"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M4 14 C 70 6, 170 6, 296 11" />
        <path d="M40 20 C 110 15, 190 15, 262 18" />
      </svg>
    </span>
  );
}
