import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { cancelOrder, getOrder, getOrders } from './orderService';

// Mock completo de propósito: `requireActual` arrastaria expo-secure-store e js-cookie.
jest.mock('../utils/utils', () => ({
  getToken: jest.fn().mockResolvedValue('token-longo'),
  STORAGE_DEFAULT_KEYS: {},
}));

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const AUTH_HEADERS = { Authorization: 'Bearer token-longo' };

const configWithToken = {
  headers: { Authorization: 'Bearer token-longo' },
} as unknown as InternalAxiosRequestConfig;

const httpError = (status: number, data: unknown = { status, msg: 'erro' }) =>
  new AxiosError(
    `Request failed with status code ${status}`,
    'ERR_BAD_RESPONSE',
    configWithToken,
    {},
    {
      status,
      data,
      statusText: '',
      headers: {},
      config: {} as InternalAxiosRequestConfig,
    },
  );

const networkError = () => new AxiosError('Network Error', 'ERR_NETWORK', configWithToken);

const v2Order = (id: string | null, overrides: Record<string, unknown> = {}) => ({
  id,
  status_id: 8,
  totalConectar: '110.50',
  paymentWay: 'AV00',
  deliveryDate: '2026-12-11',
  orderDate: '2026-12-11',
  orderHour: '10:47:07',
  orderDocument: null,
  orderInvoices: { filePath: [] },
  supplier: { nomefornecedor: 'Umehara Alimentos' },
  ...overrides,
});

const v2Detail = {
  status: 200,
  data: {
    id: '46367_C757_P3',
    status_id: 8,
    paymentWay: 'AV00',
    totalConectar: '25.97',
    totalSupplier: '25.97',
    tax: '0.052632',
    deliveryDate: '2026-12-11',
    orderDate: '2026-12-11',
    orderHour: '10:47:07',
    supplierId: 'F50',
    restaurantId: 'C757',
    orderDocument: 'https://exemplo/recibo.pdf',
    orderInvoices: { filePath: [] },
    calcOrderAgain: {
      data: [{ supplier: { externalId: 'F50', name: 'Umehara Alimentos', product: [] } }],
    },
    cancelationRule: { criteria: 'EXPIRED', remainingSeconds: 0, deadline: null },
  },
};

describe('orderService', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  const consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const consoleLog = jest.spyOn(console, 'log').mockImplementation(() => {});
  const axiosGet = jest.spyOn(axios, 'get');
  const axiosDelete = jest.spyOn(axios, 'delete');

  beforeEach(() => {
    jest.clearAllMocks();
    axiosGet.mockReset();
    axiosDelete.mockReset();
  });

  afterAll(() => {
    consoleError.mockRestore();
    consoleWarn.mockRestore();
    consoleLog.mockRestore();
    axiosGet.mockRestore();
    axiosDelete.mockRestore();
  });

  describe('getOrders', () => {
    it('chama a rota nova com o token, o restaurante, a página e o limite', async () => {
      axiosGet.mockResolvedValue({
        data: { orders: [v2Order('46367_C757_P3')], total: 1, totalPages: 1 },
      });

      await getOrders(1, 50, 'C757');

      expect(axiosGet).toHaveBeenCalledTimes(1);
      expect(axiosGet).toHaveBeenCalledWith(`${API_URL}/v2/orders`, {
        headers: AUTH_HEADERS,
        params: { restaurantId: 'C757', page: 1, limit: 50 },
      });
    });

    it('usa 100 como limite padrão e nunca manda mais que 100', async () => {
      axiosGet.mockResolvedValue({ data: { orders: [], total: 0, totalPages: 0 } });

      await getOrders(1, undefined, 'C757');
      await getOrders(1, 200, 'C757');
      await getOrders(2, 101, 'C757');

      const params = axiosGet.mock.calls.map(([, config]) => config?.params);
      expect(params.map((p) => p.limit)).toEqual([100, 100, 100]);
      expect(params[2].page).toBe(2);
    });

    it('traduz a resposta para o formato que a tela lê', async () => {
      axiosGet.mockResolvedValue({
        data: { orders: [v2Order('46367_C757_P3')], total: 1, totalPages: 1 },
      });

      const orders = await getOrders(1, 100, 'C757');

      expect(orders).toHaveLength(1);
      expect(orders[0]).toMatchObject({
        id: '46367_C757_P3',
        status_id: 8,
        paymentWay: 'AV00',
        deliveryDate: '2026-12-11',
        totalConectar: '110.50',
        supplier: { nomefornecedor: 'Umehara Alimentos' },
      });
    });

    it('descarta os itens sem id e devolve só os que têm', async () => {
      axiosGet.mockResolvedValue({
        data: {
          orders: [v2Order(null), v2Order('46367_C757_P3'), v2Order(null, { status_id: 12 })],
          total: 3,
          totalPages: 1,
        },
      });

      const orders = await getOrders(1, 100, 'C757');

      expect(orders.map((order) => order.id)).toEqual(['46367_C757_P3']);
      expect(consoleWarn).toHaveBeenCalledWith('Pedidos sem identificador descartados da lista: 2');
    });

    it('cai para a rota atual, exatamente como era, quando a rota nova responde 503', async () => {
      const legacyOrders = [{ id: '1_C757', totalConectar: 10 }];
      axiosGet
        .mockRejectedValueOnce(httpError(503))
        .mockResolvedValueOnce({ data: { orders: legacyOrders } });

      const orders = await getOrders(1, 100, 'C757');

      expect(orders).toBe(legacyOrders);
      expect(axiosGet).toHaveBeenCalledTimes(2);
      expect(axiosGet).toHaveBeenNthCalledWith(2, `${API_URL}/orders/filter`, {
        headers: AUTH_HEADERS,
        params: { restaurantId: 'C757', page: 1, limit: 100 },
      });
    });

    it('cai para a rota atual quando a rota nova responde 502', async () => {
      axiosGet
        .mockRejectedValueOnce(httpError(502))
        .mockResolvedValueOnce({ data: { orders: [] } });

      await expect(getOrders(1, 100, 'C757')).resolves.toEqual([]);
      expect(axiosGet).toHaveBeenCalledTimes(2);
    });

    it.each([401, 403, 404, 422, 500])('não cai para a rota atual com %i', async (status) => {
      const error = httpError(status);
      axiosGet.mockRejectedValue(error);

      await expect(getOrders(1, 100, 'C757')).rejects.toBe(error);
      expect(axiosGet).toHaveBeenCalledTimes(1);
    });

    it('não cai para a rota atual quando a rede falha sem resposta', async () => {
      const error = networkError();
      axiosGet.mockRejectedValue(error);

      await expect(getOrders(1, 100, 'C757')).rejects.toBe(error);
      expect(axiosGet).toHaveBeenCalledTimes(1);
    });
  });

  describe('getOrder', () => {
    it('chama a rota nova com o id do pedido e o token', async () => {
      axiosGet.mockResolvedValue({ data: v2Detail });

      await getOrder('46367_C757_P3');

      expect(axiosGet).toHaveBeenCalledTimes(1);
      expect(axiosGet).toHaveBeenCalledWith(`${API_URL}/v2/orders/46367_C757_P3`, {
        headers: AUTH_HEADERS,
      });
    });

    it('traduz a resposta para o formato que a tela lê', async () => {
      axiosGet.mockResolvedValue({ data: v2Detail });

      const result = await getOrder('46367_C757_P3');

      expect(result.status).toBe(200);
      expect(result.data).toMatchObject({
        id: '46367_C757_P3',
        status_id: 8,
        paymentWay: 'AV00',
        supplierId: 'F50',
        totalConectar: '25.97',
        orderDocument: 'https://exemplo/recibo.pdf',
        orderInvoices: { filePath: [] },
        cancelationRule: { criteria: 'EXPIRED', remainingSeconds: 0, deadline: null },
      });
      expect(result.data.calcOrderAgain.data[0].supplier.name).toBe('Umehara Alimentos');
    });

    it('não chama nenhuma rota sem o id do pedido', async () => {
      await expect(getOrder('')).rejects.toThrow('Pedido selecionado não encontrado.');
      expect(axiosGet).not.toHaveBeenCalled();
    });

    it.each([502, 503])('cai para a rota atual quando a rota nova responde %i', async (status) => {
      const legacyBody = { status: 200, data: { id: '46367_C757_P3' } };
      axiosGet.mockRejectedValueOnce(httpError(status)).mockResolvedValueOnce({ data: legacyBody });

      await expect(getOrder('46367_C757_P3')).resolves.toBe(legacyBody);
      expect(axiosGet).toHaveBeenNthCalledWith(2, `${API_URL}/orders/46367_C757_P3`, {
        headers: AUTH_HEADERS,
      });
    });

    it.each([401, 403, 404, 422, 500])('não cai para a rota atual com %i', async (status) => {
      const error = httpError(status);
      axiosGet.mockRejectedValue(error);

      await expect(getOrder('46367_C757_P3')).rejects.toBe(error);
      expect(axiosGet).toHaveBeenCalledTimes(1);
    });

    it('não cai para a rota atual quando a rede falha sem resposta', async () => {
      axiosGet.mockRejectedValue(networkError());

      await expect(getOrder('46367_C757_P3')).rejects.toBeInstanceOf(AxiosError);
      expect(axiosGet).toHaveBeenCalledTimes(1);
    });
  });

  describe('cancelOrder', () => {
    it('cancela só pela rota atual, com DELETE, e nunca pela rota nova', async () => {
      axiosDelete.mockResolvedValue({ data: {} });

      await expect(cancelOrder('46367_C757_P3')).resolves.toEqual({ success: true });

      expect(axiosDelete).toHaveBeenCalledTimes(1);
      expect(axiosDelete).toHaveBeenCalledWith(`${API_URL}/orders/46367_C757_P3/cancel`, {
        headers: AUTH_HEADERS,
      });
      expect(String(axiosDelete.mock.calls[0][0])).not.toContain('/v2/');
      expect(axiosGet).not.toHaveBeenCalled();
    });

    it('mantém o tratamento de erro de hoje', async () => {
      axiosDelete.mockRejectedValue(httpError(400, { msg: 'Prazo expirado' }));

      await expect(cancelOrder('46367_C757_P3')).resolves.toMatchObject({
        success: false,
        kind: 'BUSINESS',
        statusCode: 400,
        message: 'Prazo expirado',
      });
    });
  });

  describe('logs', () => {
    const SENSITIVE = ['token-longo', 'Bearer', 'Authorization'];

    const loggedText = () =>
      [consoleError, consoleWarn, consoleLog]
        .flatMap((spy) => spy.mock.calls)
        .flat()
        .map((arg) => {
          if (arg instanceof Error) return `[Error] ${arg.message} ${JSON.stringify(arg)}`;
          return typeof arg === 'string' ? arg : JSON.stringify(arg);
        })
        .join('\n');

    const expectNoLeak = () => {
      const text = loggedText();
      expect(text).not.toBe('');
      SENSITIVE.forEach((word) => expect(text).not.toContain(word));
      [consoleError, consoleWarn, consoleLog]
        .flatMap((spy) => spy.mock.calls)
        .flat()
        .forEach((arg) => expect(arg).not.toBeInstanceOf(Error));
    };

    it('getOrders: nenhum log recebe token, Authorization nem o erro cru', async () => {
      axiosGet.mockRejectedValueOnce(httpError(503)).mockRejectedValueOnce(httpError(500));
      await expect(getOrders(1, 100, 'C757')).rejects.toBeDefined();
      expectNoLeak();
    });

    it('getOrders: sem resposta do servidor', async () => {
      axiosGet.mockRejectedValue(networkError());
      await expect(getOrders(1, 100, 'C757')).rejects.toBeDefined();
      expectNoLeak();
    });

    it('getOrder: nenhum log recebe token, Authorization nem o erro cru', async () => {
      axiosGet.mockRejectedValueOnce(httpError(502)).mockRejectedValueOnce(httpError(404));
      await expect(getOrder('46367_C757_P3')).rejects.toBeDefined();
      expectNoLeak();
    });

    it('getOrder: erro 401 da rota nova', async () => {
      axiosGet.mockRejectedValue(httpError(401));
      await expect(getOrder('46367_C757_P3')).rejects.toBeDefined();
      expectNoLeak();
    });
  });
});
