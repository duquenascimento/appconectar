import axios from 'axios';

const FALLBACK_STATUSES = [502, 503];

export const getHttpStatus = (error: unknown): number | undefined =>
  axios.isAxiosError(error) ? error.response?.status : undefined;

// Só o status vai para o log: o erro do axios carrega o cabeçalho Authorization.
export const describeHttpFailure = (error: unknown): string => {
  const status = getHttpStatus(error);
  return status === undefined ? 'sem resposta do servidor' : `status ${status}`;
};

// A rota atual não confere o dono do pedido. Cair nela em 401, 403, 404 ou 422
// anularia a conferência da rota nova, então só 502 e 503 (falha de infraestrutura) caem.
export async function withLegacyRouteFallback<T>(
  newRoute: () => Promise<T>,
  legacyRoute: () => Promise<T>,
): Promise<T> {
  try {
    return await newRoute();
  } catch (error) {
    const status = getHttpStatus(error);
    if (status === undefined || !FALLBACK_STATUSES.includes(status)) {
      throw error;
    }
    console.warn(`Rota nova respondeu com status ${status}; usando a rota atual.`);
    return legacyRoute();
  }
}
