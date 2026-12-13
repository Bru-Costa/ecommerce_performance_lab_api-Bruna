# Testes de performance com k6

Testes de carga e de estresse da **E-commerce Performance Lab API**. A explicação detalhada de como cada conceito da atividade foi aplicado (com trechos de código) está no [README da raiz](../README.md#onde-cada-conceito-foi-aplicado); este arquivo documenta a estrutura, as variáveis e a execução.

## Cenários

| Cenário | Executor | Modelo | Função | O que faz |
|---|---|---|---|---|
| `closed_model` | `ramping-vus` | fechado | `purchaseFlow` | 1 → 5 → 0 VUs. Cadastro único, login, listagem, estoque, carrinho, pedido e consulta do pedido |
| `open_model` | `constant-arrival-rate` | aberto | `browseProducts` | 1 iteração a cada 2 s: listagem, produto, estoque e busca |
| `stress_products` | `constant-arrival-rate` | aberto | `stressProducts` | 80 req/s em `GET /products` |
| `stress_search` | `constant-arrival-rate` | aberto | `stressSearch` | 80 req/s em `GET /search/products` |
| `stress_orders_list` | `constant-arrival-rate` | aberto | `stressOrdersList` | 80 req/s em `GET /orders` |
| `stress_orders_create` | `constant-arrival-rate` | aberto | `stressOrdersCreate` | 30 req/s em `POST /orders` (com carrinho válido a cada iteração) |

Os cenários rodam **em sequência** (nunca ao mesmo tempo), porque a API calcula a degradação pela taxa global de requisições dos últimos 1 s. Assim, o resultado de cada endpoint não é contaminado pela carga dos outros.

A variável `SCENARIO` escolhe o que executar:

| `SCENARIO` | Executa | Duração aproximada |
|---|---|---|
| `all` (padrão) | `closed_model`, `open_model` e os quatro `stress_*` | 3m40s |
| `load` | `closed_model` e `open_model` | 2m10s |
| `stress` | os quatro `stress_*` | 1m30s |

## Estrutura

```text
performance-tests/
├── main.js                  # options (cenários e thresholds), setup() e exports
├── config/
│   └── env.js               # variáveis de ambiente (__ENV) e metas de SLO
├── data/
│   ├── sharedData.js        # SharedArray (Data Driven)
│   ├── users.json           # perfis de cadastro
│   └── searchTerms.json     # termos de busca
├── services/                # chamadas HTTP, uma função por endpoint
│   ├── authService.js
│   ├── cartService.js
│   ├── orderService.js
│   └── productService.js
├── scenarios/
│   ├── purchaseFlow.js      # fluxo de compra (modelo fechado)
│   ├── browseProducts.js    # navegação (modelo aberto)
│   └── stressEndpoints.js   # um cenário por endpoint degradado
├── utils/
│   ├── generators.js        # dados únicos para cadastro
│   ├── metrics.js           # métricas customizadas
│   ├── tags.js              # tag `endpoint` e contagem de respostas 5xx
│   └── validations.js       # checks reutilizáveis
├── package.json
└── README.md
```

## Como executar

1. Suba a API na raiz do repositório: `npm install && npm start`.
2. Em outro terminal, na **raiz do repositório**:

   ```bash
   npm run k6:dashboard        # execução completa + results/dashboard.html
   ```

   Alternativas: `npm run k6`, `npm run k6:load`, `npm run k6:stress`. Também é possível rodar de dentro de `performance-tests/` com `k6 run main.js` ou `npm test`, `npm run test:load`, `npm run test:stress` e `npm run test:dashboard` (este grava em `../results/dashboard.html`).

3. Ao terminar, abra `results/dashboard.html` no navegador.

O k6 sai com código `99` quando algum threshold falha. Aqui isso é o resultado esperado: os thresholds por endpoint existem justamente para provar quais rotas violam o SLO. Reinicie a API entre execuções para começar com o estado limpo.

### Dashboard em tempo real

Durante a execução, o dashboard também pode ser acompanhado em <http://localhost:5665> se o k6 for iniciado com a saída habilitada:

```bash
k6 run --out web-dashboard performance-tests/main.js
```

Para exportar o HTML ao final, use `--out web-dashboard=export=results/dashboard.html` (é o que `npm run k6:dashboard` faz). A pasta `results/` precisa existir e o k6 só grava o arquivo quando a execução termina.

### Exemplos (PowerShell ou bash)

```bash
k6 run -e SCENARIO=load -e MAX_VUS=10 performance-tests/main.js
k6 run -e SCENARIO=stress -e STRESS_RATE=100 performance-tests/main.js
k6 run -e BASE_URL=http://localhost:3000 -e THINK_TIME_SECONDS=2 performance-tests/main.js
```

## Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---:|---|
| `BASE_URL` | `http://localhost:3000` | URL base da API |
| `ADMIN_EMAIL` | `admin@ecommerce.local` | Usuário administrador do `setup()` |
| `ADMIN_PASSWORD` | `123456` | Senha do administrador |
| `USER_PASSWORD` | `PerfUser123!` | Senha das contas únicas criadas pelo teste |
| `SCENARIO` | `all` | `load`, `stress` ou `all` |
| `SLO_AVG_MS` | `400` | Meta de latência média (ms) usada em thresholds e checks |
| `SLO_ERROR_RATE` | `0.01` | Meta de taxa de erros (1%) |
| `THINK_TIME_SECONDS` | `1` | Pausa (`sleep`) entre iterações dos cenários de carga |
| `MAX_VUS` | `5` | VUs máximos do modelo fechado |
| `RAMP_UP_DURATION` | `15s` | Duração da subida de VUs |
| `HOLD_DURATION` | `30s` | Duração do patamar |
| `RAMP_DOWN_DURATION` | `15s` | Duração da descida |
| `ARRIVAL_RATE` | `1` | Iterações por `RATE_TIME_UNIT` no modelo aberto |
| `RATE_TIME_UNIT` | `2s` | Unidade de tempo da taxa do modelo aberto |
| `OPEN_START_TIME` | `70s` | Início do modelo aberto (após os stages e o ramp-down gracioso; ajuste se mudar as durações) |
| `OPEN_DURATION` | `60s` | Duração do modelo aberto |
| `PRE_ALLOCATED_VUS` / `MAX_ARRIVAL_VUS` | `2` / `6` | VUs do modelo aberto |
| `STRESS_RATE` | `80` | req/s em `GET /products`, `GET /search/products` e `GET /orders` |
| `STRESS_ORDER_RATE` | `30` | req/s em `POST /orders` |
| `STRESS_DURATION_SECONDS` | `15` | Duração de cada cenário de estresse |
| `STRESS_GAP_SECONDS` | `5` | Intervalo entre cenários de estresse |
| `STRESS_START_SECONDS` | `140` (`all`) / `0` (`stress`) | Início do primeiro cenário de estresse |
| `STRESS_USERS` | `40` | Usuários criados no `setup()` para `POST /orders` e `GET /orders` |
| `STRESS_MAX_VUS` | `400` | Limite de VUs dos cenários de estresse |

## Tags, thresholds e métricas por endpoint

Toda request carrega a tag `endpoint` (ex.: `GET /search/products`) e a tag `name` com o mesmo valor, o que agrupa URLs dinâmicas como `/products/10` em uma única série. O k6 também adiciona a tag `scenario`. Com isso, os thresholds de SLO são definidos por cenário e endpoint, por exemplo:

```js
'http_req_duration{scenario:stress_search,endpoint:GET /search/products}': ['avg<400'],
'http_req_failed{scenario:stress_orders_create,endpoint:POST /orders}': ['rate<0.01'],
'server_errors{scenario:stress_orders_create,endpoint:POST /orders}': ['count==0'],
```

Cada um vira uma linha própria no resumo do terminal e no dashboard. A métrica `server_errors` conta as respostas 5xx da aplicação, com as tags `endpoint` e `status` (comprova que as falhas são HTTP 503 e não erros de rede ou de uso).

## Por que as requisições de estresse são válidas

O objetivo é medir a degradação da API, não erros causados pelo teste. Por isso:

- `GET /products`, `GET /search/products` e `GET /orders` recebem requisições bem formadas, com token válido quando necessário.
- Antes de cada `POST /orders`, o cenário limpa o carrinho e adiciona 1 item (estoque garantido). Sem isso a API responderia `400 Carrinho vazio`, que seria um erro do teste.
- Os usuários do estresse são criados no `setup()` com e-mails únicos, então o teste pode ser repetido sem conflito de cadastro.

## Resultado de referência

Execução completa (`SCENARIO=all`) cujo dashboard está em [`../results/dashboard.html`](../results/dashboard.html) e o resumo em [`../results/resumo-execucao.txt`](../results/resumo-execucao.txt):

| Cenário / endpoint | Latência média | Erros | SLO |
|---|---:|---:|---|
| `closed_model` (todas as requests) | 27,11 ms | 12,17% | erros violado (causado por `POST /orders`) |
| `open_model` (todas as requests) | 26,92 ms | 0% | atendido |
| `GET /products` (80 req/s) | 767,64 ms | 0% | latência violada |
| `GET /search/products` (80 req/s) | 1,90 s | 0% | latência violada |
| `GET /orders` (80 req/s) | 51,37 ms | 27,31% | erros violado |
| `POST /orders` (30 req/s) | 51,76 ms | 90,02% | erros violado |

Os valores variam levemente entre execuções; o padrão (quais endpoints violam o SLO) é determinístico, pois depende dos limites de taxa configurados na API. Os detalhes e as evidências estão em [`../RelatorioDeExecucao.md`](../RelatorioDeExecucao.md).
