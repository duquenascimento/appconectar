import axios from 'axios';
import { CartProduct, TCart } from '../types/cartTypes';
import { getToken } from '../utils/utils';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export async function getCartProducts(restaurantId: string): Promise<CartProduct[]> {
  const token = await getToken();
  try {
    const result = await axios.post<{ data: CartProduct[] }>(
      `${API_URL}/cart/full-list`,
      {
        token,
        selectedRestaurant: { id: restaurantId },
      },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      },
    );

    return result.data.data;
  } catch (error) {
    console.error('Erro ao buscar produtos do carrinho:', error);
    return [];
  }
}

// Mesma chamada do botão "Apagar carrinho" de app/cart.tsx: apaga o carrinho do restaurante inteiro.
// O tempo limite evita que a tela de sucesso do pedido espere para sempre por esta limpeza.
const DELETE_CART_TIMEOUT_MS = 10000;

export async function deleteServerCart(restaurant: { id: string }): Promise<void> {
  const token = await getToken();
  if (!token) {
    throw new Error('Token de autenticação não encontrado.');
  }

  await axios.post(
    `${API_URL}/cart/delete-by-id`,
    { token, selectedRestaurant: { id: restaurant.id } },
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      timeout: DELETE_CART_TIMEOUT_MS,
    },
  );
}

export async function getCartList(restaurantId: string): Promise<TCart[]> {
  const token = await getToken();
  try {
    const result = await axios.post(
      `${process.env.EXPO_PUBLIC_API_URL}/cart/list`,

      { token, selectedRestaurant: { id: restaurantId } },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      },
    );

    return result.data.data;
  } catch (error) {
    console.error('Erro ao buscar produtos do carrinho:', error);
    return [];
  }
}

