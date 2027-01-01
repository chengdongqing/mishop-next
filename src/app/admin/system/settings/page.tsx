import { effectiveAppearance } from "@/modules/storefront/appearance-model";
import { requireAdminPermission } from "@/modules/admin/catalog";
import { getAdminT } from "@/i18n/admin/server";
import EngineForm from "./engine-form";
import { readArtworkEngine, readStorefrontAppearance } from "@/modules/storefront/appearance";
import { readSeo } from "@/modules/storefront/seo";
import SeoForm from "./seo-form";
import AppearanceForm from "./appearance-form";

export default async function SystemSettings() {
  await requireAdminPermission("canManageAppearance", "/admin/system/settings");
  const [t, appearance, seo, engine] = await Promise.all([
    getAdminT(),
    readStorefrontAppearance(),
    readSeo(),
    readArtworkEngine(),
  ]);
  return (
    <section className="min-w-0 space-y-5">
      <header className="rounded-2xl border admin-page-hero p-6">
        <h1 className="text-3xl font-semibold">{t("nav.settings")}</h1>
      </header>
      <EngineForm initial={engine} />
      <SeoForm initial={seo} />
      <AppearanceForm initial={effectiveAppearance(appearance, Date.now())} />
    </section>
  );
}
