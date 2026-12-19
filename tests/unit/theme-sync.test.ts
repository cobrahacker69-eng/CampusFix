import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useCampusTheme } from "@/lib/theme/use-campus-theme";
import type { UserPreferences } from "@/types/domain";

const setThemeMock = vi.fn();
let currentTheme = "dark";

vi.mock("next-themes", () => ({
  useTheme: () => ({
    theme: currentTheme,
    resolvedTheme: currentTheme === "system" ? "dark" : currentTheme,
    setTheme: (next: string) => {
      currentTheme = next;
      setThemeMock(next);
    },
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const basePrefs: UserPreferences = {
  user_id: "user-theme-test-1",
  theme: "dark",
  notify_status_changes: true,
  notify_comments: true,
  notify_assignments: true,
  notify_announcements: true,
  notify_overdue: true,
};

describe("useCampusTheme instant switching", () => {
  beforeEach(() => {
    setThemeMock.mockClear();
    currentTheme = "dark";
    window.localStorage.clear();
  });

  it("updates theme synchronously before Supabase PATCH resolves", () => {
    let resolveFetch!: (value: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((res) => {
          resolveFetch = res;
        })
    );
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useCampusTheme("user-theme-test-1", basePrefs));

    act(() => {
      result.current.applyTheme("light");
    });

    // Synchronous update happened immediately even though fetch is still pending
    expect(setThemeMock).toHaveBeenCalledWith("light");
    expect(window.localStorage.getItem("cf_theme_user_user-theme-test-1")).toBe("light");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Resolve pending fetch cleanly
    act(() => {
      resolveFetch(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    });
  });

  it("cycles dark -> light -> system -> dark immediately", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })))
    );

    const { result, rerender } = renderHook(() =>
      useCampusTheme("user-theme-test-2", { ...basePrefs, user_id: "user-theme-test-2" })
    );

    act(() => result.current.cycleTheme());
    expect(setThemeMock).toHaveBeenLastCalledWith("light");
    rerender();

    act(() => result.current.cycleTheme());
    expect(setThemeMock).toHaveBeenLastCalledWith("system");
    rerender();

    act(() => result.current.cycleTheme());
    expect(setThemeMock).toHaveBeenLastCalledWith("dark");
  });
});
