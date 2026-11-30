import React from "react";
import { cn } from "@/lib/utils";
import { AlertCircle, RefreshCw, WifiOff, MessageCircle, ArrowRight } from "lucide-react";
import { StudioButton } from "./Button";
import { DisplayHeading, SectionHeading, LeadProse, Caption } from "./Typography";
import { whatsappLink } from "@/lib/site";

export function SkeletonLoader({
  className,
  aspectRatio = "aspect-[2/3]",
}: {
  className?: string;
  aspectRatio?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "w-full bg-[#EFE9E0] animate-pulse rounded-sm relative overflow-hidden",
        aspectRatio,
        className
      )}
    >
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/40 to-transparent" />
    </div>
  );
}

export function ErrorStateView({
  title = "Something went wrong",
  message = "We encountered an unexpected issue. Your photography inquiries and records are safe.",
  onRetry,
  className,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-sm border border-destructive/20 bg-rose-50/60 p-8 sm:p-12 text-center max-w-lg mx-auto my-8",
        className
      )}
    >
      <div className="size-12 rounded-full bg-destructive/10 text-destructive grid place-items-center mx-auto mb-4">
        <AlertCircle className="size-6" aria-hidden="true" />
      </div>
      <SectionHeading className="text-xl sm:text-2xl mb-2 text-rose-950">
        {title}
      </SectionHeading>
      <LeadProse className="text-sm text-rose-900/80 mb-6">
        {message}
      </LeadProse>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {onRetry && (
          <StudioButton
            variant="outline"
            size="md"
            onClick={onRetry}
            leftIcon={<RefreshCw className="size-4" />}
          >
            Try Again
          </StudioButton>
        )}
        <a
          href={whatsappLink("Hello Rajmoti Studio! I encountered an issue on your website and would like assistance.")}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center font-medium uppercase tracking-[0.12em] transition-all duration-200 cursor-pointer focus-ring touch-target bg-[#25D366] text-white hover:bg-[#1EBE5D] h-11 px-5 text-xs gap-2 rounded-sm"
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          <span>Contact via WhatsApp</span>
        </a>
      </div>
    </div>
  );
}

export function EmptyStateView({
  title = "No photographs yet",
  description = "No items match your selected category or filter. Try choosing another collection.",
  actionLabel,
  onAction,
  className,
}: {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-sm border border-dashed border-onyx/15 bg-[#F5EFEB]/50 p-10 sm:p-16 text-center max-w-lg mx-auto my-8",
        className
      )}
    >
      <p className="font-display italic text-2xl text-onyx/70 mb-2">{title}</p>
      <LeadProse className="text-sm text-ink/75 mb-6">{description}</LeadProse>
      {actionLabel && onAction && (
        <StudioButton
          variant="secondary"
          size="md"
          onClick={onAction}
          rightIcon={<ArrowRight className="size-4" />}
        >
          {actionLabel}
        </StudioButton>
      )}
    </div>
  );
}

export function OfflineBanner({
  pendingCount = 0,
  className,
}: {
  pendingCount?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "bg-[#2C241B] text-[#FAF8F5] px-4 py-2.5 text-xs flex items-center justify-between border-b border-gold/30",
        className
      )}
    >
      <div className="flex items-center gap-2">
        <WifiOff className="size-4 text-gold" aria-hidden="true" />
        <span>
          <strong>Offline Mode:</strong> Studio OS is operating locally on this device.
        </span>
      </div>
      {pendingCount > 0 && (
        <span className="bg-gold/20 text-gold px-2 py-0.5 rounded-xs font-semibold text-[0.625rem] tracking-wider uppercase">
          {pendingCount} unsynced edit(s)
        </span>
      )}
    </div>
  );
}
