import { interceptedDetailPage } from "@/lib/intercepted-detail";
import Page from "../../../../reviews/[id]/page";
export { generateMetadata } from "../../../../reviews/[id]/page";

export default interceptedDetailPage(Page);
