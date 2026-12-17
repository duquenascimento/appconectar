import { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { describeHttpFailure, getHttpStatus, withLegacyRouteFallback } from './orderRouteFallback';

const httpError = (status: number) =>
  new AxiosError(
    `Request failed with status code ${status}`,
    'ERR_BAD_RESPONSE',
    { headers: { Authorization: 'Bearer segredo' } } as unknown as InternalAxiosRequestConfig,
    {},
    {
      status,
      data: {},
      statusText: '',
      headers: {},
      config: {} as InternalAxiosRequestConfig,
    },
  );

describe('orderRouteFallback', () => {
  const consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(() => {
    consoleWarn.mockRestore();
  });

  it('devolve o resultado da rota nova sem chamar a rota atual', async () => {
    const newRoute = jest.fn().mockResolvedValue('novo');
    const legacyRoute = jest.fn().mockResolvedValue('atual');

    await expect(withLegacyRouteFallback(newRoute, legacyRoute)).resolves.toBe('novo');
    expect(legacyRoute).not.toHaveBeenCalled();
  });

  it.each([502, 503])('cai para a rota atual quando a rota nova responde %i', async (status) => {
    const newRoute = jest.fn().mockRejectedValue(httpError(status));
    const legacyRoute = jest.fn().mockResolvedValue('atual');

    await expect(withLegacyRouteFallback(newRoute, legacyRoute)).resolves.toBe('atual');
    expect(legacyRoute).toHaveBeenCalledTimes(1);
  });

  it.each([400, 401, 403, 404, 422, 500, 504])(
    'não cai para a rota atual quando a rota nova responde %i',
    async (status) => {
      const error = httpError(status);
      const newRoute = jest.fn().mockRejectedValue(error);
      const legacyRoute = jest.fn().mockResolvedValue('atual');

      await expect(withLegacyRouteFallback(newRoute, legacyRoute)).rejects.toBe(error);
      expect(legacyRoute).not.toHaveBeenCalled();
    },
  );

  it('não cai para a rota atual quando a rede falha sem resposta', async () => {
    const error = new AxiosError('Network Error', 'ERR_NETWORK');
    const newRoute = jest.fn().mockRejectedValue(error);
    const legacyRoute = jest.fn().mockResolvedValue('atual');

    await expect(withLegacyRouteFallback(newRoute, legacyRoute)).rejects.toBe(error);
    expect(legacyRoute).not.toHaveBeenCalled();
  });

  it('não cai para a rota atual em erro que não é do axios', async () => {
    const error = new TypeError('falha local');
    const legacyRoute = jest.fn().mockResolvedValue('atual');

    await expect(
      withLegacyRouteFallback(jest.fn().mockRejectedValue(error), legacyRoute),
    ).rejects.toBe(error);
    expect(legacyRoute).not.toHaveBeenCalled();
  });

  it('propaga o erro da rota atual quando a queda também falha', async () => {
    const legacyError = httpError(500);

    await expect(
      withLegacyRouteFallback(
        jest.fn().mockRejectedValue(httpError(503)),
        jest.fn().mockRejectedValue(legacyError),
      ),
    ).rejects.toBe(legacyError);
  });

  it('registra só o status ao cair, sem o erro cru', async () => {
    await withLegacyRouteFallback(
      jest.fn().mockRejectedValue(httpError(503)),
      jest.fn().mockResolvedValue('atual'),
    );

    expect(consoleWarn).toHaveBeenCalledTimes(1);
    const [message, ...rest] = consoleWarn.mock.calls[0];
    expect(message).toContain('503');
    expect(message).not.toContain('segredo');
    expect(rest).toHaveLength(0);
  });

  it('descreve a falha só com o status', () => {
    expect(getHttpStatus(httpError(404))).toBe(404);
    expect(getHttpStatus(new Error('x'))).toBeUndefined();
    expect(describeHttpFailure(httpError(404))).toBe('status 404');
    expect(describeHttpFailure(new AxiosError('Network Error'))).toBe('sem resposta do servidor');
  });
});
