const PIN = "M256 446C256 446 118 322 118 214C118 138 180 76 256 76S394 138 394 214C394 322 256 446 256 446Z";
const LETTER =
  "M207 138H270C310 138 340 166 340 204S310 270 270 270H250V300C250 307 244 312 237 312H220C213 312 207 307 207 300ZM250 175V233H268C285 233 298 221 298 204S285 175 268 175Z";

export function LogoMark({ className = "size-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden>
      <rect width="512" height="512" rx="116" fill="#0a1a36" />
      <path d={PIN} fill="#1673ff" />
      <path d={LETTER} fill="#fff" fillRule="evenodd" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="text-[1.35rem] font-bold tracking-tight text-navy-900">
        Park<span className="text-accent">Finder</span>
      </span>
    </span>
  );
}
