/** Shared actual Campaign table surface and exact loading skeleton geometry. */
export function campaignListSurfaceClass(selecting: boolean) {
  return `min-w-0 overflow-x-auto border border-[var(--pod-admin-border)] bg-[var(--pod-admin-surface)] p-[20px] [@media(max-width:600px)]:p-[12px] ${selecting ? "rounded-[var(--pod-admin-card-radius)]" : "rounded-ss-none rounded-se-[var(--pod-admin-card-radius)] rounded-es-[var(--pod-admin-card-radius)] rounded-ee-[var(--pod-admin-card-radius)]"}`;
}
export const campaignSearchClass = "w-[min(100%,320px)]!";
