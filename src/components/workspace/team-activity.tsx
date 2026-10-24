import Link from "next/link";
import { CheckCircle2, MessageCircle, Phone, UserX } from "lucide-react";
import { cn } from "cn";
import { ROLE_LABELS, isRole } from "@/lib/domain/roles";
import { idleLevel } from "@/lib/domain/workspace";
import { canRevokeAccess, type Role } from "@/lib/domain/roles";
import type { TeamMemberActivity } from "@/lib/queries/workspace";
import { QuietStaffAccessButton } from "./quiet-staff-access-button";

export function lastSeenText(person: Pick<TeamMemberActivity, "last_seen_at" | "last_action_at" | "idle_days">) {
  const last = [person.last_seen_at, person.last_action_at].filter(Boolean).sort().at(-1);
  if (!last) return "Never used the app";
  if (person.idle_days === 0) return "Active today";
  if (person.idle_days === 1) return "Last active yesterday";
  return `No activity for ${person.idle_days} days`;
}

function wa(phone: string) {
  const d = phone.replace(/\D/g, "");
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}`;
}

/** People who have not used the app for 2+ days, with one-tap call / WhatsApp. */
export function QuietStaffList({ people, limit, showActive = false, actorRole }: { people: TeamMemberActivity[]; limit?: number; showActive?: boolean; actorRole?: Role }) {
  const quiet = people.filter((p) => showActive || p.idle_days >= 2).sort((a, b) => b.idle_days - a.idle_days);
  const list = limit ? quiet.slice(0, limit) : quiet;
  if (list.length === 0) {
    return (
      <p className="flex items-center gap-3 rounded-2xl border-2 border-emerald-500/40 bg-emerald-500/10 p-4 text-base font-bold">
        <CheckCircle2 className="size-6 text-emerald-400" aria-hidden /> Everyone has been active in the last 2 days.
      </p>
    );
  }
  return (
    <ul className="grid gap-2">
      {list.map((p) => {
        const level = idleLevel(p.idle_days);
        return (
          <li
            key={p.id}
            className={cn(
              "flex flex-wrap items-center gap-3 rounded-2xl border-2 p-3",
              level === "quiet" ? "border-red-500/60 bg-red-500/10" : level === "watch" ? "border-amber-400/60 bg-amber-400/10" : "border-border bg-card",
            )}
          >
            <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", level === "ok" ? "bg-emerald-500 text-white" : level === "watch" ? "bg-amber-400 text-amber-950" : "bg-red-500 text-white")}>
              {level === "ok" ? <CheckCircle2 className="size-6" /> : <UserX className="size-6" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-extrabold">{p.full_name}</p>
              <a href={`mailto:${p.email}`} className="block truncate text-sm text-primary underline-offset-2 hover:underline">{p.email}</a>
              <p className="text-sm text-muted-foreground">
                {isRole(p.role) ? ROLE_LABELS[p.role] : p.role} · <span className={cn("font-bold", level !== "ok" && "text-foreground")}>{lastSeenText(p)}</span>
                {p.role === "sales" ? ` · ${p.calls_today} calls today` : ""}
                {p.open_tasks ? ` · ${p.open_tasks} open task${p.open_tasks === 1 ? "" : "s"}` : ""}
              </p>
            </div>
            {p.phone && (
              <div className="flex gap-2">
                <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className="flex size-11 items-center justify-center rounded-xl bg-emerald-600 text-white" aria-label={`Call ${p.full_name}`}>
                  <Phone className="size-5" />
                </a>
                <a href={wa(p.phone)} target="_blank" rel="noopener noreferrer" className="flex size-11 items-center justify-center rounded-xl bg-[#25d366] text-[#062b14]" aria-label={`WhatsApp ${p.full_name}`}>
                  <MessageCircle className="size-5" />
                </a>
              </div>
            )}
            {actorRole && isRole(p.role) && canRevokeAccess(actorRole, p.role) && p.idle_days >= 2 && (
              <QuietStaffAccessButton
                userId={p.id}
                name={p.full_name}
                role={p.role}
                phone={p.phone ?? ""}
                city={p.city ?? ""}
                district={p.district ?? ""}
              />
            )}
          </li>
        );
      })}
      {limit && quiet.length > limit && (
        <li>
          <Link href="/team/activity" className="text-sm font-bold text-primary hover:underline">
            {quiet.length - limit} more →
          </Link>
        </li>
      )}
    </ul>
  );
}
