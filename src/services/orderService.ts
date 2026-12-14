import axios, { HttpStatusCode } from 'axios';
import type { ConectarPlusSupplier } from '@/app/quotationDetailsScreen';
import { CombinationMissingProducts } from '../types/combinationTypes';
import { CancelationOrderErrorKind, CancelOrderResult } from '../types/cancelOrderTypes';
import { getToken } from '../utils/utils';
import { OrderData, OrderHistory } from '../types/IOrder';
import { Supplier } from '../types/types';
import { OrderDetailV2Response, OrderListV2Response } from '../types/orderV2Types';
import { mapV2OrderDetail, mapV2OrderList } from '../utils/orderV2Mapper';
import { describeHttpFailure, withLegacyRouteFallback } from './orderRouteFallback';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

const apiClient = axios.create({ baseURL: API_URL, timeout: 30000 });

// A rota nova responde 422 quando o limite passa de 100.
const MAX_ORDERS_PAGE_SIZE = 100;

export const getOrders = async (
  page = 1,
  limit = 100,
  restaurantId: string,
): Promise<OrderHistory[]> => {
  try {
    const headers = { Authorization: `Bearer ${await getToken()}` };

    return await withLegacyRouteFallback(
      async () => {
        const response = await axios.get<OrderListV2Response>(`${API_URL}/v2/orders`, {
          headers,
          params: { restaurantId, page, limit: Math.min(limit, MAX_ORDERS_PAGE_SIZE) },
        });
        return mapV2OrderList(response.data.orders);
      },
      async () => {
        const response = await axios.get(`${API_URL}/orders/filter`, {
          headers,
          params: {
            restaurantId,
            page,
            limit,
          },
        });
        return response.data.orders;
      },
    );
  } catch (error) {
    console.error('Erro ao buscar pedidos:', describeHttpFailure(error));
    throw error;
  }
};

export const getOrder = async (orderId: string) => {
  try {
    if (!orderId) {
      throw new Error('Pedido selecionado não encontrado.');
    }

    const headers = { Authorization: `Bearer ${await getToken()}` };

    return await withLegacyRouteFallback(
      async () => {
        const response = await axios.get<OrderDetailV2Response>(`${API_URL}/v2/orders/${orderId}`, {
          headers,
        });
        return mapV2OrderDetail(response.data);
      },
      async () => {
        const response = await axios.get<{ status: number; data: OrderData }>(
          `${API_URL}/orders/${orderId}`,
          { headers },
        );
        return response.data;
      },
    );
  } catch (error) {
    console.error('Erro ao buscar pedido:', describeHttpFailure(error));
    throw error;
  }
};

export const cancelOrder = async (orderId: string): Promise<CancelOrderResult> => {
  try {
    if (!orderId) {
      throw new Error('Pedido selecionado não encontrado.');
    }

    await axios.delete(`${API_URL}/orders/${orderId}/cancel`, {
      headers: { Authorization: `Bearer ${await getToken()}` },
    });

    return { success: true };
  } catch (error: any) {
    if (error.response) {
      const { status } = error.response;
      const message = error.response.data?.msg ?? 'Não foi possível cancelar o pedido.';

      let errorKind: CancelationOrderErrorKind;
      switch (status) {
        case HttpStatusCode.BadRequest:
          errorKind = CancelationOrderErrorKind.BUSINESS;
          break;
        case HttpStatusCode.NotFound:
          errorKind = CancelationOrderErrorKind.NOT_FOUND;
          break;
        default:
          errorKind = CancelationOrderErrorKind.TECHNICAL;
          break;
      }

      return {
        success: false,
        kind: errorKind,
        statusCode: status,
        message,
      };
    }

    return {
      success: false,
      kind: CancelationOrderErrorKind.TECHNICAL,
      message: 'Erro de conexão. Tente novamente mais tarde',
    };
  }
};

export interface ConfirmOrderRequestBody {
  token: string;
  supplier: Supplier;
  restaurant: any;
  creditCardId?: string;
  appVersion: string;
  deliveryDate?: string | undefined | null;
}

export interface ConfirmOrderResponse {
  orderId: string;
  externalId: string;
  restName: string;
  address: string;
  maxHour: string;
  minHour: string;
  deliveryDateFormated: string;
  paymentWay: string;
}

export const confirmOrder = async (
  body: ConfirmOrderRequestBody,
): Promise<{ status: number; data: ConfirmOrderResponse }> => {
  try {
    const response = await apiClient.post<{ status: number; data: ConfirmOrderResponse }>(
      '/confirm',
      body,
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await getToken()}`,
        },
      },
    );
    return response.data;
  } catch (error) {
    console.error('Erro ao confirmar pedido:', error);
    throw error;
  }
};

export interface ConfirmPremiumOrderRequestBody {
  token: string | null | undefined;
  selectedRestaurant: any;
  deliveryDate?: string | undefined | null;
}

export const confirmPremiumOrder = async (body: ConfirmPremiumOrderRequestBody) => {
  try {
    const response = await apiClient.post('/confirm/premium', body, {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await getToken()}` },
    });
    return response;
  } catch (error) {
    console.error('Erro ao confirmar pedido Premium:', error);
    throw error;
  }
};

export interface ConfirmConectarPlusOrderRequestBody {
  token: string;
  suppliers: ConectarPlusSupplier[];
  restaurant: any;
  deliveryDate: string;
  creditCardId?: string;
  appVersion: string;
  missingProducts: CombinationMissingProducts[];
}

export const confirmConectarPlusOrder = async (body: ConfirmConectarPlusOrderRequestBody) => {
  try {
    const response = await apiClient.post('/confirm/conectar-plus', body, {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await getToken()}` },
    });
    return response;
  } catch (error) {
    console.error('Erro ao confirmar pedido Conéctar+:', error);
    throw error;
  }
};
