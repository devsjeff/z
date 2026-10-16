import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A server module that imports a plain value (not a component) from a
 * "use client" module receives a client reference instead of the value.
 * That is how the New request page crashed (spreading EMPTY_INTAKE).
 */
const SRC = path.resolve(import.meta.dirname, "../../src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

function resolveImport(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? path.join(SRC, spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
  if (!base) return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    try {
      if (statSync(candidate).isFile()) return candidate;
    } catch {
      // try the next candidate
    }
  }
  return null;
}

const isClient = (source: string) => /^\s*(["'])use client\1/.test(source);

describe("server/client module boundary", () => {
  it("server modules import only components (PascalCase) or types from client modules", () => {
    const problems: string[] = [];
    for (const file of files(SRC)) {
      const source = readFileSync(file, "utf8");
      if (isClient(source) || /^\s*(["'])use server\1/.test(source)) continue;
      for (const m of source.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/g)) {
        if (m[1]) continue;
        const target = resolveImport(file, m[3]);
        if (!target || !isClient(readFileSync(target, "utf8"))) continue;
        for (const raw of m[2].split(",")) {
          const name = raw.trim();
          if (!name || name.startsWith("type ")) continue;
          const local = name.split(/\s+as\s+/)[0];
          if (!/^[A-Z]/.test(local) || /^[A-Z0-9_]+$/.test(local)) problems.push(`${path.relative(SRC, file)} imports ${local} from ${m[3]}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
