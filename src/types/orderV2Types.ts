import { OrderData } from './IOrder';

export interface OrderListItemV2 {
  id: string | null;
  status_id: number;
  totalConectar: string;
  paymentWay: string | null;
  deliveryDate: string;
  orderDate: string;
  orderHour: string;
  orderDocument: string | null;
  orderInvoices?: { filePath?: string[] | null } | null;
  supplier?: { nomefornecedor?: string | null } | null;
}

export interface OrderListV2Response {
  orders: OrderListItemV2[];
  total: number;
  totalPages: number;
}

export interface OrderDetailV2Response {
  status: number;
  data: OrderData & { orderInvoices?: { filePath?: string[] | null } | null };
}
