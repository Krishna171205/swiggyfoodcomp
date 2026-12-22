import { cn } from "@/lib/cn";

/** Indian food-labelling convention: green square-dot for veg, red triangle for non-veg. */
export function VegMark({ veg, className }: { veg: boolean; className?: string }) {
  return (
    <span
      role="img"
      aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
      title={veg ? "Vegetarian" : "Non-vegetarian"}
      className={cn("inline-grid size-4 shrink-0 place-items-center rounded-[3px] border-[1.5px] bg-white", veg ? "border-veg" : "border-nonveg", className)}
    >
      {veg ? <span className="size-2 rounded-full bg-veg" /> : <span className="size-0 border-x-[4.5px] border-b-[7px] border-x-transparent border-b-nonveg" />}
    </span>
  );
}
