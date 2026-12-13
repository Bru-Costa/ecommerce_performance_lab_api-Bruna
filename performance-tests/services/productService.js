import http from 'k6/http';
import { BASE_URL } from '../config/env.js';
import { productsConsulted } from '../utils/metrics.js';
import { ENDPOINTS, observe, tagged } from '../utils/tags.js';

// `countConsulted: false` é usado pelos cenários de estresse para não misturar
// o volume de requests deles com a métrica de negócio products_consulted.
function record(response, endpoint, countConsulted) {
  observe(response, endpoint);
  if (countConsulted && response.status >= 200 && response.status < 300) {
    productsConsulted.add(1);
  }
  return response;
}

export function listProducts(params, { countConsulted = true } = {}) {
  return record(
    http.get(`${BASE_URL}/products?${params}`, { tags: tagged(ENDPOINTS.productsList) }),
    ENDPOINTS.productsList,
    countConsulted,
  );
}

export function getProduct(productId) {
  return record(
    http.get(`${BASE_URL}/products/${productId}`, { tags: tagged(ENDPOINTS.productDetail) }),
    ENDPOINTS.productDetail,
    true,
  );
}

export function getStock(productId) {
  return record(
    http.get(`${BASE_URL}/products/${productId}/stock`, { tags: tagged(ENDPOINTS.productStock) }),
    ENDPOINTS.productStock,
    true,
  );
}

export function searchProducts(term, { countConsulted = true } = {}) {
  return record(
    http.get(`${BASE_URL}/search/products?q=${encodeURIComponent(term)}`, {
      tags: tagged(ENDPOINTS.search),
    }),
    ENDPOINTS.search,
    countConsulted,
  );
}
