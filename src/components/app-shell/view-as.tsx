"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ScanEye, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABELS, type Role } from "@/lib/domain/roles";
import { startViewAsAction, stopViewAsAction } from "@/app/(app)/team/actions";

export interface ViewAsOption {
  id: string;
  fullName: string;
  role: Role;
}

/** Founder-only switcher: see the portal as a manager, developer or sales agent (read-only). */
export function ViewAsSwitcher({ people, currentId }: { people: ViewAsOption[]; currentId: string | null }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const groups: Role[] = ["manager", "developer", "sales"];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="hidden sm:inline-flex" disabled={pending}>
          <ScanEye /> View as
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 w-64 overflow-y-auto">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">See the portal exactly as they do (read-only)</DropdownMenuLabel>
        {people.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">Add managers, developers or sales agents on the Team page first.</p>}
        {groups.map((g) => {
          const list = people.filter((p) => p.role === g);
          if (list.length === 0) return null;
          return (
            <div key={g}>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{g === "sales" ? "Sales agents" : `${ROLE_LABELS[g]}s`}</DropdownMenuLabel>
              {list.map((p) => (
                <DropdownMenuItem
                  key={p.id}
                  disabled={p.id === currentId}
                  onSelect={() =>
                    start(async () => {
                      const r = await startViewAsAction(p.id);
                      if (r.ok) {
                        toast.success(r.message ?? "Viewing");
                        router.push("/dashboard");
                        router.refresh();
                      } else toast.error(r.error);
                    })
                  }
                >
                  {p.fullName}
                </DropdownMenuItem>
              ))}
            </div>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ViewAsBanner({ name, role }: { name: string; role: Role }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 border-b border-violet-500/40 bg-gradient-to-r from-[#5b21b6] to-[#7c3aed] px-4 py-2 text-sm text-white">
      <ScanEye className="size-4" aria-hidden />
      <span>
        Viewing as <strong>{name}</strong> ({ROLE_LABELS[role].toLowerCase()}) — read-only. Nothing can be changed in this mode.
      </span>
      <form action={stopViewAsAction}>
        <Button type="submit" size="sm" variant="secondary" className="h-7 bg-white text-[#3b0a85] hover:bg-white/90">
          <X /> Exit
        </Button>
      </form>
    </div>
  );
}
