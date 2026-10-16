"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  return (
    <Button onClick={() => window.print()} className="rounded-full print:hidden">
      <Printer /> Print or save as PDF
    </Button>
  );
}
