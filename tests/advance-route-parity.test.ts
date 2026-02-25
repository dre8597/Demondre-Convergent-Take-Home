import assert from 'node:assert/strict';
import test from 'node:test';

import { handleAdvancePost } from '../src/app/api/advance/handler';

type User = { id: string } | null;

type MockConfig = {
  user: User;
  gameFound?: boolean;
  gameQuarter?: number;
  rpcErrorCode?: 'GAME_NOT_FOUND' | 'INVALID_STATE' | 'QUARTER_CONFLICT' | 'DUPLICATE_REQUEST';
};

type PersistedTurn = {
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
  price: number;
  salary_pct: number;
  new_engineers: number;
  new_sales: number;
  request_id: string;
  actor_user_id: string;
  request_source: string;
};

const makeRequest = ({
  path,
  body,
  headers,
}: {
  path: '/api/advance' | '/advance';
  body: string;
  headers: Record<string, string>;
}) => {
  return new Request(`http://localhost:3005${path}`, {
    method: 'POST',
    headers,
    body,
  });
};

const createSupabaseMock = ({
  user,
  gameFound = false,
  gameQuarter = 0,
  rpcErrorCode,
}: MockConfig) => {
  const game = {
    id: '9cd90a99-4b5d-4050-b6a2-f4e7f65ff4cf',
    user_id: '7e4ea5db-bca4-4b9e-8f2f-d55f98e4ec1d',
    current_quarter: gameQuarter,
    status: 'active' as const,
  };

  const initialTurn = {
    cash: 1_000_000,
    engineers: 2,
    sales_staff: 1,
    quality: 1,
  };

  const seenRequestIds = new Map<string, PersistedTurn>();

  const latestState: {
    table: string | null;
    operation: 'select' | null;
  } = {
    table: null,
    operation: null,
  };

  const queryBuilder = {
    select() {
      latestState.operation = 'select';
      return queryBuilder;
    },
    eq() {
      return queryBuilder;
    },
    async single(): Promise<{ data: unknown; error: unknown }> {
      if (latestState.table === 'games' && latestState.operation === 'select') {
        if (!gameFound) {
          return { data: null, error: { message: 'not found' } };
        }
        return { data: game, error: null };
      }

      if (latestState.table === 'game_turns' && latestState.operation === 'select') {
        return { data: initialTurn, error: null };
      }

      return { data: null, error: { message: 'unexpected call' } };
    },
  };

  return {
    auth: {
      async getUser() {
        return {
          data: { user },
          error: user ? null : { message: 'unauthorized' },
        };
      },
    },
    from(table: string) {
      latestState.table = table;
      latestState.operation = null;
      return queryBuilder;
    },
    async rpc(fn: string, params: Record<string, unknown>) {
      if (fn !== 'advance_game_turn_atomic') {
        return { data: null, error: { message: 'INVALID_STATE' } };
      }

      if (rpcErrorCode) {
        return { data: null, error: { message: rpcErrorCode } };
      }

      const requestId = String(params.p_request_id);
      const expectedQuarter = Number(params.p_expected_quarter);

      const existing = seenRequestIds.get(requestId);
      if (existing) {
        return {
          data: {
            game: {
              ...game,
              current_quarter: existing.quarter,
              status: params.p_status,
            },
            turn: existing,
            replayed: true,
          },
          error: null,
        };
      }

      const turn: PersistedTurn = {
        id: `turn-${seenRequestIds.size + 1}`,
        game_id: String(params.p_game_id),
        quarter: expectedQuarter + 1,
        cash: Number(params.p_cash),
        engineers: Number(params.p_engineers),
        sales_staff: Number(params.p_sales_staff),
        quality: Number(params.p_quality),
        revenue: Number(params.p_revenue),
        net_income: Number(params.p_net_income),
        total_payroll: Number(params.p_total_payroll),
        new_hire_cost: Number(params.p_new_hire_cost),
        units_sold: Number(params.p_units_sold),
        price: Number(params.p_price),
        salary_pct: Number(params.p_salary_pct),
        new_engineers: Number(params.p_new_engineers),
        new_sales: Number(params.p_new_sales),
        request_id: requestId,
        actor_user_id: String(params.p_actor_user_id),
        request_source: String(params.p_request_source),
      };

      seenRequestIds.set(requestId, turn);

      return {
        data: {
          game: {
            ...game,
            current_quarter: expectedQuarter + 1,
            status: params.p_status,
          },
          turn,
          replayed: false,
        },
        error: null,
      };
    },
  };
};

const callBothRoutes = async ({
  body,
  headers,
  user,
  gameFound,
  rpcErrorCode,
}: {
  body: string;
  headers: Record<string, string>;
  user: User;
  gameFound?: boolean;
  rpcErrorCode?: MockConfig['rpcErrorCode'];
}) => {
  const createSupabaseClient = () => createSupabaseMock({ user, gameFound, rpcErrorCode });

  const [apiResponse, aliasResponse] = await Promise.all([
    handleAdvancePost(makeRequest({ path: '/api/advance', body, headers }), { createSupabaseClient }),
    handleAdvancePost(makeRequest({ path: '/advance', body, headers }), { createSupabaseClient }),
  ]);

  const [apiBody, aliasBody] = await Promise.all([apiResponse.json(), aliasResponse.json()]);

  return {
    apiResponse,
    aliasResponse,
    apiBody,
    aliasBody,
  };
};

const validPayload = JSON.stringify({
  gameId: '9cd90a99-4b5d-4050-b6a2-f4e7f65ff4cf',
  decisions: {
    price: 100,
    new_engineers: 1,
    new_sales_staff: 1,
    salary_pct: 5,
  },
});

test('unauthenticated denial parity', async () => {
  const result = await callBothRoutes({
    body: validPayload,
    headers: { 'content-type': 'application/json' },
    user: null,
  });

  assert.equal(result.apiResponse.status, 401);
  assert.equal(result.aliasResponse.status, 401);
  assert.equal(result.apiBody.error, 'Unauthorized');
  assert.equal(result.aliasBody.error, 'Unauthorized');
});

test('malformed JSON parity', async () => {
  const result = await callBothRoutes({
    body: '{ bad json',
    headers: { 'content-type': 'application/json' },
    user: null,
  });

  assert.equal(result.apiResponse.status, 400);
  assert.equal(result.aliasResponse.status, 400);
  assert.equal(result.apiBody.error, 'Malformed JSON body');
  assert.equal(result.aliasBody.error, 'Malformed JSON body');
});

test('wrong content-type parity', async () => {
  const result = await callBothRoutes({
    body: validPayload,
    headers: { 'content-type': 'text/plain' },
    user: null,
  });

  assert.equal(result.apiResponse.status, 415);
  assert.equal(result.aliasResponse.status, 415);
  assert.equal(result.apiBody.error, 'Unsupported Media Type: expected application/json');
  assert.equal(result.aliasBody.error, 'Unsupported Media Type: expected application/json');
});

test('unknown-field rejection parity', async () => {
  const payloadWithUnknownField = JSON.stringify({
    gameId: '9cd90a99-4b5d-4050-b6a2-f4e7f65ff4cf',
    decisions: {
      price: 100,
      new_engineers: 1,
      new_sales_staff: 1,
      salary_pct: 5,
      hack: true,
    },
  });

  const result = await callBothRoutes({
    body: payloadWithUnknownField,
    headers: { 'content-type': 'application/json' },
    user: null,
  });

  assert.equal(result.apiResponse.status, 400);
  assert.equal(result.aliasResponse.status, 400);
  assert.equal(result.apiBody.error, 'Invalid parameters');
  assert.equal(result.aliasBody.error, 'Invalid parameters');
  assert.ok(Array.isArray(result.apiBody.details));
  assert.ok(Array.isArray(result.aliasBody.details));
});

test('success-path equivalence', async () => {
  const result = await callBothRoutes({
    body: validPayload,
    headers: { 'content-type': 'application/json' },
    user: { id: '7e4ea5db-bca4-4b9e-8f2f-d55f98e4ec1d' },
    gameFound: true,
  });

  assert.equal(result.apiResponse.status, 200);
  assert.equal(result.aliasResponse.status, 200);

  assert.equal(result.apiBody.game.current_quarter, 1);
  assert.equal(result.aliasBody.game.current_quarter, 1);
  assert.equal(result.apiBody.game.status, result.aliasBody.game.status);

  assert.equal(typeof result.apiBody.results.net_income, 'number');
  assert.equal(typeof result.aliasBody.results.net_income, 'number');
  assert.equal(result.apiBody.replayed, false);
  assert.equal(result.aliasBody.replayed, false);
  assert.equal(typeof result.apiBody.requestId, 'string');
});

test('rpc conflict mapping parity', async () => {
  const result = await callBothRoutes({
    body: validPayload,
    headers: { 'content-type': 'application/json' },
    user: { id: '7e4ea5db-bca4-4b9e-8f2f-d55f98e4ec1d' },
    gameFound: true,
    rpcErrorCode: 'QUARTER_CONFLICT',
  });

  assert.equal(result.apiResponse.status, 409);
  assert.equal(result.aliasResponse.status, 409);
  assert.equal(result.apiBody.code, 'QUARTER_CONFLICT');
  assert.equal(result.aliasBody.code, 'QUARTER_CONFLICT');
  assert.equal(result.apiBody.error, 'Conflict: Game state already advanced');
  assert.equal(result.aliasBody.error, 'Conflict: Game state already advanced');
});

test('idempotent retry with same requestId replays instead of advancing twice', async () => {
  const sharedMock = createSupabaseMock({
    user: { id: '7e4ea5db-bca4-4b9e-8f2f-d55f98e4ec1d' },
    gameFound: true,
  });

  const fixedRequestId = 'f5f7cd45-c5fe-4dfb-8838-3527d17e9ba1';
  const payload = JSON.stringify({
    gameId: '9cd90a99-4b5d-4050-b6a2-f4e7f65ff4cf',
    requestId: fixedRequestId,
    decisions: {
      price: 100,
      new_engineers: 1,
      new_sales_staff: 1,
      salary_pct: 5,
    },
  });

  const createSupabaseClient = () => sharedMock;

  const firstResponse = await handleAdvancePost(
    makeRequest({
      path: '/api/advance',
      body: payload,
      headers: { 'content-type': 'application/json' },
    }),
    { createSupabaseClient },
  );

  const secondResponse = await handleAdvancePost(
    makeRequest({
      path: '/api/advance',
      body: payload,
      headers: { 'content-type': 'application/json' },
    }),
    { createSupabaseClient },
  );

  const firstBody = await firstResponse.json();
  const secondBody = await secondResponse.json();

  assert.equal(firstResponse.status, 200);
  assert.equal(secondResponse.status, 200);
  assert.equal(firstBody.replayed, false);
  assert.equal(secondBody.replayed, true);
  assert.equal(firstBody.turn.id, secondBody.turn.id);
  assert.equal(firstBody.turn.quarter, secondBody.turn.quarter);
  assert.equal(firstBody.requestId, fixedRequestId);
  assert.equal(secondBody.requestId, fixedRequestId);
});
