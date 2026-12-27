import { z } from "zod";

/* ================================================================
   AI Studio input validation (Zod v4).
   All shop scope comes from req.user.shopId — never from the client.
   ================================================================ */

export const aiWriteModeSchema = z.enum(["ad_copy", "video_script", "hooks"], {
  error: "Select a valid write mode.",
});

export const aiAngleSchema = z.enum(
  ["offer", "problem_solution", "social_proof", "urgency", "story"],
  { error: "Select a valid angle." },
);

export const aiLanguageSchema = z.enum(
  ["bangla_english", "bangla", "english"],
  { error: "Select a valid language." },
);

export const aiToneSchema = z.enum(["friendly", "premium", "funny", "urgent"], {
  error: "Select a valid tone.",
});

export const aiIdeasQuerySchema = z.strictObject({
  batch: z.enum(["a", "b"], { error: "Select a valid idea batch." }).default("a"),
});

export const aiDismissIdeaSchema = z.strictObject({
  ideaKey: z
    .string({ error: "Enter a valid idea key." })
    .trim()
    .min(1, { error: "Idea key is required." })
    .max(120, { error: "Idea key must be 120 characters or fewer." }),
});

export const aiGenerateSchema = z.strictObject({
  mode: aiWriteModeSchema,
  productId: z
    .number({ error: "Enter a valid product ID." })
    .int({ error: "Product ID must be a whole number." })
    .positive({ error: "Product ID must be positive." })
    .nullable()
    .optional(),
  topic: z
    .string({ error: "Enter a valid topic." })
    .trim()
    .max(200, { error: "Topic must be 200 characters or fewer." })
    .default(""),
  angle: aiAngleSchema,
  language: aiLanguageSchema,
  tone: aiToneSchema,
  count: z.union([z.literal(1), z.literal(3), z.literal(5)]).default(3),
});

export const aiLibraryQuerySchema = z.strictObject({
  mode: z
    .enum(["all", "ad_copy", "video_script", "hooks"], {
      error: "Select a valid library filter.",
    })
    .default("all"),
});

export const aiCreateLibraryItemSchema = z.strictObject({
  mode: aiWriteModeSchema,
  productId: z
    .number({ error: "Enter a valid product ID." })
    .int({ error: "Product ID must be a whole number." })
    .positive({ error: "Product ID must be positive." })
    .nullable()
    .optional(),
  productName: z
    .string({ error: "Enter a product name." })
    .trim()
    .min(1, { error: "Product name is required." })
    .max(200, { error: "Product name must be 200 characters or fewer." }),
  angle: aiAngleSchema,
  language: aiLanguageSchema,
  tone: aiToneSchema,
  title: z
    .string({ error: "Enter a title." })
    .trim()
    .min(1, { error: "Title is required." })
    .max(200, { error: "Title must be 200 characters or fewer." }),
  body: z
    .string({ error: "Enter content text." })
    .trim()
    .min(1, { error: "Content text is required." })
    .max(5000, { error: "Content text must be 5000 characters or fewer." }),
});

export const aiUpdateSettingsSchema = z.strictObject({
  voiceDescription: z
    .string({ error: "Enter a valid voice description." })
    .trim()
    .max(1000, { error: "Voice description must be 1000 characters or fewer." })
    .optional(),
  avoidWords: z
    .string({ error: "Enter valid words to avoid." })
    .trim()
    .max(500, { error: "Avoid words must be 500 characters or fewer." })
    .optional(),
  defaultLanguage: aiLanguageSchema.optional(),
  defaultTone: aiToneSchema.optional(),
  prepareIdeasNightly: z
    .boolean({ error: "Enter a valid nightly ideas setting." })
    .optional(),
  notifyIdeasReady: z
    .boolean({ error: "Enter a valid notification setting." })
    .optional(),
  autoWriteTopCopies: z
    .boolean({ error: "Enter a valid auto-write setting." })
    .optional(),
});

export const aiIdParamSchema = z.coerce
  .number({ error: "Enter a valid ID." })
  .int({ error: "ID must be a whole number." })
  .positive({ error: "ID must be positive." });
