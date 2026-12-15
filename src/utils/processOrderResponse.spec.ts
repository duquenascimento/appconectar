import { SupplierData } from '../types/types';
import { processOrderResponse } from './processOrderResponse';

const buildSuppliers = (): SupplierData[] =>
  ['F50', 'F51', 'F52'].map(
    (externalId) =>
      ({ supplier: { name: `Fornecedor ${externalId}`, externalId } }) as unknown as SupplierData,
  );

describe('processOrderResponse', () => {
  it('associa cada orderId ao fornecedor certo com 3 itens, na ordem dos fornecedores', () => {
    const result = processOrderResponse(buildSuppliers(), [
      { orderId: '46108_C941', externalId: 'F50' },
      { orderId: '46108_C941_P2', externalId: 'F51' },
      { orderId: '46108_C941_P3', externalId: 'F52' },
    ]);

    expect(result.map((s) => [s.supplier.externalId, s.supplier.orderId])).toEqual([
      ['F50', '46108_C941'],
      ['F51', '46108_C941_P2'],
      ['F52', '46108_C941_P3'],
    ]);
  });

  it('associa pelo externalId, não pela posição da lista de pedidos', () => {
    const result = processOrderResponse(buildSuppliers(), [
      { orderId: '46108_C941_P3', externalId: 'F52' },
      { orderId: '46108_C941', externalId: 'F50' },
      { orderId: '46108_C941_P2', externalId: 'F51' },
    ]);

    expect(result.map((s) => s.supplier.orderId)).toEqual([
      '46108_C941',
      '46108_C941_P2',
      '46108_C941_P3',
    ]);
  });

  it('deixa orderId nulo no fornecedor sem pedido', () => {
    const result = processOrderResponse(buildSuppliers(), [
      { orderId: '46108_C941', externalId: 'F50' },
    ]);

    expect(result.map((s) => s.supplier.orderId)).toEqual(['46108_C941', null, null]);
  });
});
