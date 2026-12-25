import { createFileRoute } from "@tanstack/react-router";
import { guideInputSchema } from "../../lib/code-guide";
import { sourceFiles } from "../../lib/source-code";

export const Route = createFileRoute("/api/code-guide")({
  server: { handlers: {
    POST: async ({ request }) => {
      // This public portfolio feature only reads the public reference corpus.
      // Reject cross-site form calls; no user-provided model or prompts accepted.
      const origin = request.headers.get("origin");
      if (origin && origin !== new URL(request.url).origin) return new Response("Forbidden", { status: 403 });
      if (!request.headers.get("content-type")?.includes("application/json")) return new Response("JSON required", { status: 415 });
      const raw = await request.text();
      if (raw.length > 6000) return new Response("Question too long", { status: 413 });
      let value: unknown;
      try { value = JSON.parse(raw); } catch { return new Response("Invalid question", { status: 400 }); }
      const parsed = guideInputSchema.safeParse(value);
      if (!parsed.success || !sourceFiles.some((file) => file.path === parsed.data.file)) {
        return new Response("Invalid question or source file", { status: 400 });
      }
      const { guideResponse } = await import("../../lib/code-guide.server");
      return guideResponse(parsed.data.question, parsed.data.file);
    },
  } },
});