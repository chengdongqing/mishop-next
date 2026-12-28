import DynamicRootDocument, {
  rootMetadata,
  rootViewport,
} from "@/components/layout/dynamic-root-document";
export const metadata = rootMetadata;
export const viewport = rootViewport;
export default function Root({ children }: { children: React.ReactNode }) {
  return <DynamicRootDocument storefront>{children}</DynamicRootDocument>;
}
