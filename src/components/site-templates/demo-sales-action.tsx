"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

/** Show a staff-only shortcut on a public sample when the signed-in viewer is Sales. */
export function DemoSalesAction({ templateId }: { templateId: string }) {
  const [isSales, setIsSales] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const supabase = createClient();
        const { data: sessionData } = await supabase.auth.getSession();
        const user = sessionData.session?.user;
        if (!user) return;
        const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", user.id).maybeSingle();
        if (active && profile?.role === "sales" && profile.is_active) setIsSales(true);
      } catch {
        // The public sample remains usable when auth is unavailable or signed out.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (!isSales) return null;
  return (
    <div className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#160d28]/95 p-3 text-white shadow-2xl backdrop-blur sm:inset-x-auto sm:right-5 sm:bottom-5">
      <p className="text-sm font-semibold">A client shared this design?</p>
      <Button asChild size="sm" className="rounded-full">
        <Link href={`/leads/new?template=${encodeURIComponent(templateId)}`}>
          <UserPlus /> Create client enquiry <ArrowRight />
        </Link>
      </Button>
    </div>
  );
}
