import type { Transaction } from "@/infrastructure/database";
import type { CustomizationSnapshot } from "@/types/customization";

/** Recognize stored virtual-carrier records; never emit this sentinel for new orders. */
export const simulatedCarrier = "SIMULATED";
export const simulatedPaymentReference = (reference: string | null | undefined) =>
  !!reference?.startsWith("SIMULATED-");

export type SimulatedOrderLine = {
  lineKey?: string | null;
  customization: CustomizationSnapshot | null | undefined;
};
export type SimulatedOrder = {
  id: number;
  amount: string;
  paymentMethod: string | null;
  paymentReference: string | null;
  paymentTime: Date | null;
};
export type AuthorizeSimulatedReceipt = (
  tx: Transaction,
  order: SimulatedOrder,
  lines: SimulatedOrderLine[],
) => Promise<boolean>;
