import exec from 'k6/execution';
import { check } from 'k6';
import { STRESS_USERS, USER_PASSWORD } from '../config/env.js';
import { searchTerms, userProfiles } from '../data/sharedData.js';
import { login, registerUser } from '../services/authService.js';
import { addItem, clearCart } from '../services/cartService.js';
import { createOrder, listOrders } from '../services/orderService.js';
import { listProducts, searchProducts } from '../services/productService.js';
import { generateSetupUser } from '../utils/generators.js';
import { ENDPOINTS } from '../utils/tags.js';
import { validateEndpoint, validateStatus } from '../utils/validations.js';

// Cada função abaixo é executada por um cenário próprio (taxa constante) e
// exercita UM endpoint com requisições válidas. Assim, qualquer erro 5xx ou
// lentidão observados vêm da aplicação, e não de um uso incorreto da API.

// Chamado pelo setup(): cria usuários únicos e devolve seus tokens.
export function createStressSessions() {
  const sessions = [];
  for (let index = 0; index < STRESS_USERS; index += 1) {
    const identity = generateSetupUser(userProfiles[index % userProfiles.length], index);
    const registration = registerUser({
      name: identity.name,
      email: identity.email,
      username: identity.username,
      password: USER_PASSWORD,
    });
    if (!validateStatus(registration, 201, 'setup: cadastro de usuário de estresse')) {
      throw new Error(`setup() falhou ao cadastrar usuário de estresse: HTTP ${registration.status}`);
    }

    const authentication = login(identity.email, USER_PASSWORD);
    if (!validateStatus(authentication, 200, 'setup: login de usuário de estresse')) {
      throw new Error(`setup() falhou no login do usuário de estresse: HTTP ${authentication.status}`);
    }
    sessions.push({ token: authentication.json('token') });
  }
  return sessions;
}

export function stressProducts() {
  const response = listProducts('page=1&limit=100', { countConsulted: false });
  validateEndpoint(response, ENDPOINTS.productsList, 200);
}

export function stressSearch() {
  const term = searchTerms[exec.scenario.iterationInTest % searchTerms.length].term;
  const response = searchProducts(term, { countConsulted: false });
  validateEndpoint(response, ENDPOINTS.search, 200);
}

export function stressOrdersList(setupData) {
  const session = setupData.stressSessions[exec.scenario.iterationInTest % setupData.stressSessions.length];
  const response = listOrders(session.token);
  validateEndpoint(response, ENDPOINTS.ordersList, 200);
}

export function stressOrdersCreate(setupData) {
  const iteration = exec.scenario.iterationInTest;
  const session = setupData.stressSessions[iteration % setupData.stressSessions.length];
  const productId = setupData.productIds[iteration % setupData.productIds.length];

  // Garante um carrinho válido (1 item) antes de cada pedido. Sem isso, a API
  // responderia 400 "Carrinho vazio" e o erro seria causado pelo teste.
  const cleared = clearCart(session.token);
  const added = addItem(session.token, productId, 1);
  const cartReady = check(added, {
    'preparo do pedido: carrinho com 1 item (HTTP 201)': (res) => res.status === 201,
  });
  if (!cleared || !cartReady) {
    return;
  }

  const response = createOrder(session.token);
  validateEndpoint(response, ENDPOINTS.ordersCreate, 201);
}
