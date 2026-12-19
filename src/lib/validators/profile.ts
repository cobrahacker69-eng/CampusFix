import { z } from "zod";

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(100),
  academicDepartment: z.string().trim().min(2).max(80).optional().or(z.literal("")),
  academicYear: z.string().trim().max(30).optional().or(z.literal("")),
  contactNumber: z
    .string()
    .trim()
    .max(25)
    .regex(/^$|^[+0-9()\-\s]{7,25}$/, "Enter a valid phone number.")
    .optional()
    .or(z.literal("")),
  enrollmentOrEmployeeId: z.string().trim().max(40).optional().or(z.literal("")),
});

export const preferencesUpdateSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
  notify_status_changes: z.boolean(),
  notify_comments: z.boolean(),
  notify_assignments: z.boolean(),
  notify_announcements: z.boolean(),
  notify_overdue: z.boolean(),
});

export const institutionalUpdateSchema = z.object({
  campusIdentifier: z.string().trim().max(40).optional().or(z.literal("")),
  campusDepartment: z.string().trim().max(80).optional().or(z.literal("")),
  campusAcademicYear: z.string().trim().max(30).optional().or(z.literal("")),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type PreferencesUpdateInput = z.infer<typeof preferencesUpdateSchema>;
export type InstitutionalUpdateInput = z.infer<typeof institutionalUpdateSchema>;
