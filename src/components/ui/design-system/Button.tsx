import React, { type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

export interface StudioButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "gold" | "outline" | "whatsapp" | "ghost";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export const StudioButton = React.forwardRef<HTMLButtonElement, StudioButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      leftIcon,
      rightIcon,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-medium uppercase tracking-[0.12em] transition-all duration-200 select-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 focus-ring touch-target";

    const variantStyles = {
      primary:
        "bg-onyx text-cream hover:bg-black active:scale-[0.99] shadow-sm",
      secondary:
        "bg-[#F5EFEB] text-onyx hover:bg-[#EBE3DB] active:scale-[0.99] border border-onyx/10",
      gold:
        "bg-gold text-white hover:bg-[#9E7843] active:scale-[0.99] shadow-sm",
      outline:
        "bg-transparent text-onyx border border-onyx/25 hover:border-onyx hover:bg-onyx/5",
      whatsapp:
        "bg-[#25D366] text-white hover:bg-[#1EBE5D] active:scale-[0.99] shadow-sm font-semibold tracking-normal",
      ghost:
        "bg-transparent text-onyx hover:bg-black/5 active:bg-black/10",
    };

    const sizeStyles = {
      sm: "h-9 min-h-[36px] px-3.5 text-[0.6875rem] gap-1.5 rounded-sm",
      md: "h-11 min-h-[44px] px-5 text-xs gap-2 rounded-sm",
      lg: "h-12 min-h-[48px] px-7 text-xs font-semibold gap-2.5 rounded-sm",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(baseStyles, variantStyles[variant], sizeStyles[size], className)}
        {...props}
      >
        {loading ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          leftIcon
        )}
        <span>{children}</span>
        {!loading && rightIcon}
      </button>
    );
  }
);

StudioButton.displayName = "StudioButton";
