"use client";

import { useSyncExternalStore } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// The browser origin is constant for the lifetime of a document.
const subscribe = () => () => {};

export function TemplateShareButtons({
  origin,
  slug,
  title,
  className = "",
}: {
  origin: string;
  slug: string;
  title: string;
  className?: string;
}) {
  const shareOrigin = useSyncExternalStore(subscribe, () => origin || window.location.origin, () => origin);
  if (!shareOrigin) return null;
  const url = `${shareOrigin}/demo/${encodeURIComponent(slug)}`;
  const message = `Take a look at this ${title} website design sample: ${url}`;
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
        onClick={() => {
          void (async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast.success("Design link copied");
            } catch {
              toast.error("Could not copy the link. You can copy it from the address bar.");
            }
          })();
        }}
      >
        <Copy /> Copy link
      </Button>
      <Button asChild size="sm" className="rounded-full bg-[#25d366] text-[#062b14] hover:bg-[#25d366]/90">
        <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
          <MessageCircle /> WhatsApp
        </a>
      </Button>
    </div>
  );
}
