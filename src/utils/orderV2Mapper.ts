import { OrderHistory } from '../types/IOrder';
import { OrderDetailV2Response, OrderListItemV2 } from '../types/orderV2Types';

const normalizeInvoices = (invoices?: { filePath?: string[] | null } | null) =>
  invoices ? { filePath: Array.isArray(invoices.filePath) ? invoices.filePath : [] } : undefined;

const hasId = (order: OrderListItemV2): order is OrderListItemV2 & { id: string } =>
  typeof order.id === 'string' && order.id.trim() !== '';

// A rota nova também lista pedidos que só existem na v2 e vêm sem id. A tela não
// consegue abrir nem referenciar esses pedidos, então eles ficam de fora da lista.
export function mapV2OrderList(orders: OrderListItemV2[]): OrderHistory[] {
  if (!Array.isArray(orders)) {
    throw new Error('Resposta inesperada ao buscar pedidos.');
  }

  const withId = orders.filter(hasId);
  const discarded = orders.length - withId.length;
  if (discarded > 0) {
    console.warn(`Pedidos sem identificador descartados da lista: ${discarded}`);
  }

  return withId.map((order) => {
    const supplierName = order.supplier?.nomefornecedor;

    return {
      id: order.id,
      status_id: order.status_id,
      totalConectar: order.totalConectar,
      paymentWay: order.paymentWay ?? '',
      deliveryDate: order.deliveryDate,
      orderDate: order.orderDate,
      orderHour: order.orderHour,
      orderDocument: order.orderDocument,
      orderInvoices: normalizeInvoices(order.orderInvoices),
      supplier: supplierName ? { nomefornecedor: supplierName } : undefined,
    };
  });
}

export function mapV2OrderDetail(body: OrderDetailV2Response): OrderDetailV2Response {
  if (!body?.data) {
    throw new Error('Resposta inesperada ao buscar pedido.');
  }

  const { orderInvoices, ...order } = body.data;
  const invoices = normalizeInvoices(orderInvoices);

  return {
    status: body.status,
    data: invoices ? { ...order, orderInvoices: invoices } : order,
  };
}
