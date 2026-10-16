"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function CopyTextButton({ text, label = "Copy", successMessage = "Copied" }: { text: string; label?: string; successMessage?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => {
            setCopied(true);
            toast.success(successMessage);
            setTimeout(() => setCopied(false), 2000);
          },
          () => toast.error(`Could not copy. Select and copy it manually: ${text}`),
        )
      }
    >
      {copied ? <Check /> : <Copy />} {label}
    </Button>
  );
}
