"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, HelpCircle, Send, X } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Role } from "@/lib/domain/roles";
import type { HelpEntry } from "@/lib/help/knowledge-base";
import { findAnswers, getEntry, relatedFor, suggestionsFor } from "@/lib/help/match";

type Message =
  | { id: number; from: "user"; text: string }
  | { id: number; from: "bot"; text: string; entry?: HelpEntry; suggestions: HelpEntry[]; alternatives?: HelpEntry[] };

let nextId = 1;

function greeting(role: Role, name: string): Message {
  return {
    id: nextId++,
    from: "bot",
    text: `Hi ${name.split(" ")[0]}! I'm the built-in help guide. Pick a question below or type your own.`,
    suggestions: suggestionsFor(role),
  };
}

/**
 * Floating Q&A help panel. Answers come only from the hand-written knowledge
 * base in src/lib/help — no AI model, no network requests.
 */
export function HelpAssistant({
  role,
  name,
  aboveTabs = false,
}: {
  role: Role;
  name: string;
  /** Sit above the mobile tab bar (staff app). Portal has no tabs. */
  aboveTabs?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>(() => [greeting(role, name)]);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  function answerWith(entry: HelpEntry, userText: string, alternatives: HelpEntry[] = []) {
    setMessages((prev) => [
      ...prev,
      { id: nextId++, from: "user", text: userText },
      {
        id: nextId++,
        from: "bot",
        text: entry.answer,
        entry,
        suggestions: relatedFor(entry, role),
        alternatives,
      },
    ]);
  }

  function ask(question: string) {
    const text = question.trim();
    if (!text) return;
    setInput("");
    const matches = findAnswers(text, role);
    if (matches.length === 0) {
      setMessages((prev) => [
        ...prev,
        { id: nextId++, from: "user", text },
        {
          id: nextId++,
          from: "bot",
          text: "Sorry, I don't have an answer for that yet. Try different words, pick one of these common questions, or ask your manager.",
          suggestions: suggestionsFor(role),
        },
      ]);
      return;
    }
    answerWith(matches[0].entry, text, matches.slice(1).map((m) => m.entry));
  }

  function choose(id: string) {
    const entry = getEntry(id, role);
    if (entry) answerWith(entry, entry.question);
  }

  return (
    <>
      <Button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "btn-gradient-flow fixed right-3 z-50 size-14 rounded-full p-0 text-base shadow-lg sm:h-14 sm:w-auto sm:min-w-14 sm:px-5 lg:right-5",
          aboveTabs ? "bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-5" : "bottom-6",
        )}
        aria-expanded={open}
        aria-controls="help-assistant"
        aria-label={open ? "Close help" : "Help"}
      >
        {open ? <X className="size-7" /> : <HelpCircle className="size-7" />}
        <span className="hidden sm:inline">{open ? "Close" : "Help"}</span>
      </Button>

      {open && (
        <section
          id="help-assistant"
          role="dialog"
          aria-label="Help assistant"
          className={cn(
            "fixed right-3 z-50 flex w-[min(380px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-2xl lg:right-5",
            aboveTabs
              ? "bottom-[calc(9.5rem+env(safe-area-inset-bottom))] h-[min(560px,calc(100svh-12.5rem))] lg:bottom-22 lg:h-[min(560px,calc(100svh-7rem))]"
              : "bottom-24 h-[min(560px,calc(100svh-8rem))]",
          )}
        >
          <header className="flex items-center justify-between border-b bg-muted/40 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                <BookOpen className="size-4" />
              </span>
              <div>
                <p className="text-sm font-semibold leading-tight">Help guide</p>
                <p className="text-xs text-muted-foreground">Pre-written answers · no AI</p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMessages([greeting(role, name)])}
              aria-label="Start over"
            >
              Start over
            </Button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {messages.map((m) =>
              m.from === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
                    {m.text}
                  </p>
                </div>
              ) : (
                <div key={m.id} className="space-y-2">
                  <div className="max-w-[92%] rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm leading-relaxed">
                    {m.entry && <p className="mb-1 font-medium">{m.entry.question}</p>}
                    <p>{m.text}</p>
                    {m.entry?.link && (
                      <Link
                        href={m.entry.link.href}
                        onClick={() => setOpen(false)}
                        className="mt-2 inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        {m.entry.link.label}
                        <ArrowRight className="size-3.5" />
                      </Link>
                    )}
                  </div>
                  {m.alternatives && m.alternatives.length > 0 && (
                    <SuggestionList label="Did you mean" items={m.alternatives} onPick={choose} />
                  )}
                  {m.suggestions.length > 0 && (
                    <SuggestionList label={m.entry ? "Related questions" : "Suggested questions"} items={m.suggestions} onPick={choose} />
                  )}
                </div>
              ),
            )}
          </div>

          <form
            className="flex gap-2 border-t p-3"
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
          >
            <label htmlFor="help-input" className="sr-only">
              Type your question
            </label>
            <Input
              id="help-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a question, e.g. how do I upload a logo?"
              maxLength={200}
              autoComplete="off"
            />
            <Button type="submit" size="icon" aria-label="Ask" disabled={!input.trim()}>
              <Send />
            </Button>
          </form>
        </section>
      )}
    </>
  );
}

function SuggestionList({ label, items, onPick }: { label: string; items: HelpEntry[]; onPick: (id: string) => void }) {
  return (
    <div>
      <p className="mb-1 text-xs text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onPick(item.id)}
            className={cn(
              "rounded-full border bg-background px-3 py-1 text-left text-xs transition-colors",
              "hover:border-primary/50 hover:bg-primary/5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
            )}
          >
            {item.question}
          </button>
        ))}
      </div>
    </div>
  );
}
