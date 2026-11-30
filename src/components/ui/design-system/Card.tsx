import React, { type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface StudioCardProps extends HTMLAttributes<HTMLDivElement> {
  hoverEffect?: boolean;
  bordered?: boolean;
  surface?: "white" | "subtle" | "ivory";
}

export function StudioCard({
  children,
  className,
  hoverEffect = false,
  bordered = true,
  surface = "white",
  ...props
}: StudioCardProps) {
  const surfaceStyles = {
    white: "bg-white",
    subtle: "bg-[#F5EFEB]",
    ivory: "bg-[#FAF8F5]",
  };

  return (
    <div
      className={cn(
        "rounded-sm overflow-hidden",
        surfaceStyles[surface],
        bordered && "border border-onyx/10",
        hoverEffect &&
          "transition-all duration-300 hover:shadow-md hover:border-gold/60 hover:-translate-y-0.5",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface PhotoCardProps extends HTMLAttributes<HTMLDivElement> {
  src: string;
  alt: string;
  title?: string;
  category?: string;
  aspectRatio?: "portrait" | "landscape" | "square" | "editorial";
  sizes?: string;
  priority?: boolean;
}

export function PhotoCard({
  src,
  alt,
  title,
  category,
  aspectRatio = "portrait",
  className,
  ...props
}: PhotoCardProps) {
  const ratioClasses = {
    portrait: "aspect-[2/3]",
    landscape: "aspect-[3/2]",
    square: "aspect-square",
    editorial: "aspect-[4/5]",
  };

  return (
    <StudioCard
      hoverEffect
      className={cn("group cursor-pointer bg-white flex flex-col", className)}
      {...props}
    >
      <div className={cn("relative overflow-hidden w-full bg-[#ECE5DC]", ratioClasses[aspectRatio])}>
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
        />
        {category && (
          <span className="absolute top-3 left-3 bg-white/90 backdrop-blur-xs text-[0.5625rem] font-semibold uppercase tracking-widest text-onyx px-2.5 py-1 rounded-xs shadow-xs">
            {category}
          </span>
        )}
      </div>
      {title && (
        <div className="p-3.5 border-t border-onyx/5 flex items-center justify-between">
          <p className="font-display text-sm text-onyx font-medium truncate">{title}</p>
        </div>
      )}
    </StudioCard>
  );
}
