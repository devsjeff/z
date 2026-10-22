"use client";

import { Copy, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyCustomerLink, customerLink } from "./template-gallery";

/**
 * Copy or WhatsApp a design's public sample page. With the agent's referral
 * code the link credits the customer's enquiry to that agent (the customer
 * never sees anything about commission).
 */
export function CopyDemoLinkButton({
  slug,
  size = "sm",
  label = "Copy customer link",
  shareCode = null,
}: {
  slug: string;
  size?: "sm" | "lg" | "default";
  label?: string;
  shareCode?: string | null;
}) {
  return (
    <>
      <Button variant="outline" size={size} onClick={() => copyCustomerLink(slug, shareCode)}>
        <Copy /> {label}
      </Button>
      <Button
        variant="outline"
        size={size}
        onClick={() => {
          const text = `Have a look at this website design for your business: ${customerLink(slug, shareCode)}`;
          window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
        }}
      >
        <MessageCircle /> Share on WhatsApp
      </Button>
    </>
  );
}
