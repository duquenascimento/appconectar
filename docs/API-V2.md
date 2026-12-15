# Criação do pedido pela rota `POST /v2/orders`

> **Desligada por padrão. Só ligar com o pagamento do serviço pronto (PED-03).**

O app cria o pedido **simples** (um fornecedor) e o do **Conéctar+** (grupo de fornecedores) de duas
formas, escolhidas por uma **única** chave de ambiente:

| Chave `EXPO_PUBLIC_CREATE_ORDER_V2` | Pedido simples | Conéctar+ | Quem apaga o carrinho |
|---|---|---|---|
| ausente, vazia ou qualquer valor diferente de `true` | `POST /confirm` (v1, como sempre) | `POST /confirm/conectar-plus` (v1, como sempre) | a v1 |
| exatamente `true` | `POST /v2/orders` (v1, que cria o pedido no serviço de pedidos) | `POST /v2/orders/conectar-plus` (v1, que cria o grupo no serviço) | o app |

A leitura da chave está em `src/config/createOrderConfig.ts` (`isCreateOrderV2Enabled()`). A escolha do
pedido simples está em `src/utils/submitOrder.ts`, chamada por `app/confirm.tsx`; a do Conéctar+ está em
`src/utils/submitConectarPlusOrder.ts`, chamada por `app/quotationDetailsScreen.tsx`. **Não coloque a variável como `true` em
nenhum `.env` versionado, perfil do EAS ou workflow.**

## Rota

`POST {EXPO_PUBLIC_API_URL}/v2/orders`, com `Authorization: Bearer <token longo>`. A v1 autentica pelo
cabeçalho; o app **não** manda `token` no corpo.

Corpo (lista fechada, montada campo a campo em `createOrderV2`):

```json
{
  "supplier": { "...": "o fornecedor escolhido, como no /confirm" },
  "restaurant": { "id": "<uuid do restaurante na v1>" },
  "appVersion": "1.2.3",
  "creditCardId": "<só quando há cartão>",
  "deliveryDate": "2026-12-20"
}
```

O app não manda o objeto `restaurant` inteiro, `externalId`, e-mail nem `asaasCustomerId`: a v1 lê isso
do banco dela.

Resposta de sucesso: a mesma do `/confirm`, `{ status, data: ConfirmOrderResponse }`, com `orderId` no
formato `46108_C941`. `processOrderResponse` e a tela `/orderSuccess` não mudam.

## Tempo limite e repetição

As duas rotas (simples e Conéctar+) seguem a mesma regra, no mesmo ponto do código (`postCreateOrder`, em
`src/services/orderService.ts`).

- Tempo limite de **70 s** só nestas chamadas (`CREATE_ORDER_V2_TIMEOUT_MS`). A v1 espera o serviço por até
  60 s; o app espera mais para não desistir de um pedido que a v1 ainda está criando.
- **Nunca há repetição automática.** Criar pedido tem efeito financeiro e a v2 não tem chave de
  idempotência: repetir sozinho duplicaria o pedido. Repetir é um clique do cliente.

## Erros

| Resposta | O que o cliente vê |
|---|---|
| 400, 401, 403, 404, 409, 422 | o texto que a v1 devolver (`msg` ou `message`, já em português) |
| sem resposta (tempo limite, rede), 5xx, qualquer outro status | `CREATE_ORDER_UNAVAILABLE_MESSAGE`: "Não foi possível finalizar o pedido agora. Tente novamente em instantes." |

Para o cliente o resultado é sucesso ou falha, nunca dúvida: não há texto sobre "pedido pode ter sido
criado". Em erro, o botão volta a ficar habilitado e o app não limpa carrinho nem data de entrega. O erro
lançado só leva status e texto (nunca o cabeçalho `Authorization` nem o corpo do pedido), e o log só
registra o status.

## Carrinho

Com a chave ligada, depois do **sucesso** e antes de abrir `/orderSuccess`, o app chama
`deleteServerCart` (`src/services/cartService.ts`): `POST /cart/delete-by-id`, a mesma rota do botão
"Apagar carrinho", que apaga o carrinho do restaurante inteiro. Tem tempo limite de 10 s. Se falhar, o
pedido continua sendo sucesso: só o status vai para o log e o cliente não vê alerta. Em erro da criação o
carrinho não é apagado. Com a chave desligada a função não é chamada.

No Conéctar+ o carrinho é apagado **uma única vez**, depois de o grupo inteiro ser criado (nunca por
fornecedor, nunca antes da criação).

## Conéctar+: `POST /v2/orders/conectar-plus`

`POST {EXPO_PUBLIC_API_URL}/v2/orders/conectar-plus`, com `Authorization: Bearer <token longo>`. O grupo é
criado em **uma chamada**: o resultado é sucesso (todos os pedidos criados) ou falha (nenhum). Função:
`createConectarPlusOrderV2`.

Corpo (lista fechada, montada campo a campo):

```json
{
  "restaurant": { "id": "<uuid do restaurante na v1>" },
  "suppliers": [{ "...": "os fornecedores, sem cortar campo" }],
  "deliveryDate": "2026-12-20",
  "appVersion": "1.2.3",
  "creditCardId": "<só quando há cartão>"
}
```

Não vão `token` (a v1 autentica pelo cabeçalho), `missingProducts` (o aviso de itens faltantes é do app, antes
da chamada), o objeto `restaurant` inteiro, `externalId`, e-mail nem `asaasCustomerId`. Os fornecedores são
os mesmos que o `/confirm/conectar-plus` recebe; a v1 descarta o que não é contrato.

Tempo limite, repetição e erros são **os mesmos da rota simples** (70 s, nunca repete, a tabela de erros
acima).

Resposta aceita só se for `{ "status": 200, "data": [ ... ] }` com `data` lista **não vazia** e **todo** item
com `orderId` e `externalId` em texto não vazio. Qualquer outra forma vira a mensagem neutra de falha, e o
carrinho não é apagado. A tela recebe sempre `{ status, orders }`, qualquer que seja a rota que respondeu
(`submitConectarPlusOrder`).

## Data do pedido simples

Com a chave **desligada**, o restaurante com `allowEmergencyOrder` manda a data de **hoje** e os demais, a
data escolhida (como sempre). Com a chave **ligada**, o app manda **sempre a data escolhida** pelo cliente e
ignora `allowEmergencyOrder`: a rota nova recusa a data de hoje e o pedido de emergência é feito só pela
operação. A função é `resolveOrderDeliveryDate` (`src/utils/resolveOrderDeliveryDate.ts`). As validações que
a flag pula (valor mínimo e fornecedor fechado) **não** mudaram. O Conéctar+ sempre mandou a data escolhida
(`deliveryDate` do contexto de entrega), sem tratamento de emergência.

## Fora desta rota

Continuam na v1, independentemente da chave: `confirmPremiumOrder` (`/confirm/premium`) e o agendamento
(`scheduleOrderService`, inclusive `confirmScheduleOrder` na tela do Conéctar+). O `/confirm/conectar-plus` só
é chamado com a chave desligada.
