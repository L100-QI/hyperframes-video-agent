import { z } from "zod";

function text(max: number) {
  return z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (value) => !/[\u0000-\u001F\u007F]/.test(value),
      "不能包含换行或控制字符",
    );
}

const shotBase = {
  id: z.enum(["shot-01", "shot-02", "shot-03", "shot-04"]),
  kicker: text(16),
  narration: text(36),
};

const statementShot = z
  .object({
    ...shotBase,
    kind: z.literal("statement"),
    lead: text(6),
    punch: text(4),
    labelA: text(8),
    labelB: text(8),
  })
  .strict();

const flowNode = z.object({ label: text(6) }).strict();

const flowShot = z
  .object({
    ...shotBase,
    kind: z.literal("flow"),
    title: text(12),
    emphasis: text(6).optional(),
    nodes: z.array(flowNode).min(2).max(4),
    forwardLabel: text(8),
    returnLabel: text(10),
  })
  .strict();

const duplexShot = z
  .object({
    ...shotBase,
    kind: z.literal("duplex"),
    title: text(12),
    emphasis: text(6).optional(),
    leftLabel: text(2),
    rightLabel: text(2),
    leftNote: text(10),
    rightNote: text(10),
    interruptLabel: text(8),
    stopLabel: text(1),
  })
  .strict();

const compareSide = z
  .object({
    label: text(6),
    role: text(4),
    note: text(12),
  })
  .strict();

const compareShot = z
  .object({
    ...shotBase,
    kind: z.literal("compare"),
    left: compareSide,
    right: compareSide,
    centerLabel: text(2).default("≠"),
  })
  .strict();

export const storyboardSchema = z
  .object({
    title: text(30),
    series: text(12),
    oneIdea: text(80),
    shots: z
      .array(
        z.discriminatedUnion("kind", [
          statementShot,
          flowShot,
          duplexShot,
          compareShot,
        ]),
      )
      .length(4),
  })
  .strict()
  .superRefine((board, ctx) => {
    const expectedIds = ["shot-01", "shot-02", "shot-03", "shot-04"];
    board.shots.forEach((shot, index) => {
      if (shot.id !== expectedIds[index]) {
        ctx.addIssue({
          code: "custom",
          path: ["shots", index, "id"],
          message: `第 ${index + 1} 镜的 id 必须是 ${expectedIds[index]}`,
        });
      }
      if (
        (shot.kind === "flow" || shot.kind === "duplex") &&
        shot.emphasis &&
        !shot.title.includes(shot.emphasis)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["shots", index, "emphasis"],
          message: "emphasis 必须是 title 中的一段连续文字",
        });
      }
    });
  });

export type Storyboard = z.infer<typeof storyboardSchema>;
export type StoryboardShot = Storyboard["shots"][number];
export type FlowShot = Extract<StoryboardShot, { kind: "flow" }>;
export type DuplexShot = Extract<StoryboardShot, { kind: "duplex" }>;
export type CompareShot = Extract<StoryboardShot, { kind: "compare" }>;
export type StatementShot = Extract<StoryboardShot, { kind: "statement" }>;

export function validateStoryboard(input: unknown): Storyboard {
  const result = storyboardSchema.safeParse(input);
  if (result.success) return result.data;
  const details = result.error.issues
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
  throw new Error(`分镜 JSON 未通过校验：${details}`);
}
