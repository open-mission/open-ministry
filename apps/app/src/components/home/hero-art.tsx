/**
 * Ilustração do hero do próximo culto, como no quadro `2.1` do
 * `new-open-ministry.pen` (`SanctuarySVGArt`): sol, dois arcos e a onda do som.
 * Decorativa e aria-hidden; usa os tokens do Santuário, sem cor literal.
 */
export function HeroArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 168 92"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="132" cy="26" r="14" className="fill-santuario-ambar" />
      <path
        d="M104 92V56a40 40 0 0 1 40-40h0a40 40 0 0 1 40 40v36"
        className="fill-santuario-menta/30"
        transform="translate(-12 0)"
      />
      <path
        d="M8 92V58a34 34 0 0 1 34-34h0a34 34 0 0 1 34 34v34"
        className="fill-santuario-terra/85"
      />
      <path
        d="M10 74h140"
        className="stroke-santuario-sobre-hero"
        strokeWidth="3"
        strokeLinecap="round"
        strokeOpacity="0.9"
      />
    </svg>
  );
}