import DynamicRootDocument from "@/components/layout/dynamic-root-document";
import NotFound from "@/components/layout/not-found-page";
export default function GlobalNotFound() {
  return (
    <DynamicRootDocument>
      <NotFound />
    </DynamicRootDocument>
  );
}
