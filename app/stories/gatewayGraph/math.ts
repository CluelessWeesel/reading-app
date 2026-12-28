// Turns the flat gateway_* columns on `books` into a forest: each traced
// book points at most one hop toward whatever led to it (another book, a
// person, or a source), so every weakly-connected group of >=2 nodes is
// necessarily a tree (a "bloodline") -- no book can have two gateways, and
// the DB's cycle trigger keeps book->book edges acyclic. Person/source
// nodes are always roots (they can't themselves have a gateway).

export type GatewayBookRow = {
  book_id: number;
  title: string;
  author: string | null;
  cover_url: string | null;
  genre: string | null;
  score: number | null;
  page_count: number | null;
  date_finished: string | null;
  gateway_book_id: number | null;
  gateway_person: string | null;
  gateway_source: string | null;
  gateway_checked_at: string | null;
};

// A TBR entry that already has a gateway captured -- shown greyed-out
// alongside actually-read books so the reference isn't lost between adding
// it to the list and eventually reading it. Only rows with a gateway set
// are worth showing here at all (see the query in data.ts); an entry with
// no gateway has nothing to visualize.
export type TbrGatewayRow = {
  tbr_id: number;
  title: string;
  author: string | null;
  cover_url: string | null;
  genre: string | null;
  page_count: number | null;
  created_at: string | null;
  gateway_book_id: number | null;
  gateway_person: string | null;
  gateway_source: string | null;
};

export type GraphNode =
  | {
      kind: "book";
      key: string;
      bookId: number;
      title: string;
      author: string | null;
      coverUrl: string | null;
      genre: string | null;
      score: number | null;
      pageCount: number | null;
      dateFinished: string | null;
      // TBR entries render as ordinary book nodes, just greyed out and
      // never linked to a dossier page that doesn't exist yet -- unread
      // is what the UI keys its "ever so slightly greyed out" styling off,
      // tbrAddedDate is what the chronological view positions them by
      // (when it was added to the list) since they have no dateFinished.
      unread: boolean;
      tbrAddedDate: string | null;
    }
  | { kind: "person"; key: string; name: string }
  | { kind: "source"; key: string; name: string };

export type LayoutNode = { node: GraphNode; x: number; y: number; depth: number; parentKey: string | null };
export type LayoutEdge = { fromKey: string; toKey: string; x1: number; y1: number; x2: number; y2: number };

export type Bloodline = {
  rootKey: string;
  rootLabel: string;
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  size: number;
  depth: number;
  leafCount: number;
  startDate: string | null;
};

export type LeaderboardEntry = { key: string; label: string; value: number };

export type GenreBloodlineShare = { genre: string; rootLabel: string; pct: number; total: number };

export type ChainStep = { label: string; kind: GraphNode["kind"] };

export type GatewayGraphSummary = {
  totalBooks: number;
  tracedCount: number;
  untracedCount: number;
  untracedBooks: GatewayBookRow[];
  bloodlines: Bloodline[];
  orphans: (GraphNode & { kind: "book" })[];
  influentialByCount: LeaderboardEntry[];
  influentialByPages: LeaderboardEntry[];
  influentialByScore: LeaderboardEntry[];
  genreShares: GenreBloodlineShare[];
  deepestChain: { size: number; steps: ChainStep[] } | null;
  gatewayEffect: { driven: number | null; drivenCount: number; selfFound: number | null; selfFoundCount: number } | null;
  personLeaderboard: LeaderboardEntry[];
  orphanStats: { count: number; longestStandingLabel: string | null };
};

// Shared by both layout axes below (structural depth/leaf-order in
// buildBloodline, and calendar time in layoutBloodlinesChronologically) so
// a node at either extreme always has room for its own half-width/height
// within whatever box ends up rendering it.
const EDGE_MARGIN = 0.08;

function bookKey(id: number): string {
  return `book:${id}`;
}
function personKey(name: string): string {
  return `person:${name.trim().toLowerCase()}`;
}
function sourceKey(name: string): string {
  return `source:${name.trim().toLowerCase()}`;
}

function isTraced(r: GatewayBookRow): boolean {
  return Boolean(r.gateway_checked_at || r.gateway_book_id || r.gateway_person || r.gateway_source);
}

export function nodeLabel(node: GraphNode): string {
  if (node.kind === "book") return node.title;
  return node.name;
}

export function computeGatewayGraph(rows: GatewayBookRow[], tbrRows: TbrGatewayRow[] = []): GatewayGraphSummary {
  const traced = rows.filter(isTraced);
  const untracedBooks = rows.filter((r) => !isTraced(r));

  const nodes = new Map<string, GraphNode>();
  const parentOf = new Map<string, string>();
  const childrenOf = new Map<string, string[]>();
  // Person/source keys are lowercased for grouping, but displayed using
  // whichever original casing was entered most often (free text, no
  // canonical form enforced at write time).
  const nameCounts = new Map<string, Map<string, number>>();

  function ensureNode(node: GraphNode) {
    if (!nodes.has(node.key)) {
      nodes.set(node.key, node);
      childrenOf.set(node.key, []);
    }
  }

  function registerName(key: string, raw: string) {
    const m = nameCounts.get(key) ?? new Map<string, number>();
    m.set(raw, (m.get(raw) ?? 0) + 1);
    nameCounts.set(key, m);
  }

  function displayName(key: string, fallback: string): string {
    const m = nameCounts.get(key);
    if (!m || m.size === 0) return fallback;
    let best = fallback;
    let bestCount = -1;
    for (const [raw, count] of m) {
      if (count > bestCount) {
        best = raw;
        bestCount = count;
      }
    }
    return best;
  }

  const byId = new Map(rows.map((r) => [r.book_id, r]));
  function ensureBookNode(r: GatewayBookRow) {
    ensureNode({
      kind: "book",
      key: bookKey(r.book_id),
      bookId: r.book_id,
      title: r.title,
      author: r.author,
      coverUrl: r.cover_url,
      genre: r.genre,
      score: r.score,
      pageCount: r.page_count,
      dateFinished: r.date_finished,
      unread: false,
      tbrAddedDate: null,
    });
  }

  for (const r of traced) ensureBookNode(r);

  for (const r of traced) {
    const childKey = bookKey(r.book_id);
    let parentKeyValue: string | null = null;

    if (r.gateway_book_id != null) {
      parentKeyValue = bookKey(r.gateway_book_id);
      if (!nodes.has(parentKeyValue)) {
        const target = byId.get(r.gateway_book_id);
        if (target) ensureBookNode(target);
      }
    } else if (r.gateway_person) {
      const raw = r.gateway_person.trim();
      parentKeyValue = personKey(raw);
      ensureNode({ kind: "person", key: parentKeyValue, name: raw });
      registerName(parentKeyValue, raw);
    } else if (r.gateway_source) {
      const raw = r.gateway_source.trim();
      parentKeyValue = sourceKey(raw);
      ensureNode({ kind: "source", key: parentKeyValue, name: raw });
      registerName(parentKeyValue, raw);
    }

    if (parentKeyValue && nodes.has(parentKeyValue)) {
      parentOf.set(childKey, parentKeyValue);
      childrenOf.get(parentKeyValue)!.push(childKey);
    }
  }

  // TBR entries can only ever be leaves -- gateway_book_id is a foreign key
  // into `books`, so nothing can ever cite a TBR row as ITS gateway. They
  // just hang off an existing root/book/person/source like any other leaf.
  function tbrKey(id: number): string {
    return `tbr:${id}`;
  }
  for (const r of tbrRows) {
    const childKey = tbrKey(r.tbr_id);
    let parentKeyValue: string | null = null;

    if (r.gateway_book_id != null) {
      parentKeyValue = bookKey(r.gateway_book_id);
      if (!nodes.has(parentKeyValue)) {
        const target = byId.get(r.gateway_book_id);
        if (target) ensureBookNode(target);
      }
    } else if (r.gateway_person) {
      const raw = r.gateway_person.trim();
      parentKeyValue = personKey(raw);
      ensureNode({ kind: "person", key: parentKeyValue, name: raw });
      registerName(parentKeyValue, raw);
    } else if (r.gateway_source) {
      const raw = r.gateway_source.trim();
      parentKeyValue = sourceKey(raw);
      ensureNode({ kind: "source", key: parentKeyValue, name: raw });
      registerName(parentKeyValue, raw);
    }

    if (!parentKeyValue || !nodes.has(parentKeyValue)) continue;

    ensureNode({
      kind: "book",
      key: childKey,
      bookId: -r.tbr_id,
      title: r.title,
      author: r.author,
      coverUrl: r.cover_url,
      genre: r.genre,
      score: null,
      pageCount: r.page_count,
      dateFinished: null,
      unread: true,
      tbrAddedDate: r.created_at,
    });
    parentOf.set(childKey, parentKeyValue);
    childrenOf.get(parentKeyValue)!.push(childKey);
  }

  // Resolve display names for person/source nodes now that all citations
  // are counted.
  for (const [key, node] of nodes) {
    if (node.kind !== "book") nodes.set(key, { ...node, name: displayName(key, node.name) });
  }

  function findRoot(key: string): string {
    let cur = key;
    const seen = new Set<string>();
    while (parentOf.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      cur = parentOf.get(cur)!;
    }
    return cur;
  }

  function labelOf(key: string): string {
    return nodeLabel(nodes.get(key)!);
  }

  const rootKeys = [...nodes.keys()].filter((k) => !parentOf.has(k) && childrenOf.get(k)!.length > 0);

  const bloodlines: Bloodline[] = rootKeys.map((rootKey) => buildBloodline(rootKey, nodes, parentOf, childrenOf));
  bloodlines.sort((a, b) => b.size - a.size);

  const orphans = [...nodes.values()].filter(
    (n): n is GraphNode & { kind: "book" } => n.kind === "book" && !parentOf.has(n.key) && childrenOf.get(n.key)!.length === 0
  );

  // Every node with >=1 child is a candidate for the influence leaderboards,
  // not just bloodline roots -- an interior book (e.g. book 2 of a series
  // someone else picked up because of it) is influential in its own right.
  const internalKeys = [...nodes.keys()].filter((k) => childrenOf.get(k)!.length > 0);

  function descendants(key: string): (GraphNode & { kind: "book" })[] {
    const out: (GraphNode & { kind: "book" })[] = [];
    for (const childKey of childrenOf.get(key) ?? []) {
      const child = nodes.get(childKey)!;
      if (child.kind === "book") out.push(child);
      out.push(...descendants(childKey));
    }
    return out;
  }

  const influentialByCount: LeaderboardEntry[] = internalKeys
    .map((key) => ({ key, label: labelOf(key), value: descendants(key).length }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  const influentialByPages: LeaderboardEntry[] = internalKeys
    .map((key) => ({ key, label: labelOf(key), value: descendants(key).reduce((sum, d) => sum + (d.pageCount ?? 0), 0) }))
    .filter((e) => e.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  const influentialByScore: LeaderboardEntry[] = internalKeys
    .map((key) => ({
      key,
      label: labelOf(key),
      value: descendants(key).reduce((sum, d) => sum + (d.score ?? 0), 0),
    }))
    .filter((e) => e.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  const personLeaderboard: LeaderboardEntry[] = internalKeys
    .filter((k) => nodes.get(k)!.kind === "person")
    .map((key) => ({ key, label: labelOf(key), value: descendants(key).length }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  // Reading bloodlines by genre: for each genre with enough traced books,
  // does one bloodline dominate where the genre's reading came from?
  const genreTotals = new Map<string, number>();
  const genreRootCounts = new Map<string, Map<string, number>>();
  for (const r of traced) {
    if (!r.genre) continue;
    genreTotals.set(r.genre, (genreTotals.get(r.genre) ?? 0) + 1);
    const rootKey = findRoot(bookKey(r.book_id));
    const m = genreRootCounts.get(r.genre) ?? new Map<string, number>();
    m.set(rootKey, (m.get(rootKey) ?? 0) + 1);
    genreRootCounts.set(r.genre, m);
  }
  const genreShares: GenreBloodlineShare[] = [...genreTotals.entries()]
    .filter(([, total]) => total >= 3)
    .map(([genre, total]) => {
      const rootCounts = genreRootCounts.get(genre)!;
      let bestRoot = "";
      let bestCount = 0;
      for (const [rootKey, count] of rootCounts) {
        if (count > bestCount) {
          bestRoot = rootKey;
          bestCount = count;
        }
      }
      return { genre, rootLabel: labelOf(bestRoot), pct: bestCount / total, total };
    })
    .filter((s) => s.pct * s.total >= 2)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 4);

  // Deepest unbroken chain: longest root-to-leaf path across the whole forest.
  let deepestChain: GatewayGraphSummary["deepestChain"] = null;
  for (const bloodline of bloodlines) {
    for (const leaf of bloodline.nodes) {
      if (childrenOf.get(leaf.node.key)!.length > 0) continue; // only leaves
      const path: string[] = [];
      let cur: string | undefined = leaf.node.key;
      while (cur) {
        path.push(cur);
        cur = parentOf.get(cur);
      }
      if (!deepestChain || path.length > deepestChain.size) {
        const steps: ChainStep[] = path.map((key) => {
          const node = nodes.get(key)!;
          if (node.kind === "book") return { label: node.title, kind: node.kind };
          // Year attributed = earliest finish date among books citing this person/source directly.
          const years = (childrenOf.get(key) ?? [])
            .map((childKey) => nodes.get(childKey))
            .filter((n): n is GraphNode & { kind: "book" } => n?.kind === "book" && Boolean(n.dateFinished))
            .map((n) => n.dateFinished!.slice(0, 4));
          const year = years.length > 0 ? years.sort()[0] : null;
          return { label: year ? `${node.name}, ${year}` : node.name, kind: node.kind };
        });
        deepestChain = { size: path.length, steps };
      }
    }
  }

  // Gateway effect: average score of books with a traced gateway vs. books
  // explicitly marked "found it myself".
  let drivenSum = 0;
  let drivenCount = 0;
  let selfSum = 0;
  let selfCount = 0;
  for (const r of traced) {
    if (r.score == null) continue;
    const hasGateway = r.gateway_book_id != null || Boolean(r.gateway_person) || Boolean(r.gateway_source);
    if (hasGateway) {
      drivenSum += r.score;
      drivenCount += 1;
    } else {
      selfSum += r.score;
      selfCount += 1;
    }
  }
  const gatewayEffect =
    drivenCount > 0 || selfCount > 0
      ? {
          driven: drivenCount > 0 ? drivenSum / drivenCount : null,
          drivenCount,
          selfFound: selfCount > 0 ? selfSum / selfCount : null,
          selfFoundCount: selfCount,
        }
      : null;

  const longestStandingOrphan = orphans
    .filter((o) => o.dateFinished)
    .sort((a, b) => (a.dateFinished! < b.dateFinished! ? -1 : 1))[0];

  return {
    totalBooks: rows.length,
    tracedCount: traced.length,
    untracedCount: untracedBooks.length,
    untracedBooks,
    bloodlines,
    orphans,
    influentialByCount,
    influentialByPages,
    influentialByScore,
    genreShares,
    deepestChain,
    gatewayEffect,
    personLeaderboard,
    orphanStats: {
      count: orphans.length,
      longestStandingLabel: longestStandingOrphan
        ? `${longestStandingOrphan.title}, ${longestStandingOrphan.dateFinished!.slice(0, 4)}`
        : null,
    },
  };
}

function buildBloodline(
  rootKey: string,
  nodes: Map<string, GraphNode>,
  parentOf: Map<string, string>,
  childrenOf: Map<string, string[]>
): Bloodline {
  const keysInTree: string[] = [];
  (function collect(key: string) {
    keysInTree.push(key);
    (childrenOf.get(key) ?? []).forEach(collect);
  })(rootKey);

  let startDate: string | null = null;
  for (const key of keysInTree) {
    const node = nodes.get(key)!;
    const d = node.kind === "book" ? (node.dateFinished ?? (node.unread ? node.tbrAddedDate : null)) : null;
    if (d && (!startDate || d < startDate)) startDate = d;
  }

  // Purely structural layout: y is which generation a node is (even rows),
  // x is leaf order -- NOT when it was actually read. A real gap of a year
  // and a half between a book and its gateway (not rare -- a series picked
  // back up much later) would otherwise stretch that one edge across
  // almost the entire canvas while everything else bunches into a sliver,
  // making the connection unreadable. Clean and legible beats "accurate
  // timeline"; date info is still there in "the whole tree, by date" and
  // the deepest-chain caption, just not driving where things sit.
  let leafCounter = 0;
  const xOf = new Map<string, number>();
  const depthOf = new Map<string, number>();
  let maxDepth = 0;

  function assignX(key: string, depth: number): number {
    depthOf.set(key, depth);
    maxDepth = Math.max(maxDepth, depth);
    const kids = childrenOf.get(key) ?? [];
    if (kids.length === 0) {
      const x = leafCounter;
      leafCounter += 1;
      xOf.set(key, x);
      return x;
    }
    const childXs = kids.map((k) => assignX(k, depth + 1));
    const x = childXs.reduce((a, b) => a + b, 0) / childXs.length;
    xOf.set(key, x);
    return x;
  }
  assignX(rootKey, 0);

  const totalLeaves = Math.max(leafCounter, 1);
  // Inset away from the literal 0/1 extremes -- nodes render centered on
  // their coordinate (translate(-50%,-50%)), so a node sitting exactly at
  // an edge has half its box (and, for the focused variant, its label)
  // outside the container. Edge overflow in the "outward" direction is at
  // least reachable by scrolling; overflow above/left of a 0 coordinate
  // never is, since you can't scroll to a negative offset -- so top row
  // and leftmost/rightmost leaves were getting silently clipped.
  const toFrac = (x: number) => (totalLeaves <= 1 ? 0.5 : EDGE_MARGIN + (x / (totalLeaves - 1)) * (1 - 2 * EDGE_MARGIN));
  const toY = (key: string) => (maxDepth === 0 ? 0.5 : EDGE_MARGIN + (depthOf.get(key)! / maxDepth) * (1 - 2 * EDGE_MARGIN));

  const layoutNodes: LayoutNode[] = [];
  const layoutEdges: LayoutEdge[] = [];

  for (const key of keysInTree) {
    const x = toFrac(xOf.get(key)!);
    const y = toY(key);
    const node = nodes.get(key)!;
    const parentKeyValue = parentOf.get(key) ?? null;
    layoutNodes.push({ node, x, y, depth: depthOf.get(key)!, parentKey: parentKeyValue });
    if (parentKeyValue) {
      const px = toFrac(xOf.get(parentKeyValue)!);
      const py = toY(parentKeyValue);
      layoutEdges.push({ fromKey: key, toKey: parentKeyValue, x1: px, y1: py, x2: x, y2: y });
    }
  }

  return {
    rootKey,
    rootLabel: nodeLabel(nodes.get(rootKey)!),
    nodes: layoutNodes,
    edges: layoutEdges,
    size: keysInTree.length,
    depth: maxDepth,
    leafCount: totalLeaves,
    startDate,
  };
}
