import type { ConfirmedNominee, YearFinishedBook, YearStanding } from "./types";

// A handful of things about the night that aren't obvious from the list of
// winners: who kept turning up, how the winners sit against the year's
// rankings and scores. Each fact only appears when it says something.

type Ballot = { categoryName: string; nominees: ConfirmedNominee[]; winner: ConfirmedNominee | null };

export type ClosingFact = { text: string };

const MAX_FACTS = 4;

function nomineeKey(n: ConfirmedNominee): string {
  if (n.bookId != null) return `b${Number(n.bookId)}`;
  if (n.authorId != null) return `a${Number(n.authorId)}`;
  return `t${n.label.trim().toLowerCase()}`;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function listNames(names: string[]): string {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function times(n: number): string {
  return n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;
}

function fmtScore(n: number): string {
  return n.toFixed(2).replace(/0$/, "");
}

export function computeClosingFacts(
  year: number,
  ballots: Ballot[],
  yearBooks: YearFinishedBook[],
  standings: YearStanding[]
): ClosingFact[] {
  const facts: ClosingFact[] = [];
  // Ids can arrive as strings (pg bigint), so every lookup goes through Number().
  const bookById = new Map(yearBooks.map((b) => [Number(b.book_id), b]));
  const standingById = new Map(standings.map((s) => [Number(s.book_id), s]));

  // Nominations and wins per nominee.
  const tally = new Map<string, { label: string; noms: number; wins: number }>();
  for (const b of ballots) {
    for (const n of b.nominees) {
      const k = nomineeKey(n);
      const t = tally.get(k) ?? { label: n.label, noms: 0, wins: 0 };
      t.noms++;
      if (b.winner && nomineeKey(b.winner) === k) t.wins++;
      tally.set(k, t);
    }
  }
  const ranked = [...tally.values()].sort((a, b) => b.noms - a.noms || b.wins - a.wins);
  const topNominee = ranked[0];
  if (topNominee && topNominee.noms >= 3) {
    const tied = ranked.filter((t) => t.noms === topNominee.noms);
    const winsText = (w: number) => (w === 0 ? "none" : String(w));
    facts.push({
      text:
        tied.length === 1
          ? `${topNominee.label} was up for ${plural(topNominee.noms, "award")}, more than anything else, and won ${winsText(topNominee.wins)}.`
          : tied.length <= 3
            ? `${listNames(tied.map((t) => t.label))} were each up for ${plural(topNominee.noms, "award")}, the most of the night.`
            : `${tied.length} different picks shared the most nominations, ${topNominee.noms} each.`,
    });
  }

  // Authors across categories: their books, plus their own name as a nominee.
  // Narration is the narrator's award, so it doesn't count towards the author.
  const authors = new Map<string, { name: string; cats: Set<string>; wins: number }>();
  for (const b of ballots) {
    if (b.categoryName === "Best Narration") continue;
    const winnerKey = b.winner ? nomineeKey(b.winner) : null;
    for (const n of b.nominees) {
      const name =
        n.bookId != null ? bookById.get(Number(n.bookId))?.author : n.authorId != null ? n.label : (n.sublabel ?? n.label);
      if (!name) continue;
      const k = name.trim().toLowerCase();
      const a = authors.get(k) ?? { name: name.trim(), cats: new Set<string>(), wins: 0 };
      a.cats.add(b.categoryName);
      if (winnerKey === nomineeKey(n)) a.wins++;
      authors.set(k, a);
    }
  }
  const topAuthor = [...authors.values()].sort((a, b) => b.cats.size - a.cats.size || b.wins - a.wins)[0];
  if (topAuthor && topAuthor.cats.size >= 3 && topAuthor.name.toLowerCase() !== topNominee?.label.toLowerCase()) {
    facts.push({
      text: `${topAuthor.name} turned up in ${topAuthor.cats.size} categories and ${topAuthor.wins === 0 ? "won none of them" : `won ${times(topAuthor.wins)}`}.`,
    });
  }

  // The year's best book by ranking (score if nothing is ranked): did it win?
  const best =
    standings.find((s) => s.rank === 1) ??
    [...standings].filter((s) => s.score != null).sort((a, b) => (b.score as number) - (a.score as number))[0];
  const bestBook = best ? bookById.get(Number(best.book_id)) : undefined;
  if (best && bestBook) {
    const t = tally.get(`b${Number(best.book_id)}`);
    const what = best.rank === 1 ? `Your #1 of ${year}` : `Your top-scored book of ${year}`;
    facts.push({
      text: !t
        ? `${what}, ${bestBook.title}, wasn't nominated for anything.`
        : t.wins > 0
          ? `${what}, ${bestBook.title}, took home ${plural(t.wins, "award")}.`
          : `${what}, ${bestBook.title}, was up for ${plural(t.noms, "award")} and went home empty-handed.`,
    });
  }

  // Winning books against the year's ranking.
  const winningBooks = new Map<number, string>();
  for (const b of ballots) {
    if (b.winner?.bookId != null) winningBooks.set(Number(b.winner.bookId), b.winner.label);
  }
  const rankedWinners = [...winningBooks]
    .map(([id, label]) => ({ label, rank: standingById.get(id)?.rank ?? null }))
    .filter((w): w is { label: string; rank: number } => w.rank != null);
  const rankedCount = standings.filter((s) => s.rank != null).length;
  if (rankedWinners.length >= 2) {
    const lowest = rankedWinners.sort((a, b) => b.rank - a.rank)[0];
    facts.push({
      text:
        lowest.rank <= 10
          ? `Every winning book came from your top ${lowest.rank} of ${year}.`
          : `The lowest-ranked winner was ${lowest.label}, at #${lowest.rank} of the ${rankedCount} books you ranked.`,
    });
  }

  // Winning books' scores against everything read this year.
  const winnerScores = [...winningBooks.keys()]
    .map((id) => standingById.get(id)?.score)
    .filter((s): s is number => s != null);
  const allScores = standings.map((s) => s.score).filter((s): s is number => s != null);
  if (winnerScores.length >= 2 && allScores.length > winnerScores.length) {
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    facts.push({
      text: `Winning books averaged ${fmtScore(avg(winnerScores))}, against ${fmtScore(avg(allScores))} for everything you read in ${year}.`,
    });
  }

  return facts.slice(0, MAX_FACTS);
}
