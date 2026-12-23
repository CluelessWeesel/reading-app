import "server-only";
import { pool } from "@/lib/db";

// "Every book on LibriDen": all copies on every shelf and TBR, grouped into
// one entry per book by book_key(title, author) (migration 0044), so the add
// forms can offer the spelling everyone else already uses instead of a new
// variant ("The Hobbit, or There and Back Again"). Only book details come
// back -- never whose shelf a copy is on -- plus whether the searcher has it.

export type CatalogBook = {
  key: string;
  title: string;
  author: string;
  series: string | null;
  seriesNumber: number | null;
  pageCount: number | null;
  genre: string | null;
  subgenre: string | null;
  coverUrl: string | null;
  readers: number;
  mine: "library" | "tbr" | null;
};

type Copy = {
  k: string;
  user_id: string;
  is_admin: boolean;
  kind: "library" | "tbr";
  title: string;
  author: string;
  series: string | null;
  series_number: number | null;
  page_count: number | null;
  genre: string | null;
  subgenre: string | null;
  cover_url: string | null;
  master_cover: string | null;
};

const MAX_RESULTS = 8;

// The admin's value if their copy has one, else the most common one.
function pick<T>(copies: Copy[], get: (c: Copy) => T | null): T | null {
  const admin = copies.find((c) => c.is_admin && get(c) != null);
  if (admin) return get(admin);
  const counts = new Map<T, number>();
  for (const c of copies) {
    const v = get(c);
    if (v != null && v !== "") counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export async function searchCatalog(query: string, userId: string): Promise<CatalogBook[]> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return [];
  // Every word has to appear in the title or author.
  const like = words.map((_, i) => `(c.title || ' ' || c.author) ilike $${i + 1}`).join(" and ");
  const { rows } = await pool.query<Copy>(
    `with copies as (
       select user_id, 'library' as kind, title, author, series, series_number::float8 as series_number, page_count, genre, subgenre, cover_url
       from books where nullif(trim(author), '') is not null and upper(coalesce(status, '')) <> 'DNF'
       union all
       select user_id, 'tbr', title, author, null, null, page_count, genre, subgenre, cover_url
       from tbr where nullif(trim(author), '') is not null
     )
     select book_key(c.title, c.author) as k, c.*, coalesce(p.is_admin, false) as is_admin, m.cover_url as master_cover
     from copies c
     left join profiles p on p.user_id = c.user_id
     left join master_covers m on m.book_key = book_key(c.title, c.author)
     where ${like}
     limit 400`,
    words.map((w) => `%${w.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`)
  );

  const byKey = new Map<string, Copy[]>();
  for (const r of rows) byKey.set(r.k, [...(byKey.get(r.k) ?? []), r]);

  const q = query.trim().toLowerCase();
  return [...byKey.values()]
    .map((copies): CatalogBook => {
      const own = copies.filter((c) => c.user_id === userId);
      return {
        key: copies[0].k,
        title: pick(copies, (c) => c.title)!,
        author: pick(copies, (c) => c.author)!,
        series: pick(copies, (c) => c.series),
        seriesNumber: pick(copies, (c) => c.series_number),
        pageCount: pick(copies, (c) => c.page_count),
        genre: pick(copies, (c) => c.genre),
        subgenre: pick(copies, (c) => c.subgenre),
        coverUrl: copies[0].master_cover ?? pick(copies, (c) => c.cover_url),
        readers: new Set(copies.map((c) => c.user_id)).size,
        mine: own.some((c) => c.kind === "library") ? "library" : own.length ? "tbr" : null,
      };
    })
    .sort((a, b) => {
      // Titles starting with what was typed first, then the most-read.
      const ap = a.title.toLowerCase().startsWith(q) ? 0 : 1;
      const bp = b.title.toLowerCase().startsWith(q) ? 0 : 1;
      return ap - bp || b.readers - a.readers || a.title.localeCompare(b.title);
    })
    .slice(0, MAX_RESULTS);
}
