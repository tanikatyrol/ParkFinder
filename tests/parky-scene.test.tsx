// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ParkyScene3D } from "@/components/brand/ParkyScene3D";

// The renderer needs a real GPU, so it is stubbed. Everything else in three.js stays real.
vi.mock("three", async (orig) => {
  const real = await orig<typeof import("three")>();
  class FakeRenderer {
    domElement = document.createElement("canvas");
    shadowMap = { enabled: false, type: 0 };
    setPixelRatio() {}
    setClearColor() {}
    setSize() {}
    render() {}
    dispose() {}
  }
  return { ...real, WebGLRenderer: FakeRenderer };
});

// jsdom has no layout observers; the scene only needs them to exist.
class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", NoopObserver);
vi.stubGlobal("IntersectionObserver", NoopObserver);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ParkyScene3D", () => {
  it("shows the drawn fallback when WebGL isn't available", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    render(<ParkyScene3D fallback={<p>flat Parky</p>} />);
    expect(screen.getByText("flat Parky")).toBeTruthy();
    expect(screen.queryByRole("img", { name: /in 3D/ })).toBeNull();
  });

  it("is labelled and keyboard reachable when WebGL is available", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as RenderingContext);
    render(<ParkyScene3D fallback={<p>flat Parky</p>} />);
    const scene = screen.getByRole("img", { name: /in 3D/ });
    expect(scene.getAttribute("tabindex")).toBe("0");
    expect(screen.queryByText("flat Parky")).toBeNull();
  });
});
