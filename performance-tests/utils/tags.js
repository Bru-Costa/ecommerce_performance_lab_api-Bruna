import { serverErrors } from './metrics.js';

// Nome canônico de cada endpoint. Vira a tag `endpoint` das requisições, o que
// permite criar thresholds e analisar o dashboard endpoint por endpoint.
export const ENDPOINTS = {
  register: 'POST /auth/register',
  login: 'POST /auth/login',
  me: 'GET /users/me',
  productsList: 'GET /products',
  productDetail: 'GET /products/:id',
  productStock: 'GET /products/:id/stock',
  search: 'GET /search/products',
  cartAdd: 'POST /cart/items',
  cartGet: 'GET /cart',
  cartClear: 'DELETE /cart',
  ordersCreate: 'POST /orders',
  ordersList: 'GET /orders',
  orderDetail: 'GET /orders/:id',
};

export function tagged(endpoint) {
  // `name` agrupa URLs dinâmicas (/products/10, /orders/7) em uma única série.
  return { endpoint, name: endpoint };
}

export function observe(response, endpoint) {
  if (response.status >= 500) {
    serverErrors.add(1, { endpoint, status: String(response.status) });
  }
  return response;
}
