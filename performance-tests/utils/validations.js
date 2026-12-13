import { check } from 'k6';
import { SLO_AVG_MS } from '../config/env.js';

export function validateStatus(response, expectedStatus, description) {
  return check(response, {
    [`${description}: HTTP ${expectedStatus}`]: (res) => res.status === expectedStatus,
  });
}

export function validateNonEmptyItems(response, description) {
  return check(response, {
    [`${description}: lista de itens presente`]: (res) => {
      const items = res.json('items');
      return Array.isArray(items) && items.length > 0;
    },
  });
}

// Usado nos cenários de estresse: confere o status esperado e a meta de
// latência (SLO) de cada request, gerando um check por endpoint.
export function validateEndpoint(response, endpoint, expectedStatus) {
  return check(response, {
    [`${endpoint}: HTTP ${expectedStatus}`]: (res) => res.status === expectedStatus,
    [`${endpoint}: duração <= ${SLO_AVG_MS} ms`]: (res) => res.timings.duration <= SLO_AVG_MS,
  });
}
