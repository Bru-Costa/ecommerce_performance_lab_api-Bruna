# E-commerce Performance Lab API

API REST local para aulas de testes de performance com k6 e JMeter. A aplicação usa Node.js, Express e armazenamento exclusivamente em memória; não depende de banco de dados nem de serviços externos. Os dados iniciais são criados novamente a cada inicialização.

## Requisitos e instalação

- Node.js 18 ou superior e npm.

Na pasta do projeto:

```bash
npm install
npm start
```

O serviço inicia em `http://localhost:3000`. Para desenvolvimento com reinício automático: `npm run dev`.

## Usuário de demonstração e autenticação

Credenciais: `admin@ecommerce.local` / `123456`.

```bash
curl -X POST http://localhost:3000/auth/login -H "Content-Type: application/json" -d '{"email":"admin@ecommerce.local","password":"123456"}'
```

A resposta inclui `token` e `user`. Envie o token nas rotas protegidas usando `Authorization: Bearer <token>`. Também é possível criar uma conta com `POST /auth/register`.

## Endpoints

| Método | Rota | Acesso |
|---|---|---|
| GET | `/status` | Público |
| POST | `/auth/register` | Público |
| POST | `/auth/login` | Público |
| GET | `/auth/me` | JWT |
| GET, POST | `/categories` | POST exige JWT |
| GET | `/categories/:id` | Público |
| GET, POST | `/products` | POST exige JWT |
| GET, PATCH, DELETE | `/products/:id` | PATCH/DELETE exigem JWT |
| GET | `/products/:id/stock` | Público |
| GET | `/search/products` | Público |
| GET, DELETE | `/cart` | JWT |
| POST | `/cart/items` | JWT |
| PATCH, DELETE | `/cart/items/:productId` | JWT |
| GET, POST | `/orders` | JWT |
| GET | `/orders/:id` | JWT |
| PATCH | `/orders/:id/status` | JWT |
| GET, PATCH | `/users/me` | JWT |

As listas de produtos aceitam `category`, `minPrice`, `maxPrice`, `search`, `page` e `limit`. A busca aceita `q`, `category`, `minPrice`, `maxPrice`, `page` e `limit`. `GET /orders` aceita filtro `status`.

## Exemplos

```bash
curl 'http://localhost:3000/products?category=Computers&minPrice=500&maxPrice=5000&page=1&limit=10'
curl 'http://localhost:3000/search/products?q=notebook&category=Computers&minPrice=1000&maxPrice=5000'
curl http://localhost:3000/status
curl http://localhost:3000/cart -H 'Authorization: Bearer SEU_TOKEN'
curl -X POST http://localhost:3000/cart/items -H 'Authorization: Bearer SEU_TOKEN' -H 'Content-Type: application/json' -d '{"productId":10,"quantity":2}'
curl -X POST http://localhost:3000/orders -H 'Authorization: Bearer SEU_TOKEN'
```

Exemplo de resposta paginada: `{"items":[{"id":1,"name":"Notebook Pro 15 1","categoryId":1,"price":49.9,"stock":20,"createdAt":"..."}],"page":1,"limit":10,"total":100,"totalPages":10}`. Um pedido contém `id`, `userId`, `items`, `total`, `status` e `createdAt`.

## Swagger / OpenAPI

Abra [http://localhost:3000/api-docs](http://localhost:3000/api-docs). A especificação JSON fica em `/api-docs/openapi.json`. No Swagger UI, use **Authorize** e informe o JWT para explorar rotas protegidas.

## Testes automatizados

```bash
npm test
```

Os testes usam Jest e Supertest e executam localmente sem serviços externos.

## Testes de performance com k6

Os testes ficam em [`performance-tests/`](./performance-tests/) e usam **k6** contra esta própria API. Eles cobrem dois objetivos:

1. **Aplicar carga realista** em dois modelos (fechado, por usuários virtuais, e aberto, por throughput) com um fluxo completo de compra e um fluxo de navegação.
2. **Localizar os endpoints que violam o SLO** da API, com um cenário de estresse que exercita cada rota degradada separadamente e gera métricas por endpoint.

**SLO considerado para todos os endpoints:** latência média de até **400 ms** e até **1%** de erros da aplicação (os testes só enviam requisições válidas, então erros 4xx causados pelo teste não entram na conta).

### Pré-requisitos

- Node.js 18+ e npm (para a API).
- [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) v0.49 ou superior, com o comando `k6` disponível no `PATH` (testado com a v1.4.0). A partir da v0.49 o web dashboard já vem embutido.

### Como executar

Terminal 1, na raiz do repositório (a API precisa ficar rodando):

```bash
npm install
npm start
```

Terminal 2, também na raiz do repositório:

```bash
# Execução completa (carga + estresse, ~3m40s) já gerando o dashboard em results/dashboard.html
npm run k6:dashboard

# Ou, sem dashboard:
npm run k6            # completa (SCENARIO=all)
npm run k6:load       # somente modelo fechado + aberto (~2m10s)
npm run k6:stress     # somente o estresse dos endpoints degradados (~1m30s)
```

Sem `npm`, o equivalente direto é `k6 run performance-tests/main.js` (veja variáveis em [`performance-tests/README.md`](./performance-tests/README.md)). Para outra URL: `k6 run -e BASE_URL=http://host:porta performance-tests/main.js`.

> **Importante:** o k6 termina com código de saída `99` quando algum threshold é violado. Nesta atividade isso é **esperado**: as violações são exatamente a evidência de que a API não cumpre o SLO em alguns endpoints. A API mantém o estado em memória; para repetir o teste do zero, reinicie-a (`Ctrl+C` e `npm start`).

O arquivo `results/dashboard.html` é o web dashboard de uma execução completa e pode ser aberto direto no navegador. O resumo textual dessa mesma execução está em [`results/resumo-execucao.txt`](./results/resumo-execucao.txt).

### Onde cada conceito foi aplicado

Todos os caminhos abaixo são relativos a `performance-tests/`.

#### 1. Ramp-up e Ramp-down (stages)

Arquivo: [`main.js`](./performance-tests/main.js), cenário `closed_model`; durações em [`config/env.js`](./performance-tests/config/env.js).

O cenário usa o executor `ramping-vus`: começa com 1 VU, sobe para `MAX_VUS` (padrão 5) em 15 s, mantém por 30 s e desce a 0 em 15 s.

```js
scenarios.closed_model = {
  executor: 'ramping-vus',
  startVUs: 1,
  stages: [
    { duration: RAMP_UP_DURATION, target: MAX_VUS },   // ramp-up
    { duration: HOLD_DURATION, target: MAX_VUS },      // patamar
    { duration: RAMP_DOWN_DURATION, target: 0 },       // ramp-down
  ],
  gracefulRampDown: '10s',
};
```

#### 2. Think Time (`sleep`)

Arquivos: [`scenarios/purchaseFlow.js`](./performance-tests/scenarios/purchaseFlow.js) e [`scenarios/browseProducts.js`](./performance-tests/scenarios/browseProducts.js).

Cada iteração termina com `sleep(THINK_TIME_SECONDS)` (padrão 1 s), simulando o tempo que um usuário real leva entre uma jornada e outra. O `sleep` também é executado nos caminhos de saída antecipada do fluxo de compra. Os cenários de estresse não usam think time de propósito: neles a cadência é controlada pela taxa de chegada.

#### 3. Checks

Arquivos: [`utils/validations.js`](./performance-tests/utils/validations.js), [`main.js`](./performance-tests/main.js) (`setup`) e os cenários.

`validateStatus` confere o status HTTP de cada passo; `validateNonEmptyItems` confere o corpo da listagem; `validateEndpoint` (cenários de estresse) confere o status **e** a meta de latência de 400 ms, gerando um check por endpoint.

```js
export function validateEndpoint(response, endpoint, expectedStatus) {
  return check(response, {
    [`${endpoint}: HTTP ${expectedStatus}`]: (res) => res.status === expectedStatus,
    [`${endpoint}: duração <= ${SLO_AVG_MS} ms`]: (res) => res.timings.duration <= SLO_AVG_MS,
  });
}
```

#### 4. Thresholds

Arquivo: [`main.js`](./performance-tests/main.js), objeto `thresholds`.

Há thresholds de SLO por cenário (`http_req_duration{scenario:closed_model}`: `avg<400` e `p(95)<2000`; `http_req_failed{...}`: `rate<0.01`), thresholds das métricas customizadas e **thresholds por endpoint** usando tags, que são os que localizam as rotas fora do SLO:

```js
thresholds['http_req_duration{scenario:stress_search,endpoint:GET /search/products}'] = ['avg<400'];
thresholds['http_req_failed{scenario:stress_orders_create,endpoint:POST /orders}'] = ['rate<0.01'];
thresholds['server_errors{scenario:stress_orders_create,endpoint:POST /orders}'] = ['count==0'];
```

#### 5. Geração dinâmica de dados únicos

Arquivos: [`utils/generators.js`](./performance-tests/utils/generators.js) (usado em `purchaseFlow.js` e no `setup`).

`generateUniqueUser` combina `Date.now()`, o ID do VU, o número da iteração e um sufixo aleatório para gerar nome, e-mail e username que nunca se repetem entre VUs, iterações ou execuções. A API rejeita e-mail repetido, então isso é indispensável para o cadastro. (A API persiste apenas `name` e `email`; o `username` é enviado mas ignorado.)

```js
const uniqueId = [Date.now(), exec.vu.idInTest, exec.vu.iterationInScenario, randomSuffix()].join('-');
return {
  name: `${profile.namePrefix} ${uniqueId}`,
  email: `${profile.usernamePrefix}+${uniqueId}@${profile.emailDomain}`,
  username: `${profile.usernamePrefix}_${uniqueId}`,
};
```

#### 6. Reaproveitamento de dados de outra request

Arquivo: [`scenarios/purchaseFlow.js`](./performance-tests/scenarios/purchaseFlow.js).

O `token` devolvido pelo login é usado no carrinho e nos pedidos; o `productId` extraído da listagem é reutilizado na consulta de estoque e no carrinho; o `id` do pedido criado é usado para consultá-lo.

```js
const token = authentication.json('token');          // vem de POST /auth/login
const productId = products[productIndex].id;         // vem de GET /products
addItem(token, productId, 1);                        // usa os dois
const orderId = order.json('id');                    // vem de POST /orders
const lookup = getOrder(token, orderId);             // usa o id do pedido
```

#### 7. Variáveis de ambiente

Arquivo: [`config/env.js`](./performance-tests/config/env.js).

Tudo que muda de uma execução para outra é lido de `__ENV` com valor padrão: URL da API, credenciais, seleção de cenário (`SCENARIO`), VUs, taxas, durações, think time e metas de SLO. O arquivo também valida os valores e falha cedo com mensagem clara.

```bash
k6 run -e BASE_URL=http://localhost:3000 -e SCENARIO=load -e MAX_VUS=10 performance-tests/main.js
```

A lista completa está em [`performance-tests/README.md`](./performance-tests/README.md#variáveis-de-ambiente).

#### 8. Data Driven Test com SharedArray

Arquivos: [`data/sharedData.js`](./performance-tests/data/sharedData.js), [`data/users.json`](./performance-tests/data/users.json), [`data/searchTerms.json`](./performance-tests/data/searchTerms.json).

Os JSONs são lidos uma única vez e compartilhados entre todos os VUs por `SharedArray`. `users.json` tem 5 perfis de cadastro e `searchTerms.json` tem 8 termos de busca; cada iteração consome a próxima linha da massa (`iteração % tamanho`).

```js
export const searchTerms = new SharedArray('termos de busca', function () {
  return JSON.parse(open('./searchTerms.json'));
});
```

#### 9. Função `setup`

Arquivo: [`main.js`](./performance-tests/main.js).

O `setup()` roda uma única vez antes da carga: autentica o administrador, valida o JWT em `/users/me`, carrega os IDs de produtos e (quando o estresse está ativo) cria os usuários do cenário `stress_orders_create`. O retorno é entregue a todos os cenários como parâmetro.

```js
return {
  productIds: products.map((product) => product.id),
  stressSessions: STRESS_ENABLED ? createStressSessions() : [],
};
```

#### 10. Métricas customizadas

Arquivo: [`utils/metrics.js`](./performance-tests/utils/metrics.js).

| Métrica | Tipo | O que mede |
|---|---|---|
| `products_consulted` | Counter | consultas de produto bem-sucedidas |
| `orders_created` | Counter | pedidos criados |
| `order_success_rate` | Rate | fluxos de compra concluídos com sucesso |
| `purchase_flow_duration` | Trend | duração da jornada completa de compra |
| `checkout_duration` | Trend | duração do carrinho até o pedido |
| `available_products` | Gauge | total de produtos disponíveis |
| `server_errors` | Counter | respostas 5xx, com tags `endpoint` e `status` |

#### 11. Modelo fechado (carga por usuários virtuais)

Arquivo: [`main.js`](./performance-tests/main.js), cenário `closed_model`.

O executor `ramping-vus` (veja o item 1) controla quantos usuários virtuais existem ao mesmo tempo; cada VU executa o fluxo de compra (cadastro, login, produto, estoque, carrinho, pedido e consulta do pedido) em *loop*, e a vazão resultante depende do tempo de resposta da API.

#### 12. Modelo aberto (carga por throughput)

Arquivo: [`main.js`](./performance-tests/main.js), cenários `open_model` e `stress_*`.

O executor `constant-arrival-rate` mantém uma taxa de chegada fixa de iterações, independente do tempo de resposta. `open_model` aplica 1 iteração a cada 2 s de navegação; os cenários `stress_*` aplicam 80 req/s (30 req/s em `POST /orders`) por 15 s em cada endpoint degradado.

```js
scenarios.open_model = {
  executor: 'constant-arrival-rate',
  exec: 'browseProducts',
  rate: ARRIVAL_RATE,          // 1
  timeUnit: RATE_TIME_UNIT,    // '2s'
  duration: OPEN_DURATION,     // '60s'
  preAllocatedVUs: PRE_ALLOCATED_VUS,
  maxVUs: MAX_ARRIVAL_VUS,
};
```

#### 13. Modularização

Pasta: [`performance-tests/`](./performance-tests/).

```text
performance-tests/
├── main.js                  # options (cenários e thresholds), setup e exports
├── config/env.js            # variáveis de ambiente e metas de SLO
├── data/                    # massa de dados (JSON) e SharedArray
├── services/                # uma função por endpoint (HTTP + tags por endpoint)
├── scenarios/               # purchaseFlow, browseProducts e stressEndpoints
└── utils/                   # geradores de dados, métricas, checks e tags
```

### Endpoints fora do SLO (bônus)

O código da API aplica degradação artificial a **quatro** rotas ([`src/utils/performance.js`](./src/utils/performance.js) e [`src/app.js`](./src/app.js)), e o cenário de estresse comprovou as quatro:

| Endpoint | Perfil | Carga aplicada | Latência média | Erros | SLO |
|---|---|---|---:|---:|---|
| `GET /products` | latência gradual | 80 req/s | **767,64 ms** | 0% | latência violada |
| `GET /search/products` | latência abrupta (> 60 req/s) | 80 req/s | **1,90 s** | 0% | latência violada |
| `GET /orders` | erros gradual | 80 req/s | 51,37 ms | **27,31%** (HTTP 503) | erros violado |
| `POST /orders` | erros abrupto (> 10 req/s) | 30 req/s | 51,76 ms | **90,02%** (HTTP 503) | erros violado |

Para o fluxo de compra no modelo fechado (5 VUs), `POST /orders` também falha: 171 de 197 pedidos (86,8%) retornaram 503, o que derruba o `order_success_rate` para 13,19%.

A evidência completa (requests, métricas, gráficos, trechos de código e prints) está em [`RelatorioDeExecucao.md`](./RelatorioDeExecucao.md) (versão em PDF: [`RelatorioDeExecucao.pdf`](./RelatorioDeExecucao.pdf)). Os gráficos e prints ficam em [`docs/evidencias/`](./docs/evidencias/).

### Entregáveis

| Entregável | Onde está |
|---|---|
| Repositório com o projeto | este repositório |
| Dashboard HTML de uma execução | [`results/dashboard.html`](./results/dashboard.html) |
| Documento de evidências do bônus | [`RelatorioDeExecucao.md`](./RelatorioDeExecucao.md) / [`RelatorioDeExecucao.pdf`](./RelatorioDeExecucao.pdf) |
