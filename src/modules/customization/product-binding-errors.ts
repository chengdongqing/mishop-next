/** Explicit missing-migration handling, independent of the heavy native renderer. */
export class BindingError extends Error {}
export function isCustomizationSchemaMissing(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ER_NO_SUCH_TABLE";
}
