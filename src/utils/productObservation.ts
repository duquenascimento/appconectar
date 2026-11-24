import { getStorage, setStorage } from './utils';

export const saveProductObservations = async (map: Map<string, string>): Promise<void> => {
  try {
    const serialized = JSON.stringify(Array.from(map.entries()));
    await setStorage('productObservations', serialized);
  } catch (error) {
    console.error('Erro ao salvar observações:', error);
  }
};

export const loadProductObservations = async (): Promise<Map<string, string>> => {
  try {
    const obsString = await getStorage('productObservations');
    if (!obsString) return new Map();
    return new Map(JSON.parse(obsString));
  } catch (error) {
    console.error('Erro ao carregar observações:', error);
    return new Map();
  }
};

// Relê o armazenamento antes de gravar: cada tela tem a sua cópia em memória, e gravar o mapa
// inteiro de uma delas apagaria as observações que a outra salvou.
export const saveProductObservation = async (productId: string, obs: string): Promise<void> => {
  const observations = await loadProductObservations();
  if (observations.get(productId) === obs) return;
  observations.set(productId, obs);
  await saveProductObservations(observations);
};
