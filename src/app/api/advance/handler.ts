import { createClient } from '@/lib/supabase/server';
import { simulateQuarter } from '@/lib/gameEngine';
import { z } from 'zod';

const decisionsSchema = z
  .object({
    price: z.number().min(0),
    new_engineers: z.number().int().min(0),
    new_sales_staff: z.number().int().min(0),
    salary_pct: z.number().min(0),
  })
  .strict();

const advanceRequestSchema = z
  .object({
    gameId: z.uuid(),
    decisions: decisionsSchema,
    requestId: z.uuid().optional(),
  })
  .strict();

type SupabaseQuery = {
  select: (columns?: string) => SupabaseQuery;
  eq: (column: string, value: unknown) => SupabaseQuery;
  single: () => Promise<{ data: unknown; error: unknown | null }>;
};

type SupabaseRpcError = {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
};

type SupabaseLike = {
  auth: { getUser: () => Promise<{ data: { user: { id: string } | null }; error: unknown | null }> };
  from: (table: string) => SupabaseQuery;
  rpc: (
    fn: string,
    params: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: SupabaseRpcError | null }>;
};

export type AdvanceHandlerDeps = {
  createSupabaseClient?: () => SupabaseLike;
};

type AtomicRpcPayload = {
  game: {
    id: string;
    user_id: string;
    current_quarter: number;
    status: 'active' | 'won' | 'lost';
  };
  turn: {
    id: string;
    game_id: string;
    quarter: number;
    cash: number;
    engineers: number;
    sales_staff: number;
    quality: number;
    revenue: number;
    net_income: number;
    total_payroll: number;
    new_hire_cost: number;
    units_sold: number;
    price: number | null;
    salary_pct: number | null;
    new_engineers: number | null;
    new_sales: number | null;
    request_id: string | null;
    actor_user_id: string | null;
    request_source: string | null;
  };
  replayed: boolean;
};

const jsonResponse = (body: unknown, status: number) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });

const ensureJsonPost = (request: Request): Response | null => {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.startsWith('application/json')) {
    return jsonResponse({ error: 'Unsupported Media Type: expected application/json' }, 415);
  }

  return null;
};

const parseJsonBody = async (request: Request): Promise<unknown | Response> => {
  try {
    return await request.json();
  } catch {
    return jsonResponse({ error: 'Malformed JSON body' }, 400);
  }
};

const parseIdempotencyKeyHeader = (request: Request) => {
  const value = request.headers.get('x-idempotency-key');
  if (!value) {
    return { ok: true as const, value: null as string | null };
  }

  const parsed = z.uuid().safeParse(value);
  if (!parsed.success) {
    return { ok: false as const };
  }

  return { ok: true as const, value: parsed.data };
};

const mapRpcError = (error: SupabaseRpcError | null): { status: number; code: string; message: string } => {
  const normalized = `${error?.message ?? error?.code ?? ''}`.trim().toUpperCase();

  switch (normalized) {
    case 'GAME_NOT_FOUND':
      return { status: 404, code: 'GAME_NOT_FOUND', message: 'Game not found' };
    case 'INVALID_STATE':
      return { status: 400, code: 'INVALID_STATE', message: 'Invalid game state transition' };
    case 'QUARTER_CONFLICT':
      return { status: 409, code: 'QUARTER_CONFLICT', message: 'Conflict: Game state already advanced' };
    case 'DUPLICATE_REQUEST':
      return { status: 409, code: 'DUPLICATE_REQUEST', message: 'Duplicate request id for a different turn' };
    default:
      return { status: 500, code: 'PERSISTENCE_ERROR', message: 'Failed to persist game turn' };
  }
};

const coerceNumber = (value: unknown, fallback: number) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export async function handleAdvancePost(request: Request, deps: AdvanceHandlerDeps = {}) {
  const requestError = ensureJsonPost(request);
  if (requestError) {
    return requestError;
  }

  const parsedBody = await parseJsonBody(request);
  if (parsedBody instanceof Response) {
    return parsedBody;
  }

  const payload = advanceRequestSchema.safeParse(parsedBody);
  if (!payload.success) {
    return jsonResponse(
      {
        error: 'Invalid parameters',
        details: payload.error.issues,
      },
      400,
    );
  }

  const headerRequestId = parseIdempotencyKeyHeader(request);
  if (!headerRequestId.ok) {
    return jsonResponse(
      {
        error: 'Invalid parameters',
        details: [{ path: ['x-idempotency-key'], message: 'x-idempotency-key must be a UUID' }],
      },
      400,
    );
  }

  const supabase = (deps.createSupabaseClient ?? (createClient as unknown as () => SupabaseLike))();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const { gameId, decisions } = payload.data;
  const requestId = payload.data.requestId ?? headerRequestId.value ?? crypto.randomUUID();

  const { data: game, error: gameError } = await supabase
    .from('games')
    .select('*')
    .eq('id', gameId)
    .eq('user_id', user.id)
    .single();

  const typedGame = game as {
    id: string;
    user_id: string;
    current_quarter: number;
    status: 'active' | 'won' | 'lost';
  } | null;

  if (gameError || !typedGame) {
    return jsonResponse({ error: 'Game not found' }, 404);
  }

  if (typedGame.status !== 'active') {
    return jsonResponse({ error: 'Game is already over' }, 400);
  }

  const { data: latestTurn, error: turnError } = await supabase
    .from('game_turns')
    .select('*')
    .eq('game_id', gameId)
    .eq('quarter', typedGame.current_quarter)
    .single();

  const typedLatestTurn = latestTurn as {
    cash: number;
    engineers: number;
    sales_staff: number;
    quality: number;
  } | null;

  if (turnError || !typedLatestTurn) {
    return jsonResponse({ error: 'Failed to find game state' }, 500);
  }

  const { nextState, results } = simulateQuarter(
    {
      cash: typedLatestTurn.cash,
      engineers: typedLatestTurn.engineers,
      sales_staff: typedLatestTurn.sales_staff,
      quality: typedLatestTurn.quality,
    },
    decisions,
  );

  const nextQuarter = typedGame.current_quarter + 1;

  let status: 'active' | 'won' | 'lost' = 'active';
  if (nextState.cash <= 0) {
    status = 'lost';
  } else if (nextQuarter >= 40) {
    status = 'won';
  }

  const sourcePath = (() => {
    try {
      return new URL(request.url).pathname.slice(0, 64) || '/api/advance';
    } catch {
      return '/api/advance';
    }
  })();

  const { data: persisted, error: rpcError } = await supabase.rpc('advance_game_turn_atomic', {
    p_game_id: gameId,
    p_expected_quarter: typedGame.current_quarter,
    p_status: status,
    p_cash: nextState.cash,
    p_engineers: nextState.engineers,
    p_sales_staff: nextState.sales_staff,
    p_quality: nextState.quality,
    p_revenue: results.revenue,
    p_net_income: results.net_income,
    p_total_payroll: results.total_payroll,
    p_new_hire_cost: results.new_hire_cost,
    p_units_sold: results.units_sold,
    p_price: decisions.price,
    p_salary_pct: decisions.salary_pct,
    p_new_engineers: decisions.new_engineers,
    p_new_sales: decisions.new_sales_staff,
    p_request_id: requestId,
    p_actor_user_id: user.id,
    p_request_source: sourcePath,
  });

  if (rpcError) {
    const mappedError = mapRpcError(rpcError);
    return jsonResponse({ error: mappedError.message, code: mappedError.code }, mappedError.status);
  }

  const rpcPayload = persisted as AtomicRpcPayload | null;
  if (!rpcPayload?.game || !rpcPayload?.turn) {
    return jsonResponse({ error: 'Failed to persist game turn', code: 'PERSISTENCE_ERROR' }, 500);
  }

  const persistedResults = {
    revenue: coerceNumber(rpcPayload.turn.revenue, results.revenue),
    net_income: coerceNumber(rpcPayload.turn.net_income, results.net_income),
    total_payroll: coerceNumber(rpcPayload.turn.total_payroll, results.total_payroll),
    new_hire_cost: coerceNumber(rpcPayload.turn.new_hire_cost, results.new_hire_cost),
    units_sold: coerceNumber(rpcPayload.turn.units_sold, results.units_sold),
  };

  return jsonResponse(
    {
      game: rpcPayload.game,
      turn: rpcPayload.turn,
      results: persistedResults,
      replayed: rpcPayload.replayed,
      requestId,
    },
    200,
  );
}
