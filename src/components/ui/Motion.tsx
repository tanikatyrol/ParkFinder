"use client";

import { LazyMotion, MotionConfig } from "motion/react";

const features = () => import("./motion-features").then((module) => module.default);

/** Animations for the whole app. Movement is dropped for people who turn motion off. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
