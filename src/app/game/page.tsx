'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Dashboard from '@/components/Dashboard';
import DecisionPanel from '@/components/DecisionPanel';
import OfficeView from '@/components/OfficeView';
import { useRouter } from 'next/navigation';
import type { TurnData } from '@/components/Dashboard';
import type { DecisionsProps } from '@/components/DecisionPanel';

export default function GamePage() {
  const [game, setGame] = useState<{ id: string, status: string, current_quarter: number } | null>(null);
  const [turnHistory, setTurnHistory] = useState<TurnData[]>([]);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);
  const router = useRouter();


  useEffect(() => {
    loadGame();
  }, []);

  async function loadGame() {
    setLoading(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.push('/login');
      return;
    }

    // Try to find active or completed game
    let { data: currentGame } = await supabase
      .from('games')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (!currentGame) {
      // Create new game
      const { data: newGame, error } = await supabase
        .from('games')
        .insert({ user_id: user.id })
        .select()
        .single();
      
      if (!error && newGame) {
        // Create initial turn (Turn 0)
        await supabase.from('game_turns').insert({
          game_id: newGame.id,
          quarter: 0,
          cash: 1000000,
          engineers: 4,
          sales_staff: 2,
          quality: 50,
          revenue: 0,
          net_income: 0
        });
        currentGame = newGame;
      }
    }

    if (currentGame) {
      setGame(currentGame);
      const { data: history } = await supabase
        .from('game_turns')
        .select('*')
        .eq('game_id', currentGame.id)
        .order('quarter', { ascending: true });
      
      setTurnHistory(history || []);
    }
    
    setLoading(false);
  }

  async function resetGame() {
    setLoading(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    
    const { data: newGame } = await supabase
      .from('games')
      .insert({ user_id: user.id })
      .select()
      .single();

    if (newGame) {
      await supabase.from('game_turns').insert({
        game_id: newGame.id,
        quarter: 0,
        cash: 1000000,
        engineers: 4,
        sales_staff: 2,
        quality: 50,
        revenue: 0,
        net_income: 0
      });
      await loadGame();
    }
  }

  async function handleAdvance(decisions: DecisionsProps) {
    if (!game) return;
    setAdvancing(true);

    try {
      const res = await fetch('/api/advance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ gameId: game.id, decisions })
      });

      const d = await res.json();
      if (!res.ok) {
        alert('Error: ' + d.error);
        setAdvancing(false);
        return;
      }

      // Avoid refetching full history, update state directly
      setGame(d.game);
      setTurnHistory(prev => [...prev, d.turn]);
    } catch (e) {
      console.error(e);
      alert('Failed to advance turn');
    }
    setAdvancing(false);
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
  }

  if (loading) return <div className="p-8 text-center">Loading game...</div>;
  if (!game) return <div className="p-8 text-center text-red-500">Failed to load game.</div>;

  const isGameOver = game.status !== 'active';
  const latestTurn = turnHistory[turnHistory.length - 1];

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <header className="bg-white shadow-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Convergent Simulation</h1>
          <button onClick={handleLogout} className="text-slate-600 hover:text-slate-900 font-medium border border-slate-300 px-4 py-2 rounded-lg hover:bg-slate-50 transition-colors">Logout</button>
        </div>
      </header>
      
      <main className="max-w-7xl mx-auto px-4 py-8">
        {isGameOver && (
          <div className={`mb-8 p-6 rounded-xl shadow-sm text-center border ${game.status === 'won' ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-rose-50 text-rose-900 border-rose-200'}`}>
            <h2 className="text-3xl font-bold mb-2">{game.status === 'won' ? 'You Won!' : 'Game Over - You Lost'}</h2>
            <p className="text-lg">
              {game.status === 'won' 
                ? `Congratulations! You survived 10 years with $${latestTurn?.cash.toLocaleString()} in cash.` 
                : 'You ran out of cash. Try again!'}
            </p>
            <button 
              onClick={resetGame}
              className="mt-6 bg-slate-800 text-white px-8 py-3 rounded-lg font-bold shadow-sm hover:bg-slate-900 transition-colors"
            >
              Start New Game
            </button>
          </div>
        )}

        <Dashboard turnHistory={turnHistory} game={game} />
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <DecisionPanel onAdvance={handleAdvance} isAdvancing={advancing} isGameOver={isGameOver} />
          {latestTurn && (
            <OfficeView engineers={latestTurn.engineers} salesStaff={latestTurn.sales_staff} />
          )}
        </div>
      </main>
    </div>
  );
}
