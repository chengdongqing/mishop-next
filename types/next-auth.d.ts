import "next-auth";
declare module "next-auth" {
  interface Session {
    sessionVersion?: number;
    sessionId?: string;
  }
  interface User {
    sessionLoginMetadata?: import("@/modules/auth/login-audit-context").LoginAuditMetadata;
    sessionVersion?: number;
    sessionDevice?: { browserFamily: string; osFamily: string };
  }
}
