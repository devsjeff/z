import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Server-rendered pagination that preserves the current query string. */
export function Pagination({
  page,
  pageSize,
  total,
  basePath,
  params,
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
    if (p > 1) qs.set("page", String(p));
    else qs.delete("page");
    const s = qs.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
      <span>
        {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" asChild={page > 1} disabled={page <= 1} aria-label="Previous page">
          {page > 1 ? (
            <Link href={href(page - 1)}>
              <ChevronLeft />
              Previous
            </Link>
          ) : (
            <span>
              <ChevronLeft />
              Previous
            </span>
          )}
        </Button>
        <span className="px-2">
          Page {page} of {pages}
        </span>
        <Button variant="outline" size="sm" asChild={page < pages} disabled={page >= pages} aria-label="Next page">
          {page < pages ? (
            <Link href={href(page + 1)}>
              Next
              <ChevronRight />
            </Link>
          ) : (
            <span>
              Next
              <ChevronRight />
            </span>
          )}
        </Button>
      </div>
    </div>
  );
}

export function readParam(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.length <= 200 ? v : undefined;
}

export function readPage(value: string | string[] | undefined): number {
  const n = Number.parseInt(readParam(value) ?? "1", 10);
  return Number.isFinite(n) && n > 0 && n < 100000 ? n : 1;
}
