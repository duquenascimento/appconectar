import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { Supplier } from '../types/types';
import { extractErrorMessage } from '../utils/errorUtils';
import {
  CREATE_ORDER_UNAVAILABLE_MESSAGE,
  CREATE_ORDER_V2_TIMEOUT_MS,
  createOrderV2,
  CreateOrderV2RequestBody,
} from './orderService';

// Mock completo de propósito: `requireActual` arrastaria expo-secure-store e js-cookie.
jest.mock('../utils/utils', () => ({
  getToken: jest.fn().mockResolvedValue('token-longo-secreto'),
  STORAGE_DEFAULT_KEYS: {},
}));

const API_URL = process.env.EXPO_PUBLIC_API_URL;

const SUPPLIER = { externalId: 'F50', name: 'Umehara Alimentos' } as unknown as Supplier;

const requestBody = (overrides: Record<string, unknown> = {}): CreateOrderV2RequestBody =>
  ({
    supplier: SUPPLIER,
    restaurant: { id: 'uuid-restaurante' },
    appVersion: '1.2.3',
    creditCardId: 'cartao-1',
    deliveryDate: '2026-12-20',
    ...overrides,
  }) as CreateOrderV2RequestBody;

const serverResponse = {
  status: 200,
  data: {
    orderId: '46108_C941',
    externalId: 'F50',
    restName: 'Restaurante',
    address: 'Rua A, 10',
    maxHour: '18:00',
    minHour: '08:00',
    deliveryDateFormated: '20/12/2026',
    paymentWay: 'AV00',
  },
};

// O erro cru do axios carrega o cabeçalho Authorization e o corpo do pedido em `config`.
const rawConfig = {
  headers: { Authorization: 'Bearer token-longo-secreto' },
  data: JSON.stringify({ supplier: SUPPLIER, restaurant: { id: 'uuid-restaurante' } }),
} as unknown as InternalAxiosRequestConfig;

const httpError = (status: number, data: unknown) =>
  new AxiosError(
    `Request failed with status code ${status}`,
    'ERR_BAD_RESPONSE',
    rawConfig,
    {},
    { status, data, statusText: '', headers: {}, config: rawConfig },
  );

describe('createOrderV2', () => {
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

  it('chama POST /v2/orders uma vez, com o token no cabeçalho, e devolve a resposta', async () => {
    axiosPost.mockResolvedValue({ data: serverResponse });

    await expect(createOrderV2(requestBody())).resolves.toEqual(serverResponse);

    expect(axiosPost).toHaveBeenCalledTimes(1);
    const [url, , config] = axiosPost.mock.calls[0];
    expect(url).toBe(`${API_URL}/v2/orders`);
    expect(config?.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-longo-secreto',
    });
  });

  it('manda o corpo exato: cinco chaves, restaurant só com id, sem token', async () => {
    axiosPost.mockResolvedValue({ data: serverResponse });

    // Um chamador descuidado passa o restaurante inteiro e campos que a v1 não deve receber.
    await createOrderV2(
      requestBody({
        token: 'token-do-corpo',
        externalId: 'C941',
        restaurant: { id: 'uuid-restaurante', externalId: 'C941', asaasCustomerId: 'cus_1' },
      }),
    );

    const sent = axiosPost.mock.calls[0][1] as Record<string, unknown>;
    expect(Object.keys(sent).sort()).toEqual(
      ['appVersion', 'creditCardId', 'deliveryDate', 'restaurant', 'supplier'].sort(),
    );
    expect(sent).toEqual({
      supplier: SUPPLIER,
      restaurant: { id: 'uuid-restaurante' },
      appVersion: '1.2.3',
      creditCardId: 'cartao-1',
      deliveryDate: '2026-12-20',
    });
    expect(sent).not.toHaveProperty('token');
    expect(sent).not.toHaveProperty('externalId');
  });

  it.each([undefined, '', null])('não manda creditCardId quando vem %p', async (creditCardId) => {
    axiosPost.mockResolvedValue({ data: serverResponse });

    await createOrderV2(requestBody({ creditCardId }));

    expect(axiosPost.mock.calls[0][1]).not.toHaveProperty('creditCardId');
  });

  it('usa tempo limite próprio de 70 s, maior que o de 60 s da v1', async () => {
    axiosPost.mockResolvedValue({ data: serverResponse });

    await createOrderV2(requestBody());

    expect(CREATE_ORDER_V2_TIMEOUT_MS).toBe(70000);
    expect(axiosPost.mock.calls[0][2]?.timeout).toBe(70000);
  });

  it.each([
    ['sem resposta (rede)', new AxiosError('Network Error', 'ERR_NETWORK', rawConfig)],
    ['tempo limite', new AxiosError('timeout of 70000ms exceeded', 'ECONNABORTED', rawConfig)],
    ['502', httpError(502, { msg: 'Bad Gateway' })],
    ['503', httpError(503, { msg: 'Serviço fora do ar' })],
    ['500', httpError(500, { message: 'erro interno' })],
  ])('%s: falha com a mensagem neutra e chama a rota uma única vez', async (_nome, error) => {
    axiosPost.mockRejectedValue(error);

    await expect(createOrderV2(requestBody())).rejects.toThrow(CREATE_ORDER_UNAVAILABLE_MESSAGE);

    expect(axiosPost).toHaveBeenCalledTimes(1);
  });

  it('a mensagem neutra não sugere que o pedido exista', () => {
    expect(CREATE_ORDER_UNAVAILABLE_MESSAGE).toBe(
      'Não foi possível finalizar o pedido agora. Tente novamente em instantes.',
    );
    expect(CREATE_ORDER_UNAVAILABLE_MESSAGE).not.toMatch(/criado/i);
    expect(CREATE_ORDER_UNAVAILABLE_MESSAGE).not.toMatch(/Pedidos/);
  });

  it('o texto mostrado ao cliente na falha sem resposta é a mensagem neutra', async () => {
    axiosPost.mockRejectedValue(new AxiosError('timeout of 70000ms exceeded', 'ECONNABORTED'));

    const error = await createOrderV2(requestBody()).catch((e) => e);

    // `extractErrorMessage` trocaria um timeout cru do axios por "Tempo limite excedido".
    expect(extractErrorMessage(error)).toBe(CREATE_ORDER_UNAVAILABLE_MESSAGE);
  });

  it.each<[number, Record<string, string>]>([
    [409, { msg: 'Você já possui um pedido sendo processado.' }],
    [409, { message: 'Você já possui um pedido sendo processado.' }],
    [422, { msg: 'Os dados informados são inválidos.' }],
    [422, { message: 'Os dados informados são inválidos.' }],
    [404, { msg: 'Pedido não encontrado' }],
    [403, { message: 'Acesso negado' }],
    [401, { message: 'Não autorizado' }],
    [400, { msg: 'Data de entrega inválida' }],
  ])('%i: preserva o status e o texto do servidor (%j) sem repetir', async (status, data) => {
    axiosPost.mockRejectedValue(httpError(status, data));

    const error = await createOrderV2(requestBody()).catch((e) => e);

    expect(axiosPost).toHaveBeenCalledTimes(1);
    expect(error).toBeInstanceOf(AxiosError);
    expect(error.response.status).toBe(status);
    expect(extractErrorMessage(error)).toBe(Object.values(data)[0]);
  });

  it('o erro com texto do servidor não leva cabeçalho nem corpo do pedido', async () => {
    axiosPost.mockRejectedValue(httpError(409, { msg: 'Já há pedido sendo processado.' }));

    const error = await createOrderV2(requestBody()).catch((e) => e);

    expect(error.config).toBeUndefined();
    expect(error.request).toBeUndefined();
    expect(JSON.stringify(error)).not.toContain('token-longo-secreto');
    expect(JSON.stringify(error)).not.toContain('uuid-restaurante');
  });

  it('status com texto, mas sem corpo legível, cai no texto padrão e não quebra', async () => {
    axiosPost.mockRejectedValue(httpError(422, null));

    const error = await createOrderV2(requestBody()).catch((e) => e);

    expect(extractErrorMessage(error)).toBe('Houve um erro ao processar a solicitação.');
  });

  it('não loga o corpo do pedido, o token nem o objeto restaurant', async () => {
    axiosPost.mockRejectedValue(httpError(503, { msg: 'fora do ar' }));

    await createOrderV2(requestBody()).catch(() => undefined);

    expect(consoleError).toHaveBeenCalled();
    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).not.toContain('token-longo-secreto');
    expect(logged).not.toContain('uuid-restaurante');
    expect(logged).not.toContain('Umehara');
    expect(logged).not.toContain('cartao-1');
    expect(logged).toContain('status 503');
  });

  it('loga só "sem resposta do servidor" quando a rede falha', async () => {
    axiosPost.mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK', rawConfig));

    await createOrderV2(requestBody()).catch(() => undefined);

    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).toContain('sem resposta do servidor');
    expect(logged).not.toContain('token-longo-secreto');
  });
});
