import { createRequire } from "node:module";
import { z } from "zod";

const require = createRequire(import.meta.url);
const engine = require("../../../../scripts/curriculum/knowledge.cjs") as {
  authorizeReviewRequest: (headers: {
    authorization: string | null;
    sessionCookie?: string;
    origin: string | null;
    host: string | null;
  }) => { ok: boolean; reason: string };
  issueReviewSession: () => string;
  isLocalReviewOrigin: (origin: string | null, host: string | null) => boolean;
  REVIEW_SESSION_COOKIE: string;
  syncKnowledgeBase: () => unknown;
  recordClaimDecision: (input: {
    claimId: string;
    status: "APPROVED" | "PENDING" | "REJECTED";
    reviewer: string;
    notes?: string;
  }) => unknown;
  recordVisualReview: (input: {
    lessonId: string;
    reviewer: string;
    notes: string;
  }) => unknown;
  approveLesson: (input: {
    lessonId: string;
    reviewer: string;
    notes: string;
  }) => unknown;
  dashboard: () => unknown;
};

const reviewRequest = z.discriminatedUnion("action", [
  z.object({ action: z.literal("login") }).strict(),
  z.object({ action: z.literal("logout") }).strict(),
  z.object({ action: z.literal("load-dashboard") }).strict(),
  z
    .object({
      action: z.literal("claim-review"),
      claimId: z.string().regex(/^claim-[a-f0-9]{20}$/),
      status: z.enum(["APPROVED", "PENDING", "REJECTED"]),
      reviewer: z.string().trim().min(2).max(100),
      notes: z.string().max(2000).optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal("lesson-visual-review"),
      lessonId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      reviewer: z.string().trim().min(2).max(100),
      notes: z.string().trim().min(8).max(2000),
    })
    .strict(),
  z
    .object({
      action: z.literal("lesson-approve"),
      lessonId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      reviewer: z.string().trim().min(2).max(100),
      notes: z.string().trim().min(8).max(2000),
    })
    .strict(),
]);

function response(body: unknown, status = 200, headers: HeadersInit = {}) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...Object.fromEntries(new Headers(headers)),
    },
  });
}

function readCookie(request: Request, name: string) {
  const pair = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return pair ? pair.slice(name.length + 1) : undefined;
}

function cookieHeader(request: Request, value: string, maxAge: number) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${engine.REVIEW_SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export async function POST(request: Request) {
  const parsed = reviewRequest.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return response(
      { error: "Invalid review request", details: parsed.error.issues },
      400,
    );

  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (parsed.data.action === "logout") {
    if (!engine.isLocalReviewOrigin(origin, host))
      return response({ error: "Same-origin local request required" }, 403);
    return response({ ok: true }, 200, {
      "Set-Cookie": cookieHeader(request, "", 0),
    });
  }

  const authorization = engine.authorizeReviewRequest({
    authorization: request.headers.get("authorization"),
    sessionCookie:
      parsed.data.action === "login"
        ? undefined
        : readCookie(request, engine.REVIEW_SESSION_COOKIE),
    origin,
    host,
  });
  if (!authorization.ok)
    return response(
      { error: authorization.reason },
      authorization.reason === "Review token is not configured" ? 503 : 403,
    );

  try {
    if (parsed.data.action === "login") {
      engine.syncKnowledgeBase();
      return response({ ok: true, dashboard: engine.dashboard() }, 200, {
        "Set-Cookie": cookieHeader(
          request,
          engine.issueReviewSession(),
          30 * 24 * 60 * 60,
        ),
      });
    }
    engine.syncKnowledgeBase();
    if (parsed.data.action === "load-dashboard")
      return response({ ok: true, dashboard: engine.dashboard() });
    const result =
      parsed.data.action === "claim-review"
        ? engine.recordClaimDecision(parsed.data)
        : parsed.data.action === "lesson-visual-review"
          ? engine.recordVisualReview(parsed.data)
          : engine.approveLesson(parsed.data);
    return response({ ok: true, result });
  } catch (error) {
    return response(
      {
        error:
          error instanceof Error ? error.message : "Review operation failed",
      },
      400,
    );
  }
}
