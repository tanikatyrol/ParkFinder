"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

/**
 * Reads parking details aloud, for drivers who find small text tiring to
 * read. It uses the phone's own voice, so it works with no signal.
 */

const subscribe = () => () => {};

export const canSpeak = () => {
  const w = window as { speechSynthesis?: unknown; SpeechSynthesisUtterance?: unknown } | undefined;
  return Boolean(w && w.speechSynthesis && w.SpeechSynthesisUtterance);
};

/** Whether this browser can read text aloud; false while the page starts. */
export const useCanSpeak = () => useSyncExternalStore(subscribe, canSpeak, () => false);

export function useReadAloud() {
  const supported = useCanSpeak();
  const [speaking, setSpeaking] = useState(false);

  const stop = useCallback(() => {
    if (canSpeak()) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  /** Speaks `text`; calling it again while speaking stops instead. */
  const toggle = useCallback(
    (text: string) => {
      if (!canSpeak()) return;
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        stop();
        return;
      }
      const words = new SpeechSynthesisUtterance(text);
      words.lang = navigator.language || "en-MY";
      words.rate = 0.95;
      words.onend = () => setSpeaking(false);
      words.onerror = () => setSpeaking(false);
      // Some phones pause speech that was started in the background.
      synth.resume();
      setSpeaking(true);
      synth.speak(words);
    },
    [stop],
  );

  useEffect(() => () => stop(), [stop]);

  return { supported, speaking, toggle, stop };
}
