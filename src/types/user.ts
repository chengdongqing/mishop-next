import { GenderType } from "@/enums/user";

export interface User {
  id: number;
  analyticsOptIn?: boolean;
  canAccessAdmin?: boolean;
  name: string;
  avatarUrl: string;
  gender?: GenderType | null;
  phone: string;
  emailVerified?: boolean;
  email?: string | null;
  password?: string | null;
}

export interface ShippingAddress {
  id: number;
  userId: number;
  recipientName: string;
  recipientPhone: string;
  city: CityItem[];
  address: string;
  label?: string | null;
}

export interface CityItem {
  name: string;
  code: string;
}
