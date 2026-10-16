import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { entriesForRole } from "@/lib/help/match";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Help & FAQ" };

export default async function HelpPage() {
  const user = await requireUser();
  const entries = entriesForRole(user.role);
  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader
        title="Help & FAQ"
        description="Answers for your role. You can also open the Help button in the bottom-right corner on any page and type a question."
      />
      <div className="grid gap-2">
        {entries.map((e) => (
          <details key={e.id} className="group rounded-xl border bg-card p-4 open:shadow-sm">
            <summary className="cursor-pointer list-none font-medium marker:hidden">
              <span className="flex items-center justify-between gap-2">
                {e.question}
                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
              </span>
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{e.answer}</p>
            {e.link && (
              <Link href={e.link.href} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                {e.link.label}
                <ArrowRight className="size-3.5" />
              </Link>
            )}
          </details>
        ))}
      </div>
    </div>
  );
}
