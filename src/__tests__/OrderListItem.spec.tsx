import React from 'react';
import { render } from '@testing-library/react-native';
import { TamaguiProvider } from 'tamagui';
import config from '../../tamagui.config';
import OrderListItem from '../components/card/OrderListItem';
import { OrderHistory } from '../types/IOrder';

jest.mock('@expo/vector-icons/Ionicons', () => ({ __esModule: true, default: () => null }));

const buildItem = (overrides: Record<string, unknown>) =>
  ({
    id: '46361_C757',
    status_id: 7,
    paymentWay: 'credit',
    deliveryDate: '2026-12-10',
    totalConectar: 100,
    supplier: { nomefornecedor: 'Fornecedor X' },
    ...overrides,
  }) as unknown as OrderHistory;

function renderItem(item: OrderHistory) {
  return render(
    <TamaguiProvider config={config} defaultTheme="light">
      <OrderListItem
        item={item}
        selectedOrders={[]}
        onToggleSelect={jest.fn()}
        onPress={jest.fn()}
      />
    </TamaguiProvider>,
  );
}

const BADGES = ['Pedido Cancelado', 'Pagamento Pendente', 'Pagamento Confirmado'];

describe('OrderListItem', () => {
  it('mostra "Pedido Cancelado" quando o status é 6', () => {
    const view = renderItem(buildItem({ status_id: 6 }));

    expect(view.getByText('Pedido Cancelado')).toBeTruthy();
  });

  it.each([8, 12])('não mostra badge para pedido PIX com status %i', (statusId) => {
    const view = renderItem(buildItem({ status_id: statusId, paymentWay: 'pix' }));

    BADGES.forEach((badge) => expect(view.queryByText(badge)).toBeNull());
    expect(view.getByText('46361_C757')).toBeTruthy();
  });

  it('não mostra badge para pedido sem PIX e sem cancelamento', () => {
    const view = renderItem(buildItem({ status_id: 7 }));

    BADGES.forEach((badge) => expect(view.queryByText(badge)).toBeNull());
  });
});
