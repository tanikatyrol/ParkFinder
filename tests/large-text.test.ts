/** Settings → Text size → Large: bigger writing everywhere, remembered on this phone. */
// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readTextSize, setTextSize, useApplyTextSize, useTextSize } from "@/lib/text-size";
import { TEXT_SIZE_KEY, textSizeScript } from "@/lib/text-size-head";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-text-size");
});

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-text-size");
});

describe("large text", () => {
  it("starts normal", () => {
    expect(readTextSize()).toBe("normal");
  });

  it("is remembered on this phone", () => {
    setTextSize("large");
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe("large");
    expect(readTextSize()).toBe("large");
    setTextSize("normal");
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBeNull();
    expect(readTextSize()).toBe("normal");
  });

  it("tells the page, which is what makes the writing bigger", () => {
    const { result } = renderHook(() => {
      useApplyTextSize();
      return useTextSize();
    });
    expect(result.current).toBe("normal");
    expect(document.documentElement.hasAttribute("data-text-size")).toBe(false);

    act(() => setTextSize("large"));
    expect(result.current).toBe("large");
    expect(document.documentElement.getAttribute("data-text-size")).toBe("large");

    act(() => setTextSize("normal"));
    expect(document.documentElement.hasAttribute("data-text-size")).toBe(false);
  });

  it("still applies for this visit when the browser refuses to save", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    setTextSize("large");
    expect(readTextSize()).toBe("large");
    setTextSize("normal");
  });

  it("applies before the first paint, so the page never flashes small", () => {
    // The very script the layout puts in the page head.
    localStorage.setItem(TEXT_SIZE_KEY, "large");
    new Function(textSizeScript)();
    expect(document.documentElement.getAttribute("data-text-size")).toBe("large");

    document.documentElement.removeAttribute("data-text-size");
    localStorage.clear();
    new Function(textSizeScript)();
    expect(document.documentElement.hasAttribute("data-text-size")).toBe(false);
  });

  it("ignores anything but 'large' that may have been stored", () => {
    localStorage.setItem(TEXT_SIZE_KEY, "huge");
    expect(readTextSize()).toBe("normal");
  });
});
