// MiPay is not integrated. The former unsigned demo callback is retired.
export async function POST() {
  return new Response(null, { status: 410, headers: { "Cache-Control": "no-store" } });
}
