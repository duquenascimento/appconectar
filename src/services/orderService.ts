import axios, { AxiosError, HttpStatusCode, InternalAxiosRequestConfig } from 'axios';
import type { ConectarPlusSupplier } from '@/app/quotationDetailsScreen';
import { CombinationMissingProducts } from '../types/combinationTypes';
import { CancelationOrderErrorKind, CancelOrderResult } from '../types/cancelOrderTypes';
import { getToken } from '../utils/utils';
import { OrderData, OrderHistory } from '../types/IOrder';
import { Supplier } from '../types/types';
import { OrderDetailV2Response, OrderListV2Response } from '../types/orderV2Types';
import { mapV2OrderDetail, mapV2OrderList } from '../utils/orderV2Mapper';
import { describeHttpFailure, getHttpStatus, withLegacyRouteFallback } from './orderRouteFallback';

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

// A v1 espera o serviço de pedidos por até 60 s. O app espera mais: se desistisse antes, o cliente
// repetiria um pedido que a v1 ainda está criando.
export const CREATE_ORDER_V2_TIMEOUT_MS = 70000;

// Mesma mensagem que a v1 devolve quando o serviço de pedidos está indisponível.
export const CREATE_ORDER_UNAVAILABLE_MESSAGE =
  'Não foi possível finalizar o pedido agora. Tente novamente em instantes.';

// Status em que a v1 devolve um texto em português próprio para o cliente.
const CREATE_ORDER_V2_MESSAGE_STATUSES = [400, 401, 403, 404, 409, 422];

export interface CreateOrderV2RequestBody {
  supplier: Supplier;
  restaurant: { id: string };
  appVersion: string;
  creditCardId?: string;
  deliveryDate?: string | undefined | null;
}

const pickText = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;

// Erro só com o status e o texto do corpo: o erro cru do axios carrega o cabeçalho Authorization
// e o corpo do pedido (config), e o `extractErrorMessage` lê `response.data.msg ?? message`.
const buildMessageError = (error: unknown): AxiosError => {
  const data = axios.isAxiosError(error) ? error.response?.data : undefined;
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const status = getHttpStatus(error) as number;

  return new AxiosError(
    `Request failed with status code ${status}`,
    AxiosError.ERR_BAD_REQUEST,
    undefined,
    undefined,
    {
      status,
      statusText: '',
      headers: {},
      config: {} as InternalAxiosRequestConfig,
      data: { msg: pickText(record.msg), message: pickText(record.message) },
    },
  );
};

// Chamada de criação de pedido à v1, comum às duas rotas. Nunca repete a chamada: o pedido tem
// efeito financeiro e a v2 não tem chave de idempotência, então só o cliente pode tentar de novo.
const postCreateOrder = async <TResponse>(
  path: string,
  requestBody: object,
  logLabel: string,
): Promise<TResponse> => {
  const token = await getToken();

  try {
    const response = await axios.post<TResponse>(`${API_URL}${path}`, requestBody, {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      timeout: CREATE_ORDER_V2_TIMEOUT_MS,
    });
    return response.data;
  } catch (error) {
    console.error(logLabel, describeHttpFailure(error));

    const status = getHttpStatus(error);
    if (status !== undefined && CREATE_ORDER_V2_MESSAGE_STATUSES.includes(status)) {
      throw buildMessageError(error);
    }
    // Sem resposta (tempo limite, rede) ou 5xx: para o cliente é falha, nunca dúvida.
    throw new Error(CREATE_ORDER_UNAVAILABLE_MESSAGE);
  }
};

// Criação do pedido simples pela rota `POST /v2/orders` da v1.
export const createOrderV2 = async (
  body: CreateOrderV2RequestBody,
): Promise<{ status: number; data: ConfirmOrderResponse }> => {
  // Lista fechada, montada campo a campo: a v1 lê o resto do banco dela.
  const requestBody: CreateOrderV2RequestBody = {
    supplier: body.supplier,
    restaurant: { id: body.restaurant.id },
    appVersion: body.appVersion,
    deliveryDate: body.deliveryDate,
    ...(body.creditCardId ? { creditCardId: body.creditCardId } : {}),
  };

  return postCreateOrder<{ status: number; data: ConfirmOrderResponse }>(
    '/v2/orders',
    requestBody,
    'Erro ao criar pedido pela rota nova:',
  );
};

export interface CreateConectarPlusOrderV2RequestBody {
  restaurant: { id: string };
  suppliers: ConectarPlusSupplier[];
  deliveryDate: string;
  appVersion: string;
  creditCardId?: string;
}

export interface ConectarPlusOrdersV2Response {
  status: number;
  data: ConfirmOrderResponse[];
}

// A lista precisa trazer um pedido por fornecedor, cada um com o id do pedido e o do fornecedor:
// a tela associa um ao outro pelo `externalId`. Qualquer outra forma não prova que o grupo foi criado.
const isConectarPlusOrdersResponse = (value: unknown): value is ConectarPlusOrdersV2Response => {
  if (!value || typeof value !== 'object') return false;
  const { status, data } = value as Record<string, unknown>;

  return (
    status === 200 &&
    Array.isArray(data) &&
    data.length > 0 &&
    data.every(
      (item) =>
        !!item &&
        typeof item === 'object' &&
        pickText((item as Record<string, unknown>).orderId) !== undefined &&
        pickText((item as Record<string, unknown>).externalId) !== undefined,
    )
  );
};

// Criação do grupo do Conéctar+ em uma chamada: ou todos os pedidos são criados, ou nenhum.
export const createConectarPlusOrderV2 = async (
  body: CreateConectarPlusOrderV2RequestBody,
): Promise<ConectarPlusOrdersV2Response> => {
  // Lista fechada, montada campo a campo. Os fornecedores seguem como a tela os tem: quem descarta
  // o que não é contrato é a v1.
  const requestBody: CreateConectarPlusOrderV2RequestBody = {
    restaurant: { id: body.restaurant.id },
    suppliers: body.suppliers,
    deliveryDate: body.deliveryDate,
    appVersion: body.appVersion,
    ...(body.creditCardId ? { creditCardId: body.creditCardId } : {}),
  };

  const response = await postCreateOrder<unknown>(
    '/v2/orders/conectar-plus',
    requestBody,
    'Erro ao criar pedidos do Conéctar+ pela rota nova:',
  );

  if (!isConectarPlusOrdersResponse(response)) {
    console.error('Resposta inválida ao criar pedidos do Conéctar+.');
    throw new Error(CREATE_ORDER_UNAVAILABLE_MESSAGE);
  }

  return { status: response.status, data: response.data };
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
