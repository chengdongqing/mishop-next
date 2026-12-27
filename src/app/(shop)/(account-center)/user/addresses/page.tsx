import { getShopT } from "@/i18n/shop/server";
import AddBox from "@/app/(shop)/(account-center)/user/addresses/add";
import AddressBox from "@/app/(shop)/(account-center)/user/addresses/address";
import { UserPanelHeading } from "@/components/ui/user-layout";
import { findShippingAddresses } from "@/services/shipping-address";
import { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getShopT())("shopHome.shippingAddresses") };
}

export default async function ShippingAddressesPage() {
  const title = (await getShopT())("shopHome.shippingAddresses");
  const addresses = await findShippingAddresses();

  return (
    <>
      <UserPanelHeading title={title} />
      <ul className={"mt-4 grid grid-cols-3 gap-5"}>
        <AddBox />
        {addresses.map((address) => (
          <AddressBox key={address.id} address={address} />
        ))}
      </ul>
    </>
  );
}
