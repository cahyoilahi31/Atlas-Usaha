import { backend } from '../backend';

export async function GET() {
  const response = await fetch(`${backend()}/cities`, {
    signal: AbortSignal.timeout(30000),
  });
  return Response.json(await response.json(), { status: response.status });
}
