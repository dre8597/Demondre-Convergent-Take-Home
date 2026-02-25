-- Convergent Simulation Game
-- Submit-ready baseline schema for a brand-new Supabase database.
--
-- Goals:
-- 1) Single-file setup (no incremental migrations required)
-- 2) Safe to re-run (idempotent DDL + policy recreation + CREATE OR REPLACE function)
-- 3) Production-safe turn advancement via atomic RPC

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Core tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'won', 'lost')),
  current_quarter integer NOT NULL DEFAULT 0 CHECK (current_quarter BETWEEN 0 AND 40),
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.game_turns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  quarter integer NOT NULL CHECK (quarter BETWEEN 0 AND 40),

  -- State at end of quarter
  cash numeric NOT NULL,
  engineers integer NOT NULL CHECK (engineers >= 0),
  sales_staff integer NOT NULL CHECK (sales_staff >= 0),
  quality numeric NOT NULL CHECK (quality >= 0),

  -- Quarter results
  revenue numeric NOT NULL DEFAULT 0,
  net_income numeric NOT NULL DEFAULT 0,
  total_payroll numeric NOT NULL DEFAULT 0,
  new_hire_cost numeric NOT NULL DEFAULT 0,
  units_sold integer NOT NULL DEFAULT 0 CHECK (units_sold >= 0),

  -- Decisions that led to this state
  price numeric CHECK (price IS NULL OR price >= 0),
  salary_pct numeric CHECK (salary_pct IS NULL OR salary_pct >= 0),
  new_engineers integer CHECK (new_engineers IS NULL OR new_engineers >= 0),
  new_sales integer CHECK (new_sales IS NULL OR new_sales >= 0),

  -- Audit / idempotency metadata
  request_id uuid,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  request_source text NOT NULL DEFAULT 'api' CHECK (char_length(request_source) BETWEEN 1 AND 64),

  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),

  CONSTRAINT game_turns_game_quarter_unique UNIQUE (game_id, quarter)
);

CREATE UNIQUE INDEX IF NOT EXISTS game_turns_game_id_request_id_uq
  ON public.game_turns (game_id, request_id)
  WHERE request_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_turns ENABLE ROW LEVEL SECURITY;

-- Select policies
DROP POLICY IF EXISTS "Users can only see their own games" ON public.games;
CREATE POLICY "Users can only see their own games" ON public.games
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can only see turns for their games" ON public.game_turns;
CREATE POLICY "Users can only see turns for their games" ON public.game_turns
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.games g
      WHERE g.id = game_turns.game_id
        AND g.user_id = auth.uid()
    )
  );

-- Insert policies (supports client-side game bootstrap for quarter 0)
DROP POLICY IF EXISTS "Users can create their own games" ON public.games;
CREATE POLICY "Users can create their own games" ON public.games
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create initial turn for their game" ON public.game_turns;
CREATE POLICY "Users can create initial turn for their game" ON public.game_turns
  FOR INSERT
  WITH CHECK (
    quarter = 0
    AND EXISTS (
      SELECT 1
      FROM public.games g
      WHERE g.id = game_turns.game_id
        AND g.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Atomic turn advancement RPC
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.advance_game_turn_atomic(
  p_game_id uuid,
  p_expected_quarter integer,
  p_status text,
  p_cash numeric,
  p_engineers integer,
  p_sales_staff integer,
  p_quality numeric,
  p_revenue numeric,
  p_net_income numeric,
  p_total_payroll numeric,
  p_new_hire_cost numeric,
  p_units_sold integer,
  p_price numeric,
  p_salary_pct numeric,
  p_new_engineers integer,
  p_new_sales integer,
  p_request_id uuid,
  p_actor_user_id uuid,
  p_request_source text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_game public.games%ROWTYPE;
  v_updated_game public.games%ROWTYPE;
  v_new_turn public.game_turns%ROWTYPE;
  v_existing_turn public.game_turns%ROWTYPE;
  v_existing_game public.games%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'GAME_NOT_FOUND';
  END IF;

  IF p_actor_user_id IS NULL OR auth.uid() <> p_actor_user_id THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'GAME_NOT_FOUND';
  END IF;

  IF p_status NOT IN ('active', 'won', 'lost') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_STATE';
  END IF;

  IF p_expected_quarter < 0 OR p_expected_quarter > 39 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_STATE';
  END IF;

  IF p_request_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_STATE';
  END IF;

  SELECT gt.*
  INTO v_existing_turn
  FROM public.game_turns gt
  JOIN public.games g ON g.id = gt.game_id
  WHERE gt.game_id = p_game_id
    AND gt.request_id = p_request_id
    AND g.user_id = auth.uid();

  IF FOUND THEN
    SELECT *
    INTO v_existing_game
    FROM public.games
    WHERE id = v_existing_turn.game_id
      AND user_id = auth.uid();

    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'GAME_NOT_FOUND';
    END IF;

    IF v_existing_turn.quarter <> p_expected_quarter + 1 THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'DUPLICATE_REQUEST';
    END IF;

    RETURN jsonb_build_object(
      'game', to_jsonb(v_existing_game),
      'turn', to_jsonb(v_existing_turn),
      'replayed', true
    );
  END IF;

  SELECT *
  INTO v_game
  FROM public.games
  WHERE id = p_game_id
    AND user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'GAME_NOT_FOUND';
  END IF;

  IF v_game.status <> 'active' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_STATE';
  END IF;

  IF v_game.current_quarter <> p_expected_quarter THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'QUARTER_CONFLICT';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.game_turns
    WHERE game_id = p_game_id
      AND quarter = p_expected_quarter + 1
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'QUARTER_CONFLICT';
  END IF;

  UPDATE public.games
  SET current_quarter = p_expected_quarter + 1,
      status = p_status
  WHERE id = p_game_id
  RETURNING *
  INTO v_updated_game;

  INSERT INTO public.game_turns (
    game_id,
    quarter,
    cash,
    engineers,
    sales_staff,
    quality,
    revenue,
    net_income,
    total_payroll,
    new_hire_cost,
    units_sold,
    price,
    salary_pct,
    new_engineers,
    new_sales,
    request_id,
    actor_user_id,
    request_source
  )
  VALUES (
    p_game_id,
    p_expected_quarter + 1,
    p_cash,
    p_engineers,
    p_sales_staff,
    p_quality,
    p_revenue,
    p_net_income,
    p_total_payroll,
    p_new_hire_cost,
    p_units_sold,
    p_price,
    p_salary_pct,
    p_new_engineers,
    p_new_sales,
    p_request_id,
    p_actor_user_id,
    left(coalesce(nullif(p_request_source, ''), 'api'), 64)
  )
  RETURNING *
  INTO v_new_turn;

  RETURN jsonb_build_object(
    'game', to_jsonb(v_updated_game),
    'turn', to_jsonb(v_new_turn),
    'replayed', false
  );
EXCEPTION
  WHEN unique_violation THEN
    SELECT gt.*
    INTO v_existing_turn
    FROM public.game_turns gt
    JOIN public.games g ON g.id = gt.game_id
    WHERE gt.game_id = p_game_id
      AND gt.request_id = p_request_id
      AND g.user_id = auth.uid();

    IF FOUND THEN
      SELECT *
      INTO v_existing_game
      FROM public.games
      WHERE id = v_existing_turn.game_id
        AND user_id = auth.uid();

      IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'GAME_NOT_FOUND';
      END IF;

      IF v_existing_turn.quarter <> p_expected_quarter + 1 THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'DUPLICATE_REQUEST';
      END IF;

      RETURN jsonb_build_object(
        'game', to_jsonb(v_existing_game),
        'turn', to_jsonb(v_existing_turn),
        'replayed', true
      );
    END IF;

    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'QUARTER_CONFLICT';
END;
$function$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
REVOKE UPDATE, DELETE ON public.games FROM authenticated;
REVOKE UPDATE, DELETE ON public.game_turns FROM authenticated;

GRANT SELECT, INSERT ON public.games TO authenticated;
GRANT SELECT, INSERT ON public.game_turns TO authenticated;

REVOKE ALL ON FUNCTION public.advance_game_turn_atomic(
  uuid, integer, text, numeric, integer, integer, numeric, numeric, numeric, numeric, numeric,
  integer, numeric, numeric, integer, integer, uuid, uuid, text
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.advance_game_turn_atomic(
  uuid, integer, text, numeric, integer, integer, numeric, numeric, numeric, numeric, numeric,
  integer, numeric, numeric, integer, integer, uuid, uuid, text
) TO authenticated;

GRANT EXECUTE ON FUNCTION public.advance_game_turn_atomic(
  uuid, integer, text, numeric, integer, integer, numeric, numeric, numeric, numeric, numeric,
  integer, numeric, numeric, integer, integer, uuid, uuid, text
) TO service_role;
