import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import type { ConectarPlusSupplier } from '@/app/quotationDetailsScreen';
import { extractErrorMessage } from '../utils/errorUtils';
import {
  CREATE_ORDER_UNAVAILABLE_MESSAGE,
  CREATE_ORDER_V2_TIMEOUT_MS,
  createConectarPlusOrderV2,
  CreateConectarPlusOrderV2RequestBody,
} from './orderService';

// Mock completo de propósito: `requireActual` arrastaria expo-secure-store e js-cookie.
jest.mock('../utils/utils', () => ({
  getToken: jest.fn().mockResolvedValue('token-longo-secreto'),
  STORAGE_DEFAULT_KEYS: {},
}));

const API_URL = process.env.EXPO_PUBLIC_API_URL;

// Fornecedores com campos além do contrato: o app repassa tudo, quem descarta é a v1.
const SUPPLIERS = ['F50', 'F51', 'F52'].map((externalId) => ({
  name: `Fornecedor ${externalId}`,
  externalId,
  image: 'https://imagem.exemplo/logo.png',
  missingItens: 1,
  minimumOrder: 100,
  hour: '18:00',
  star: '4.5',
  sameDayOrders: [],
  openingTime: '08:00',
  discount: { orderValue: 250, discount: 10, orderValueFinish: 240, product: [{ sku: 'S1' }] },
})) as unknown as ConectarPlusSupplier[];

const requestBody = (
  overrides: Record<string, unknown> = {},
): CreateConectarPlusOrderV2RequestBody =>
  ({
    restaurant: { id: 'uuid-restaurante' },
    suppliers: SUPPLIERS,
    deliveryDate: '2026-12-20',
    appVersion: '1.2.3',
    creditCardId: 'cartao-1',
    ...overrides,
  }) as CreateConectarPlusOrderV2RequestBody;

const order = (externalId: string, orderId: string) => ({
  orderId,
  externalId,
  restName: 'Restaurante',
  address: 'Rua A, 10',
  maxHour: '18:00',
  minHour: '08:00',
  deliveryDateFormated: '20/12/2026',
  paymentWay: 'AV00',
});

const serverResponse = {
  status: 200,
  data: [order('F50', '46108_C941'), order('F51', '46108_C941_P2'), order('F52', '46108_C941_P3')],
};

// O erro cru do axios carrega o cabeçalho Authorization e o corpo do pedido em `config`.
const rawConfig = {
  headers: { Authorization: 'Bearer token-longo-secreto' },
  data: JSON.stringify({ restaurant: { id: 'uuid-restaurante' }, suppliers: SUPPLIERS }),
} as unknown as InternalAxiosRequestConfig;

const httpError = (status: number, data: unknown) =>
  new AxiosError(
    `Request failed with status code ${status}`,
    'ERR_BAD_RESPONSE',
    rawConfig,
    {},
    { status, data, statusText: '', headers: {}, config: rawConfig },
  );

describe('createConectarPlusOrderV2', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  const axiosPost = jest.spyOn(axios, 'post');

  beforeEach(() => {
    jest.clearAllMocks();
    axiosPost.mockReset();
  });

  afterAll(() => {
    consoleError.mockRestore();
    axiosPost.mockRestore();
  });

  it('chama POST /v2/orders/conectar-plus uma vez, com o token no cabeçalho, e devolve a lista', async () => {
    axiosPost.mockResolvedValue({ data: serverResponse });

    await expect(createConectarPlusOrderV2(requestBody())).resolves.toEqual(serverResponse);

    expect(axiosPost).toHaveBeenCalledTimes(1);
    const [url, , config] = axiosPost.mock.calls[0];
    expect(url).toBe(`${API_URL}/v2/orders/conectar-plus`);
    expect(config?.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-longo-secreto',
    });
  });

  it('manda o corpo exato: cinco chaves, restaurant só com id, sem token nem missingProducts', async () => {
    axiosPost.mockResolvedValue({ data: serverResponse });

    // Um chamador descuidado passa o que a v1 não deve receber do app.
    await createConectarPlusOrderV2(
      requestBody({
        token: 'token-do-corpo',
        missingProducts: [{ name: 'Tomate' }],
        externalId: 'C941',
        userEmail: 'cliente@exemplo.com',
        restaurant: { id: 'uuid-restaurante', externalId: 'C941', asaasCustomerId: 'cus_1' },
      }),
    );

    const sent = axiosPost.mock.calls[0][1] as Record<string, unknown>;
    expect(Object.keys(sent).sort()).toEqual(
      ['appVersion', 'creditCardId', 'deliveryDate', 'restaurant', 'suppliers'].sort(),
    );
    expect(sent).toEqual({
      restaurant: { id: 'uuid-restaurante' },
      suppliers: SUPPLIERS,
      deliveryDate: '2026-12-20',
      appVersion: '1.2.3',
      creditCardId: 'cartao-1',
    });
    expect(sent).not.toHaveProperty('token');
    expect(sent).not.toHaveProperty('missingProducts');
    expect(sent).not.toHaveProperty('externalId');
    expect(JSON.stringify(sent)).not.toContain('cus_1');
    expect(JSON.stringify(sent)).not.toContain('cliente@exemplo.com');
  });

  it('repassa os fornecedores sem cortar campo nem item', async () => {
    axiosPost.mockResolvedValue({ data: serverResponse });

    await createConectarPlusOrderV2(requestBody());

    const sent = axiosPost.mock.calls[0][1] as { suppliers: unknown[] };
    expect(sent.suppliers).toHaveLength(3);
    expect(sent.suppliers).toEqual(SUPPLIERS);
    expect(Object.keys(sent.suppliers[0] as object).sort()).toEqual(
      Object.keys(SUPPLIERS[0]).sort(),
    );
  });

  it.each([undefined, '', null])('não manda creditCardId quando vem %p', async (creditCardId) => {
    axiosPost.mockResolvedValue({ data: serverResponse });

    await createConectarPlusOrderV2(requestBody({ creditCardId }));

    expect(axiosPost.mock.calls[0][1]).not.toHaveProperty('creditCardId');
  });

  it('usa tempo limite próprio de 70 s, maior que o de 60 s da v1', async () => {
    axiosPost.mockResolvedValue({ data: serverResponse });

    await createConectarPlusOrderV2(requestBody());

    expect(CREATE_ORDER_V2_TIMEOUT_MS).toBe(70000);
    expect(axiosPost.mock.calls[0][2]?.timeout).toBe(70000);
  });

  it.each([
    ['sem resposta (rede)', new AxiosError('Network Error', 'ERR_NETWORK', rawConfig)],
    ['tempo limite', new AxiosError('timeout of 70000ms exceeded', 'ECONNABORTED', rawConfig)],
    ['500', httpError(500, { message: 'erro interno' })],
    ['502', httpError(502, { msg: 'Bad Gateway' })],
    ['503', httpError(503, { msg: 'Serviço fora do ar' })],
    ['429', httpError(429, { msg: 'Muitas requisições' })],
  ])('%s: falha com a mensagem neutra e chama a rota uma única vez', async (_nome, error) => {
    axiosPost.mockRejectedValue(error);

    const failure = await createConectarPlusOrderV2(requestBody()).catch((e) => e);

    expect(failure).toBeInstanceOf(Error);
    expect(failure.message).toBe(CREATE_ORDER_UNAVAILABLE_MESSAGE);
    expect(extractErrorMessage(failure)).toBe(CREATE_ORDER_UNAVAILABLE_MESSAGE);
    expect(failure.message).not.toMatch(/criado/i);
    expect(failure.message).not.toMatch(/Pedidos/);
    expect(axiosPost).toHaveBeenCalledTimes(1);
  });

  it.each<[number, Record<string, string>]>([
    [409, { msg: 'Você já possui um pedido sendo processado.' }],
    [409, { message: 'Você já possui um pedido sendo processado.' }],
    [422, { msg: 'Os dados informados são inválidos.' }],
    [422, { message: 'Os dados informados são inválidos.' }],
    [404, { msg: 'Fornecedor não encontrado' }],
    [403, { message: 'Acesso negado' }],
    [401, { message: 'Não autorizado' }],
    [400, { msg: 'Data de entrega inválida' }],
  ])('%i: preserva o status e o texto do servidor (%j) sem repetir', async (status, data) => {
    axiosPost.mockRejectedValue(httpError(status, data));

    const error = await createConectarPlusOrderV2(requestBody()).catch((e) => e);

    expect(axiosPost).toHaveBeenCalledTimes(1);
    expect(error).toBeInstanceOf(AxiosError);
    expect(error.response.status).toBe(status);
    expect(extractErrorMessage(error)).toBe(Object.values(data)[0]);
  });

  it('o erro com texto do servidor não leva cabeçalho nem corpo do pedido', async () => {
    axiosPost.mockRejectedValue(httpError(409, { msg: 'Já há pedido sendo processado.' }));

    const error = await createConectarPlusOrderV2(requestBody()).catch((e) => e);

    expect(error.config).toBeUndefined();
    expect(error.request).toBeUndefined();
    expect(JSON.stringify(error)).not.toContain('token-longo-secreto');
    expect(JSON.stringify(error)).not.toContain('uuid-restaurante');
    expect(JSON.stringify(error)).not.toContain('Fornecedor F50');
  });

  it.each([
    ['data vazio', { status: 200, data: [] }],
    ['data objeto', { status: 200, data: order('F50', '46108_C941') }],
    ['data nulo', { status: 200, data: null }],
    ['data texto', { status: 200, data: 'ok' }],
    ['sem data', { status: 200 }],
    [
      'item sem orderId',
      { status: 200, data: [order('F50', '46108_C941'), { externalId: 'F51' }] },
    ],
    ['item sem externalId', { status: 200, data: [{ orderId: '46108_C941' }] }],
    ['orderId vazio', { status: 200, data: [order('F50', '')] }],
    ['externalId vazio', { status: 200, data: [order('', '46108_C941')] }],
    ['orderId que não é texto', { status: 200, data: [{ ...order('F50', 'x'), orderId: 10 }] }],
    ['item nulo', { status: 200, data: [null] }],
    ['status diferente de 200 no corpo', { status: 201, data: serverResponse.data }],
    ['sem status no corpo', { data: serverResponse.data }],
    ['corpo nulo', null],
    ['corpo texto', 'ok'],
  ])('resposta inválida (%s): falha neutra, sem repetir', async (_nome, body) => {
    axiosPost.mockResolvedValue({ data: body });

    const failure = await createConectarPlusOrderV2(requestBody()).catch((e) => e);

    expect(failure).toBeInstanceOf(Error);
    expect(failure.message).toBe(CREATE_ORDER_UNAVAILABLE_MESSAGE);
    expect(axiosPost).toHaveBeenCalledTimes(1);
  });

  it('não loga o corpo do pedido, os fornecedores, o token nem o objeto restaurant', async () => {
    axiosPost.mockRejectedValue(httpError(503, { msg: 'fora do ar' }));

    await createConectarPlusOrderV2(requestBody()).catch(() => undefined);

    expect(consoleError).toHaveBeenCalled();
    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).not.toContain('token-longo-secreto');
    expect(logged).not.toContain('uuid-restaurante');
    expect(logged).not.toContain('Fornecedor');
    expect(logged).not.toContain('F50');
    expect(logged).not.toContain('cartao-1');
    expect(logged).toContain('status 503');
  });

  it('loga só "sem resposta do servidor" quando a rede falha', async () => {
    axiosPost.mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK', rawConfig));

    await createConectarPlusOrderV2(requestBody()).catch(() => undefined);

    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).toContain('sem resposta do servidor');
    expect(logged).not.toContain('token-longo-secreto');
  });

  it('na resposta inválida o log é texto fixo, sem a resposta nem o pedido', async () => {
    axiosPost.mockResolvedValue({
      data: { status: 200, data: [{ orderId: '', externalId: 'F50', address: 'Rua Secreta, 1' }] },
    });

    await createConectarPlusOrderV2(requestBody()).catch(() => undefined);

    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).toContain('Resposta inválida');
    expect(logged).not.toContain('Rua Secreta');
    expect(logged).not.toContain('F50');
    expect(logged).not.toContain('token-longo-secreto');
    expect(logged).not.toContain('uuid-restaurante');
  });
});
