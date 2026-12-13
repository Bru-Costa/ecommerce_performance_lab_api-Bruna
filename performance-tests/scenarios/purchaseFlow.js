import exec from 'k6/execution';
import { check, sleep } from 'k6';
import {
  THINK_TIME_SECONDS,
  USER_PASSWORD,
} from '../config/env.js';
import { userProfiles } from '../data/sharedData.js';
import { login, registerUser } from '../services/authService.js';
import { addItem, getCart } from '../services/cartService.js';
import { createOrder, getOrder } from '../services/orderService.js';
import { getStock, listProducts } from '../services/productService.js';
import {
  orderSuccessRate,
  ordersCreated,
  purchaseFlowDuration,
  checkoutDuration,
} from '../utils/metrics.js';
import { generateUniqueUser } from '../utils/generators.js';
import { validateStatus } from '../utils/validations.js';

export function purchaseFlow(setupData) {
  const purchaseFlowStarted = Date.now();
  let succeeded = false;
  const profile = userProfiles[exec.vu.iterationInScenario % userProfiles.length];
  const identity = generateUniqueUser(profile);

  const registration = registerUser({
    name: identity.name,
    email: identity.email,
    username: identity.username,
    password: USER_PASSWORD,
  });

  if (!validateStatus(registration, 201, 'Cadastro de usuário')) {
    orderSuccessRate.add(false);
    sleep(THINK_TIME_SECONDS);
    return;
  }

  const authentication = login(identity.email, USER_PASSWORD);
  if (!validateStatus(authentication, 200, 'Login do usuário')) {
    orderSuccessRate.add(false);
    sleep(THINK_TIME_SECONDS);
    return;
  }

  const token = authentication.json('token');
  if (!token) {
    orderSuccessRate.add(false);
    sleep(THINK_TIME_SECONDS);
    return;
  }

  const listing = listProducts('page=1&limit=100');
  if (!validateStatus(listing, 200, 'Listagem para compra')) {
    orderSuccessRate.add(false);
    sleep(THINK_TIME_SECONDS);
    return;
  }

  const products = listing.json('items');
  if (!Array.isArray(products) || products.length === 0) {
    orderSuccessRate.add(false);
    sleep(THINK_TIME_SECONDS);
    return;
  }

  const productIndex = (exec.vu.idInTest + exec.vu.iterationInScenario) % products.length;
  const productId = products[productIndex].id;
  const productWasLoadedBySetup = check(productId, {
    'produto da listagem também foi carregado no setup': (id) => setupData.productIds.includes(id),
  });
  if (!productWasLoadedBySetup) {
    orderSuccessRate.add(false);
    sleep(THINK_TIME_SECONDS);
    return;
  }

  const stockResponse = getStock(productId);
  const stockCheck = validateStatus(stockResponse, 200, 'Consulta de estoque');
  const stock = stockCheck ? stockResponse.json('stock') : 0;

  if (!stockCheck || !Number.isInteger(stock) || stock < 1) {
    orderSuccessRate.add(false);
    sleep(THINK_TIME_SECONDS);
    return;
  }

  const addedItem = addItem(token, productId, 1);
  if (!validateStatus(addedItem, 201, 'Adição ao carrinho')) {
    orderSuccessRate.add(false);
    sleep(THINK_TIME_SECONDS);
    return;
  }

  const checkoutStarted = Date.now();
  const cart = getCart(token);
  const cartOk = validateStatus(cart, 200, 'Consulta ao carrinho');
  const cartContainsProduct = cartOk && cart.json('items').some(
    (item) => item.productId === productId,
  );
  if (!cartContainsProduct) {
    orderSuccessRate.add(false);
    sleep(THINK_TIME_SECONDS);
    return;
  }

  const order = createOrder(token);
  if (!validateStatus(order, 201, 'Criação de pedido')) {
    orderSuccessRate.add(false);
    sleep(THINK_TIME_SECONDS);
    return;
  }

  ordersCreated.add(1);
  checkoutDuration.add(Date.now() - checkoutStarted);
  const orderId = order.json('id');
  const lookup = getOrder(token, orderId);
  succeeded = validateStatus(lookup, 200, 'Consulta do pedido') &&
    lookup.json('id') === orderId;

  if (succeeded) {
    purchaseFlowDuration.add(Date.now() - purchaseFlowStarted);
  }
  orderSuccessRate.add(succeeded);
  sleep(THINK_TIME_SECONDS);
}
