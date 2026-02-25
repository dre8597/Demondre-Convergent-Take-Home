import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { simulateQuarter } from '@/lib/gameEngine';
import { z } from 'zod';

const decisionsSchema = z.object({
  price: z.number().min(0),
  new_engineers: z.number().int().min(0),
  new_sales_staff: z.number().int().min(0),
  salary_pct: z.number().min(0)
});

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const { gameId, decisions } = body;

  if (!gameId || !decisions) {
    return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
  }

  const parseResult = decisionsSchema.safeParse(decisions);
  if (!parseResult.success) {
    return NextResponse.json({ error: 'Invalid parameters', details: parseResult.error.issues }, { status: 400 });
  }

  // Fetch current game state
  const { data: game, error: gameError } = await supabase
    .from('games')
    .select('*')
    .eq('id', gameId)
    .eq('user_id', user.id)
    .single();

  if (gameError || !game) {
    return NextResponse.json({ error: 'Game not found' }, { status: 404 });
  }

  if (game.status !== 'active') {
    return NextResponse.json({ error: 'Game is already over' }, { status: 400 });
  }

  // Fetch latest turn
  const { data: latestTurn, error: turnError } = await supabase
    .from('game_turns')
    .select('*')
    .eq('game_id', gameId)
    .eq('quarter', game.current_quarter)
    .single();

  if (turnError || !latestTurn) {
    return NextResponse.json({ error: 'Failed to find game state' }, { status: 500 });
  }

  const { nextState, results } = simulateQuarter(
    {
      cash: latestTurn.cash,
      engineers: latestTurn.engineers,
      sales_staff: latestTurn.sales_staff,
      quality: latestTurn.quality
    },
    parseResult.data
  );

  const nextQuarter = game.current_quarter + 1;
  
  // Check Win/Loss
  let status = 'active';
  if (nextState.cash <= 0) {
    status = 'lost';
  } else if (nextQuarter >= 40) {
    status = 'won';
  }

  // Transaction-like approach or parallel inserts
  // 1. Update Game
  const { error: updateError, data: updateData } = await supabase
    .from('games')
    .update({ 
      current_quarter: nextQuarter,
      status 
    })
    .eq('id', gameId)
    .eq('current_quarter', game.current_quarter)
    .select()
    .single();

  if (updateError || !updateData) {
    return NextResponse.json({ error: 'Conflict: Game state already advanced' }, { status: 409 });
  }

  // 2. Insert Turn
  const { data: newTurn, error: insertError } = await supabase
    .from('game_turns')
    .insert({
      game_id: gameId,
      quarter: nextQuarter,
      cash: nextState.cash,
      engineers: nextState.engineers,
      sales_staff: nextState.sales_staff,
      quality: nextState.quality,
      revenue: results.revenue,
      net_income: results.net_income,
      price: parseResult.data.price,
      salary_pct: parseResult.data.salary_pct,
      new_engineers: parseResult.data.new_engineers,
      new_sales: parseResult.data.new_sales_staff
    })
    .select()
    .single();

  if (insertError) {
    return NextResponse.json({ error: 'Failed to record turn' }, { status: 500 });
  }

  return NextResponse.json({ game: { ...game, current_quarter: nextQuarter, status }, turn: newTurn, results });
}
