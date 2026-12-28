import type { ComponentType } from "react";

// During a Turbopack hot update, interception params may temporarily retain the
// routing marker, e.g. "(.)215". Repeated dev rewrites can prepend it
// multiple times. Strip only complete known markers before a valid ID,
// and only in pages reached via interception.
const interceptionMarker = /^(?:\(\.\.\.\)|\(\.\.\)|\(\.\))+(?=[1-9]\d*$)/;

export function normalizeInterceptedId(id: string) {
  return typeof id === "string" ? id.replace(interceptionMarker, "") : id;
}

export function interceptedDetailPage<Props extends { params: Promise<{ id: string }> }>(
  Page: ComponentType<Props>,
) {
  return function InterceptedDetailPage(props: Props) {
    return (
      <Page
        {...props}
        params={props.params.then((params) => ({
          ...params,
          id: normalizeInterceptedId(params.id),
        }))}
      />
    );
  };
}
