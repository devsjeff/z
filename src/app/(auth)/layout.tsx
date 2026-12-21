import Link from "next/link";
import { ArrowLeft, Code2, LayoutTemplate, ShieldCheck } from "lucide-react";
import { ZepLogo } from "@/components/brand/zep-logo";
import { Button } from "@/components/ui/button";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col min-w-0 gap-4 px-4 py-4 md:gap-6 md:p-10">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" aria-label="ZEP Tech Solution home" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            <ZepLogo />
          </Link>
          <Button variant="outline" size="sm" asChild>
            <Link href="/">
              <ArrowLeft aria-hidden="true" />
              Back to website
            </Link>
          </Button>
        </header>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full min-w-0 max-w-sm rounded-2xl border bg-card p-5 shadow-xl shadow-black/30 sm:p-8">{children}</div>
        </div>
        <p className="text-center text-xs text-muted-foreground">© ZEP Tech Solution · Client accounts are created by secure invitation; staff accounts are managed by the founder or a manager.</p>
      </div>
      <div className="relative hidden overflow-hidden bg-[#0d0719] lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(124,58,237,0.45),transparent_55%),radial-gradient(circle_at_85%_80%,rgba(47,107,255,0.35),transparent_50%)]" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "36px 36px" }}
        />
        <div className="relative flex h-full flex-col justify-center gap-8 p-12 xl:p-16">
          <p className="max-w-md text-4xl leading-tight font-black tracking-tight text-white">
            From client brief to <span className="text-primary">live website</span> — one place for your whole team.
          </p>
          <ul className="grid max-w-md gap-4">
            {[
              { icon: LayoutTemplate, title: "Show designs to clients", text: "Template gallery with phone, tablet and desktop previews." },
              { icon: Code2, title: "Track every build", text: "Requirements, developers, progress, links and support queries." },
              { icon: ShieldCheck, title: "Founder-controlled access", text: "You decide who is a manager, developer, sales agent or client." },
            ].map((f) => (
              <li key={f.title} className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7c3aed] to-[#9d5cff] text-white shadow-lg shadow-violet-900/40">
                  <f.icon className="size-5" />
                </span>
                <span>
                  <span className="block font-semibold text-white">{f.title}</span>
                  <span className="text-sm text-white/65">{f.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
