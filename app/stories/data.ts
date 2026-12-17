import "server-only";
import { pool } from "@/lib/db";
import type { StoryListRow } from "./StoriesSection";
import type { GeneratedStory } from "./types";

// One reader's stories -- the signed-in user's own, or a shared section's
// owner's on /u/<handle>/stories.
export async function getStories(userId: string): Promise<StoryListRow[]> {
  const { rows } = await pool.query<StoryListRow>(
    `select id, story_type, period,
            to_char(generated_at, 'YYYY-MM-DD"T"HH24:MI:SS') as generated_at,
            jsonb_array_length(payload -> 'cards') as card_count
     from generated_stories
     where user_id = $1
     order by period desc, story_type asc`,
    [userId]
  );
  return rows;
}

export async function getStory(userId: string, id: number): Promise<GeneratedStory | null> {
  const { rows } = await pool.query<GeneratedStory>(
    `select id, story_type, period, payload,
            to_char(generated_at, 'YYYY-MM-DD"T"HH24:MI:SS') as generated_at,
            user_note
     from generated_stories where id = $1 and user_id = $2`,
    [id, userId]
  );
  return rows[0] ?? null;
}
