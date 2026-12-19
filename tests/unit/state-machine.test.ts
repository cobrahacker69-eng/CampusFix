import { describe, expect, it } from "vitest";
import { canRolePerformTransition, isValidStatusTransition } from "@/lib/issues/state-machine";

describe("issue lifecycle state machine", () => {
  it("permits valid lifecycle transitions", () => {
    expect(isValidStatusTransition("SUBMITTED", "ASSIGNED")).toBe(true);
    expect(isValidStatusTransition("ASSIGNED", "IN_PROGRESS")).toBe(true);
    expect(isValidStatusTransition("IN_PROGRESS", "RESOLVED_AWAITING_VERIFICATION")).toBe(true);
    expect(isValidStatusTransition("RESOLVED_AWAITING_VERIFICATION", "CLOSED")).toBe(true);
    expect(isValidStatusTransition("RESOLVED_AWAITING_VERIFICATION", "REOPENED")).toBe(true);
  });

  it("blocks invalid jumps such as SUBMITTED -> CLOSED directly", () => {
    expect(isValidStatusTransition("SUBMITTED", "CLOSED")).toBe(false);
    expect(isValidStatusTransition("SUBMITTED", "RESOLVED_AWAITING_VERIFICATION")).toBe(false);
  });

  it("enforces role permissions on transitions", () => {
    expect(
      canRolePerformTransition({
        from: "SUBMITTED",
        to: "ASSIGNED",
        role: "STUDENT",
        isReporter: true,
        isAssignedTech: false,
      }).allowed
    ).toBe(false);

    expect(
      canRolePerformTransition({
        from: "ASSIGNED",
        to: "IN_PROGRESS",
        role: "TECHNICIAN",
        isReporter: false,
        isAssignedTech: false,
      }).allowed
    ).toBe(false);

    expect(
      canRolePerformTransition({
        from: "ASSIGNED",
        to: "IN_PROGRESS",
        role: "TECHNICIAN",
        isReporter: false,
        isAssignedTech: true,
      }).allowed
    ).toBe(true);

    expect(
      canRolePerformTransition({
        from: "RESOLVED_AWAITING_VERIFICATION",
        to: "CLOSED",
        role: "STUDENT",
        isReporter: true,
        isAssignedTech: false,
      }).allowed
    ).toBe(false);

    expect(
      canRolePerformTransition({
        from: "RESOLVED_AWAITING_VERIFICATION",
        to: "CLOSED",
        role: "ADMINISTRATOR",
        isReporter: false,
        isAssignedTech: false,
      }).allowed
    ).toBe(true);
  });
});
