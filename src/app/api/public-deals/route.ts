// The third-party RSS feed this route used to republish is disabled: the
// publisher reserves all rights and grants no feed licence, so it is not an
// authorized source (see docs/decisions.md, 2026-12-06). This route makes no
// outbound request. It will serve our own verified deals once they exist.
export async function GET() {
  return Response.json({ status: "paused", deals: [] }, {
    headers: { "Cache-Control": "public, max-age=300" },
  });
}
