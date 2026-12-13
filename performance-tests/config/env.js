function positiveNumber(name, fallback) {
  const value = Number(__ENV[name] || fallback);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} deve ser um número maior que zero.`);
  }
  return value;
}

function positiveInteger(name, fallback) {
  const value = positiveNumber(name, fallback);
  if (!Number.isInteger(value)) {
    throw new Error(`${name} deve ser um número inteiro maior que zero.`);
  }
  return value;
}

// ---------------------------------------------------------------- API
export const BASE_URL = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
export const ADMIN_EMAIL = __ENV.ADMIN_EMAIL || 'admin@ecommerce.local';
export const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD || '123456';
export const USER_PASSWORD = __ENV.USER_PASSWORD || 'PerfUser123!';

// ------------------------------------------------- Seleção de cenários
// load   -> modelo fechado (compra) + modelo aberto (navegação)
// stress -> um cenário de taxa constante para cada endpoint degradado
// all    -> load seguido de stress (padrão)
export const SCENARIO = (__ENV.SCENARIO || 'all').toLowerCase();
if (!['load', 'stress', 'all'].includes(SCENARIO)) {
  throw new Error("SCENARIO deve ser 'load', 'stress' ou 'all'.");
}
export const LOAD_ENABLED = SCENARIO === 'load' || SCENARIO === 'all';
export const STRESS_ENABLED = SCENARIO === 'stress' || SCENARIO === 'all';

// ------------------------------------------------ Metas (SLO da API)
export const SLO_AVG_MS = positiveNumber('SLO_AVG_MS', 400);
export const SLO_ERROR_RATE = positiveNumber('SLO_ERROR_RATE', 0.01);

// ------------------------------------------- Carga: modelo fechado/aberto
export const THINK_TIME_SECONDS = positiveNumber('THINK_TIME_SECONDS', 1);
export const MAX_VUS = positiveInteger('MAX_VUS', 5);
export const ARRIVAL_RATE = positiveInteger('ARRIVAL_RATE', 1);
export const PRE_ALLOCATED_VUS = positiveInteger('PRE_ALLOCATED_VUS', 2);
export const MAX_ARRIVAL_VUS = positiveInteger('MAX_ARRIVAL_VUS', 6);
export const RATE_TIME_UNIT = __ENV.RATE_TIME_UNIT || '2s';

export const RAMP_UP_DURATION = __ENV.RAMP_UP_DURATION || '15s';
export const HOLD_DURATION = __ENV.HOLD_DURATION || '30s';
export const RAMP_DOWN_DURATION = __ENV.RAMP_DOWN_DURATION || '15s';
export const OPEN_START_TIME = __ENV.OPEN_START_TIME || '70s';
export const OPEN_DURATION = __ENV.OPEN_DURATION || '60s';

// --------------------------------------- Estresse dos endpoints degradados
// Taxas em requisições (iterações) por segundo. A API degrada acima de
// 10 req/s (POST /orders), 60 req/s (busca) e entre 30 e 100 req/s (listagem
// de produtos e GET /orders), contando todas as requisições do servidor.
export const STRESS_RATE = positiveInteger('STRESS_RATE', 80);
export const STRESS_ORDER_RATE = positiveInteger('STRESS_ORDER_RATE', 30);
export const STRESS_DURATION_SECONDS = positiveInteger('STRESS_DURATION_SECONDS', 15);
export const STRESS_GAP_SECONDS = positiveInteger('STRESS_GAP_SECONDS', 5);
export const STRESS_USERS = positiveInteger('STRESS_USERS', 40);
export const STRESS_MAX_VUS = positiveInteger('STRESS_MAX_VUS', 400);
// Com SCENARIO=all o estresse começa depois do modelo aberto (130s + folga).
export const STRESS_START_SECONDS = Number(
  __ENV.STRESS_START_SECONDS || (SCENARIO === 'all' ? 140 : 0),
);
