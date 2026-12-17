import { isCreateOrderV2Enabled } from '../config/createOrderConfig';

interface ResolveOrderDeliveryDateParams {
  allowEmergencyOrder: boolean | undefined;
  chosenDate: string | undefined | null;
  todayIsoDate: string | null;
}

// Data enviada no pedido simples. Pela rota antiga, o restaurante com pedido de emergência manda a
// data de hoje. A rota nova recusa a data de hoje e o pedido de emergência é feito só pela operação,
// então com ela o app manda sempre a data que o cliente escolheu, qualquer que seja o cadastro.
export const resolveOrderDeliveryDate = ({
  allowEmergencyOrder,
  chosenDate,
  todayIsoDate,
}: ResolveOrderDeliveryDateParams): string | undefined | null => {
  if (isCreateOrderV2Enabled()) {
    return chosenDate;
  }
  return allowEmergencyOrder ? todayIsoDate : chosenDate;
};
