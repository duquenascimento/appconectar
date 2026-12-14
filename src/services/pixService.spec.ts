import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { getPixChargeByOrderId } from './pixService';

// Mock completo de propósito: `requireActual` arrastaria expo-secure-store e js-cookie.
jest.mock('../utils/utils', () => ({
  getToken: jest.fn().mockResolvedValue('token-longo'),
  STORAGE_DEFAULT_KEYS: {},
}));

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const HEADERS = { 'Content-Type': 'application/json', Authorization: 'Bearer token-longo' };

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

const pix = {
  id: '1',
  transactionId: 10,
  txId: 'tx',
  status_id: 8,
  qrCode: '000201...',
  encodedImage: 'base64',
  expirationDate: '2026-12-11T14:00:00.000Z',
  createdAt: '2026-12-11T13:30:00.000Z',
  updatedAt: '2026-12-11T13:30:00.000Z',
};

describe('pixService - getPixChargeByOrderId', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  const consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const axiosGet = jest.spyOn(axios, 'get');

  beforeEach(() => {
    jest.clearAllMocks();
    axiosGet.mockReset();
  });

  afterAll(() => {
    consoleError.mockRestore();
    consoleWarn.mockRestore();
    axiosGet.mockRestore();
  });

  it('chama a rota nova com o id do pedido e o token', async () => {
    axiosGet.mockResolvedValue({ data: pix });

    await getPixChargeByOrderId('46367_C757_P3');

    expect(axiosGet).toHaveBeenCalledTimes(1);
    expect(axiosGet).toHaveBeenCalledWith(`${API_URL}/v2/orders/46367_C757_P3/pix`, {
      headers: HEADERS,
    });
  });

  it('devolve o corpo do PIX quando a rota responde 200 com corpo', async () => {
    axiosGet.mockResolvedValue({ data: pix });

    await expect(getPixChargeByOrderId('46367_C757_P3')).resolves.toBe(pix);
  });

  it('devolve null quando a rota responde 200 com corpo null', async () => {
    axiosGet.mockResolvedValue({ data: null });

    await expect(getPixChargeByOrderId('46367_C757_P3')).resolves.toBeNull();
  });

  it('devolve null quando a rota responde 200 com corpo vazio', async () => {
    axiosGet.mockResolvedValue({ data: '' });

    await expect(getPixChargeByOrderId('46367_C757_P3')).resolves.toBeNull();
  });

  it('mostra a mensagem do servidor quando o pedido não é encontrado (404)', async () => {
    axiosGet.mockRejectedValue(httpError(404, { status: 404, msg: 'Pedido não encontrado' }));

    await expect(getPixChargeByOrderId('46361_C757')).rejects.toThrow('Pedido não encontrado');
    expect(axiosGet).toHaveBeenCalledTimes(1);
  });

  it.each([502, 503])('cai para a rota atual, exatamente como era, com %i', async (status) => {
    axiosGet.mockRejectedValueOnce(httpError(status)).mockResolvedValueOnce({ data: pix });

    await expect(getPixChargeByOrderId('46367_C757_P3')).resolves.toBe(pix);
    expect(axiosGet).toHaveBeenCalledTimes(2);
    expect(axiosGet).toHaveBeenNthCalledWith(2, `${API_URL}/pix/order/46367_C757_P3`, {
      headers: HEADERS,
    });
  });

  it.each([401, 403, 404, 422, 500])('não cai para a rota atual com %i', async (status) => {
    axiosGet.mockRejectedValue(httpError(status, { msg: 'erro' }));

    await expect(getPixChargeByOrderId('46367_C757_P3')).rejects.toThrow('erro');
    expect(axiosGet).toHaveBeenCalledTimes(1);
  });

  it('não cai para a rota atual quando a rede falha sem resposta', async () => {
    axiosGet.mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'));

    await expect(getPixChargeByOrderId('46367_C757_P3')).rejects.toThrow('Network Error');
    expect(axiosGet).toHaveBeenCalledTimes(1);
  });

  it('nenhum log recebe token, Authorization nem o erro cru', async () => {
    axiosGet.mockRejectedValueOnce(httpError(503)).mockRejectedValueOnce(httpError(500));
    await expect(getPixChargeByOrderId('46367_C757_P3')).rejects.toBeDefined();

    axiosGet.mockRejectedValueOnce(httpError(401));
    await expect(getPixChargeByOrderId('46367_C757_P3')).rejects.toBeDefined();

    const args = [...consoleError.mock.calls, ...consoleWarn.mock.calls].flat();
    expect(args.length).toBeGreaterThan(0);
    args.forEach((arg) => {
      expect(arg).not.toBeInstanceOf(Error);
      const text = typeof arg === 'string' ? arg : JSON.stringify(arg);
      ['token-longo', 'Bearer', 'Authorization'].forEach((word) =>
        expect(text).not.toContain(word),
      );
    });
  });
});
