"use client";

import { useState } from "react";
import { Copy, MessageCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BUSINESS_CATEGORIES, CATEGORY_LABELS, type BusinessCategory } from "@/lib/domain/page-templates";

const DESIGNS_URL = "https://z-sigma-three.vercel.app/designs";
const SHAREABLE_CATEGORIES = BUSINESS_CATEGORIES.filter((category) => category !== "other");

function designsUrl(category: BusinessCategory | "all") {
  return category === "all" ? DESIGNS_URL : `${DESIGNS_URL}?category=${encodeURIComponent(category)}`;
}

export function ShareDesigns() {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<BusinessCategory | "all">("all");
  const url = designsUrl(category);
  const message = `Here are sample website designs for your business. Have a look and tell me which style you like: ${url}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Design link copied. You can send it to your customer.");
    } catch {
      toast.error("Could not copy the link. Please try again or use WhatsApp.");
    }
  }

  return (
    <>
      <Button
        type="button"
        size="lg"
        variant="outline"
        className="min-h-12 rounded-xl border-2 px-5 text-base font-bold"
        onClick={() => setOpen(true)}
      >
        <Share2 /> Share website designs
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="border-white/15 bg-[#1c1331] text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Share website designs</DialogTitle>
            <DialogDescription className="text-white/70">
              Choose all designs or show designs for one type of business. Then copy the link or send it on WhatsApp.
            </DialogDescription>
          </DialogHeader>

          <label className="grid gap-2 text-sm font-semibold" htmlFor="design-share-category">
            What should the customer see?
            <select
              id="design-share-category"
              value={category}
              onChange={(event) => setCategory(event.target.value as BusinessCategory | "all")}
              className="min-h-12 w-full rounded-xl border border-white/20 bg-[#120a22] px-3 text-base text-white outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="all" className="bg-[#1c1331] text-white">All businesses</option>
              {SHAREABLE_CATEGORIES.map((item) => (
                <option key={item} value={item} className="bg-[#1c1331] text-white">
                  {CATEGORY_LABELS[item]}
                </option>
              ))}
            </select>
          </label>

          <p className="break-all rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-white/70" aria-live="polite">
            {url}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" className="min-h-11 flex-1" onClick={() => void copyLink()}>
              <Copy /> Copy link
            </Button>
            <Button asChild className="min-h-11 flex-1 bg-[#25d366] text-[#062b14] hover:bg-[#25d366]/90">
              <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
                <MessageCircle /> Send on WhatsApp
              </a>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
