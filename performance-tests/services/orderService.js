import http from 'k6/http';
import { BASE_URL } from '../config/env.js';
import { ENDPOINTS, observe, tagged } from '../utils/tags.js';

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

export function createOrder(token) {
  return observe(
    http.post(`${BASE_URL}/orders`, null, {
      headers: bearer(token),
      tags: tagged(ENDPOINTS.ordersCreate),
    }),
    ENDPOINTS.ordersCreate,
  );
}

export function listOrders(token) {
  return observe(
    http.get(`${BASE_URL}/orders`, {
      headers: bearer(token),
      tags: tagged(ENDPOINTS.ordersList),
    }),
    ENDPOINTS.ordersList,
  );
}

export function getOrder(token, orderId) {
  return observe(
    http.get(`${BASE_URL}/orders/${orderId}`, {
      headers: bearer(token),
      tags: tagged(ENDPOINTS.orderDetail),
    }),
    ENDPOINTS.orderDetail,
  );
}
