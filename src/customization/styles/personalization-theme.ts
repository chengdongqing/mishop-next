import type { ThemeConfig } from "antd";

/** Shared customer-facing controls and their administrative preview. */
export const personalizationAccent = "#be4900";
export const personalizationControlTheme: ThemeConfig = {
  token: {
    colorPrimary: personalizationAccent,
    colorPrimaryHover: "#a33e00",
    colorPrimaryActive: "#923600",
    controlHeight: 32,
    controlHeightLG: 40,
    controlHeightSM: 24,
    borderRadius: 6,
    borderRadiusLG: 8,
  },
  components: {
    Form: { itemMarginBottom: 16 },
    Button: { defaultShadow: "none", primaryShadow: "none" },
  },
};
