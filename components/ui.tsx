"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Illustration, artFor, type ArtName } from "./Illustrations";
import { IconChevron, IconClose, IconEye, IconEyeOff, IconSearch } from "./icons";
import { inr } from "@/lib/format";

/* -------------------------------- layout -------------------------------- */

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-7">
      {back && (
        <Link
          href={back.href}
          className="no-print inline-flex items-center gap-1 text-[0.8125rem] text-ink-muted hover:text-bottle-700 mb-2.5"
        >
          <IconChevron className="w-3.5 h-3.5 rotate-180" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="display text-[1.6rem] sm:text-[2rem] leading-[1.1] text-ink">{title}</h1>
          {subtitle && <div className="text-[0.8125rem] text-ink-muted mt-1.5">{subtitle}</div>}
        </div>
        {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({
  children,
  className = "",
  title,
  action,
  padded = true,
}: {
  children: React.ReactNode;
  className?: string;
  title?: React.ReactNode;
  action?: React.ReactNode;
  padded?: boolean;
}) {
  return (
    <section className={`sheet ${className}`}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3">
          <h2 className="text-[0.9375rem] font-medium text-ink">{title}</h2>
          {action}
        </header>
      )}
      <div className={padded ? "px-5 pb-5 pt-1" : ""}>{children}</div>
    </section>
  );
}

/**
 * A row of figures reading as one ledger strip, divided by hairlines —
 * rather than four identical boxes, which is the thing every dashboard does.
 */
export function StatStrip({
  items,
  className = "",
}: {
  items: { label: string; value: string; hint?: string; tone?: "default" | "good" | "warn" | "bad" | "brand"; href?: string }[];
  className?: string;
}) {
  const tones: Record<string, string> = {
    default: "text-ink",
    good: "text-signal-green",
    warn: "text-signal-ochre",
    bad: "text-signal-red",
    brand: "text-bottle-700",
  };
  return (
    <div className={`strip grid grid-cols-2 sm:grid-cols-4 ${className}`}>
      {items.map((it) => {
        const body = (
          <>
            <div className={`display text-lg sm:text-xl leading-none ${tones[it.tone ?? "default"]}`}>{it.value}</div>
            <div className="mt-1.5 text-xs text-ink-soft">{it.label}</div>
            {it.hint && <div className="mt-0.5 text-2xs text-ink-faint">{it.hint}</div>}
          </>
        );
        return it.href ? (
          <Link key={it.label} href={it.href} className="px-4 py-4 hover:bg-canvas/60 transition-colors">
            {body}
          </Link>
        ) : (
          <div key={it.label} className="px-4 py-4">
            {body}
          </div>
        );
      })}
    </div>
  );
}

/** A figure in a ledger strip: label under the number, no boxed card. */
export function StatTile({
  label,
  value,
  hint,
  tone = "default",
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "good" | "warn" | "bad" | "brand";
  href?: string;
}) {
  const tones: Record<string, string> = {
    default: "text-ink",
    good: "text-signal-green",
    warn: "text-signal-ochre",
    bad: "text-signal-red",
    brand: "text-bottle-700",
  };
  const inner = (
    <>
      <div className={`display text-[1.35rem] sm:text-[1.5rem] leading-none ${tones[tone]}`}>{value}</div>
      <div className="mt-2 text-[0.8125rem] text-ink-soft">{label}</div>
      {hint && <div className="mt-0.5 text-2xs text-ink-faint">{hint}</div>}
    </>
  );
  return href ? (
    <Link
      href={href}
      className="sheet px-4 py-4 block transition-colors hover:ring-bottle-200 hover:bg-bottle-50/40"
    >
      {inner}
    </Link>
  ) : (
    <div className="sheet px-4 py-4">{inner}</div>
  );
}

export function EmptyState({
  title,
  body,
  action,
  art,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
  /** Pick an illustration by name; by default it is chosen from the wording. */
  art?: ArtName;
}) {
  return (
    <div className="text-center py-10 px-5">
      <Illustration name={art ?? artFor(`${title} ${body ?? ""}`)} className="mx-auto mb-4 w-44 h-auto" />
      <p className="font-serif text-lg text-ink">{title}</p>
      {body && <p className="text-[0.8125rem] text-ink-muted mt-1.5 max-w-sm mx-auto leading-relaxed">{body}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/* -------------------------------- inputs -------------------------------- */

export function Field({
  label,
  children,
  hint,
  error,
  required,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">
        {label}
        {required && <span className="text-signal-red"> *</span>}
      </span>
      {children}
      {error ? (
        <span className="mt-1.5 block text-2xs text-signal-red">{error}</span>
      ) : hint ? (
        <span className="mt-1.5 block text-2xs text-ink-faint">{hint}</span>
      ) : null}
    </label>
  );
}

export function Select({ children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={`input appearance-none bg-paper pr-9 ${rest.className ?? ""}`}>
      {children}
    </select>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <IconSearch className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
      <input
        className="input pl-9"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        inputMode="search"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-ink-faint hover:text-ink"
          aria-label="Clear search"
        >
          <IconClose className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-5 py-3">
      <div className="min-w-0">
        <div className="text-sm text-ink">{label}</div>
        {hint && <div className="text-xs text-ink-muted mt-1 leading-relaxed">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`shrink-0 relative w-[42px] h-[24px] rounded-full transition-colors duration-200 ${
          checked ? "bg-bottle-700" : "bg-rule-strong"
        }`}
      >
        <span
          className={`absolute top-[3px] left-[3px] w-[18px] h-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? "translate-x-[18px]" : ""
          }`}
        />
      </button>
    </div>
  );
}

/* -------------------------------- modal --------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative w-full ${
          wide ? "sm:max-w-3xl" : "sm:max-w-lg"
        } max-h-[92vh] overflow-y-auto bg-paper rounded-t-xl sm:rounded-lg shadow-float`}
      >
        <header className="sticky top-0 z-10 bg-paper flex items-center justify-between gap-3 px-5 py-3.5 border-b border-rule-soft">
          <h2 className="font-serif text-lg text-ink">{title}</h2>
          <button onClick={onClose} className="p-2 -mr-2 text-ink-faint hover:text-ink" aria-label="Close">
            <IconClose />
          </button>
        </header>
        <div className="px-5 py-5">{children}</div>
        {footer && (
          <footer className="sticky bottom-0 bg-paper border-t border-rule-soft px-5 py-3.5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "Confirm",
  requireReason,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  requireReason?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (open) setReason("");
  }, [open]);
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onCancel}>
            Keep as is
          </button>
          <button
            className="btn btn-primary"
            disabled={requireReason && reason.trim().length < 3}
            onClick={() => onConfirm(reason.trim())}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm text-ink-soft leading-relaxed">{body}</p>
      {requireReason && (
        <div className="mt-4">
          <Field label="Reason, kept in the audit trail" required>
            <input
              className="input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Duplicate entry"
            />
          </Field>
        </div>
      )}
    </Modal>
  );
}

/* -------------------------------- status -------------------------------- */

/* A dot carries the state and the word says it. Only overdue earns weight —
   everything else stays quiet so the exception stands out. */
const STATUS_DOT: Record<string, string> = {
  draft: "bg-ink-faint",
  sent: "bg-bottle-200",
  unpaid: "bg-bottle-200",
  partially_paid: "bg-signal-ochre",
  paid: "bg-signal-green",
  overdue: "bg-signal-red",
  cancelled: "bg-rule-strong",
};

const STATUS_TEXT: Record<string, string> = {
  draft: "text-ink-muted",
  sent: "text-ink-soft",
  unpaid: "text-ink-soft",
  partially_paid: "text-signal-ochre",
  paid: "text-signal-green",
  overdue: "text-signal-red font-medium",
  cancelled: "text-ink-faint line-through",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  sent: "Sent",
  unpaid: "Unpaid",
  partially_paid: "Part paid",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Cancelled",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${STATUS_TEXT[status] ?? "text-ink-soft"}`}>
      <i className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_DOT[status] ?? "bg-ink-faint"}`} />
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function Pill({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: "slate" | "red" | "amber" | "green" | "brand";
}) {
  const tones = {
    slate: "bg-rule-soft text-ink-soft",
    red: "bg-signal-redsoft text-signal-red",
    amber: "bg-signal-ochresoft text-signal-ochre",
    green: "bg-bottle-50 text-signal-green",
    brand: "bg-bottle-50 text-bottle-700",
  };
  return (
    <span className={`inline-flex items-center rounded px-2 py-[3px] text-2xs ${tones[tone]}`}>{children}</span>
  );
}

/* -------------------------------- tables -------------------------------- */

export function TableWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-5 sm:mx-0 overflow-x-auto">
      <div className="min-w-full inline-block align-middle px-5 sm:px-0">{children}</div>
    </div>
  );
}

export function Table({ children }: { children: React.ReactNode }) {
  return <table className="min-w-[620px] sm:min-w-full text-sm">{children}</table>;
}

export function Th({
  children,
  right,
  className = "",
}: {
  children?: React.ReactNode;
  right?: boolean;
  className?: string;
}) {
  return (
    <th
      className={`whitespace-nowrap px-4 pb-2 pt-1 text-xs font-medium text-ink-muted border-b border-rule ${
        right ? "text-right" : "text-left"
      } ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  right,
  className = "",
  colSpan,
}: {
  children?: React.ReactNode;
  right?: boolean;
  className?: string;
  colSpan?: number;
}) {
  return (
    <td
      colSpan={colSpan}
      className={`px-4 py-3 border-b border-rule-soft align-middle ${right ? "text-right" : ""} ${className}`}
    >
      {children}
    </td>
  );
}

/** The rupee sign sits a little smaller and lighter than its digits. */
export function Money({
  value,
  tone,
  bold,
  dash,
}: {
  value: number;
  tone?: "good" | "bad" | "muted" | "ochre";
  bold?: boolean;
  /** In a ledger a blank reads better than a column of zeroes. */
  dash?: boolean;
}) {
  if (dash && Math.abs(value) < 0.005) return <span className="text-ink-faint">—</span>;
  const t =
    tone === "good"
      ? "text-signal-green"
      : tone === "bad"
      ? "text-signal-red"
      : tone === "ochre"
      ? "text-signal-ochre"
      : tone === "muted"
      ? "text-ink-faint"
      : "text-ink";
  const text = inr(value);
  return (
    <span className={`${t} ${bold ? "font-medium" : ""} tnum`}>
      <span className="rupee">{text.slice(0, 1)}</span>
      {text.slice(1)}
    </span>
  );
}

/* --------------------------------- tabs --------------------------------- */

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="no-print -mx-5 sm:mx-0 px-5 sm:px-0 overflow-x-auto">
      <div className="inline-flex gap-6 border-b border-rule min-w-full sm:min-w-0">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            className={`whitespace-nowrap -mb-px border-b-2 pb-2.5 pt-1 text-sm transition-colors ${
              active === t.id
                ? "border-bottle-700 text-ink font-medium"
                : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={`ml-1.5 text-xs ${active === t.id ? "text-ink-muted" : "text-ink-faint"}`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------- toasts -------------------------------- */

export function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="no-print fixed left-1/2 -translate-x-1/2 bottom-24 sm:bottom-8 z-[60] px-4">
      <div className="bg-ink text-canvas text-[0.8125rem] px-4 py-2.5 rounded shadow-float">{message}</div>
    </div>
  );
}

export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const node = message ? <Toast message={message} onDone={() => setMessage(null)} /> : null;
  return { toast: setMessage, toastNode: node };
}

/* ------------------------------ mini chart ------------------------------ */

export function BarPair({
  rows,
  labelA,
  labelB,
}: {
  rows: { label: string; a: number; b: number }[];
  labelA: string;
  labelB: string;
}) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.a, r.b]));
  return (
    <div>
      <div className="flex items-center gap-5 mb-4 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <i className="w-2.5 h-2.5 rounded-sm bg-bottle-700" /> {labelA}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="w-2.5 h-2.5 rounded-sm bg-bottle-200" /> {labelB}
        </span>
      </div>
      <div className="flex items-end gap-2 sm:gap-5 h-32 border-b border-rule">
        {rows.map((r) => (
          <div key={r.label} className="flex-1 flex flex-col items-center gap-0 min-w-0 h-full justify-end">
            <div className="flex items-end gap-[3px] w-full h-full justify-center">
              <div
                className="w-1/3 max-w-[20px] bg-bottle-700 rounded-t-[2px]"
                style={{ height: `${Math.max(1.5, (r.a / max) * 100)}%` }}
                title={`${labelA}: ${inr(r.a)}`}
              />
              <div
                className="w-1/3 max-w-[20px] bg-bottle-200 rounded-t-[2px]"
                style={{ height: `${Math.max(1.5, (r.b / max) * 100)}%` }}
                title={`${labelB}: ${inr(r.b)}`}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-2 sm:gap-5 mt-2">
        {rows.map((r) => (
          <span key={r.label} className="flex-1 text-2xs text-ink-faint text-center truncate">
            {r.label}
          </span>
        ))}
      </div>
    </div>
  );
}


/* Password input with a show/hide toggle */
export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  const { className, ...rest } = props;
  return (
    <div className="relative">
      <input {...rest} type={show ? "text" : "password"} className={`input pr-11 ${className ?? ""}`} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:text-bottle-700"
      >
        {show ? <IconEyeOff className="w-[18px] h-[18px]" /> : <IconEye className="w-[18px] h-[18px]" />}
      </button>
    </div>
  );
}
