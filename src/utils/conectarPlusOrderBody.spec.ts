import type { ConectarPlusSupplier } from '@/app/quotationDetailsScreen';
import { buildConectarPlusOrderBody } from './conectarPlusOrderBody';

const suppliers = ['F50', 'F51', 'F52'].map((externalId) => ({
  supplier: { name: `Fornecedor ${externalId}`, externalId } as unknown as ConectarPlusSupplier,
}));

const build = (overrides: Record<string, unknown> = {}) =>
  buildConectarPlusOrderBody({
    token: 'token-longo-secreto',
    suppliers,
    // Restaurante com pedido de emergência ligado: o Conéctar+ não o trata.
    restaurant: { id: 'uuid-restaurante', allowEmergencyOrder: true },
    deliveryDate: '2026-12-20',
    creditCardId: 'cartao-1',
    appVersion: '1.2.3',
    missingProducts: [],
    ...overrides,
  });

describe('buildConectarPlusOrderBody', () => {
  const original = process.env.EXPO_PUBLIC_CREATE_ORDER_V2;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
    } else {
      process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = original;
    }
  });

  it.each([undefined, 'true'])(
    'com a chave %p leva a data do contexto, mesmo com allowEmergencyOrder ligado',
    (value) => {
      if (value === undefined) delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
      else process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = value;

      expect(build({ deliveryDate: '2026-12-20' }).deliveryDate).toBe('2026-12-20');
      expect(build({ deliveryDate: '2027-01-05' }).deliveryDate).toBe('2027-01-05');
    },
  );

  it('monta o corpo de sempre: fornecedores desembrulhados, restaurante inteiro e token', () => {
    const body = build();

    expect(body).toEqual({
      token: 'token-longo-secreto',
      suppliers: suppliers.map((s) => s.supplier),
      restaurant: { id: 'uuid-restaurante', allowEmergencyOrder: true },
      deliveryDate: '2026-12-20',
      creditCardId: 'cartao-1',
      appVersion: '1.2.3',
      missingProducts: [],
    });
  });
});
