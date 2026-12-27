"use client";
import { User } from "@/types/user";
import { getUserInfo } from "@/services/users";
import { createContext, PropsWithChildren, use, useEffect, useState } from "react";
type Resolution = { status: "pending" | "guest" | "authenticated"; user: User | null };
const UserInfoContext = createContext<Resolution>({ status: "guest", user: null });
export function useUserInfo() {
  return use(UserInfoContext).user;
}
export function useUserInfoStatus() {
  return use(UserInfoContext).status;
}
export function UserInfoProvider({
  children,
  userInfo,
}: PropsWithChildren<{ userInfo: User | null }>) {
  return (
    <UserInfoContext value={{ status: userInfo ? "authenticated" : "guest", user: userInfo }}>
      {children}
    </UserInfoContext>
  );
}
export function ClientUserInfoProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<Resolution>({ status: "pending", user: null });
  useEffect(() => {
    let disposed = false,
      seq = 0;
    const refresh = () => {
      const generation = ++seq;
      setState({ status: "pending", user: null });
      void getUserInfo()
        .then((user) => {
          if (!disposed && generation === seq)
            setState({ status: user ? "authenticated" : "guest", user });
        })
        .catch(() => {
          /* Fail closed: unavailable authentication is not guest. */
        });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      disposed = true;
      ++seq;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return <UserInfoContext value={state}>{children}</UserInfoContext>;
}
