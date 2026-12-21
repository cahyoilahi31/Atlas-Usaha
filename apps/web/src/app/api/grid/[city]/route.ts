import { backend } from '../../backend';

export async function GET(req: Request, ctx: { params: Promise<{ city: string }> }) {
  const response = await fetch(`${backend()}/grid/${encodeURIComponent((await ctx.params).city)}${new URL(req.url).search}`, {
    signal: AbortSignal.timeout(30000),
  });
  return Response.json(await response.json(), { status: response.status });
}
