/* eslint-disable @next/next/no-img-element */

/** The full Nvoice logo (N mark + wordmark). For light backgrounds. */
export function Wordmark({ className = "h-10" }: { className?: string }) {
  return <img src="/brand/logo-wordmark.png" alt="Nvoice" className={`w-auto ${className}`} />;
}

/** The N mark on its own. */
export function Mark({ className = "h-9" }: { className?: string }) {
  return <img src="/brand/logo-mark.png" alt="Nvoice" className={`w-auto ${className}`} />;
}

/** The N mark on a white tile, for dark backgrounds. */
export function MarkTile({ size = 36 }: { size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl bg-white"
      style={{ width: size, height: size }}
    >
      <img src="/brand/logo-mark.png" alt="Nvoice" style={{ height: size * 0.66 }} className="w-auto" />
    </span>
  );
}
