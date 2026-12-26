import Links from "./links";
import Services from "./services";
import SiteInfo from "./site-info";

export default function Footer() {
  return (
    <footer className="border-t border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <section>
        <Services />
        <Links />
      </section>
      <SiteInfo />
    </footer>
  );
}
