"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Heart } from "lucide-react";
import { toggleFavouriteOutletAction } from "@/app/actions/student";
import { cn } from "@/lib/cn";

export function FavouriteOutletButton({ outletId, initial, className }: { outletId: string; initial: boolean; className?: string }) {
  const [fav, setFav] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={fav}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setFav((f) => !f);
          const r = await toggleFavouriteOutletAction(outletId);
          if (!r.ok) {
            setFav((f) => !f);
            toast.error(r.error);
          } else toast.success(r.data ? "Saved to favourites" : "Removed from favourites");
        })
      }
      className={cn(
        "inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold backdrop-blur transition",
        fav ? "bg-white text-brand-600" : "bg-white/15 text-white hover:bg-white/25",
        className,
      )}
    >
      <Heart className={cn("size-4", fav && "fill-current")} /> {fav ? "Saved" : "Save"}
    </button>
  );
}
