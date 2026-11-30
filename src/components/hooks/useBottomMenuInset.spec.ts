import { renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomMenuInset } from './useBottomMenuInset';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: jest.fn(),
}));

const mockUseSafeAreaInsets = useSafeAreaInsets as jest.Mock;

describe('useBottomMenuInset', () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    mockUseSafeAreaInsets.mockReturnValue({ top: 47, right: 0, bottom: 34, left: 0 });
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
  });

  it('retorna o recuo do indicador de início no iOS', () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });

    const { result } = renderHook(() => useBottomMenuInset());

    expect(result.current).toBe(34);
  });

  it('retorna 0 no Android, onde o PageContainer já aplica o recuo', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });

    const { result } = renderHook(() => useBottomMenuInset());

    expect(result.current).toBe(0);
  });

  it('retorna 0 na web', () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });

    const { result } = renderHook(() => useBottomMenuInset());

    expect(result.current).toBe(0);
  });
});
