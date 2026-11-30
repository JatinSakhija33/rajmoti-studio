import React, { type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface StudioBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: "gold" | "neutral" | "success" | "warning" | "destructive" | "outline";
  size?: "sm" | "md";
  dot?: boolean;
}

export function StudioBadge({
  children,
  variant = "neutral",
  size = "md",
  dot = false,
  className,
  ...props
}: StudioBadgeProps) {
  const variantStyles = {
    gold: "bg-[#EFE6D7] text-[#8A6430] border border-[#B38A54]/30",
    neutral: "bg-onyx/5 text-onyx border border-onyx/10",
    success: "bg-emerald-50 text-emerald-800 border border-emerald-200",
    warning: "bg-amber-50 text-amber-800 border border-amber-200",
    destructive: "bg-rose-50 text-rose-800 border border-rose-200",
    outline: "bg-transparent text-onyx border border-onyx/20",
  };

  const sizeStyles = {
    sm: "text-[0.5625rem] px-2 py-0.5 tracking-wider uppercase font-semibold",
    md: "text-[0.6875rem] px-2.5 py-1 tracking-wider uppercase font-semibold",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-xs select-none",
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn(
            "size-1.5 rounded-full shrink-0",
            variant === "gold" && "bg-gold",
            variant === "neutral" && "bg-onyx",
            variant === "success" && "bg-emerald-600",
            variant === "warning" && "bg-amber-600",
            variant === "destructive" && "bg-rose-600",
            variant === "outline" && "bg-onyx"
          )}
          aria-hidden="true"
        />
      )}
      <span>{children}</span>
    </span>
  );
}
