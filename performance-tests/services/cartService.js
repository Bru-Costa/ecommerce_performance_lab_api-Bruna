import http from 'k6/http';
import { BASE_URL } from '../config/env.js';
import { ENDPOINTS, observe, tagged } from '../utils/tags.js';

function authHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export function addItem(token, productId, quantity) {
  return observe(
    http.post(`${BASE_URL}/cart/items`, JSON.stringify({ productId, quantity }), {
      headers: authHeaders(token),
      tags: tagged(ENDPOINTS.cartAdd),
    }),
    ENDPOINTS.cartAdd,
  );
}

export function getCart(token) {
  return observe(
    http.get(`${BASE_URL}/cart`, {
      headers: authHeaders(token),
      tags: tagged(ENDPOINTS.cartGet),
    }),
    ENDPOINTS.cartGet,
  );
}

export function clearCart(token) {
  return observe(
    http.del(`${BASE_URL}/cart`, null, {
      headers: authHeaders(token),
      tags: tagged(ENDPOINTS.cartClear),
    }),
    ENDPOINTS.cartClear,
  );
}
