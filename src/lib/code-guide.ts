import { z } from "zod";

export const guideInputSchema = z.object({
  question: z.string().trim().min(1).max(1200),
  file: z.string().max(240),
}).strict();

export const guideAnswerSchema = z.object({
  answer: z.string().min(1).max(10000),
  supported: z.boolean(),
  references: z.array(z.object({
    path: z.string(),
    start: z.number().int().positive(),
    end: z.number().int().positive(),
    quote: z.string().trim().min(1).max(1000),
  }).strict()).max(8),
}).strict();

export type GuideAnswer = z.infer<typeof guideAnswerSchema>;
export type GuideReference = GuideAnswer["references"][number];
export type GuideFile = { path: string; content: string };

/** All references must point to real lines and contain verbatim evidence.
 * This validates the source, not the model's interpretation of that source.
 */
export function validateGuideAnswer(value: unknown, files: readonly GuideFile[]): GuideAnswer {
  const answer = guideAnswerSchema.parse(value);
  if (answer.supported && answer.references.length === 0) {
    throw new Error("The guide returned an answer without sources.");
  }
  for (const ref of answer.references) {
    const file = files.find((candidate) => candidate.path === ref.path);
    const lines = file?.content.split("\n");
    if (!lines || ref.end < ref.start || ref.end > lines.length ||
        !lines.slice(ref.start - 1, ref.end).join("\n").includes(ref.quote)) {
      throw new Error("The guide returned an unverifiable source reference.");
    }
  }
  const markers = [...answer.answer.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1]));
  if (markers.some((number) => number < 1 || number > answer.references.length)) {
    throw new Error("The guide returned an invalid citation number.");
  }
  if (answer.supported && answer.references.some((_, i) => !markers.includes(i + 1))) {
    throw new Error("The guide did not connect its answer to every reference.");
  }
  return answer;
}

export function numberedSourceContext(files: readonly GuideFile[]): string {
  return files.map((file) => JSON.stringify({
    path: file.path,
    lines: file.content.split("\n").map((text, i) => ({ line: i + 1, text })),
  })).join("\n");
}

export const guideEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("status"), message: z.string() }),
  z.object({ type: z.literal("answer"), data: guideAnswerSchema }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);
export type GuideEvent = z.infer<typeof guideEventSchema>;