import { isCreateOrderV2Enabled } from '../config/createOrderConfig';
import { deleteServerCart } from '../services/cartService';
import {
  ConfirmOrderRequestBody,
  ConfirmOrderResponse,
  confirmOrder,
  createOrderV2,
} from '../services/orderService';
import { describeHttpFailure } from '../services/orderRouteFallback';

// Chave desligada: o `/confirm` da v1, com o corpo de sempre. Chave ligada: a rota `/v2/orders`.
export async function submitOrder(
  body: ConfirmOrderRequestBody,
): Promise<{ status: number; data: ConfirmOrderResponse }> {
  if (!isCreateOrderV2Enabled()) {
    return confirmOrder(body);
  }

  const result = await createOrderV2({
    supplier: body.supplier,
    restaurant: { id: body.restaurant.id },
    appVersion: body.appVersion,
    creditCardId: body.creditCardId,
    deliveryDate: body.deliveryDate,
  });

  // A rota nova não apaga o carrinho da v1 (o `/confirm` apagava). O pedido já foi criado:
  // falhar aqui não pode desfazer nem esconder o sucesso.
  try {
    await deleteServerCart(body.restaurant);
  } catch (error) {
    console.error('Erro ao apagar o carrinho depois do pedido:', describeHttpFailure(error));
  }

  return result;
}
