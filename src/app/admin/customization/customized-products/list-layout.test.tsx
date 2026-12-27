import { expect, it } from "vite-plus/test";
import { renderToStaticMarkup } from "react-dom/server";
import { campaignListSurfaceClass, campaignSearchClass } from "./list-layout";
import StepCard from "./[id]/step-card";
it("campaign selector and tabbed list use the same surface with different logical corner treatment", () => {
  expect(campaignListSurfaceClass(false)).toContain("rounded-ss-none");
  expect(campaignListSurfaceClass(false)).toContain("rounded-se-");
  expect(campaignListSurfaceClass(true)).not.toContain("rounded-ss-none");
  expect(campaignSearchClass).toContain("320px");
});
it("normal campaign editing sections retain title, actions and content", () => {
  const html = renderToStaticMarkup(
    <StepCard title="Design" actions={<button>Add</button>}>
      <input aria-label="Name" />
    </StepCard>,
  );
  expect(html).toContain("Design");
  expect(html).toContain("Add");
  expect(html).toContain('aria-label="Name"');
});
