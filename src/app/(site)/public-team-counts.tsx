"use client";

import { useEffect, useState } from "react";
import { Briefcase, Code2, Crown, Handshake, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type TeamCounts = { sales: number; developers: number; managers: number; lead: number; total: number };
type LoadState = "loading" | "ready" | "unavailable";

const ROLES = [
  { key: "sales", label: "Sales", icon: Handshake },
  { key: "developers", label: "Developers", icon: Code2 },
  { key: "managers", label: "Managers", icon: Briefcase },
  { key: "lead", label: "Lead", icon: Crown },
] as const;

function parseTeamCounts(value: unknown): TeamCounts | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const readCount = (count: unknown) =>
    typeof count === "number" && Number.isSafeInteger(count) && count >= 0 ? count : null;
  const sales = readCount(record.sales);
  const developers = readCount(record.developers);
  const managers = readCount(record.managers);
  const lead = readCount(record.lead);
  if (sales === null || developers === null || managers === null || lead === null) return null;
  return {
    sales,
    developers,
    managers,
    lead,
    total: sales + developers + managers + lead,
  };
}

export function PublicTeamCounts() {
  const [counts, setCounts] = useState<TeamCounts | null>(null);
  const [state, setState] = useState<LoadState>(() =>
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ? "loading" : "unavailable",
  );

  useEffect(() => {
    let active = true;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) {
      return;
    }

    void Promise.resolve(createClient().rpc("get_public_team_counts"))
      .then(({ data, error }) => {
        if (!active) return;
        const parsed = error ? null : parseTeamCounts(data);
        setCounts(parsed);
        setState(parsed ? "ready" : "unavailable");
      })
      .catch(() => {
        if (active) setState("unavailable");
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section aria-labelledby="team-counts-title" className="relative overflow-hidden border-y border-white/8 bg-[#0d0719]/70 px-4 py-16 sm:py-20">
      <div aria-hidden className="pointer-events-none absolute -top-32 left-1/2 size-96 -translate-x-1/2 rounded-full bg-[#7c3aed]/15 blur-[100px]" />
      <div className="relative mx-auto grid max-w-6xl gap-8">
        <div className="mx-auto grid max-w-2xl gap-3 text-center">
          <p className="text-xs font-bold tracking-[0.22em] text-primary uppercase">Our team</p>
          <h2 id="team-counts-title" className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
            The people behind your project
          </h2>
          <p className="text-white/65">Current numbers of active, registered team members.</p>
        </div>

        {state === "unavailable" ? (
          <p role="status" className="mx-auto rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm text-white/65">
            Team numbers are temporarily unavailable.
          </p>
        ) : (
          <dl aria-busy={state === "loading"} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="grid content-center gap-2 rounded-3xl border border-[#c6f432]/25 bg-gradient-to-br from-[#30204b] to-[#160e29] p-5 text-center sm:col-span-2 lg:col-span-1">
              <dt className="flex items-center justify-center gap-2 text-sm font-semibold text-white/75">
                <Users aria-hidden className="size-4 text-primary" /> Team members
              </dt>
              <dd className="text-4xl font-black text-primary" aria-label={state === "ready" ? `${counts?.total} team members` : "Loading team member count"}>
                {state === "ready" ? counts?.total : "…"}
              </dd>
            </div>
            {ROLES.map(({ key, label, icon: Icon }) => (
              <div key={key} className="grid content-center gap-2 rounded-3xl border border-white/10 bg-gradient-to-b from-[#1c1331] to-[#160e29] p-5 text-center">
                <dt className="flex items-center justify-center gap-2 text-sm font-semibold text-white/75">
                  <Icon aria-hidden className="size-4 text-primary" /> {label}
                </dt>
                <dd className="text-3xl font-black">{state === "ready" ? counts?.[key] : "…"}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
