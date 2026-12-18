import { z } from "zod";

export const createIssueSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, "Issue title must be at least 5 characters.")
    .max(180, "Issue title must be 180 characters or fewer."),
  description: z
    .string()
    .trim()
    .min(10, "Please provide at least 10 characters describing the issue.")
    .max(4000, "Description must be 4000 characters or fewer."),
  categoryId: z.string().uuid("Select a valid category."),
  buildingId: z.string().uuid("Select a valid building."),
  locationId: z.string().uuid().optional().nullable().or(z.literal("")),
  assetId: z.string().uuid().optional().nullable().or(z.literal("")),
  floorLabel: z.string().trim().min(1, "Enter the floor.").max(40),
  unregisteredRoomCode: z.string().trim().max(40).optional().nullable(),
  customLocationNote: z.string().trim().max(160).optional().nullable(),
  userUrgency: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  idempotencyKey: z.string().trim().min(8).max(80).optional(),
});

export const duplicateCheckSchema = z.object({
  buildingId: z.string().uuid(),
  locationId: z.string().uuid().optional().nullable().or(z.literal("")),
  assetId: z.string().uuid().optional().nullable().or(z.literal("")),
  categoryId: z.string().uuid(),
  title: z.string().trim().max(180),
  description: z.string().trim().max(4000).optional().default(""),
});

export const transitionIssueSchema = z.object({
  newStatus: z.enum([
    "SUBMITTED",
    "UNDER_REVIEW",
    "ASSIGNED",
    "IN_PROGRESS",
    "RESOLVED_AWAITING_VERIFICATION",
    "CLOSED",
    "REOPENED",
    "REJECTED",
    "DUPLICATE",
  ]),
  reason: z.string().trim().max(1000).optional().nullable(),
  closureType: z.enum(["VERIFIED_BY_REPORTER", "ADMIN_CLOSED"]).optional().nullable(),
  rating: z.number().int().min(1).max(5).optional().nullable(),
});

export const assignWorkOrderSchema = z.object({
  technicianId: z.string().uuid("Select a valid technician."),
  departmentId: z.string().uuid().optional().nullable(),
  note: z.string().trim().max(1000).optional().nullable(),
});

export const priorityOverrideSchema = z.object({
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  reason: z
    .string()
    .trim()
    .min(5, "Provide an audit explanation for overriding the priority.")
    .max(500),
});

export const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty.")
    .max(3000, "Comment must be 3000 characters or fewer."),
  isInternal: z.boolean().optional().default(false),
});

export const workOrderActionSchema = z.object({
  action: z.enum(["ACCEPT", "DECLINE", "START", "COMPLETE"]),
  repairNotes: z.string().trim().max(3000).optional().nullable(),
});
