/**
 * Storefront Agent Chat Return Order Workflow.
 */

import { FatalError } from "workflow";

import {
  ApiRequestError,
  createReturn,
  notifyReturnInProcess,
  preauthorizeRefund,
} from "@/lib/api";

export interface ReturnRequest {
  orderId: string;
  items: { productId: string; quantity: number }[];
  reason: string;
}

export async function returnFlow(request: ReturnRequest) {
  "use workflow";

  await notifyCustomer(request.orderId);
  const preauthorization = await preauthorize(request.orderId);
  const filed = await fileReturn(request);

  return {
    orderId: request.orderId,
    returnId: filed.returnId,
    preauthorizationId: preauthorization.id,
  };
}

function stopIfPermanent(err: unknown): never {
  if (
    err instanceof ApiRequestError &&
    err.status >= 400 &&
    err.status < 500 &&
    err.status !== 408 &&
    err.status !== 429
  ) {
    throw new FatalError(`Return API rejected the request (${err.status}).`);
  }

  throw err;
}

async function notifyCustomer(orderId: string) {
  "use step";

  await notifyReturnInProcess(orderId);
}

async function preauthorize(orderId: string) {
  "use step";

  try {
    const preauth = await preauthorizeRefund(orderId);

    return { id: preauth.id };
  } catch (err) {
    stopIfPermanent(err);
  }
}

async function fileReturn(request: ReturnRequest) {
  "use step";

  try {
    const filed = await createReturn(request);

    return { returnId: filed.id };
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 409) {
      return { returnId: null };
    }

    stopIfPermanent(err);
  }
}
