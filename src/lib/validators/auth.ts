import { z } from "zod";

export const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid institutional or personal email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export const signUpSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(100, "Full name must be 100 characters or fewer."),
    email: z.string().trim().email("Enter a valid email address."),
    institution: z
      .string()
      .trim()
      .min(2, "Select or enter your institution.")
      .max(120)
      .default("Ramaiah Institute of Technology (MSRIT Prototype)"),
    campusSlug: z
      .enum(["msrit-bengaluru", "northbridge-polytechnic"])
      .default("msrit-bengaluru"),
    enrollmentOrEmployeeId: z
      .string()
      .trim()
      .min(3, "Enrollment or employee ID must be at least 3 characters.")
      .max(40),
    academicDepartment: z
      .string()
      .trim()
      .min(2, "Select or enter your academic department.")
      .max(80),
    academicYear: z
      .string()
      .trim()
      .max(30)
      .optional()
      .or(z.literal("")),
    contactNumber: z
      .string()
      .trim()
      .max(25)
      .regex(/^$|^[+0-9()\-\s]{7,25}$/, "Enter a valid phone number or leave blank.")
      .optional()
      .or(z.literal("")),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password must be 72 characters or fewer.")
      .regex(/[A-Z]/, "Include at least one uppercase letter.")
      .regex(/[a-z]/, "Include at least one lowercase letter.")
      .regex(/[0-9]/, "Include at least one number."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72)
      .regex(/[A-Z]/, "Include at least one uppercase letter.")
      .regex(/[a-z]/, "Include at least one lowercase letter.")
      .regex(/[0-9]/, "Include at least one number."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
