import type { ReactNode } from "react";

export function Page({
  children,
  wide = false,
}: {
  children: ReactNode;
  wide?: boolean;
}) {
  return <main className={wide ? "page page--wide" : "page"}>{children}</main>;
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function Status({
  tone = "info",
  children,
}: {
  tone?: "info" | "success" | "warning" | "error";
  children: ReactNode;
}) {
  return (
    <div className={`status status--${tone}`} role={tone === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}

export function Spinner({ label = "Chargement…" }: { label?: string }) {
  return (
    <div className="spinner-row" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function QuestionTimer({
  remainingMs,
  totalMs = 10_000,
  label,
}: {
  remainingMs: number;
  totalMs?: number;
  label: string;
}) {
  const safeRemaining = Math.max(0, remainingMs);
  const seconds = Math.ceil(safeRemaining / 1000);
  const progress = Math.max(0, Math.min(1, safeRemaining / totalMs));
  return (
    <div className="timer">
      <div className="timer__labels">
        <span>{label}</span>
        <strong aria-live="off">{seconds} s</strong>
      </div>
      <div
        className="timer__track"
        role="progressbar"
        aria-label="Temps restant"
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuenow={seconds}
      >
        <span className="timer__fill" style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
}
