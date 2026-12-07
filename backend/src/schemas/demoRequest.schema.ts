import { z } from "zod";

export const DEMO_REQUEST_STATUSES = [
  "new",
  "contacted",
  "scheduled",
  "closed",
  "spam",
] as const;

export type DemoRequestStatus = (typeof DEMO_REQUEST_STATUSES)[number];

const optionalTrimmed = (max: number) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? null : value,
    z.string().trim().max(max, `Must be ${max} characters or fewer`).nullable().optional(),
  );

const phoneNumber = z
  .string({ message: "Phone number is required" })
  .trim()
  .min(7, "Phone number is required")
  .max(40, "Phone number must be 40 characters or fewer")
  .refine(
    (value) => (value.match(/\d/g)?.length ?? 0) >= 7,
    "Enter a valid phone number with at least 7 digits",
  );

export const createDemoRequestSchema = z.object({
  firstName: z
    .string({ message: "First name is required" })
    .trim()
    .min(1, "First name is required")
    .max(80, "First name must be 80 characters or fewer"),
  lastName: optionalTrimmed(80),
  email: z
    .string({ message: "Email is required" })
    .trim()
    .toLowerCase()
    .min(1, "Email is required")
    .max(160, "Email must be 160 characters or fewer")
    .email("Enter a valid email address"),
  phone: phoneNumber,
  company: z
    .string({ message: "Company is required" })
    .trim()
    .min(1, "Company is required")
    .max(120, "Company must be 120 characters or fewer"),
  companySize: optionalTrimmed(60),
  service: optionalTrimmed(120),
  message: optionalTrimmed(2000),
  human: z.literal(true, { message: "Please confirm you are human." }),
  website: z.string().max(200).optional(),
});

export type CreateDemoRequestInput = z.infer<typeof createDemoRequestSchema>;

export const updateDemoRequestSchema = z
  .object({
    status: z.enum(DEMO_REQUEST_STATUSES).optional(),
    adminNote: z
      .string()
      .trim()
      .max(500, "Admin note must be 500 characters or fewer")
      .nullable()
      .optional(),
  })
  .refine(
    (data) => data.status !== undefined || data.adminNote !== undefined,
    {
      message: "Provide a status or an admin note.",
      path: ["status"],
    },
  );

export type UpdateDemoRequestInput = z.infer<typeof updateDemoRequestSchema>;

export const demoRequestListQuerySchema = z.object({
  status: z.enum(["all", ...DEMO_REQUEST_STATUSES]).default("all"),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export type DemoRequestListQuery = z.infer<typeof demoRequestListQuerySchema>;
