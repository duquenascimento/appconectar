/* eslint-disable import/no-extraneous-dependencies, global-require, @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any, react/display-name, react/function-component-definition, func-names */
import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import Prices from '../app/prices';

const mockStorage: Record<string, string> = {};
let mockRestaurant: any;
let mockParams: Record<string, string> = {};

jest.mock('tamagui', () => {
  const { View, Text } = require('react-native');
  return { Stack: View, View, Text };
});
jest.mock('@expo/vector-icons/Ionicons', () => 'Icons');
jest.mock('expo-router', () => {
  const ReactActual = require('react');
  return {
    useRouter: () => ({ push: jest.fn() }),
    useLocalSearchParams: () => mockParams,
    // Mesmo contrato do real: roda de novo quando a identidade do callback muda
    useFocusEffect: (cb: () => void) => ReactActual.useEffect(cb, [cb]),
  };
});
jest.mock(
  '@/src/components/box/PageContainer',
  () =>
    ({ children }: any) =>
      children,
);
jest.mock('@/src/components/button/customButton', () => () => null);
jest.mock('@/src/components/dialogComercialInstance', () => () => null);
jest.mock('@/src/components/hooks/useResponsiveness', () => ({
  useResponsiveness: () => ({ isLargeScreen: false }),
}));
jest.mock('@/src/components/loading/loadingActivityIndicator', () => () => null);
jest.mock('../src/components/combinationList', () => () => {
  const { Text } = require('react-native');
  return <Text>LISTA-COMBINACAO</Text>;
});
jest.mock('../src/components/suppliersList', () => () => {
  const { Text } = require('react-native');
  return <Text>LISTA-FORNECEDOR</Text>;
});
jest.mock('../src/components/restaurant/RestaurantInfoDialog', () => ({
  RestaurantInfoDialog: () => null,
}));
jest.mock('../src/components/restaurant/RestaurantInfoDisplay', () => ({
  RestaurantInfoDisplay: () => null,
}));
jest.mock('../src/contexts/combination.context', () => ({
  useCombination: () => ({ getCombinationsByRestaurant: jest.fn() }),
}));
jest.mock('../src/contexts/deliveryDate.context', () => ({
  useDeliveryDate: () => ({ errorMessage: null }),
}));
jest.mock('../src/contexts/fornecedores.context', () => ({
  useSupplier: () => ({
    getPricesBySupplier: jest.fn(),
    errorMessage: null,
    clearErrorMessage: jest.fn(),
  }),
}));
jest.mock('../src/contexts/restaurant.context', () => ({
  useRestaurantContext: () => ({
    restaurants: [mockRestaurant],
    selectedRestaurant: mockRestaurant,
    handleRestaurantChange: jest.fn(),
    areRestaurantsLoading: false,
    hasConectarPlusAccess: mockRestaurant.premium && mockRestaurant.conectarPlusAuthorization,
    loadRestaurants: jest.fn(async () => [mockRestaurant]),
  }),
}));
jest.mock('../src/utils/cartUtils', () => ({ loadCart: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../src/utils/deliveryDataValidation', () => ({
  hasDeliveryDataPendencies: () => false,
}));
jest.mock('@/src/utils/restaurantUtils', () => ({ setStorageRestaurant: jest.fn() }));
jest.mock('@/src/utils/utils', () => ({
  clearPurchaseStorage: jest.fn(),
  getStorage: jest.fn(async (key: string) => mockStorage[key] ?? null),
  setStorage: jest.fn(async (key: string, value: string) => {
    mockStorage[key] = value;
  }),
}));

const TITLE = 'Conéctar+ indisponível!';

const renderWith = async (restaurant: { premium: boolean; conectarPlusAuthorization: boolean }) => {
  mockRestaurant = { id: 'r1', externalId: 'C1', addressInfos: [], ...restaurant };
  const utils = render(<Prices />);
  // deixa o efeito assíncrono do useFocusEffect terminar
  await waitFor(() => expect(mockStorage).toBeDefined());
  await new Promise((resolve) => {
    setTimeout(resolve, 50);
  });
  return utils;
};

describe('Alerta "Conéctar+ indisponível!" em prices', () => {
  beforeEach(() => {
    mockParams = {};
    Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
    mockStorage.hasAccessedConectarPlus = 'true'; // comprador já abriu Conéctar+ antes (outro restaurante)
  });

  it('NÃO deve aparecer sem a flag no aparelho (login limpo), mesmo premium=false/autorização=false', async () => {
    delete mockStorage.hasAccessedConectarPlus;

    const { queryByText } = await renderWith({ premium: false, conectarPlusAuthorization: false });

    expect(queryByText(TITLE)).toBeNull();
  });

  it('NÃO deve aparecer para restaurante sem Conéctar+ (premium=false, autorização=false)', async () => {
    const { queryByText } = await renderWith({ premium: false, conectarPlusAuthorization: false });

    expect(queryByText(TITLE)).toBeNull();
  });

  it('deve aparecer para restaurante premium que perdeu a autorização', async () => {
    const { queryByText } = await renderWith({ premium: true, conectarPlusAuthorization: false });

    expect(queryByText(TITLE)).toBeTruthy();
  });

  it('não deve aparecer para restaurante com Conéctar+ autorizado', async () => {
    const { queryByText } = await renderWith({ premium: true, conectarPlusAuthorization: true });

    expect(queryByText(TITLE)).toBeNull();
  });

  describe.each([
    ['direto', {}],
    ['vindo do carrinho (checkDeliveryData=true)', { checkDeliveryData: 'true' }],
  ])('aba exibida ao abrir as cotações %s', (_nome, params) => {
    it('restaurante sem Conéctar+ vai para "Por fornecedor", sem alerta', async () => {
      mockParams = params as Record<string, string>;

      const { queryByText } = await renderWith({
        premium: false,
        conectarPlusAuthorization: false,
      });

      expect(queryByText('LISTA-FORNECEDOR')).toBeTruthy();
      expect(queryByText('LISTA-COMBINACAO')).toBeNull();
      expect(queryByText(TITLE)).toBeNull();
    });

    it('restaurante premium com autorização vai para Conéctar+, sem alerta', async () => {
      mockParams = params as Record<string, string>;

      const { queryByText } = await renderWith({ premium: true, conectarPlusAuthorization: true });

      expect(queryByText('LISTA-COMBINACAO')).toBeTruthy();
      expect(queryByText('LISTA-FORNECEDOR')).toBeNull();
      expect(queryByText(TITLE)).toBeNull();
    });
  });
});
