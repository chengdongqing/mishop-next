"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
function Field() {
  return (
    <input
      type="hidden"
      name="callback"
      value={useSearchParams().get("callback") || "/"}
      readOnly
    />
  );
}
export default function OAuthCallbackField() {
  return (
    <Suspense fallback={<input type="hidden" name="callback" defaultValue="/" />}>
      <Field />
    </Suspense>
  );
}
