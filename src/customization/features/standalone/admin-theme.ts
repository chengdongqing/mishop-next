import { theme, type ThemeConfig } from "antd";

/** Main POD operations follow MiShop's light admin visual vocabulary.
 * The editor shares the product palette while preserving compact control heights. */
export function usesArtworkEditorTheme(pathname: string | null | undefined) {
  return (
    !!pathname &&
    (/^\/artworks\/[^/]+(?:\/|$)/.test(pathname) ||
      /^\/campaigns\/[^/]+\/artworks\/[^/]+(?:\/|$)/.test(pathname))
  );
}

export const operationsAdminTheme: ThemeConfig = {
  token: {
    colorPrimary: "#be4900",
    colorPrimaryHover: "#a33e00",
    colorPrimaryActive: "#923600",
    colorPrimaryBg: "#fff7ed",
    colorPrimaryBgHover: "#ffedd5",
    colorLink: "#ae4200",
    colorLinkHover: "#a33e00",
    colorText: "#333333",
    colorTextSecondary: "#616161",
    colorTextDescription: "#616161",
    colorTextPlaceholder: "#757575",
    colorBgLayout: "#f6f7f9",
    colorBgContainer: "#ffffff",
    colorBorder: "#878787",
    colorBorderSecondary: "#e5e5e5",
    colorSplit: "#e5e5e5",
    colorFillAlter: "#fafafa",
    colorSuccess: "#166534",
    colorSuccessText: "#166534",
    colorSuccessBg: "#f0fdf4",
    colorSuccessBorder: "#bbf7d0",
    colorWarning: "#8a4b00",
    colorWarningText: "#8a4b00",
    colorWarningBg: "#fffbeb",
    colorWarningBorder: "#fde68a",
    colorError: "#b42318",
    colorErrorText: "#b42318",
    colorErrorBg: "#fff1f2",
    colorErrorBorder: "#fecdd3",
    borderRadius: 8,
    borderRadiusLG: 12,
    controlHeight: 36,
    controlHeightLG: 40,
    controlHeightSM: 30,
  },
  components: {
    Form: { itemMarginBottom: 16 },
    Table: {
      headerBg: "#fafafa",
      headerColor: "#525252",
      rowHoverBg: "#ffffff",
      borderColor: "#e5e5e5",
      headerBorderRadius: 8,
    },
    Button: { defaultShadow: "none", primaryShadow: "none" },
    Tree: { nodeSelectedBg: "#fff7ed", nodeHoverBg: "#f5f5f5" },
  },
};

// Stable configuration: the editor shares MiShop colors and semantic states,
// but keeps the original Ant Design control heights to preserve canvas geometry.
export const artworkEditorTheme: ThemeConfig = {
  ...operationsAdminTheme,
  token: {
    ...operationsAdminTheme.token,
    borderRadius: 6,
    borderRadiusLG: 8,
    controlHeight: 32,
    controlHeightLG: 40,
    controlHeightSM: 24,
  },
  components: {
    ...operationsAdminTheme.components,
    Form: { itemMarginBottom: 16 },
  },
};

// Dark chrome uses an explicit accessible palette on Ant Design's dark algorithm.
const darkTokens: ThemeConfig["token"] = {
  colorPrimary: "#be4900",
  colorPrimaryHover: "#a33e00",
  colorPrimaryActive: "#923600",
  colorPrimaryBg: "#37291e",
  colorPrimaryBgHover: "#473123",
  colorPrimaryText: "#ffb47d",
  colorPrimaryTextHover: "#ffcb9e",
  colorPrimaryTextActive: "#ffb47d",
  colorLink: "#ffb47d",
  colorLinkHover: "#ffcb9e",
  colorText: "#e9e9eb",
  colorTextSecondary: "#c4c5cb",
  colorTextDescription: "#b0b1b9",
  colorTextPlaceholder: "#a8aab2",
  colorBgLayout: "#17191d",
  colorBgContainer: "#24272d",
  colorBgElevated: "#2c3037",
  colorBorder: "#858a94",
  colorBorderSecondary: "#434851",
  colorSplit: "#434851",
  colorFillAlter: "#2c3037",
  colorSuccess: "#6ee7a0",
  colorSuccessText: "#91eeb0",
  colorSuccessBg: "#183926",
  colorSuccessBorder: "#397c53",
  colorWarning: "#ffcc80",
  colorWarningText: "#ffcc80",
  colorWarningBg: "#41301a",
  colorWarningBorder: "#8c6332",
  colorError: "#ff8c87",
  colorErrorText: "#ffaaa6",
  colorErrorBg: "#442526",
  colorErrorBorder: "#99514f",
  colorTextLightSolid: "#ffffff",
};

function darkTheme(light: ThemeConfig): ThemeConfig {
  return {
    ...light,
    algorithm: theme.darkAlgorithm,
    token: { ...light.token, ...darkTokens },
    components: {
      ...light.components,
      Table: {
        ...light.components?.Table,
        headerBg: "#2c3037",
        headerColor: "#e9e9eb",
        rowHoverBg: "#24272d",
        borderColor: "#434851",
      },
      Tree: { nodeSelectedBg: "#37291e", nodeHoverBg: "#30343b" },
      // Keep the compact slider dimensions; improve both the idle rail and
      // draggable thumb against dark panels without changing the brand palette.
      Slider: {
        railBg: "#646a75",
        railHoverBg: "#777e89",
        trackBg: "#dc824d",
        trackHoverBg: "#ffb47d",
        handleColor: "#ffb47d",
        handleActiveColor: "#ffcb9e",
        handleActiveOutlineColor: "rgba(255, 180, 125, .38)",
        dotBorderColor: "#858a94",
        dotActiveBorderColor: "#ffb47d",
      },
      Pagination: { itemActiveColor: "#ffb47d", itemActiveColorHover: "#ffcb9e" },
      Radio: { buttonSolidCheckedBg: "#be4900", buttonSolidCheckedHoverBg: "#a33e00" },
    },
  };
}
export const darkOperationsAdminTheme = darkTheme(operationsAdminTheme);
export const darkArtworkEditorTheme = darkTheme(artworkEditorTheme);
