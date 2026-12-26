// @vitest-environment jsdom
/** Speaking a parking note: the browser's speech recognition, with a fake one here. */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useVoiceInput } from "@/hooks/useVoiceInput";

interface Fake {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: unknown) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  abort: ReturnType<typeof vi.fn>;
}

let made: Fake[];

class FakeRecognition implements Fake {
  lang = "";
  interimResults = false;
  continuous = false;
  maxAlternatives = 1;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    made.push(this);
  }
}

const said = (text: string, isFinal: boolean) => ({
  resultIndex: 0,
  results: [Object.assign([{ transcript: text }], { isFinal })],
});

beforeEach(() => {
  made = [];
  vi.stubGlobal("SpeechRecognition", FakeRecognition);
  window.localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useVoiceInput", () => {
  it("listens in the phone's language and reports what it heard once it's final", () => {
    const heard: string[] = [];
    const { result } = renderHook(() => useVoiceInput((t) => heard.push(t), "en-MY"));
    expect(result.current.supported).toBe(true);
    act(() => result.current.start());
    expect(result.current.listening).toBe(true);
    const rec = made[0];
    expect(rec.lang).toBe("en-MY");
    expect(rec.interimResults).toBe(true);

    act(() => rec.onresult?.(said("level three", false)));
    expect(heard).toEqual([]);
    expect(result.current.interim).toBe("level three");

    act(() => rec.onresult?.(said("level three bay one two eight", true)));
    expect(heard).toEqual(["level three bay one two eight"]);
  });

  it("tries the next language when a phone refuses one before hearing anything", () => {
    const { result } = renderHook(() => useVoiceInput(() => {}));
    act(() => result.current.start());
    const first = made[0];
    act(() => first.onerror?.({ error: "language-not-supported" }));
    act(() => first.onend?.());
    expect(made.length).toBe(2);
    expect(made[1].lang).not.toBe(first.lang);
    expect(result.current.error).toBeNull();
  });

  it("explains a blocked microphone in plain words", () => {
    const { result } = renderHook(() => useVoiceInput(() => {}, "en-US"));
    act(() => result.current.start());
    act(() => made[0].onerror?.({ error: "not-allowed" }));
    act(() => made[0].onend?.());
    expect(result.current.error).toMatch(/microphone is blocked/);
    expect(result.current.listening).toBe(false);
  });

  it("only one microphone listens at a time", () => {
    const { result } = renderHook(() => useVoiceInput(() => {}, "en-US"));
    act(() => result.current.start());
    act(() => result.current.start());
    expect(made.length).toBe(1);
  });

  it("is unsupported where the browser has no speech recognition", () => {
    vi.unstubAllGlobals();
    const { result } = renderHook(() => useVoiceInput(() => {}, "en-US"));
    expect(result.current.supported).toBe(false);
  });
});
