import { getStorage, setStorage } from './utils';
import { saveProductObservation } from './productObservation';

jest.mock('./utils', () => ({
  getStorage: jest.fn(),
  setStorage: jest.fn(),
  STORAGE_DEFAULT_KEYS: {},
}));

const mockedGetStorage = getStorage as jest.Mock;
const mockedSetStorage = setStorage as jest.Mock;

const stored = (entries: [string, string][]) => JSON.stringify(entries);
const lastSaved = () => new Map(JSON.parse(mockedSetStorage.mock.lastCall[1]));

describe('saveProductObservation', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockedSetStorage.mockResolvedValue(undefined);
  });

  it('mantém as observações dos outros produtos já gravadas', async () => {
    mockedGetStorage.mockResolvedValue(
      stored([
        ['tomate', 'bem maduro'],
        ['alface', 'crespa'],
      ]),
    );

    await saveProductObservation('tomate', 'verde');

    expect(mockedSetStorage).toHaveBeenCalledWith('productObservations', expect.any(String));
    expect(lastSaved()).toEqual(
      new Map([
        ['tomate', 'verde'],
        ['alface', 'crespa'],
      ]),
    );
  });

  it('grava a observação vazia em vez de descartá-la', async () => {
    mockedGetStorage.mockResolvedValue(stored([['tomate', 'bem maduro']]));

    await saveProductObservation('tomate', '');

    expect(lastSaved()).toEqual(new Map([['tomate', '']]));
  });

  it('não regrava quando a observação não mudou', async () => {
    mockedGetStorage.mockResolvedValue(stored([['tomate', 'bem maduro']]));

    await saveProductObservation('tomate', 'bem maduro');

    expect(mockedSetStorage).not.toHaveBeenCalled();
  });
});
