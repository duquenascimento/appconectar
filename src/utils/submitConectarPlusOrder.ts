import { isCreateOrderV2Enabled } from '../config/createOrderConfig';
import { deleteServerCart } from '../services/cartService';
import { describeHttpFailure } from '../services/orderRouteFallback';
import {
  ConfirmConectarPlusOrderRequestBody,
  ConfirmOrderResponse,
  confirmConectarPlusOrder,
  createConectarPlusOrderV2,
} from '../services/orderService';

// A tela recebe sempre esta forma, qualquer que seja a rota que respondeu.
// Chave desligada: o `/confirm/conectar-plus` da v1, com o corpo de sempre.
// Chave ligada: a rota `/v2/orders/conectar-plus`, que cria o grupo inteiro em uma chamada.
export async function submitConectarPlusOrder(
  body: ConfirmConectarPlusOrderRequestBody,
): Promise<{ status: number; orders: ConfirmOrderResponse[] }> {
  if (!isCreateOrderV2Enabled()) {
    const response = await confirmConectarPlusOrder(body);
    return { status: response.status, orders: response.data?.data };
  }

  const result = await createConectarPlusOrderV2({
    restaurant: { id: body.restaurant.id },
    suppliers: body.suppliers,
    deliveryDate: body.deliveryDate,
    appVersion: body.appVersion,
    creditCardId: body.creditCardId,
  });

  // A rota nova não apaga o carrinho da v1 (o `/confirm/conectar-plus` apagava), e só se apaga uma
  // vez, depois do grupo inteiro: apagar por fornecedor deixaria o carrinho pela metade se algo
  // falhasse no meio. Os pedidos já foram criados: falhar aqui não pode desfazer nem esconder o sucesso.
  try {
    await deleteServerCart(body.restaurant);
  } catch (error) {
    console.error('Erro ao apagar o carrinho depois do pedido:', describeHttpFailure(error));
  }

  return { status: result.status, orders: result.data };
}
