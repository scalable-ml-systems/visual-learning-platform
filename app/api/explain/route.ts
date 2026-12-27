import { generateExplanation } from "../../../lib/ai/generateExplanation";

export async function POST(request: Request) {
  const input: unknown = await request.json().catch(() => null);
  const result = await generateExplanation(input);
  return Response.json(result, {
    status: result.validation === "invalid_input" ? 400 : 200,
  });
}
