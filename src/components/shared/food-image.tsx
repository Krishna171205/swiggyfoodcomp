"use client";

import Image from "next/image";
import { useState } from "react";
import { UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/cn";

/** Food photo with a graceful local fallback if the image is missing or fails to load. */
export function FoodImage({ src, alt, className, sizes = "(max-width: 640px) 50vw, 240px", priority, rounded = true }: { src: string | null | undefined; alt: string; className?: string; sizes?: string; priority?: boolean; rounded?: boolean }) {
  const [failed, setFailed] = useState(false);
  const usable = src && !failed;
  return (
    <div className={cn("relative overflow-hidden bg-gradient-to-br from-brand-50 via-sand to-brand-100", rounded && "rounded-2xl", className)}>
      {usable ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          loading={priority ? "eager" : undefined}
          unoptimized={src.startsWith("http") || src.startsWith("/api/")}
          className="object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-brand-300">
          <UtensilsCrossed className="size-1/4 min-h-6 min-w-6" aria-hidden />
        </div>
      )}
    </div>
  );
}
