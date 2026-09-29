# M24 — Anonymous player ID

Date: 2026-09-29 · Status: implemented · Builds on M11 (`2026-09-28-m11-global-leaderboard-design.md`)

## Owner input

"Can we track individual players in the database? … a uuid is enough. I'm aware that different browser sessions
might lead to the actual same person and this is not a really unique tracking. But I don't want to go for user
accounts (yet)."

## Goal

Tell players apart in Supabase without accounts, so we can count players, runs per player and returning players.

## Design

- **Player ID:** a random v4 UUID, made on first boot and stored in the save as `playerId` (save v6). Older saves
  and fresh installs start with `null`; `app.ts` fills it in and persists before anything else. It is not tied to
  the device or person, and it changes when the player clears site data or switches browsers. The owner accepts
  this.
- `crypto.randomUUID()` only exists in secure contexts. Plain `http://<lan-ip>` dev on a phone is not secure, so
  there is a fallback built from `crypto.getRandomValues`, which works everywhere.
- **`scores.player_id`** (nullable `uuid`) is sent with every leaderboard submission. Rows from before M24 stay
  `null`.
- **`runs` table:** only the top 10 reach `scores`, so most players would never show up there. Every finished run
  (death or END RUN) now posts one row from the game over screen: `player_id`, `mode`, `score`, `world`, `stage`,
  `loop`, `kills`, `bosses`, `upgrades`, `created_at`. The request is fire-and-forget: failures are logged and
  ignored, and they never affect the game over screen.
- **Privacy:** `anon` can insert `player_id` but cannot select it. The column is left out of the `scores` select
  grant, and `runs` has no select grant at all. Only the dashboard, using the service role, sees IDs. The public
  top-10 query is unchanged.

## Rollout order (important)

Run the updated `supabase/leaderboard.sql` **before** deploying the client. Until then, PostgREST rejects the
unknown `player_id` column and score submissions fail with `COULD NOT REACH SERVER`, and run logging fails
silently.

## Example queries (dashboard SQL editor)

```sql
select count(distinct player_id) from runs;                                  -- players
select player_id, count(*) runs, max(score) best from runs group by 1 order by 2 desc;
select date_trunc('day', created_at) d, count(distinct player_id) from runs group by 1 order by 1;  -- DAU
```

## Open questions

- **Consent (EU):** a persistent client ID used for analytics may need a consent notice under ePrivacy/TTDSG
  §25, even if it is anonymous. We might need a short privacy line on the title screen or in settings.
- **Opt-out:** add a settings toggle that stops run logging?
- **Future accounts:** Supabase anonymous sign-in could later adopt this UUID, so a player's history carries
  over to an account.
- **More run fields:** accuracy, grazes, duration, boon picks and the device type (touch/tilt) would help balance
  work. They are left out for now to keep the table small.
