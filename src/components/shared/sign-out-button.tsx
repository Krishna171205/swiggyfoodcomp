import { LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { buttonClass, type ButtonVariant, type ButtonSize } from "@/components/ui/button";

export function SignOutButton({ variant = "outline", size = "md", className, label = "Sign out" }: { variant?: ButtonVariant; size?: ButtonSize; className?: string; label?: string }) {
  return (
    <form action={logoutAction}>
      <button type="submit" aria-label="Sign out" title="Sign out" className={buttonClass(variant, size, className)}>
        <LogOut className="size-4" />{label ? ` ${label}` : null}
      </button>
    </form>
  );
}
