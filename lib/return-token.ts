/**
 * Identifies the single return for an order.
 */
export function returnToken(orderId: string) {
  return `return:${orderId}`;
}
