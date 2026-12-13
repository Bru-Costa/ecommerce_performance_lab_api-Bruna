import http from 'k6/http';
import { check } from 'k6';
import {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  ARRIVAL_RATE,
  BASE_URL,
  HOLD_DURATION,
  LOAD_ENABLED,
  MAX_ARRIVAL_VUS,
  MAX_VUS,
  OPEN_DURATION,
  OPEN_START_TIME,
  PRE_ALLOCATED_VUS,
  RAMP_DOWN_DURATION,
  RAMP_UP_DURATION,
  RATE_TIME_UNIT,
  SLO_AVG_MS,
  SLO_ERROR_RATE,
  STRESS_DURATION_SECONDS,
  STRESS_ENABLED,
  STRESS_GAP_SECONDS,
  STRESS_MAX_VUS,
  STRESS_ORDER_RATE,
  STRESS_RATE,
  STRESS_START_SECONDS,
} from './config/env.js';
import { browseProducts } from './scenarios/browseProducts.js';
import { purchaseFlow } from './scenarios/purchaseFlow.js';
import {
  createStressSessions,
  stressOrdersCreate,
  stressOrdersList,
  stressProducts,
  stressSearch,
} from './scenarios/stressEndpoints.js';
import { availableProducts } from './utils/metrics.js';

const scenarios = {};
const thresholds = {};

if (LOAD_ENABLED) {
  // Modelo FECHADO: número de usuários virtuais controlado pelos stages.
  scenarios.closed_model = {
    executor: 'ramping-vus',
    exec: 'purchaseFlow',
    startVUs: 1,
    stages: [
      { duration: RAMP_UP_DURATION, target: MAX_VUS },
      { duration: HOLD_DURATION, target: MAX_VUS },
      { duration: RAMP_DOWN_DURATION, target: 0 },
    ],
    gracefulRampDown: '10s',
  };

  // Modelo ABERTO: taxa de chegada (throughput) fixa, independente dos VUs.
  scenarios.open_model = {
    executor: 'constant-arrival-rate',
    startTime: OPEN_START_TIME,
    exec: 'browseProducts',
    rate: ARRIVAL_RATE,
    timeUnit: RATE_TIME_UNIT,
    duration: OPEN_DURATION,
    preAllocatedVUs: PRE_ALLOCATED_VUS,
    maxVUs: MAX_ARRIVAL_VUS,
  };

  for (const scenario of ['closed_model', 'open_model']) {
    thresholds[`http_req_duration{scenario:${scenario}}`] = [`avg<${SLO_AVG_MS}`, 'p(95)<2000'];
    thresholds[`http_req_failed{scenario:${scenario}}`] = [`rate<${SLO_ERROR_RATE}`];
  }
  Object.assign(thresholds, {
    products_consulted: ['count>0'],
    orders_created: ['count>0'],
    order_success_rate: ['rate>0.90'],
    purchase_flow_duration: ['p(95)<2000'],
    checkout_duration: ['p(95)<2000'],
    available_products: ['value>0'],
  });
}

if (STRESS_ENABLED) {
  // Um cenário (taxa constante) por endpoint degradado, executados em
  // sequência com uma folga entre eles para a janela de 1s da API esvaziar.
  // `vusNeeded` estima a concorrência: taxa x latência esperada sob degradação.
  const stressScenarios = [
    { name: 'stress_products', exec: 'stressProducts', rate: STRESS_RATE, vusNeeded: STRESS_RATE },
    { name: 'stress_search', exec: 'stressSearch', rate: STRESS_RATE, vusNeeded: STRESS_RATE * 3 },
    { name: 'stress_orders_list', exec: 'stressOrdersList', rate: STRESS_RATE, vusNeeded: 20 },
    { name: 'stress_orders_create', exec: 'stressOrdersCreate', rate: STRESS_ORDER_RATE, vusNeeded: 20 },
  ];

  stressScenarios.forEach((scenario, position) => {
    scenarios[scenario.name] = {
      executor: 'constant-arrival-rate',
      exec: scenario.exec,
      startTime: `${STRESS_START_SECONDS + position * (STRESS_DURATION_SECONDS + STRESS_GAP_SECONDS)}s`,
      rate: scenario.rate,
      timeUnit: '1s',
      duration: `${STRESS_DURATION_SECONDS}s`,
      preAllocatedVUs: Math.min(scenario.vusNeeded, STRESS_MAX_VUS),
      maxVUs: STRESS_MAX_VUS,
    };
  });

  // SLO por endpoint: latência média e taxa de erros da API.
  thresholds['http_req_duration{scenario:stress_products,endpoint:GET /products}'] = [`avg<${SLO_AVG_MS}`];
  thresholds['http_req_failed{scenario:stress_products,endpoint:GET /products}'] = [`rate<${SLO_ERROR_RATE}`];
  thresholds['http_req_duration{scenario:stress_search,endpoint:GET /search/products}'] = [`avg<${SLO_AVG_MS}`];
  thresholds['http_req_failed{scenario:stress_search,endpoint:GET /search/products}'] = [`rate<${SLO_ERROR_RATE}`];
  thresholds['http_req_duration{scenario:stress_orders_list,endpoint:GET /orders}'] = [`avg<${SLO_AVG_MS}`];
  thresholds['http_req_failed{scenario:stress_orders_list,endpoint:GET /orders}'] = [`rate<${SLO_ERROR_RATE}`];
  thresholds['http_req_duration{scenario:stress_orders_create,endpoint:POST /orders}'] = [`avg<${SLO_AVG_MS}`];
  thresholds['http_req_failed{scenario:stress_orders_create,endpoint:POST /orders}'] = [`rate<${SLO_ERROR_RATE}`];
  // Quantidade de respostas 5xx (503) geradas pela aplicação.
  thresholds['server_errors{scenario:stress_orders_list,endpoint:GET /orders}'] = ['count==0'];
  thresholds['server_errors{scenario:stress_orders_create,endpoint:POST /orders}'] = ['count==0'];
}

export const options = { scenarios, thresholds };

export function setup() {
  const loginResponse = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (!check(loginResponse, { 'setup: autenticação administrativa HTTP 200': (res) => res.status === 200 })) {
    throw new Error(`setup() falhou ao autenticar o administrador: HTTP ${loginResponse.status}`);
  }

  const adminToken = loginResponse.json('token');
  if (!adminToken) {
    throw new Error('setup() não recebeu o JWT administrativo.');
  }

  const profileResponse = http.get(`${BASE_URL}/users/me`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  if (!check(profileResponse, { 'setup: JWT autoriza rota protegida': (res) => res.status === 200 })) {
    throw new Error(`setup() falhou ao validar o JWT: HTTP ${profileResponse.status}`);
  }

  const productsResponse = http.get(`${BASE_URL}/products?page=1&limit=100`);
  if (!check(productsResponse, { 'setup: produtos disponíveis HTTP 200': (res) => res.status === 200 })) {
    throw new Error(`setup() falhou ao carregar produtos: HTTP ${productsResponse.status}`);
  }

  const products = productsResponse.json('items');
  if (!Array.isArray(products) || products.length === 0) {
    throw new Error('setup() não encontrou produtos para executar os cenários.');
  }

  availableProducts.add(productsResponse.json('total'));
  return {
    productIds: products.map((product) => product.id),
    stressSessions: STRESS_ENABLED ? createStressSessions() : [],
  };
}

export {
  browseProducts,
  purchaseFlow,
  stressOrdersCreate,
  stressOrdersList,
  stressProducts,
  stressSearch,
};
