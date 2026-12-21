// A hand-rolled RFC4180-ish parser, used deliberately instead of a
// spreadsheet library: SheetJS infers cell types from content, which
// silently turned "1984" (the title) into the number 1984 and "2026/07/06"
// (a Date Read) into an Excel date serial number (46209) -- both losslessly
// avoided by never letting anything but plain strings exist in the first
// place. Handles quoted fields with embedded commas/newlines and the
// doubled-quote escape ("" -> "), which covers Goodreads exports (e.g. ISBNs are
// wrapped as "=""1234567890""").
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\r") {
      // skip; \n (below) ends the row
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      field = "";
      row = [];
    } else {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const header = rows[0];
  return rows
    .slice(1)
    .filter((r) => r.length > 1 || r[0] !== "")
    .map((r) => {
      const obj: Record<string, string> = {};
      header.forEach((h, idx) => {
        obj[h] = r[idx] ?? "";
      });
      return obj;
    });
}
