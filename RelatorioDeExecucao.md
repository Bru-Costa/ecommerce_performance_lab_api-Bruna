# Relatório de Execução: Testes de Performance com k6

- **API testada:** E-commerce Performance Lab API (Node.js + Express, armazenamento em memória)
- **Ferramenta:** k6 v1.4.0, Node.js v22, API executada localmente em `http://localhost:3000`
- **Data da execução:** 13/12/2026
- **Dashboard da execução:** [`results/dashboard.html`](./results/dashboard.html)
- **Resumo textual do terminal:** [`results/resumo-execucao.txt`](./results/resumo-execucao.txt)

## 1. Objetivo e critério de avaliação

Provar, com um teste de carga, quais endpoints da API não cumprem o SLO definido para todas as rotas:

| Indicador | Meta (SLO) |
|---|---|
| Latência/duração média das requests | até **400 ms** |
| Taxa de erros da aplicação | até **1%** (erros causados pelo teste, como requisições inválidas, não contam) |

## 2. Como a evidência foi produzida

A execução usou o comando abaixo, na raiz do repositório, com a API recém-iniciada:

```bash
k6 run --out web-dashboard=export=results/dashboard.html performance-tests/main.js
```

O teste roda dois grupos de cenários em sequência (`SCENARIO=all`):

1. **Carga** (modelo fechado com 5 VUs + modelo aberto de 0,5 iteração/s): fluxo de compra e navegação, com think time de 1 s.
2. **Estresse** (modelo aberto, taxa constante), com **um cenário por endpoint**: `stress_products`, `stress_search`, `stress_orders_list` e `stress_orders_create`. Cada um aplica 80 req/s (30 req/s no `POST /orders`) durante 15 s, com 5 s de intervalo entre eles.

Para localizar o problema por endpoint, toda request recebe a tag `endpoint` e cada rota tem thresholds próprios de latência média (`avg<400`), taxa de falha (`rate<0.01`) e contagem de respostas 5xx (`server_errors`). Todas as requisições do estresse são válidas (token válido, carrinho com 1 item antes de cada pedido), portanto **qualquer erro 5xx ou lentidão observados vêm da aplicação**.

## 3. Resultado geral

![Latência média e taxa de erros por endpoint comparadas ao SLO](docs/evidencias/01-resumo-slo-por-endpoint.png)

| Endpoint | Requests | Duração média | p95 | Máx. | Erros | SLO de latência (≤ 400 ms) | SLO de erros (≤ 1%) |
|---|---:|---:|---:|---:|---:|:---:|:---:|
| `GET /products` | 1.201 | **767,64 ms** | 802,42 ms | 813,97 ms | 0% | **violado** | OK |
| `GET /search/products` | 1.201 | **1.904,94 ms** | 2.003,96 ms | 2.018,96 ms | 0% | **violado** | OK |
| `GET /orders` | 1.201 | 51,37 ms | 52,30 ms | 64,99 ms | **27,31%** (328 × HTTP 503) | OK | **violado** |
| `POST /orders` | 451 | 51,76 ms | 53,34 ms | 62,49 ms | **90,02%** (406 × HTTP 503) | OK | **violado** |

**Conclusão geral:** os quatro endpoints acima violam o SLO. Dois por latência (`GET /products` e `GET /search/products`) e dois por taxa de erros (`GET /orders` e `POST /orders`).

![Terminal: thresholds por endpoint](docs/evidencias/04-terminal-thresholds-por-endpoint.png)

![Terminal: métricas HTTP por endpoint](docs/evidencias/06-terminal-metricas-http.png)

## 4. Endpoints localizados

![Série temporal de cada endpoint durante o estresse](docs/evidencias/02-series-temporais-estresse.png)

### 4.1 `GET /search/products`: latência acima do SLO

**Request realizada** (cenário `stress_search`, 80 req/s, termos vindos de `data/searchTerms.json`):

```js
// performance-tests/services/productService.js
http.get(`${BASE_URL}/search/products?q=${encodeURIComponent(term)}`, {
  tags: { endpoint: 'GET /search/products', name: 'GET /search/products' },
});
```

Equivalente em curl (a lentidão só aparece sob carga; uma chamada isolada responde em ~50 ms):

```bash
curl -i "http://localhost:3000/search/products?q=notebook"
```

**Métricas observadas:**

| Métrica | Valor | Meta |
|---|---:|---:|
| `http_req_duration` média | **1,90 s** | ≤ 400 ms |
| mediana / p95 / máx. | 2,00 s / 2,00 s / 2,02 s | n/d |
| Requests dentro de 400 ms | 60 de 1.201 (4%) | n/d |
| Erros | 0% | ≤ 1% |

Threshold que falhou: `http_req_duration{scenario:stress_search,endpoint:GET /search/products}`, `avg<400`, com `avg=1.9s`. Check que falhou: `GET /search/products: duração <= 400 ms` (✓ 60 / ✗ 1141).

**Causa no código da API** (perfil `abrupt-latency`, `src/utils/performance.js` e `src/app.js`): acima de 60 requisições por segundo na API, cada resposta ganha 2.000 ms de atraso.

```js
if (profile === 'abrupt-latency') delay = rate <= 60 ? 50 : 2000;
```

```js
app.get('/search/products', async (req, res, next) => { try { await applyProfile('abrupt-latency'); ...
```

### 4.2 `GET /products`: latência acima do SLO

**Request realizada** (cenário `stress_products`, 80 req/s):

```js
http.get(`${BASE_URL}/products?page=1&limit=100`, {
  tags: { endpoint: 'GET /products', name: 'GET /products' },
});
```

**Métricas observadas:**

| Métrica | Valor | Meta |
|---|---:|---:|
| `http_req_duration` média | **767,64 ms** | ≤ 400 ms |
| mediana / p95 / máx. | 801,16 ms / 802,42 ms / 813,97 ms | n/d |
| Requests dentro de 400 ms | 60 de 1.201 (4%) | n/d |
| Erros | 0% | ≤ 1% |

Threshold que falhou: `http_req_duration{scenario:stress_products,endpoint:GET /products}`, `avg<400`, com `avg=767.64ms`.

**Causa no código da API** (perfil `gradual-latency`): a latência cresce em degraus conforme a taxa global de requisições. Entre 60 e 100 req/s o atraso é de 800 ms, e acima de 100 req/s chega a 2.500 ms.

```js
if (profile === 'gradual-latency') delay = rate <= 30 ? 50 : rate <= 60 ? 200 : rate <= 100 ? 800 : 2500;
```

Na fase de carga (poucas requisições por segundo) esse mesmo endpoint respondeu em média em 69,49 ms, ou seja, o problema só aparece com volume.

### 4.3 `POST /orders`: taxa de erros acima do SLO

**Request realizada** (cenário `stress_orders_create`, 30 req/s). Antes de cada pedido, o teste limpa o carrinho e adiciona 1 item, de modo que a requisição é sempre válida:

```js
// performance-tests/scenarios/stressEndpoints.js
clearCart(session.token);                      // DELETE /cart  -> 204
addItem(session.token, productId, 1);          // POST /cart/items -> 201
const response = createOrder(session.token);   // POST /orders (esperado: 201)
```

```bash
curl -X POST http://localhost:3000/orders -H "Authorization: Bearer <token>"
```

**Métricas observadas:**

| Métrica | Valor | Meta |
|---|---:|---:|
| `http_req_failed` | **90,02%** (406 de 451) | ≤ 1% |
| `server_errors` com `status=503` | **406** | 0 |
| Check `POST /orders: HTTP 201` | ✓ 45 / ✗ 406 (9%) | n/d |
| Duração média das respostas | 51,76 ms | ≤ 400 ms |

Os 406 erros são respostas **HTTP 503** (`server_errors{endpoint:POST /orders,status:503}`), com a mensagem "Falha temporária ao processar a solicitação". Ou seja, o endpoint falha rápido e quase sempre.

Thresholds que falharam: `http_req_failed{scenario:stress_orders_create,endpoint:POST /orders}` (`rate<0.01`, obtido `90.02%`) e `server_errors{...}` (`count==0`, obtido `406`).

**Causa no código da API** (perfil `abrupt-errors`): acima de 10 req/s globais, 90% das chamadas falham com 503.

```js
if (profile === 'abrupt-errors') { delay = 50; errorChance = rate <= 10 ? 0 : .90; }
// ...
if (Math.random() < errorChance) { const error = new Error('Falha temporária ao processar a solicitação'); error.status = 503; throw error; }
```

**Reprodução também na fase de carga.** No fluxo de compra do modelo fechado (apenas 5 VUs), `POST /orders` já falhou em 171 de 197 chamadas (86,8%), todas HTTP 503. Isso derrubou `order_success_rate` para 13,19% (26 de 197) e a taxa de falha do cenário para 12,17%:

![POST /orders no modelo fechado: sucessos e 503 por janela de 5 s](docs/evidencias/03-fluxo-de-compra-503.png)

### 4.4 `GET /orders`: taxa de erros acima do SLO

**Request realizada** (cenário `stress_orders_list`, 80 req/s, com token válido):

```js
http.get(`${BASE_URL}/orders`, {
  headers: { Authorization: `Bearer ${token}` },
  tags: { endpoint: 'GET /orders', name: 'GET /orders' },
});
```

**Métricas observadas:**

| Métrica | Valor | Meta |
|---|---:|---:|
| `http_req_failed` | **27,31%** (328 de 1.201) | ≤ 1% |
| `server_errors` com `status=503` | **328** | 0 |
| Check `GET /orders: HTTP 200` | ✓ 873 / ✗ 328 (72%) | n/d |
| Duração média | 51,37 ms | ≤ 400 ms |

**Causa no código da API** (perfil `gradual-errors`): a probabilidade de erro cresce com a taxa de requisições: 0% até 30 req/s, 15% até 60 req/s, 30% até 100 req/s e 80% acima disso. A 80 req/s a expectativa é de 30%, compatível com os 27,31% medidos.

```js
if (profile === 'gradual-errors') { delay = 50; errorChance = rate <= 30 ? 0 : rate <= 60 ? .15 : rate <= 100 ? .30 : .80; }
```

![Terminal: checks por endpoint](docs/evidencias/05-terminal-checks-por-endpoint.png)

## 5. Resumo das evidências

| # | Endpoint | Perfil de degradação | Violação | Valor medido | Meta |
|---|---|---|---|---:|---:|
| 1 | `GET /search/products` | `abrupt-latency` | latência média | 1.904,94 ms | ≤ 400 ms |
| 2 | `GET /products` | `gradual-latency` | latência média | 767,64 ms | ≤ 400 ms |
| 3 | `POST /orders` | `abrupt-errors` | taxa de erros | 90,02% | ≤ 1% |
| 4 | `GET /orders` | `gradual-errors` | taxa de erros | 27,31% | ≤ 1% |

Os demais endpoints exercitados nas fases de carga (`POST /auth/register`, `POST /auth/login`, `GET /products/:id`, `GET /products/:id/stock`, `POST /cart/items`, `GET /cart` e `GET /orders/:id`) responderam bem abaixo de 100 ms em média e sem erros.

## 6. Observações

- A degradação da API depende da **taxa global** de requisições (janela móvel de 1 s), não apenas da rota testada. Por isso os cenários de estresse rodam um de cada vez, com intervalo entre eles.
- Os valores absolutos variam um pouco entre execuções (por exemplo, o percentual de erros segue a probabilidade configurada), mas o conjunto de endpoints que violam o SLO é sempre o mesmo, pois decorre dos limites configurados em `src/utils/performance.js`.
- O k6 encerra com código `99` quando thresholds falham. Aqui isso confirma as violações de SLO documentadas acima.

## 7. Como reproduzir

```bash
npm install
npm start                    # terminal 1
npm run k6:dashboard         # terminal 2 (gera results/dashboard.html)
```

A documentação completa dos testes, com a explicação de cada conceito aplicado, está no [README](./README.md) e em [`performance-tests/README.md`](./performance-tests/README.md).
