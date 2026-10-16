"use client";

import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyCustomerLink } from "./template-gallery";

export function CopyDemoLinkButton({ slug, size = "sm", label = "Copy customer link" }: { slug: string; size?: "sm" | "lg" | "default"; label?: string }) {
  return (
    <Button variant="outline" size={size} onClick={() => copyCustomerLink(slug)}>
      <Copy /> {label}
    </Button>
  );
}
