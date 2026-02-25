-- Authentication is handled by Supabase Auth (auth.users)
CREATE TABLE IF NOT EXISTS public.games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'won', 'lost')),
  current_quarter integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.game_turns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid REFERENCES public.games(id) ON DELETE CASCADE,
  quarter integer NOT NULL,
  
  -- State at end of quarter
  cash numeric NOT NULL,
  engineers integer NOT NULL,
  sales_staff integer NOT NULL,
  quality numeric NOT NULL,
  
  -- Quarter results
  revenue numeric NOT NULL DEFAULT 0,
  net_income numeric NOT NULL DEFAULT 0,
  
  -- Decisions that led to this state
  price numeric,
  salary_pct numeric,
  new_engineers integer,
  new_sales integer,
  
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(game_id, quarter)
);

-- RLS Policies
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_turns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only see their own games" ON public.games
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can only see turns for their games" ON public.game_turns
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.games WHERE id = game_turns.game_id AND user_id = auth.uid())
  );
