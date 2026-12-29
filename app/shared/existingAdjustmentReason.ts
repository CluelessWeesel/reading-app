// The reason already logged for this book's adjustment this year, if any
// (see app/api/adjustments/reason). Null on none, or if the check fails --
// the caller then just asks for one as usual.
export async function existingAdjustmentReason(bookId: number, year: number): Promise<string | null> {
  try {
    const res = await fetch(`/api/adjustments/reason?book_id=${bookId}&year=${year}`);
    if (!res.ok) return null;
    const body = (await res.json()) as { reason: string | null };
    return body.reason;
  } catch {
    return null;
  }
}
