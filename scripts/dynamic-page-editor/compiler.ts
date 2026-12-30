// Browser worker delegates to the same pure compiler used by publication.
import { compileDynamicSource, type DynamicCompilerInput } from "./compile-source";
self.onmessage = async ({ data }: { data: DynamicCompilerInput }) => {
  try {
    self.postMessage(await compileDynamicSource(data));
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
