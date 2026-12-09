/** Provider-normalised, server-only values; amounts are always integer paise. */
export type GatewayEnvironment = "sandbox" | "production";
export type GatewayName = "cashfree" | "razorpay";
export type ProviderOrder = {
  id: string; receipt: string; amount: number; currency: "INR";
  provider: GatewayName; environment: GatewayEnvironment;
  paymentSessionId: string;
  state: "ACTIVE" | "PAID" | "EXPIRED" | "TERMINATED" | "TERMINATION_REQUESTED";
};
export type ProviderPayment = {
  id: string; order_id: string; amount: number; currency: "INR";
  provider: GatewayName; environment: GatewayEnvironment;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  captured: boolean; amount_refunded: number; created_at: number;
};
export interface PaymentProvider {
  name: GatewayName;
  environment: GatewayEnvironment;
  checkConnection(): Promise<void>;
  verifyWebhook(raw: Buffer, signature: string, timestamp: string): boolean;
  createOrder(receipt: string, amount: number, customer: { businessId: string; name: string; phone: string }): Promise<ProviderOrder>;
  findOrders(receipt: string): Promise<ProviderOrder[]>;
  getOrder(id: string): Promise<ProviderOrder>;
  payments(orderId: string): Promise<ProviderPayment[]>;
}
