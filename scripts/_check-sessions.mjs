import { config } from "dotenv"; import pg from "pg";
config({ path: ".env.prod.local", quiet: true });
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const q = (s, p) => pool.query(s, p).then(r => r.rows);
const [u] = await q(`select id from auth.users where email = 'ethan.weasel2@gmail.com'`);
console.log("sessions:", await q(`select to_char(s.created_at at time zone 'Australia/Melbourne','MM-DD HH24:MI') created, to_char(s.refreshed_at at time zone 'Australia/Melbourne','MM-DD HH24:MI') refreshed, s.not_after, s.aal, left(s.user_agent, 60) ua,
  (select count(*) from auth.refresh_tokens rt where rt.session_id = s.id) tokens,
  (select count(*) from auth.refresh_tokens rt where rt.session_id = s.id and rt.revoked) revoked
  from auth.sessions s where s.user_id = $1 order by s.created_at`, [u.id]));
console.log("logins:", await q(`select to_char(created_at at time zone 'Australia/Melbourne','MM-DD HH24:MI') at, payload->>'action' action from auth.audit_log_entries where payload->>'actor_id' = $1 and payload->>'action' in ('login','logout','token_revoked','user_signedup') order by created_at desc limit 25`, [u.id]));
await pool.end();
