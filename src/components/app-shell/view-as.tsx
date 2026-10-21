"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ScanEye, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABELS, type Role } from "@/lib/domain/roles";
import { shortId } from "@/lib/format";
import { startViewAsAction, stopViewAsAction } from "@/app/(app)/team/actions";

export interface ViewAsOption {
  id: string;
  fullName: string;
  role: Role;
  phone: string | null;
}

async function switchView(id: string, navigate: () => void) {
  try {
    const r = await startViewAsAction(id);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    // Navigate only after the server action has committed the view-as cookie.
    navigate();
  } catch {
    toast.error("Could not switch views. Open Control panel and try again.");
  }
}

/** Founder-only switcher: see the portal as a manager, developer or sales agent (read-only). */
export function ViewAsSwitcher({ people, currentId }: { people: ViewAsOption[]; currentId: string | null }) {
  const [pending, start] = useTransition();
  const [q, setQ] = useState("");
  const router = useRouter();
  const groups: Role[] = ["manager", "developer", "sales"];
  const needle = q.trim().toLowerCase();
  const filtered = needle
    ? people.filter((p) => `${p.fullName} ${p.phone ?? ""} ${p.id} ${ROLE_LABELS[p.role]}`.toLowerCase().includes(needle))
    : people;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" className="size-10 px-2 sm:w-auto sm:px-3" disabled={pending} aria-label="View the portal as a team member">
          <ScanEye /> <span className="hidden sm:inline">View as</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[min(28rem,70vh)] w-80 overflow-y-auto">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          See the portal as this person (read-only). Search by name, phone or id.
        </DropdownMenuLabel>
        <div className="px-2 pb-2" onKeyDown={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name, phone or id"
            aria-label="Search teammates to view as"
            className="h-8"
          />
        </div>
        {filtered.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">No matching teammates.</p>}
        {groups.map((g) => {
          const list = filtered.filter((p) => p.role === g);
          if (list.length === 0) return null;
          return (
            <div key={g}>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{g === "sales" ? "Sales agents" : `${ROLE_LABELS[g]}s`}</DropdownMenuLabel>
              {list.map((p) => (
                <DropdownMenuItem
                  key={p.id}
                  disabled={p.id === currentId || pending}
                  className="flex-col items-start gap-0.5"
                  onSelect={() => start(() => switchView(p.id, () => router.push("/dashboard")))}
                >
                  <span className="font-medium">{p.fullName}</span>
                  <span className="text-[11px] text-muted-foreground" title={`Account ID: ${p.id}`}>
                    {p.phone || "No phone"} · ID {shortId(p.id)}
                  </span>
                </DropdownMenuItem>
              ))}
            </div>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ViewAsBanner({ name, role, phone, id }: { name: string; role: Role; phone: string | null; id: string }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b border-violet-500/40 bg-gradient-to-r from-[#5b21b6] to-[#7c3aed] px-4 py-2 text-sm text-white">
      <ScanEye className="size-4" aria-hidden />
      <span>
        Viewing as <strong>{name}</strong> ({ROLE_LABELS[role].toLowerCase()}) — read-only.
      </span>
      <span className="font-mono text-xs text-white/90" title={`Account ID: ${id}`}>
        {phone || "No phone on file"} · ID {shortId(id)}
      </span>
      <form action={stopViewAsAction}>
        <Button type="submit" size="sm" variant="secondary" className="h-7 bg-white text-[#3b0a85] hover:bg-white/90">
          <X /> Exit
        </Button>
      </form>
    </div>
  );
}

export function ViewAsPickButton({ userId, name }: { userId: string; name: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() => start(() => switchView(userId, () => router.push("/dashboard")))}
      aria-label={`View the portal as ${name}`}
    >
      <ScanEye /> {pending ? "Opening…" : "View as"}
    </Button>
  );
}
