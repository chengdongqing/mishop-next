import { interceptedDetailPage } from "@/lib/intercepted-detail";
import Page from "../../../../orders/[id]/page";
export { generateMetadata } from "../../../../orders/[id]/page";

export default interceptedDetailPage(Page);
