import axios from 'axios';
import { deleteServerCart } from './cartService';

// Mock completo de propósito: `requireActual` arrastaria expo-secure-store e js-cookie.
const mockGetToken = jest.fn();
jest.mock('../utils/utils', () => ({
  getToken: () => mockGetToken(),
  STORAGE_DEFAULT_KEYS: {},
}));

describe('deleteServerCart', () => {
  const axiosPost = jest.spyOn(axios, 'post');

  beforeEach(() => {
    jest.clearAllMocks();
    axiosPost.mockReset();
    mockGetToken.mockResolvedValue('token-longo');
  });

  afterAll(() => {
    axiosPost.mockRestore();
  });

  it('faz a mesma chamada do botão "Apagar carrinho": POST /cart/delete-by-id', async () => {
    axiosPost.mockResolvedValue({ data: {} });

    await deleteServerCart({ id: 'uuid-restaurante' });

    expect(axiosPost).toHaveBeenCalledTimes(1);
    const [url, body, config] = axiosPost.mock.calls[0];
    expect(url).toBe(`${process.env.EXPO_PUBLIC_API_URL}/cart/delete-by-id`);
    expect(body).toEqual({ token: 'token-longo', selectedRestaurant: { id: 'uuid-restaurante' } });
    expect(config?.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-longo',
    });
  });

  it('tem tempo limite, para não prender a tela de sucesso', async () => {
    axiosPost.mockResolvedValue({ data: {} });

    await deleteServerCart({ id: 'uuid-restaurante' });

    expect(axiosPost.mock.calls[0][2]?.timeout).toBe(10000);
  });

  it('propaga a falha para quem chama decidir (sem chamar a rede sem token)', async () => {
    mockGetToken.mockResolvedValue(null);

    await expect(deleteServerCart({ id: 'uuid-restaurante' })).rejects.toThrow();
    expect(axiosPost).not.toHaveBeenCalled();

    mockGetToken.mockResolvedValue('token-longo');
    axiosPost.mockRejectedValue(new Error('falhou'));
    await expect(deleteServerCart({ id: 'uuid-restaurante' })).rejects.toThrow('falhou');
  });
});
