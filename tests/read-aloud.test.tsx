// @vitest-environment jsdom
/** Reading parking details aloud with the phone's own voice. */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useReadAloud } from "@/hooks/useReadAloud";

class Utterance {
  text: string;
  lang = "";
  rate = 1;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

let synth: { speaking: boolean; pending: boolean; speak: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn>; resume: ReturnType<typeof vi.fn> };

beforeEach(() => {
  synth = { speaking: false, pending: false, speak: vi.fn(), cancel: vi.fn(), resume: vi.fn() };
  vi.stubGlobal("speechSynthesis", synth);
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useReadAloud", () => {
  it("reads the text, and says it is speaking", () => {
    const { result } = renderHook(() => useReadAloud());
    expect(result.current.supported).toBe(true);
    act(() => result.current.toggle("Level 3, bay 128"));
    expect(synth.speak).toHaveBeenCalledTimes(1);
    const utterance = synth.speak.mock.calls[0][0] as Utterance;
    expect(utterance.text).toBe("Level 3, bay 128");
    expect(utterance.rate).toBeCloseTo(0.95);
    expect(result.current.speaking).toBe(true);
  });

  it("stops when tapped again while speaking, rather than starting over", () => {
    const { result } = renderHook(() => useReadAloud());
    act(() => result.current.toggle("hello"));
    synth.speaking = true;
    act(() => result.current.toggle("hello"));
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(synth.cancel).toHaveBeenCalled();
    expect(result.current.speaking).toBe(false);
  });

  it("clears the speaking state when the voice finishes or fails", () => {
    const { result } = renderHook(() => useReadAloud());
    act(() => result.current.toggle("hello"));
    const utterance = synth.speak.mock.calls[0][0] as Utterance;
    act(() => utterance.onend?.());
    expect(result.current.speaking).toBe(false);
    act(() => result.current.toggle("again"));
    act(() => (synth.speak.mock.calls[1][0] as Utterance).onerror?.());
    expect(result.current.speaking).toBe(false);
  });

  it("does nothing on a browser with no speech synthesis", () => {
    vi.unstubAllGlobals();
    const { result } = renderHook(() => useReadAloud());
    expect(result.current.supported).toBe(false);
    act(() => result.current.toggle("hello"));
    expect(result.current.speaking).toBe(false);
  });
});
