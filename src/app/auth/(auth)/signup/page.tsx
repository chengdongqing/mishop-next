import { getShopT } from "@/i18n/shop/server";
import { Metadata } from "next";
import SignUpForm from "./form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getShopT())("shopHome.signupTitle") };
}

export default function SignUpPage() {
  return <SignUpForm />;
}
