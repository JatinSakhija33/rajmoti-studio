import React, { type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface HeadingProps extends React.HTMLAttributes<HTMLHeadingElement> {
  children: ReactNode;
  className?: string;
}

export function DisplayHeading({ children, className, ...props }: HeadingProps) {
  return (
    <h1
      className={cn(
        "font-display text-4xl sm:text-5xl lg:text-6xl text-onyx font-normal tracking-tight leading-[1.1]",
        className
      )}
      {...props}
    >
      {children}
    </h1>
  );
}

export function SectionHeading({ children, className, ...props }: HeadingProps) {
  return (
    <h2
      className={cn(
        "font-display text-2xl sm:text-3xl lg:text-4xl text-onyx font-normal tracking-tight leading-[1.2]",
        className
      )}
      {...props}
    >
      {children}
    </h2>
  );
}

export function SubHeading({ children, className, ...props }: HeadingProps) {
  return (
    <h3
      className={cn(
        "font-display text-xl sm:text-2xl text-onyx font-normal tracking-normal leading-[1.25]",
        className
      )}
      {...props}
    >
      {children}
    </h3>
  );
}

export function Eyebrow({ children, className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn(
        "text-[0.625rem] tracking-[0.25em] uppercase font-semibold text-gold",
        className
      )}
      {...props}
    >
      {children}
    </p>
  );
}

export function LeadProse({ children, className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn(
        "text-base sm:text-lg font-light leading-relaxed text-ink/90",
        className
      )}
      {...props}
    >
      {children}
    </p>
  );
}

export function Caption({ children, className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn(
        "text-xs font-normal leading-normal text-muted-foreground",
        className
      )}
      {...props}
    >
      {children}
    </p>
  );
}

export function GujaratiText({
  children,
  className,
  as: Component = "span",
  ...props
}: {
  children: ReactNode;
  className?: string;
  as?: React.ElementType;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Component
      lang="gu"
      className={cn("font-gujarati tracking-normal", className)}
      {...props}
    >
      {children}
    </Component>
  );
}
