import { isCreateOrderV2Enabled } from './createOrderConfig';

describe('isCreateOrderV2Enabled', () => {
  const original = process.env.EXPO_PUBLIC_CREATE_ORDER_V2;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
    } else {
      process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = original;
    }
  });

  it('liga só com o texto exato "true"', () => {
    process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = 'true';
    expect(isCreateOrderV2Enabled()).toBe(true);
  });

  it('fica desligada quando a variável não existe', () => {
    delete process.env.EXPO_PUBLIC_CREATE_ORDER_V2;
    expect(isCreateOrderV2Enabled()).toBe(false);
  });

  it.each(['', '1', 'TRUE', 'True', 'false', ' true', 'true ', 'sim'])(
    'fica desligada com o valor %p',
    (value) => {
      process.env.EXPO_PUBLIC_CREATE_ORDER_V2 = value;
      expect(isCreateOrderV2Enabled()).toBe(false);
    },
  );
});
