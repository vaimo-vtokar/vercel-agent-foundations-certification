"use server";

import type { CartWithProducts, StockInfo } from "./types";

import { updateTag } from "next/cache";

import { ApiRequestError, cartAdd, cartGet, cartRemove, cartUpdate, getProductStock } from "./api";
import { clearCartToken, createCartToken, getCartToken, getOrCreateCartToken } from "./cart-token";

const EMPTY_CART: CartWithProducts = {
  token: "",
  items: [],
  totalItems: 0,
  subtotal: 0,
  currency: "USD",
  createdAt: "",
  updatedAt: "",
};

/**
 * The cookie outlives the API cart (the API can drop carts before the
 * 30-day cookie expires). The API answers 404 NOT_FOUND for both a missing
 * cart and a missing product, so only the message tells them apart.
 */
function isMissingCart(err: unknown) {
  return err instanceof ApiRequestError && err.status === 404 && /^cart with id/i.test(err.message);
}

export async function getCartAction(): Promise<CartWithProducts> {
  const token = await getCartToken();

  if (!token) {
    return EMPTY_CART;
  }

  try {
    return await cartGet(token);
  } catch (err) {
    if (isMissingCart(err)) {
      await clearCartToken();
    }

    return EMPTY_CART;
  }
}

export async function addToCartAction(
  productId: string,
  quantity: number = 1,
): Promise<CartWithProducts> {
  const token = await getOrCreateCartToken();
  let cart: CartWithProducts;

  try {
    cart = await cartAdd(token, productId, quantity);
  } catch (err) {
    if (!isMissingCart(err)) {
      throw err;
    }

    // The old cart is gone: start a new one and add the item there.
    cart = await cartAdd(await createCartToken(), productId, quantity);
  }

  updateTag("cart");
  return cart;
}

export async function updateCartItemAction(
  productId: string,
  quantity: number,
): Promise<CartWithProducts> {
  const token = await getCartToken();

  if (!token) {
    return EMPTY_CART;
  }

  try {
    const cart = await cartUpdate(token, productId, quantity);

    updateTag("cart");
    return cart;
  } catch (err) {
    return forgetMissingCart(err);
  }
}

export async function removeCartItemAction(productId: string): Promise<CartWithProducts> {
  const token = await getCartToken();

  if (!token) {
    return EMPTY_CART;
  }

  try {
    const cart = await cartRemove(token, productId);

    updateTag("cart");
    return cart;
  } catch (err) {
    return forgetMissingCart(err);
  }
}

async function forgetMissingCart(err: unknown): Promise<CartWithProducts> {
  if (!isMissingCart(err)) {
    throw err;
  }

  await clearCartToken();
  updateTag("cart");
  return EMPTY_CART;
}

export async function getProductStockAction(idOrSlug: string): Promise<StockInfo> {
  return getProductStock(idOrSlug);
}
