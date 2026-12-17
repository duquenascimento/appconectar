import { getBrazilLocaleString } from './dateUtils';

export function getOrderStatusDescription(statusId: number, deliveryDate: string): string {
  switch (statusId) {
    case 6:
      return 'Cancelado';
    case 8:
      return 'Pendente';
    case 11:
      return 'Erro no pagamento';
    case 13:
      return 'Pagamento recusado';
    case 14:
      return 'Pagamento vencido';
    default:
      return `Confirmado ${getBrazilLocaleString(deliveryDate)}`;
  }
}
