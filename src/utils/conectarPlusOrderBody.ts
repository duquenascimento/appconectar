import type { ConectarPlusSupplier } from '@/app/quotationDetailsScreen';
import { CombinationMissingProducts } from '../types/combinationTypes';
import { ConfirmConectarPlusOrderRequestBody } from '../services/orderService';

interface BuildConectarPlusOrderBodyParams {
  token: string;
  suppliers: { supplier: ConectarPlusSupplier }[];
  restaurant: unknown;
  deliveryDate: string;
  creditCardId?: string;
  appVersion: string;
  missingProducts: CombinationMissingProducts[];
}

// Corpo do Conéctar+ como a tela o monta. A data é sempre a do contexto de entrega: o Conéctar+ não
// tem tratamento de pedido de emergência.
export const buildConectarPlusOrderBody = ({
  token,
  suppliers,
  restaurant,
  deliveryDate,
  creditCardId,
  appVersion,
  missingProducts,
}: BuildConectarPlusOrderBodyParams): ConfirmConectarPlusOrderRequestBody => ({
  token,
  suppliers: suppliers.map((s) => s.supplier),
  restaurant,
  deliveryDate,
  creditCardId,
  appVersion,
  missingProducts,
});
