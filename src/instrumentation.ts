import type { Instrumentation } from "next";
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { installRequestCapture, installErrorCapture } =
      await import("@/modules/diagnostics/recorder");
    installRequestCapture();
    installErrorCapture();
  }
}
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { captureRuntime } = await import("@/modules/diagnostics/recorder");
      captureRuntime(error, request, context);
    } catch {
      /* diagnostics are best effort */
    }
  }
};
