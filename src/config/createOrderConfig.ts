// Chave da criação do pedido simples pela rota `POST /v2/orders` da v1.
// Só o texto exato 'true' liga; ausente, vazia ou qualquer outro valor desliga.
export const isCreateOrderV2Enabled = (): boolean =>
  process.env.EXPO_PUBLIC_CREATE_ORDER_V2 === 'true';
