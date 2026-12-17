import { getOrderStatusDescription } from './orderUtils';
import { getBrazilLocaleString } from './dateUtils';

describe('getOrderStatusDescription', () => {
  const deliveryDate = '2026-12-10';
  const confirmed = `Confirmado ${getBrazilLocaleString(deliveryDate)}`;

  it.each([
    [6, 'Cancelado'],
    [8, 'Pendente'],
    [11, 'Erro no pagamento'],
    [13, 'Pagamento recusado'],
    [14, 'Pagamento vencido'],
  ])('status %i mostra "%s"', (statusId, expected) => {
    expect(getOrderStatusDescription(statusId, deliveryDate)).toBe(expected);
  });

  it.each([[7], [12], [15], [999]])('status %i segue como "Confirmado <data>"', (statusId) => {
    expect(getOrderStatusDescription(statusId, deliveryDate)).toBe(confirmed);
  });
});
