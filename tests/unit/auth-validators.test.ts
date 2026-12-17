import { describe, expect, it } from "vitest";
import { signInSchema, signUpSchema } from "@/lib/validators/auth";

describe("authentication validators", () => {
  it("validates strong signup credentials and required campus identity fields", () => {
    const valid = signUpSchema.safeParse({
      fullName: "Priya Nair",
      email: "priya@northbridge.edu",
      institution: "Northbridge Polytechnic University",
      enrollmentOrEmployeeId: "NPU-2026-119",
      academicDepartment: "Electrical Engineering",
      academicYear: "Year 2",
      contactNumber: "+1 555 010 2233",
      password: "Password123",
      confirmPassword: "Password123",
    });
    expect(valid.success).toBe(true);
  });

  it("rejects weak passwords or mismatched confirmation", () => {
    const bad = signUpSchema.safeParse({
      fullName: "Priya Nair",
      email: "priya@northbridge.edu",
      institution: "Northbridge Polytechnic University",
      enrollmentOrEmployeeId: "NPU-2026-119",
      academicDepartment: "Electrical Engineering",
      password: "weak",
      confirmPassword: "different",
    });
    expect(bad.success).toBe(false);
  });

  it("rejects invalid sign-in email", () => {
    const bad = signInSchema.safeParse({ email: "not-an-email", password: "Password123" });
    expect(bad.success).toBe(false);
  });
});
