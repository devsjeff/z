"use client";

import { useState, useTransition } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { FEEDBACK_KEYS, FEEDBACK_QUESTIONS, type FeedbackKey } from "@/lib/domain/workspace";
import { submitFeedbackAction } from "./actions";

type Answer = "yes" | "no" | "unsure";
const CHOICES: { value: Answer; en: string; hi: string; cls: string }[] = [
  { value: "yes", en: "Yes", hi: "हाँ", cls: "border-emerald-500 bg-emerald-500/15 text-emerald-200" },
  { value: "no", en: "No", hi: "नहीं", cls: "border-red-500 bg-red-500/15 text-red-200" },
  { value: "unsure", en: "Not sure", hi: "पता नहीं", cls: "border-amber-400 bg-amber-400/15 text-amber-200" },
];

/** Short dashboard feedback: five Yes / No / Not sure taps and two optional notes. */
export function FeedbackForm() {
  const [answers, setAnswers] = useState<Partial<Record<FeedbackKey, Answer>>>({});
  const [missing, setMissing] = useState("");
  const [easier, setEasier] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  if (sent) {
    return <p className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-500/10 p-4 text-base font-bold">Thank you! Your feedback was sent. · धन्यवाद! आपकी राय भेज दी गई।</p>;
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await submitFeedbackAction({ answers, missing, easier });
          if (res.ok) {
            setSent(true);
            toast.success(res.message ?? "Sent");
          } else toast.error(res.error);
        });
      }}
    >
      {FEEDBACK_KEYS.map((key) => (
        <fieldset key={key} className="grid gap-2">
          <legend className="text-base font-bold">
            {FEEDBACK_QUESTIONS[key].en}
            <span className="block text-sm font-normal text-muted-foreground" lang="hi">
              {FEEDBACK_QUESTIONS[key].hi}
            </span>
          </legend>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {CHOICES.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-pressed={answers[key] === c.value}
                onClick={() => setAnswers((a) => ({ ...a, [key]: c.value }))}
                className={cn("min-h-12 rounded-xl border-2 px-2 text-sm font-bold", answers[key] === c.value ? c.cls : "border-border")}
              >
                {c.en} · {c.hi}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
      <label className="grid gap-1.5 text-base font-bold">
        What features or buttons are missing? · कौन-सा फ़ीचर या बटन कम है?
        <textarea value={missing} onChange={(e) => setMissing(e.target.value.slice(0, 1000))} rows={3} className="rounded-xl border-2 bg-background p-3 text-base font-normal" />
      </label>
      <label className="grid gap-1.5 text-base font-bold">
        What would make your daily work easier? · रोज़ का काम किस चीज़ से आसान होगा?
        <textarea value={easier} onChange={(e) => setEasier(e.target.value.slice(0, 1000))} rows={3} className="rounded-xl border-2 bg-background p-3 text-base font-normal" />
      </label>
      <Button type="submit" size="lg" className="h-12 justify-self-start rounded-xl text-base font-bold" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Send />} Send feedback · राय भेजें
      </Button>
    </form>
  );
}
