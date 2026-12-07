/**
 * openReach's mascot: a soft pebble with a face. Original artwork, drawn as SVG so it scales and recolours.
 * `tone` picks the body colour; `mood` changes the mouth.
 */
export default function Pebble({ tone = "peach", mood = "smile", className = "size-16" }: { tone?: "peach" | "butter" | "lavender" | "sky" | "pink" | "lime"; mood?: "smile" | "grin" | "calm"; className?: string }) {
  const body = { peach: "#ff8a4c", butter: "#f9cf3a", lavender: "#9d8cf6", sky: "#4cb8f0", pink: "#ec7fd2", lime: "#bcc84a" }[tone];
  const mouth = mood === "grin" ? "M23 37 q9 9 18 0" : mood === "calm" ? "M25 38 h14" : "M24 36 q8 6 16 0";
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M32 4c13 0 26 8 27 23 1 14-8 31-27 33C13 62 4 48 5 33 6 16 19 4 32 4Z" fill={body} />
      <ellipse cx="22" cy="18" rx="7" ry="4" fill="#fff" opacity=".28" transform="rotate(-25 22 18)" />
      <circle cx="24" cy="29" r="2.6" fill="#1d2433" />
      <circle cx="40" cy="29" r="2.6" fill="#1d2433" />
      <path d={mouth} stroke="#1d2433" strokeWidth="2.8" strokeLinecap="round" fill="none" />
    </svg>
  );
}
