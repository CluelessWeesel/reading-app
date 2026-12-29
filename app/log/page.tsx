import { pool } from "@/lib/db";
import { requireUserId } from "@/lib/auth";
import { addIsoDays, todayLocalIso } from "../shared/isoDate";
import { LogView } from "./LogView";
import type { CurrentBookForLog, DailyReadingRow } from "./types";

export const dynamic = "force-dynamic";

async function getCurrentBooks(userId: string): Promise<CurrentBookForLog[]> {
  const { rows } = await pool.query<CurrentBookForLog>(
    `select
       cb.book_id, cb.position::float8 as position, cb.log_by_percent,
       b.title, b.author, b.format_type, b.page_count, b.audio_minutes, b.cover_url, b.read_number,
       to_char(b.date_started, 'YYYY-MM-DD') as date_started,
       to_char((select max(date) from daily_reading where book_id = cb.book_id and user_id = cb.user_id), 'YYYY-MM-DD') as last_log_date
     from current_books cb
     join books b on b.book_id = cb.book_id
     where cb.user_id = $1
     order by b.format_type, b.title`,
    [userId]
  );
  return rows;
}

async function getRecentDailyReading(userId: string): Promise<DailyReadingRow[]> {
  const cutoff = addIsoDays(todayLocalIso(), -30);
  const { rows } = await pool.query<DailyReadingRow>(
    `select
       dr.id, dr.book_id, dr.pages,
       to_char(dr.date, 'YYYY-MM-DD') as date,
       b.title as book_title
     from daily_reading dr
     left join books b on b.book_id = dr.book_id
     where dr.user_id = $2 and dr.date >= $1
     order by dr.date desc, b.title asc nulls last`,
    [cutoff, userId]
  );
  return rows;
}

export default async function LogPage() {
  const userId = await requireUserId();
  const [currentBooks, recentRows] = await Promise.all([
    getCurrentBooks(userId),
    getRecentDailyReading(userId),
  ]);
  return <LogView currentBooks={currentBooks} recentRows={recentRows} />;
}
