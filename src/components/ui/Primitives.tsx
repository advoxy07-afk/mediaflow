"use client";

import React, { forwardRef } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--accent-blue)] text-[#090A0D] font-medium hover:bg-[var(--accent-blue-hover)] active:scale-[0.985] shadow-[var(--shadow-sm)]",
  secondary:
    "bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)] active:scale-[0.985]",
  ghost:
    "bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] active:scale-[0.985]",
  danger:
    "bg-[var(--error-soft)] text-[var(--error)] border border-[var(--error)]/25 hover:bg-[var(--error)]/20 active:scale-[0.985]",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-[13px] rounded-[10px] gap-1.5",
  md: "h-11 px-4.5 text-[14px] rounded-[12px] gap-2",
  lg: "h-12 px-6 text-[15px] rounded-[14px] gap-2.5",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading = false, className = "", disabled, children, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center whitespace-nowrap select-none cursor-pointer transition-all duration-150 ease-out disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin"
        />
      )}
      {children}
    </button>
  );
});

type BadgeTone = "neutral" | "blue" | "violet" | "success" | "warning" | "error";

const badgeTones: Record<BadgeTone, string> = {
  neutral: "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border)]",
  blue: "bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] border-[var(--accent-blue)]/20",
  violet: "bg-[var(--accent-violet-soft)] text-[var(--accent-violet)] border-[var(--accent-violet)]/20",
  success: "bg-[var(--success-soft)] text-[var(--success)] border-[var(--success)]/20",
  warning: "bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning)]/20",
  error: "bg-[var(--error-soft)] text-[var(--error)] border-[var(--error)]/20",
};

export function Badge({
  tone = "neutral",
  className = "",
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-5 whitespace-nowrap ${badgeTones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Card({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`rounded-[18px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)] ${className}`}
    >
      {children}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton rounded-[10px] ${className}`} />;
}
