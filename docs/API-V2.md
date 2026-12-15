# Criação do pedido pela rota `POST /v2/orders`

> **Desligada por padrão. Só ligar com o pagamento do serviço pronto (PED-03).**

O app cria o pedido **simples** (um fornecedor) de duas formas, escolhidas por uma chave de ambiente:

| Chave `EXPO_PUBLIC_CREATE_ORDER_V2` | Rota chamada | Quem apaga o carrinho |
|---|---|---|
| ausente, vazia ou qualquer valor diferente de `true` | `POST /confirm` (v1, como sempre) | a v1 |
| exatamente `true` | `POST /v2/orders` (v1, que cria o pedido no serviço de pedidos) | o app |

A leitura da chave está em `src/config/createOrderConfig.ts` (`isCreateOrderV2Enabled()`) e a escolha em
`src/utils/submitOrder.ts`, chamada por `app/confirm.tsx`. **Não coloque a variável como `true` em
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

- Tempo limite de **70 s** só nesta chamada (`CREATE_ORDER_V2_TIMEOUT_MS`). A v1 espera o serviço por até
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

## Fora desta rota

Continuam na v1, independentemente da chave: `confirmPremiumOrder` (`/confirm/premium`),
`confirmConectarPlusOrder` (`/confirm/conectar-plus`) e o agendamento (`scheduleOrderService`).
