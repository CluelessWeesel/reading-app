import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { FillInError, saveFillIn, type FillInSave } from "@/lib/adminFillIn";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const date = (v: unknown) => (typeof v === "string" && ISO.test(v) ? v : null);

// Admin fill-in for one book across accounts -- see lib/adminFillIn.ts.
export async function POST(request: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const title = text(body?.title);
  const author = text(body?.author);
  if (!title || !author) return NextResponse.json({ error: "Expected the book's title and author." }, { status: 400 });

  const coverUrl = text(body?.cover_url);
  if (coverUrl && !/^https?:\/\/\S+$/.test(coverUrl)) return NextResponse.json({ error: "Cover must be an http(s) image link." }, { status: 400 });
  const pages = body?.page_count == null || body.page_count === "" ? null : Number(body.page_count);
  if (pages != null && !(Number.isInteger(pages) && pages > 0)) return NextResponse.json({ error: "Pages must be a whole number." }, { status: 400 });

  const words = body?.word_count == null || body.word_count === "" ? null : Number(body.word_count);
  if (words != null && !(Number.isInteger(words) && words > 0)) return NextResponse.json({ error: "Words must be a whole number." }, { status: 400 });

  const seriesNumber = body?.series_number == null || body.series_number === "" ? null : Number(body.series_number);
  if (seriesNumber != null && !(Number.isFinite(seriesNumber) && seriesNumber >= 0)) {
    return NextResponse.json({ error: "Series number must be a number." }, { status: 400 });
  }

  const year = body?.year_released == null || body.year_released === "" ? null : Number(body.year_released);
  // Negative for BC (ancient classics).
  if (year != null && !(Number.isInteger(year) && year >= -3000 && year <= new Date().getFullYear() + 5)) {
    return NextResponse.json({ error: "Year released must be a year." }, { status: 400 });
  }

  const copies = Array.isArray(body?.copies) ? body.copies : [];
  const save: FillInSave = {
    title,
    author,
    coverUrl,
    genre: text(body?.genre),
    subgenre: text(body?.subgenre),
    series: text(body?.series),
    seriesNumber,
    yearReleased: year,
    pageCount: pages,
    wordCount: words,
    estimateWords: body?.estimate_words === true,
    copies: copies
      .filter((c): c is Record<string, unknown> => !!c && typeof c === "object" && Number.isInteger(c.id))
      .map((c) => ({
        id: c.id as number,
        dateStarted: date(c.date_started),
        dateFinished: date(c.date_finished),
        formatType: text(c.format_type),
        formatRaw: text(c.format_raw),
        narrator: text(c.narrator),
      })),
  };

  try {
    await saveFillIn(save);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof FillInError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
