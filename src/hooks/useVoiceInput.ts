"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Dictation through the browser's speech recognition (Chrome, Edge, Safari).
 * There is one recognition per browser, so only one microphone listens at a
 * time. Where the browser has no speech recognition, `supported` is false and
 * the caller hides the microphone button.
 */

interface RecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface RecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<RecognitionResultLike>;
}

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** The browser's own language and English: the two a note is most likely spoken in. */
export function dictationLanguages(device = typeof navigator === "undefined" ? "" : navigator.language): string[] {
  return [...new Set([...(device ? [device] : []), "en-MY", "en-GB", "en-US"])];
}

// Browsers refuse languages they can't hear; remember which one worked on this
// phone so the next tap starts listening straight away.
const WORKING_KEY = "parkfinder:dictation-lang";

function lastWorking(): string | null {
  try {
    return localStorage.getItem(WORKING_KEY);
  } catch {
    return null;
  }
}

function rememberWorking(lang: string) {
  try {
    localStorage.setItem(WORKING_KEY, lang);
  } catch {
    // Private browsing: the usual order is tried next time.
  }
}

/** The recognition listening now, if any: starting another one would fail. */
let active: RecognitionLike | null = null;

const PROBLEM: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser's settings, or type instead.",
  "service-not-allowed": "The microphone is blocked. Allow it in your browser's settings, or type instead.",
  "audio-capture": "No microphone was found. You can type instead.",
  "no-speech": "Didn't hear anything. Tap the microphone and try again.",
  network: "Voice typing needs the internet. You can type instead.",
};

const REFUSED = "This phone can't do voice typing. You can type instead.";

export function useVoiceInput(onTranscript: (text: string) => void, language?: string) {
  const [supported] = useState(() => recognitionCtor() !== null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Words heard but not yet settled, shown as they are spoken. */
  const [interim, setInterim] = useState("");
  const recognition = useRef<RecognitionLike | null>(null);
  const callback = useRef(onTranscript);
  // Keep the latest transcript handler current without writing during render.
  useEffect(() => {
    callback.current = onTranscript;
  }, [onTranscript]);

  const release = useCallback((mine: RecognitionLike | null) => {
    if (mine && active === mine) active = null;
    recognition.current = null;
    setListening(false);
    setInterim("");
  }, []);

  const stop = useCallback(() => {
    // What was said so far still arrives, then `onend` tidies up.
    recognition.current?.stop();
  }, []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor || recognition.current) return;
    setError(null);
    setInterim("");
    active?.abort();

    const remembered = language ? null : lastWorking();
    const languages = [...new Set([...(remembered ? [remembered] : []), ...(language ? [language] : dictationLanguages())])];

    /** Starts listening in `languages[step]`; false if the browser won't even start. */
    const listen = (step: number): boolean => {
      const lang = languages[step];
      const next = new Ctor();
      let failed = false;
      let heard = false;
      next.lang = lang;
      next.interimResults = true;
      next.continuous = false;
      next.maxAlternatives = 1;
      next.onresult = (event) => {
        let settled = "";
        let pending = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) settled += result[0].transcript;
          else pending += result[0].transcript;
        }
        if (settled.trim()) {
          heard = true;
          rememberWorking(lang);
          callback.current(settled.trim());
        }
        setInterim(pending.trim());
      };
      next.onerror = (event) => {
        // A language this phone can't hear is retried quietly, see `onend`.
        if (event.error === "language-not-supported" && languages[step + 1]) return;
        failed = true;
        setError(
          event.error === "language-not-supported"
            ? REFUSED
            : (PROBLEM[event.error] ?? "Voice typing didn't work. Try again, or type instead."),
        );
      };
      next.onend = () => {
        if (recognition.current !== next) return;
        if (active === next) active = null;
        // Refused before anything was heard: the language is the likely cause.
        if (!failed && !heard && languages[step + 1]) {
          if (listen(step + 1)) return;
          setError("Voice typing didn't work. Try again, or type instead.");
        }
        release(next);
      };
      recognition.current = next;
      active = next;
      try {
        next.start();
        return true;
      } catch {
        recognition.current = null;
        if (active === next) active = null;
        return false;
      }
    };

    if (listen(0)) setListening(true);
    else {
      release(null);
      setError("Voice typing didn't start. Try again, or type instead.");
    }
  }, [language, release]);

  // Don't leave the microphone running when the screen goes away.
  useEffect(() => {
    const current = recognition;
    return () => {
      const mine = current.current;
      current.current = null;
      if (mine && active === mine) active = null;
      mine?.abort();
    };
  }, []);

  return { supported, listening, error, interim, start, stop };
}
