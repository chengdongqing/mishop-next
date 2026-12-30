/** A same-tab document replacement avoids the admin router's Activity-cached
 * parallel product/detail collection when returning from a full editor.
 * The caller already confirmed dirty changes or durably saved them. */
export function returnFromDynamicEditor(target: string) {
  window.location.replace(target);
}
