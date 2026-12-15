import { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { deleteServerCart } from '../services/cartService';
import {
  ConfirmConectarPlusOrderRequestBody,
  confirmConectarPlusOrder,
  createConectarPlusOrderV2,
  CREATE_ORDER_UNAVAILABLE_MESSAGE,
} from '../services/orderService';
import { submitConectarPlusOrder } from './submitConectarPlusOrder';

jest.mock('../services/orderService', () => ({
  confirmConectarPlusOrder: jest.fn(),
  createConectarPlusOrderV2: jest.fn(),
  CREATE_ORDER_UNAVAILABLE_MESSAGE: 'Não foi possível finalizar o pedido agora.',
}));
jest.mock('../services/cartService', () => ({ deleteServerCart: jest.fn() }));

const mockConfirm = confirmConectarPlusOrder as jest.Mock;
const mockCreate = createConectarPlusOrderV2 as jest.Mock;
const mockDeleteServerCart = deleteServerCart as jest.Mock;

const ORDERS = [
  { orderId: '46108_C941', externalId: 'F50' },
  { orderId: '46108_C941_P2', externalId: 'F51' },
  { orderId: '46108_C941_P3', externalId: 'F52' },
];

const buildBody = (): ConfirmConectarPlusOrderRequestBody => ({
  token: 'token-longo-secreto',
  suppliers: ['F50', 'F51', 'F52'].map((externalId) => ({
    name: `Fornecedor ${externalId}`,
    externalId,
  })) as unknown as ConfirmConectarPlusOrderRequestBody['suppliers'],
  restaurant: { id: 'uuid-restaurante', externalId: 'C941', asaasCustomerId: 'cus_1' },
  deliveryDate: '2026-12-20',
  creditCardId: 'cartao-1',
  appVersion: '1.2.3',
  missingProducts: [
    { name: 'Tomate' },
  ] as unknown as ConfirmConectarPlusOrderRequestBody['missingProducts'],
});

describe('submitConectarPlusOrder', () => {
  const original = process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

  beforeEach(() => {
    jest.clearAllMocks();
    mockConfirm.mockResolvedValue({ status: 200, data: { status: 200, data: ORDERS } });
    mockCreate.mockResolvedValue({ status: 200, data: ORDERS });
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
      'com a chave %p chama só o confirmConectarPlusOrder, com o corpo de hoje idêntico',
      async (value) => {
        if (value === undefined) delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
        else process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = value;
        const body = buildBody();
        // Corpo que o app montava antes, escrito por extenso.
        const corpoAntigo = {
          token: 'token-longo-secreto',
          suppliers: [
            { name: 'Fornecedor F50', externalId: 'F50' },
            { name: 'Fornecedor F51', externalId: 'F51' },
            { name: 'Fornecedor F52', externalId: 'F52' },
          ],
          restaurant: { id: 'uuid-restaurante', externalId: 'C941', asaasCustomerId: 'cus_1' },
          deliveryDate: '2026-12-20',
          creditCardId: 'cartao-1',
          appVersion: '1.2.3',
          missingProducts: [{ name: 'Tomate' }],
        };

        await submitConectarPlusOrder(body);

        expect(mockConfirm).toHaveBeenCalledTimes(1);
        expect(mockConfirm.mock.calls[0][0]).toBe(body);
        expect(mockConfirm.mock.calls[0][0]).toEqual(corpoAntigo);
        expect(mockCreate).not.toHaveBeenCalled();
        expect(mockDeleteServerCart).not.toHaveBeenCalled();
      },
    );

    it('traduz a resposta do axios para a forma da tela: status HTTP e orders', async () => {
      delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;

      await expect(submitConectarPlusOrder(buildBody())).resolves.toEqual({
        status: 200,
        orders: ORDERS,
      });
    });

    it('devolve o status HTTP que o axios trouxe, sem interpretá-lo', async () => {
      delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
      mockConfirm.mockResolvedValue({ status: 202, data: { data: ORDERS } });

      const result = await submitConectarPlusOrder(buildBody());

      expect(result.status).toBe(202);
    });

    it('repassa o erro do confirmConectarPlusOrder sem mexer nele', async () => {
      delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
      const error = new Error('erro da v1');
      mockConfirm.mockRejectedValue(error);

      await expect(submitConectarPlusOrder(buildBody())).rejects.toBe(error);
      expect(mockDeleteServerCart).not.toHaveBeenCalled();
    });
  });

  describe('chave ligada', () => {
    beforeEach(() => {
      process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = 'true';
    });

    it('chama só a rota nova, com o restaurante reduzido ao id, sem token nem missingProducts', async () => {
      const body = buildBody();

      await expect(submitConectarPlusOrder(body)).resolves.toEqual({ status: 200, orders: ORDERS });

      expect(mockConfirm).not.toHaveBeenCalled();
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(mockCreate).toHaveBeenCalledWith({
        restaurant: { id: 'uuid-restaurante' },
        suppliers: body.suppliers,
        deliveryDate: '2026-12-20',
        appVersion: '1.2.3',
        creditCardId: 'cartao-1',
      });
      expect(mockCreate.mock.calls[0][0]).not.toHaveProperty('token');
      expect(mockCreate.mock.calls[0][0]).not.toHaveProperty('missingProducts');
    });

    it('apaga o carrinho uma vez, depois da criação e antes de devolver, mesmo com 3 fornecedores', async () => {
      const ordem: string[] = [];
      let liberarCarrinho: () => void = () => {};
      mockCreate.mockImplementation(async () => {
        ordem.push('criou');
        return { status: 200, data: ORDERS };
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
      const promessa = submitConectarPlusOrder(buildBody()).then((r) => {
        terminou = true;
        ordem.push('devolveu');
        return r;
      });

      await new Promise<void>((resolve) => {
        setImmediate(resolve);
      });
      // A tela só navega quando o submitConectarPlusOrder devolve: ele espera o carrinho.
      expect(terminou).toBe(false);
      expect(mockDeleteServerCart).toHaveBeenCalledTimes(1);
      expect(mockDeleteServerCart.mock.calls[0][0]).toEqual(
        expect.objectContaining({ id: 'uuid-restaurante' }),
      );

      liberarCarrinho();
      await expect(promessa).resolves.toEqual({ status: 200, orders: ORDERS });
      expect(ordem).toEqual(['criou', 'apagando', 'apagou', 'devolveu']);
    });

    it('se apagar o carrinho falhar, o sucesso continua e só o status vai ao log', async () => {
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

      await expect(submitConectarPlusOrder(buildBody())).resolves.toEqual({
        status: 200,
        orders: ORDERS,
      });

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
        mockCreate.mockRejectedValue(error);

        await expect(submitConectarPlusOrder(buildBody())).rejects.toBe(error);

        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(mockDeleteServerCart).not.toHaveBeenCalled();
        expect(mockConfirm).not.toHaveBeenCalled();
      },
    );
  });
});
