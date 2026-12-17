import React from 'react';
import { ActivityIndicator, Text as MockText, TouchableOpacity as MockButton } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { TamaguiProvider } from 'tamagui';
import config from '../../tamagui.config';
import OrderDetailsScreen from '../../app/orderDetailsScreen';
import { getOrder } from '../services/orderService';
import { getPixChargeByOrderId } from '../services/pixService';

const mockDismissTo = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), dismissTo: mockDismissTo, back: jest.fn() }),
  useLocalSearchParams: () => ({ orderId: '46367_C757_P3' }),
}));

jest.mock('../services/orderService', () => ({
  getOrder: jest.fn(),
  cancelOrder: jest.fn(),
}));

jest.mock('../services/pixService', () => ({
  getPixChargeByOrderId: jest.fn(),
}));

jest.mock('@/src/components/box/PageContainer', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/src/components/button/timerButton', () => ({
  __esModule: true,
  default: () => <MockText>timer-button</MockText>,
}));

jest.mock('@/src/components/PixDisplay', () => ({ PixDisplay: () => null }));
jest.mock('@/src/components/modais/PdfViewerModal', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/src/components/modais/ModalDocumentsAndInvoices', () => ({
  ModalDocumentsAndInvoices: () => null,
}));
jest.mock('@/src/components/modais/TwoButtonCustomAlert', () => ({
  TwoButtonCustomAlert: () => null,
}));
jest.mock('../components/modais/CustomAlert', () => ({
  __esModule: true,
  default: ({ visible, title, message, buttonText, onConfirm }: any) =>
    visible ? (
      <>
        <MockText>{title}</MockText>
        <MockText testID="alerta-mensagem">{message}</MockText>
        <MockButton onPress={onConfirm}>
          <MockText>{buttonText}</MockText>
        </MockButton>
      </>
    ) : null,
}));

const mockGetOrder = getOrder as jest.Mock;
const mockGetPixCharge = getPixChargeByOrderId as jest.Mock;

const baseOrder = {
  id: '46367_C757_P3',
  status_id: 12,
  deliveryDate: '2026-12-10',
  paymentWay: 'credit',
  supplierId: 'sup-1',
};

const cancelationRule = { criteria: 'CREATION_TIME_LIMIT', remainingSeconds: 120, deadline: null };

const hasSpinner = (view: ReturnType<typeof render>) =>
  view.UNSAFE_queryByType(ActivityIndicator) !== null;

function renderScreen() {
  return render(
    <TamaguiProvider config={config} defaultTheme="light">
      <OrderDetailsScreen />
    </TamaguiProvider>,
  );
}

describe('OrderDetailsScreen', () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPixCharge.mockResolvedValue(null);
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('mostra o indicador enquanto o pedido carrega', () => {
    mockGetOrder.mockReturnValue(
      new Promise(() => {
        /* nunca resolve: mantém a tela carregando */
      }),
    );

    const view = renderScreen();

    expect(hasSpinner(view)).toBe(true);
    expect(view.queryByText('Pedido não encontrado')).toBeNull();
  });

  it('mostra o modal "Pedido não encontrado" com Ok, sem indicador, quando a carga falha', async () => {
    mockGetOrder.mockRejectedValue(new Error('404'));

    const view = renderScreen();

    expect(await view.findByText('Pedido não encontrado')).toBeTruthy();
    expect(view.getByText('Ok')).toBeTruthy();
    expect(view.getByTestId('alerta-mensagem').props.children).toBe('');
    expect(hasSpinner(view)).toBe(false);
    expect(view.queryByText('Detalhamento')).toBeNull();
  });

  it('volta à lista de pedidos e fecha o modal ao tocar em Ok', async () => {
    mockGetOrder.mockRejectedValue(new Error('404'));

    const view = renderScreen();
    fireEvent.press(await view.findByText('Ok'));

    expect(mockDismissTo).toHaveBeenCalledTimes(1);
    expect(mockDismissTo).toHaveBeenCalledWith('/ordersScreen');
    expect(view.queryByText('Pedido não encontrado')).toBeNull();
  });

  it('renderiza a tela com a contagem de cancelamento quando há regra', async () => {
    mockGetOrder.mockResolvedValue({ status: 200, data: { ...baseOrder, cancelationRule } });

    const view = renderScreen();

    expect(await view.findByText('Pedido 46367_C757_P3')).toBeTruthy();
    expect(view.queryByText('timer-button')).not.toBeNull();
    expect(hasSpinner(view)).toBe(false);
  });

  it('renderiza a tela sem a contagem, e sem quebrar, quando não há regra', async () => {
    mockGetOrder.mockResolvedValue({ status: 200, data: baseOrder });

    const view = renderScreen();

    expect(await view.findByText('Pedido 46367_C757_P3')).toBeTruthy();
    await waitFor(() => expect(hasSpinner(view)).toBe(false));
    expect(view.queryByText('timer-button')).toBeNull();
    expect(view.queryByText('Pedido não encontrado')).toBeNull();
  });
});
