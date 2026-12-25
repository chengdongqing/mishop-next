import assert from "node:assert/strict";

/**
 * Call ONLY with a Playwright page authenticated to the isolated fixture server.
 * Opens dialogs without submitting any shipment or after-sales request.
 */
export async function checkAdminOrderSmoke(page, base) {
  const errors = [];
  const onError = (error) => errors.push(error.message);
  page.on("pageerror", onError);
  try {
    const openOrder = async (id) => {
      const response = await page.goto(new URL(`/admin/orders/${id}`, base).href);
      assert.equal(response?.status(), 200);
      await page.getByRole("heading", { name: `SMOKE-ORDER-${id}` }).waitFor();
    };
    await openOrder(7001);
    await page.getByText("Synthetic recipient", { exact: true }).waitFor();
    await page.getByText("13800000001", { exact: true }).waitFor();
    await page.getByText("Fixture Street 8, Suite 12", { exact: true }).waitFor();
    const ship = page.getByRole("button", { name: "确认发货", exact: true });
    await ship.waitFor();
    await ship.click();
    const shipDialog = page.getByRole("dialog", { name: "确认发货" });
    await shipDialog.waitFor();
    assert.equal(await shipDialog.locator(".ant-modal-content").count(), 1);
    assert.match(
      (await shipDialog
        .getByRole("button", { name: "确认发货", exact: true })
        .getAttribute("class")) || "",
      /ant-btn-primary/,
    );
    assert.match(
      (await shipDialog.getByRole("button", { name: "取消", exact: true }).getAttribute("class")) ||
        "",
      /ant-btn-default/,
    );
    assert.equal(await shipDialog.getByPlaceholder("输入实际运单号码").count(), 1);
    await shipDialog.getByRole("button", { name: "取消", exact: true }).click();
    await shipDialog.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "发起售后 · 仅退款" }).click();
    const refundDialog = page.getByRole("dialog", { name: "发起售后" });
    await refundDialog.waitFor();
    assert.equal(await refundDialog.locator(".ant-modal-content").count(), 1);
    assert.match(
      (await refundDialog
        .getByRole("button", { name: "确认发起申请", exact: true })
        .getAttribute("class")) || "",
      /ant-btn-primary/,
    );
    assert.match(
      (await refundDialog
        .getByRole("button", { name: "取消", exact: true })
        .getAttribute("class")) || "",
      /ant-btn-default/,
    );
    await refundDialog.getByLabel("申请原因").fill("Synthetic draft, intentionally not submitted.");
    assert.equal(
      await refundDialog.getByRole("button", { name: "确认发起申请" }).isEnabled(),
      true,
    );
    await refundDialog.getByRole("button", { name: "取消", exact: true }).click();
    await refundDialog.waitFor({ state: "hidden" });
    await openOrder(7002);
    await page.getByRole("alert").filter({ hasText: "收件信息不完整" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "确认发货" }).count(), 0);
    await openOrder(7003);
    await page.getByRole("button", { name: "发起售后 · 退货退款" }).waitFor();
    await openOrder(7004);
    assert.equal(await page.getByRole("button", { name: "确认发货" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: /发起售后/ }).count(), 0);
    await page.getByRole("link", { name: "查看本单售后" }).click();
    await page.waitForURL("**/admin/after-sales?orderId=7004");
    await page.getByText("Synthetic request", { exact: false }).waitFor();
    assert.equal(await page.getByText("Synthetic historical request", { exact: false }).count(), 0);
    assert.deepEqual(errors, []);
    console.log("Order detail and scoped after-sales smoke PASS (no mutations submitted)");
  } finally {
    page.off("pageerror", onError);
  }
}
