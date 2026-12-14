import axios from 'axios';
import { handleHttpException } from '../utils/errorUtils';
import { PixCharge, PixChargeCreateDto } from '../types/pixTypes';
import { getTokenHeader } from '../utils/requestUtils';
import { describeHttpFailure, withLegacyRouteFallback } from './orderRouteFallback';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export async function createPixCharge(data: PixChargeCreateDto) {
  try {
    const response = await axios.post(`${API_URL}/pix/charge`, data, {
      headers: await getTokenHeader(),
    });
    return response.data;
  } catch (error) {
    console.error(error);
    const formattedError = handleHttpException(error);
    throw formattedError;
  }
}

export async function getQrCode(id: string): Promise<PixCharge> {
  try {
    const response = await axios.get(`${API_URL}/pix/${id}`, {
      headers: await getTokenHeader(),
    });
    return response.data;
  } catch (error) {
    console.error(error);
    const formattedError = handleHttpException(error);
    throw formattedError;
  }
}

export async function getPixChargeByOrderId(orderId: string): Promise<PixCharge | null> {
  try {
    const headers = await getTokenHeader();

    return await withLegacyRouteFallback(
      async () => {
        const response = await axios.get<PixCharge | null>(`${API_URL}/v2/orders/${orderId}/pix`, {
          headers,
        });
        // Pedido sem PIX: a rota responde 200 com corpo null (ou vazio).
        return response.data && typeof response.data === 'object' ? response.data : null;
      },
      async () => {
        const response = await axios.get(`${API_URL}/pix/order/${orderId}`, { headers });
        return response.data;
      },
    );
  } catch (error) {
    console.error('Erro ao buscar o PIX do pedido:', describeHttpFailure(error));
    const formattedError = handleHttpException(error);
    throw formattedError;
  }
}
