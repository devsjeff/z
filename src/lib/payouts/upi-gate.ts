import "server-only";
import { getMyUpiStatus } from "@/lib/queries/payouts";
import { registrationBlockedByUpi, UPI_REJECTED_MESSAGE, UPI_REQUIRED_MESSAGE } from "@/lib/domain/payout-rules";
import type { Role } from "@/lib/domain/roles";

/**
 * Registering customers needs a UPI ID. Returns the message to show, or null
 * when the person may go on. Only Sales are stopped; an older database
 * without payout tables never blocks anyone.
 */
export async function upiBlockMessage(user: { id: string; role: Role }): Promise<string | null> {
  if (user.role !== "sales") return null;
  const status = await getMyUpiStatus(user.id);
  if (status === null || !registrationBlockedByUpi(user.role, status)) return null;
  return status === "rejected" ? UPI_REJECTED_MESSAGE : UPI_REQUIRED_MESSAGE;
}
