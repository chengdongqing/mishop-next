/** The success route receives an encoded path segment; decode exactly once. */
export function decodeCartProductName(name: string) {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}
