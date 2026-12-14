import { mapV2OrderDetail, mapV2OrderList } from './orderV2Mapper';
import { getBrazilLocaleString } from './dateUtils';
import { OrderDetailV2Response, OrderListItemV2 } from '../types/orderV2Types';

const v2Item = (overrides: Partial<OrderListItemV2> = {}): OrderListItemV2 => ({
  id: '46367_C757_P3',
  status_id: 8,
  totalConectar: '110.50',
  paymentWay: 'AV00',
  deliveryDate: '2026-12-11',
  orderDate: '2026-12-11',
  orderHour: '10:47:07',
  orderDocument: 'https://exemplo/recibo.pdf',
  orderInvoices: { filePath: [] },
  supplier: { nomefornecedor: 'Umehara Alimentos' },
  ...overrides,
});

describe('mapV2OrderList', () => {
  const consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(() => {
    consoleWarn.mockRestore();
  });

  it('entrega os campos que as telas da lista leem', () => {
    const [order] = mapV2OrderList([v2Item()]);

    expect(order.id).toBe('46367_C757_P3');
    expect(order.status_id).toBe(8);
    expect(order.paymentWay).toBe('AV00');
    expect(order.supplier?.nomefornecedor).toBe('Umehara Alimentos');
    expect(order.orderDocument).toBe('https://exemplo/recibo.pdf');
    expect(order.orderInvoices).toEqual({ filePath: [] });
  });

  it('mantém o dinheiro em texto, que a tela converte com Number e toString', () => {
    const [order] = mapV2OrderList([v2Item({ totalConectar: '110.50' })]);

    expect(order.totalConectar).toBe('110.50');
    expect(Number(order.totalConectar).toFixed(2)).toBe('110.50');
    expect(order.totalConectar.toString().includes('110')).toBe(true);
  });

  it('não leva a data para o dia anterior nem a faz sumir', () => {
    const [order] = mapV2OrderList([v2Item({ deliveryDate: '2026-12-11' })]);

    expect(order.deliveryDate).toBe('2026-12-11');
    expect(order.deliveryDate.split('T')[0].split('-')).toEqual(['2026', '12', '11']);
    expect(getBrazilLocaleString(order.deliveryDate)).toBe('11/12/2026');
  });

  it.each([
    ['2026-01-01', '01/01/2026'],
    ['2026-03-01', '01/03/2026'],
    ['2026-12-31', '31/12/2026'],
  ])('mostra %s como %s', (deliveryDate, expected) => {
    const [order] = mapV2OrderList([v2Item({ deliveryDate })]);

    expect(getBrazilLocaleString(order.deliveryDate)).toBe(expected);
  });

  it('descarta itens sem id e avisa só a contagem', () => {
    const orders = mapV2OrderList([
      v2Item({ id: null }),
      v2Item({ id: '46367_C757_P3' }),
      v2Item({ id: '' }),
      v2Item({ id: '   ' }),
      v2Item({ id: '46368_C757_P3' }),
    ]);

    expect(orders.map((order) => order.id)).toEqual(['46367_C757_P3', '46368_C757_P3']);
    expect(consoleWarn).toHaveBeenCalledTimes(1);
    expect(consoleWarn).toHaveBeenCalledWith('Pedidos sem identificador descartados da lista: 3');
  });

  it('não avisa nada quando todos os itens têm id', () => {
    mapV2OrderList([v2Item()]);

    expect(consoleWarn).not.toHaveBeenCalled();
  });

  it('devolve lista vazia quando todos os itens estão sem id', () => {
    expect(mapV2OrderList([v2Item({ id: null }), v2Item({ id: null })])).toEqual([]);
  });

  it('não monta fornecedor quando o nome não vem, para a busca da tela não quebrar', () => {
    const orders = mapV2OrderList([
      v2Item({ supplier: null }),
      v2Item({ supplier: { nomefornecedor: null } }),
      v2Item({ supplier: { nomefornecedor: '' } }),
    ]);

    orders.forEach((order) => expect(order.supplier).toBeUndefined());
  });

  it('usa texto vazio sem forma de pagamento e lista vazia sem notas', () => {
    const [order] = mapV2OrderList([
      v2Item({ paymentWay: null, orderInvoices: { filePath: null } }),
    ]);

    expect(order.paymentWay).toBe('');
    expect(order.orderInvoices).toEqual({ filePath: [] });
  });

  it('mantém o documento nulo, sem inventar valor', () => {
    const [order] = mapV2OrderList([v2Item({ orderDocument: null })]);

    expect(order.orderDocument).toBeNull();
  });

  it('falha quando a resposta não traz uma lista', () => {
    expect(() => mapV2OrderList(undefined as unknown as OrderListItemV2[])).toThrow(
      'Resposta inesperada ao buscar pedidos.',
    );
  });
});

interface DetailResult {
  status: number;
  data: OrderDetailV2Response['data'] & {
    cancelationRule?: { criteria: string; remainingSeconds: number; deadline: string | null };
  };
}

describe('mapV2OrderDetail', () => {
  const body = {
    status: 200,
    data: {
      id: '46367_C757_P3',
      status_id: 8,
      paymentWay: 'AV00',
      totalConectar: '25.97',
      totalSupplier: '25.97',
      tax: '0.052632',
      deliveryDate: '2026-12-11',
      orderDate: '2026-12-11',
      orderHour: '10:47:07',
      initialDeliveryTime: '00:00:00',
      finalDeliveryTime: '23:30:00',
      supplierId: 'F50',
      restaurantId: 'C757',
      referencePoint: 'Teste',
      detailing: ['46367_C757_P3_570', '46367_C757_P3_573'],
      orderDocument: 'https://exemplo/recibo.pdf',
      orderInvoices: { filePath: [] },
      calcOrderAgain: {
        data: [
          {
            supplier: {
              externalId: 'F50',
              name: 'Umehara Alimentos',
              discount: 0,
              missingItens: 0,
              orderValueFinish: 25.97,
              orderWithoutTax: 25.97,
              tax: 0.052632,
              product: [
                {
                  name: 'Abacate',
                  sku: '570',
                  quant: 4,
                  orderQuant: 4,
                  orderUnit: 'UN',
                  quotationUnit: 'Kg',
                  price: 17,
                  priceWithoutTax: 17,
                  priceUnique: 4.25,
                  priceUniqueWithTaxAndDiscount: 4.25,
                  obs: 'Maduro',
                  image: ['https://exemplo/a.jpg'],
                },
              ],
            },
          },
        ],
      },
      cancelationRule: { criteria: 'EXPIRED', remainingSeconds: 0, deadline: null },
    },
  };

  const mapDetail = (input: unknown) =>
    mapV2OrderDetail(input as OrderDetailV2Response) as DetailResult;

  it('entrega o que a tela de detalhe lê', () => {
    const result = mapDetail(body);
    const { data } = result;

    expect(result.status).toBe(200);
    expect(data.id).toBe('46367_C757_P3');
    expect(data.status_id).toBe(8);
    expect(data.paymentWay).toBe('AV00');
    expect(data.orderDocument).toBe('https://exemplo/recibo.pdf');
    expect(data.orderInvoices).toEqual({ filePath: [] });
    expect(data.cancelationRule).toEqual({
      criteria: 'EXPIRED',
      remainingSeconds: 0,
      deadline: null,
    });

    const supplier = data.calcOrderAgain.data.find(
      (item) => item.supplier.externalId === data.supplierId,
    )?.supplier;
    expect(supplier?.name).toBe('Umehara Alimentos');
    expect(supplier?.product[0]).toMatchObject({ name: 'Abacate', quant: 4, orderUnit: 'UN' });
  });

  it('mantém o dinheiro em texto e a data sem mudança', () => {
    const { data } = mapDetail(body);

    expect(data.totalConectar).toBe('25.97');
    expect(data.totalSupplier).toBe('25.97');
    expect(data.tax).toBe('0.052632');
    expect(getBrazilLocaleString(data.deliveryDate)).toBe('11/12/2026');
  });

  it('garante a lista de notas quando o objeto vem sem ela', () => {
    const { data } = mapDetail({
      ...body,
      data: { ...body.data, orderInvoices: {} },
    });

    expect(data.orderInvoices?.filePath).toEqual([]);
  });

  it('mantém a cancelationRule com prazo em texto', () => {
    const { data } = mapDetail({
      ...body,
      data: {
        ...body.data,
        cancelationRule: {
          criteria: 'CREATION_TIME_LIMIT',
          remainingSeconds: 540,
          deadline: '2026-12-11T14:00:00.000Z',
        },
      },
    });

    expect(data.cancelationRule?.remainingSeconds).toBe(540);
    expect(data.cancelationRule?.criteria).toBe('CREATION_TIME_LIMIT');
  });

  it('falha quando a resposta vem sem data', () => {
    expect(() => mapDetail({ status: 200 })).toThrow('Resposta inesperada ao buscar pedido.');
  });
});
