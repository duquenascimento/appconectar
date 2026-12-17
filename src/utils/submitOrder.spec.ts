import { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { deleteServerCart } from '../services/cartService';
import {
  ConfirmOrderRequestBody,
  confirmOrder,
  createOrderV2,
  CREATE_ORDER_UNAVAILABLE_MESSAGE,
} from '../services/orderService';
import { Supplier } from '../types/types';
import { submitOrder } from './submitOrder';

jest.mock('../services/orderService', () => ({
  confirmOrder: jest.fn(),
  createOrderV2: jest.fn(),
  CREATE_ORDER_UNAVAILABLE_MESSAGE: 'Não foi possível finalizar o pedido agora.',
}));
jest.mock('../services/cartService', () => ({ deleteServerCart: jest.fn() }));

const mockConfirmOrder = confirmOrder as jest.Mock;
const mockCreateOrderV2 = createOrderV2 as jest.Mock;
const mockDeleteServerCart = deleteServerCart as jest.Mock;

const RESULT = { status: 200, data: { orderId: '46108_C941', externalId: 'F50' } };

const buildBody = (): ConfirmOrderRequestBody => ({
  token: 'token-longo-secreto',
  supplier: { externalId: 'F50', name: 'Umehara' } as unknown as Supplier,
  restaurant: { id: 'uuid-restaurante', externalId: 'C941', asaasCustomerId: 'cus_1' },
  appVersion: '1.2.3',
  creditCardId: 'cartao-1',
  deliveryDate: '2026-12-20',
});

describe('submitOrder', () => {
  const original = process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

  beforeEach(() => {
    jest.clearAllMocks();
    mockConfirmOrder.mockResolvedValue(RESULT);
    mockCreateOrderV2.mockResolvedValue(RESULT);
    mockDeleteServerCart.mockResolvedValue(undefined);
  });

  afterEach(() => {
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
    } else {
      process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = original;
    }
  });

  afterAll(() => {
    consoleError.mockRestore();
  });

  describe('chave desligada', () => {
    it.each([undefined, '', 'false', '1', 'TRUE'])(
      'com a chave %p chama só o confirmOrder, com o corpo de hoje idêntico',
      async (value) => {
        if (value === undefined) delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
        else process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = value;
        const body = buildBody();
        // Corpo que o app montava antes desta fase, escrito por extenso.
        const corpoAntigo = {
          token: 'token-longo-secreto',
          supplier: { externalId: 'F50', name: 'Umehara' },
          restaurant: { id: 'uuid-restaurante', externalId: 'C941', asaasCustomerId: 'cus_1' },
          appVersion: '1.2.3',
          creditCardId: 'cartao-1',
          deliveryDate: '2026-12-20',
        };

        await expect(submitOrder(body)).resolves.toBe(RESULT);

        expect(mockConfirmOrder).toHaveBeenCalledTimes(1);
        expect(mockConfirmOrder.mock.calls[0][0]).toBe(body);
        expect(mockConfirmOrder.mock.calls[0][0]).toEqual(corpoAntigo);
        expect(mockCreateOrderV2).not.toHaveBeenCalled();
      },
    );

    it('não apaga o carrinho (o /confirm da v1 já apaga)', async () => {
      process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = 'false';

      await submitOrder(buildBody());

      expect(mockDeleteServerCart).not.toHaveBeenCalled();
    });

    it('repassa o erro do confirmOrder sem mexer nele', async () => {
      delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
      const error = new Error('erro da v1');
      mockConfirmOrder.mockRejectedValue(error);

      await expect(submitOrder(buildBody())).rejects.toBe(error);
    });
  });

  describe('chave ligada', () => {
    beforeEach(() => {
      process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = 'true';
    });

    it('chama só o createOrderV2, com o restaurante reduzido ao id e sem token', async () => {
      await expect(submitOrder(buildBody())).resolves.toBe(RESULT);

      expect(mockConfirmOrder).not.toHaveBeenCalled();
      expect(mockCreateOrderV2).toHaveBeenCalledTimes(1);
      expect(mockCreateOrderV2).toHaveBeenCalledWith({
        supplier: { externalId: 'F50', name: 'Umehara' },
        restaurant: { id: 'uuid-restaurante' },
        appVersion: '1.2.3',
        creditCardId: 'cartao-1',
        deliveryDate: '2026-12-20',
      });
      expect(mockCreateOrderV2.mock.calls[0][0]).not.toHaveProperty('token');
    });

    it('apaga o carrinho uma vez, com o id, depois da criação e antes de devolver', async () => {
      const ordem: string[] = [];
      let liberarCarrinho: () => void = () => {};
      mockCreateOrderV2.mockImplementation(async () => {
        ordem.push('criou');
        return RESULT;
      });
      mockDeleteServerCart.mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            ordem.push('apagando');
            liberarCarrinho = () => {
              ordem.push('apagou');
              resolve();
            };
          }),
      );

      let terminou = false;
      const promessa = submitOrder(buildBody()).then((r) => {
        terminou = true;
        ordem.push('devolveu');
        return r;
      });

      await new Promise<void>((resolve) => {
        setImmediate(resolve);
      });
      // A tela só navega quando o submitOrder devolve: ele espera o carrinho.
      expect(terminou).toBe(false);
      expect(mockDeleteServerCart).toHaveBeenCalledTimes(1);
      expect(mockDeleteServerCart.mock.calls[0][0]).toEqual(
        expect.objectContaining({ id: 'uuid-restaurante' }),
      );

      liberarCarrinho();
      await expect(promessa).resolves.toBe(RESULT);
      expect(ordem).toEqual(['criou', 'apagando', 'apagou', 'devolveu']);
    });

    it('se apagar o carrinho falhar, o pedido segue sucesso e só o status vai ao log', async () => {
      mockDeleteServerCart.mockRejectedValue(
        new AxiosError(
          'falhou',
          'ERR_BAD_RESPONSE',
          {
            headers: { Authorization: 'Bearer token-longo-secreto' },
          } as unknown as InternalAxiosRequestConfig,
          {},
          {
            status: 500,
            data: {},
            statusText: '',
            headers: {},
            config: {} as InternalAxiosRequestConfig,
          },
        ),
      );

      await expect(submitOrder(buildBody())).resolves.toBe(RESULT);

      const logged = JSON.stringify(consoleError.mock.calls);
      expect(logged).toContain('status 500');
      expect(logged).not.toContain('token-longo-secreto');
    });

    it.each([
      ['falha sem resposta', new Error(CREATE_ORDER_UNAVAILABLE_MESSAGE)],
      ['409 com texto do servidor', new Error('Você já possui um pedido sendo processado.')],
      ['422 com texto do servidor', new Error('Os dados informados são inválidos.')],
    ])(
      'em erro da criação (%s) não apaga o carrinho e não repete a chamada',
      async (_nome, error) => {
        mockCreateOrderV2.mockRejectedValue(error);

        await expect(submitOrder(buildBody())).rejects.toBe(error);

        expect(mockCreateOrderV2).toHaveBeenCalledTimes(1);
        expect(mockDeleteServerCart).not.toHaveBeenCalled();
        expect(mockConfirmOrder).not.toHaveBeenCalled();
      },
    );
  });
});
