# Convergent Simulation Game

Single-player business simulation game built with **Next.js 14 (App Router)**, **React 18**, **Supabase**, **Zod**, and **Tailwind CSS**.

## Quickstart (npm only, <=5 commands)

Prereqs: Node 18+ and a Supabase project.

1) Install dependencies:

```bash
npm install
```

2) Create `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

3) Apply the submit-ready root `schema.sql` in your Supabase SQL editor.

```sql
-- run schema.sql
```

4) Start the app:

```bash
npm run dev
```

5) Open **http://localhost:3005** (matches `npm run dev` / `npm run start` port in `package.json`).

## What was built

### Product behavior
- Email/password auth via Supabase.
- Server-persisted game state (`games`, `game_turns`) that survives refreshes.
- Quarterly decision panel:
  - `price`
  - `new_engineers`
  - `new_sales_staff`
  - `salary_pct` (default 100)
- Dashboard output for each quarter:
  - cash, revenue, net income
  - headcount by role
  - current quarter
  - last-4-quarter history table
- Office visualization with distinct engineering vs sales desks and visible empty capacity.
- End states:
  - lose when cash reaches `<= 0`
  - win when reaching quarter 40 with positive cash

### API + persistence architecture (`POST /advance` primary)
- **Primary route used by the game UI**: `POST /advance` (see `fetch('/advance', ...)` in `src/app/game/page.tsx`).
- **Compatibility alias**: `POST /api/advance`.
  - Route wiring keeps parity: `src/app/api/advance/route.ts` re-exports `POST` from `src/app/advance/route.ts`, and `src/app/advance/route.ts` binds to `handleAdvancePost` in `src/app/api/advance/handler.ts`.
  - Result: both paths execute the exact same handler and validation/persistence logic.
- Strict boundary checks in handler:
  - `Content-Type: application/json`
  - malformed JSON rejection
  - strict Zod schema (`{ gameId, decisions, requestId? }`) with unknown-field rejection
  - auth + game ownership checks
- Server-authoritative simulation state transition:
  - state transition computed in `src/lib/gameEngine.ts` only
  - client does not compute outcomes

#### Atomic Supabase RPC flow (`advance_game_turn_atomic`)
Defined in `supabase/schema.sql` as `SECURITY DEFINER`, and called from `src/app/api/advance/handler.ts`.

1. **Idempotency key required**: handler derives/normalizes `requestId` and passes it as `p_request_id`.
2. **Replay short-circuit (pre-lock)**: function first checks `game_turns(game_id, request_id)`.
   - If found for expected next quarter, it returns the existing row with `replayed: true`.
   - If found but quarter mismatches expected state, it raises `DUPLICATE_REQUEST`.
3. **Lock + validate state**: `SELECT ... FOR UPDATE` on `games`; enforce owner, active status, and `current_quarter = p_expected_quarter`.
4. **Conflict guard**: if quarter `p_expected_quarter + 1` already exists, raise `QUARTER_CONFLICT`.
5. **Atomic write** (single transaction):
   - `UPDATE games` (`current_quarter`, `status`)
   - `INSERT game_turns` for the next quarter including decision/result fields and audit metadata (`request_id`, `actor_user_id`, `request_source`)
   - Return `{ game, turn, replayed: false }`.
6. **Unique-index race handling**: on `unique_violation`, re-read by `(game_id, request_id)` and return replay result when valid; otherwise raise `QUARTER_CONFLICT`.

Idempotency/conflict outcomes mapped by API handler:
- `replayed: true` with HTTP 200 for safe retry/replay of same logical request.
- `QUARTER_CONFLICT` when another successful mutation advanced the quarter first.
- `DUPLICATE_REQUEST` when same request ID is reused against a different expected quarter.
- `GAME_NOT_FOUND` / `INVALID_STATE` for auth ownership or invalid game lifecycle conditions.

### Simulation formulas implemented
From `src/lib/gameEngine.ts`:

- `salary_cost_per_person = (salary_pct / 100) * 30000`
- `quality = min(100, prev_quality + engineers * 0.5)`
- `demand = max(0, quality * 10 - price * 0.0001)`
- `units_sold = floor(demand * (sales_staff * 0.5))`
- `revenue = price * units_sold`
- `total_payroll = salary_cost_per_person * (engineers + sales_staff)`
- `new_hire_cost = (new_engineers + new_sales_staff) * 5000`
- `net_income = revenue - total_payroll`
- `cash_end_of_quarter = prev_cash + net_income - new_hire_cost`

### Win-state cumulative profit formula
Displayed in `src/app/game/page.tsx` on win:

- `initialCash = cash from quarter 0 turn` (fallback to `1,000,000` if missing)
- `endingCash = latest persisted turn cash`
- `cumulativeProfit = endingCash - initialCash` (displayed only when `game.status === 'won'`)

## What was cut/descoped

- **Chart rendering** was intentionally descoped in favor of the required **last-4-quarter table** (requirement allows chart *or* table).
- **One canonical mutation handler** instead of split business logic per route: both `/advance` and `/api/advance` intentionally share one handler for parity and reduced drift.
- **Database migration runner script** in npm scripts is not included; schema is provided as `schema.sql` (submit-ready baseline) and `supabase/schema.sql` (migration-friendly variant) for manual application in Supabase SQL editor.

## Known issues

- Decision inputs currently rely on server validation for hard failures; invalid inputs are surfaced with browser alerts rather than inline field-level errors.
- Office visualization has fixed per-role desk capacity of 50 cells; counts above capacity are shown numerically but not with additional rendered desks.
- No CI workflow is included in this repository; verification is currently manual/local via npm scripts.

## Migration and runtime notes (Supabase)

- `schema.sql` (project root) is the **single-file submission schema** for brand-new databases; it is rerunnable and includes the complete final state.
- `supabase/schema.sql` remains the **migration-friendly schema** for existing projects and is rerunnable via guarded DDL.
- Rerunnable patterns used across schema artifacts:
  - `CREATE TABLE IF NOT EXISTS`
  - `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`
  - `DO $$ ... IF NOT EXISTS` guarded constraints
  - `CREATE UNIQUE INDEX IF NOT EXISTS`
  - `CREATE OR REPLACE FUNCTION` for RPC evolution
- Migration-safe expectation for this RPC: keep the function signature synchronized with handler call arguments; when extending parameters, update both SQL signature and handler payload in the same change to preserve deploy compatibility.
- Conflict/idempotency safety relies on `game_turns_game_id_request_id_uq` and request metadata columns (`request_id`, `actor_user_id`, `request_source`), which are added with `IF NOT EXISTS` guards.
- Existing environments can re-run `supabase/schema.sql` without destructive resets; the brand-new setup path should run root `schema.sql`.
- The RPC is `SECURITY DEFINER`; DML on game tables is restricted and turn advancement is intended to flow through the RPC.

## Verification commands

```bash
npm run test:advance-parity
npm run lint
npm run build
```

`test:advance-parity` validates parity and hardening behavior across both routes (`/advance` and `/api/advance`), including malformed JSON handling, media-type enforcement, unknown-field rejection, auth denial parity, conflict mapping, and idempotent replay behavior.

## Tech stack

- Next.js 14 (App Router)
- React 18
- Supabase (`@supabase/ssr`, `@supabase/supabase-js`)
- Zod
- Tailwind CSS
- TypeScript
