import { resolveOrderDeliveryDate } from './resolveOrderDeliveryDate';

const HOJE = '2026-12-14';
const ESCOLHIDA = '2026-12-20';

const resolve = (allowEmergencyOrder: boolean | undefined) =>
  resolveOrderDeliveryDate({
    allowEmergencyOrder,
    chosenDate: ESCOLHIDA,
    todayIsoDate: HOJE,
  });

describe('resolveOrderDeliveryDate', () => {
  const original = process.env.EXPO_PUBLIC_CREATE_ORDER_V2;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
    } else {
      process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = original;
    }
  });

  describe('chave desligada: o mesmo valor de antes', () => {
    it.each([undefined, '', 'false', '1', 'TRUE'])(
      'com a chave %p e a flag ligada, manda hoje',
      (value) => {
        if (value === undefined) delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
        else process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = value;

        expect(resolve(true)).toBe(HOJE);
      },
    );

    it.each([false, undefined])('com a flag %p, manda a data escolhida', (flag) => {
      delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;

      expect(resolve(flag)).toBe(ESCOLHIDA);
    });
  });

  describe('chave ligada: sempre a data escolhida', () => {
    beforeEach(() => {
      process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = 'true';
    });

    it('com a flag de emergência ligada, manda a escolhida e não hoje', () => {
      expect(resolve(true)).toBe(ESCOLHIDA);
      expect(resolve(true)).not.toBe(HOJE);
    });

    it.each([false, undefined])('com a flag %p, manda a escolhida', (flag) => {
      expect(resolve(flag)).toBe(ESCOLHIDA);
    });

    it('não inventa data quando o cliente não escolheu nenhuma', () => {
      expect(
        resolveOrderDeliveryDate({
          allowEmergencyOrder: true,
          chosenDate: undefined,
          todayIsoDate: HOJE,
        }),
      ).toBeUndefined();
    });
  });
});
