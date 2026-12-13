import exec from 'k6/execution';
import { sleep } from 'k6';
import {
  THINK_TIME_SECONDS,
} from '../config/env.js';
import { searchTerms } from '../data/sharedData.js';
import {
  getProduct,
  getStock,
  listProducts,
  searchProducts,
} from '../services/productService.js';
import { availableProducts } from '../utils/metrics.js';
import {
  validateNonEmptyItems,
  validateStatus,
} from '../utils/validations.js';

export function browseProducts(setupData) {
  const listing = listProducts('page=1&limit=100');
  const listingOk = validateStatus(listing, 200, 'Listagem de produtos');
  const listingHasItems = listingOk
    ? validateNonEmptyItems(listing, 'Listagem de produtos')
    : false;

  if (listingHasItems) {
    const items = listing.json('items');
    availableProducts.add(listing.json('total'));

    const selection = (exec.vu.idInTest + exec.vu.iterationInScenario) % items.length;
    const productId = items[selection].id;

    const product = getProduct(productId);
    validateStatus(product, 200, 'Consulta de produto');

    const stock = getStock(productId);
    validateStatus(stock, 200, 'Consulta de estoque');
  } else if (setupData.productIds.length === 0) {
    throw new Error('Nenhum produto foi carregado durante setup().');
  }

  const termIndex = exec.vu.iterationInScenario % searchTerms.length;
  const search = searchProducts(searchTerms[termIndex].term);
  validateStatus(search, 200, 'Busca com filtro');

  sleep(THINK_TIME_SECONDS);
}
