import type { Role } from "@/lib/domain/roles";
import { DEFAULT_SUGGESTIONS, HELP_ENTRIES, type HelpEntry } from "./knowledge-base";

const STOPWORDS = new Set([
  "a", "an", "the", "i", "me", "my", "we", "our", "you", "your", "is", "are", "was", "be", "to", "of", "in",
  "on", "for", "and", "or", "it", "this", "that", "do", "does", "did", "how", "can", "could", "should",
  "would", "what", "where", "when", "why", "with", "from", "at", "by", "as", "please", "help", "get",
]);

/** Lowercase, drop punctuation and stopwords, and apply a tiny stemmer. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w))
    .map(stem);
}

export function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

export function entriesForRole(role: Role): HelpEntry[] {
  return HELP_ENTRIES.filter((e) => !e.roles || e.roles.includes(role));
}

export function scoreEntry(entry: HelpEntry, query: string): number {
  const normalizedQuery = ` ${query.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ")} `;
  const queryTokens = new Set(tokenize(query));
  if (queryTokens.size === 0) return 0;

  let score = 0;
  const keywordTokens = new Set<string>();
  for (const keyword of entry.keywords) {
    const kw = keyword.toLowerCase().replace(/[’']/g, "");
    if (kw.includes(" ") && normalizedQuery.includes(` ${kw} `)) score += 5; // whole phrase match
    for (const t of tokenize(kw)) keywordTokens.add(t);
  }
  const questionTokens = new Set(tokenize(entry.question));
  for (const token of queryTokens) {
    if (keywordTokens.has(token)) score += 3;
    else if (questionTokens.has(token)) score += 2;
  }
  return score;
}

export interface HelpMatch {
  entry: HelpEntry;
  score: number;
}

const MIN_SCORE = 3;

/** Best matching entries for the user's role, highest score first. */
export function findAnswers(query: string, role: Role, limit = 3): HelpMatch[] {
  return entriesForRole(role)
    .map((entry) => ({ entry, score: scoreEntry(entry, query) }))
    .filter((m) => m.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.entry.question.localeCompare(b.entry.question))
    .slice(0, limit);
}

export function getEntry(id: string, role: Role): HelpEntry | undefined {
  return entriesForRole(role).find((e) => e.id === id);
}

export function suggestionsFor(role: Role): HelpEntry[] {
  return DEFAULT_SUGGESTIONS[role].map((id) => getEntry(id, role)).filter((e): e is HelpEntry => Boolean(e));
}

export function relatedFor(entry: HelpEntry, role: Role): HelpEntry[] {
  return (entry.related ?? []).map((id) => getEntry(id, role)).filter((e): e is HelpEntry => Boolean(e));
}
