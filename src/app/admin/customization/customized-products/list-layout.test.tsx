import { expect, it } from "vite-plus/test";
import { renderToStaticMarkup } from "react-dom/server";
import { campaignListSurfaceClass, campaignSearchClass } from "./list-layout";
import StepCard from "./[id]/step-card";
it("campaign selector and list use the same independent rounded surface", () => {
  expect(campaignListSurfaceClass).toBe("min-w-0");
  expect(campaignSearchClass).toContain("300px");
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
