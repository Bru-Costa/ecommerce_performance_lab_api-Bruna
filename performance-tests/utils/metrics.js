import { Counter, Gauge, Rate, Trend } from 'k6/metrics';

export const productsConsulted = new Counter('products_consulted');
export const ordersCreated = new Counter('orders_created');
export const orderSuccessRate = new Rate('order_success_rate');
export const purchaseFlowDuration = new Trend('purchase_flow_duration', true);
export const checkoutDuration = new Trend('checkout_duration', true);
export const availableProducts = new Gauge('available_products');

// Respostas 5xx da aplicação (ex.: 503), separadas por endpoint e status.
// Erros 4xx causados pelo próprio teste não entram aqui.
export const serverErrors = new Counter('server_errors');
