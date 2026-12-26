"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

/**
 * Parky in 3D: the same bubble car and location pin as the drawing, on a small
 * scene you can turn and bounce. Drag (or swipe) to spin him, tap or press Enter
 * to hop, and use the arrow keys to turn him. Idle sway, blinking and the
 * sparkles stop with "reduce motion". Without WebGL, `fallback` is shown instead.
 */

const BLUE = "#2676e8";
const NAVY = "#142d4e";
const PALE = "#eaf2ff";
const GLASS = "#cfe2ff";
const HOP_SECONDS = 0.7;

/** Checks for WebGL with a throwaway canvas, so no renderer is created until the scene mounts. */
function webglSupported() {
  try {
    const probe = document.createElement("canvas");
    return !!(probe.getContext("webgl2") || probe.getContext("webgl"));
  } catch {
    return false;
  }
}

export function ParkyScene3D({ className = "", fallback }: { className?: string; fallback: React.ReactNode }) {
  const mount = useRef<HTMLDivElement>(null);
  // Decided once, during the first render (this component only runs in the browser).
  const [supported] = useState(webglSupported);

  useEffect(() => {
    const el = mount.current;
    if (!el || !supported) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Two is plenty for a small picture; more only costs battery on phones.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "pan-y";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(0, 2.1, 9);
    camera.lookAt(0, 1.1, 0);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x8fb4e8, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(3, 6, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    sun.shadow.radius = 4;
    scene.add(sun);

    // Everything we create is kept here so it can be disposed on unmount.
    const owned: Array<{ dispose: () => void }> = [];
    const material = (opts: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.MeshStandardMaterial(opts);
      owned.push(m);
      return m;
    };
    const geometry = <G extends THREE.BufferGeometry>(g: G) => {
      owned.push(g);
      return g;
    };

    // Pale floor disc under him, with a soft shadow on top.
    const floor = new THREE.Mesh(
      geometry(new THREE.CircleGeometry(2.3, 64)),
      new THREE.MeshBasicMaterial({ color: PALE }),
    );
    floor.rotation.x = -Math.PI / 2;
    owned.push(floor.material as THREE.Material);
    scene.add(floor);

    const shadowCatcher = new THREE.Mesh(
      geometry(new THREE.CircleGeometry(3, 64)),
      new THREE.ShadowMaterial({ opacity: 0.16 }),
    );
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.y = 0.005;
    shadowCatcher.receiveShadow = true;
    owned.push(shadowCatcher.material as THREE.Material);
    scene.add(shadowCatcher);

    // The car. It faces +x, so the side of the car faces the camera.
    const car = new THREE.Group();
    scene.add(car);

    const body = new THREE.Mesh(geometry(new THREE.SphereGeometry(1, 48, 32)), material({ color: BLUE, roughness: 0.35 }));
    body.scale.set(1.5, 0.6, 0.85);
    body.position.y = 0.9;
    body.castShadow = true;
    car.add(body);

    const cabin = new THREE.Mesh(geometry(new THREE.SphereGeometry(1, 40, 28)), material({ color: GLASS, roughness: 0.12, metalness: 0.1 }));
    cabin.scale.set(0.85, 0.5, 0.72);
    cabin.position.set(0.1, 1.45, 0);
    cabin.castShadow = true;
    car.add(cabin);

    const wheelGeo = geometry(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 28));
    const wheelMat = material({ color: NAVY, roughness: 0.7 });
    for (const x of [-0.85, 0.85]) {
      for (const z of [-0.6, 0.6]) {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(x, 0.32, z);
        wheel.castShadow = true;
        car.add(wheel);
      }
    }

    // Eyes on the front of the car. They blink.
    const eyeGeo = geometry(new THREE.SphereGeometry(0.09, 20, 14));
    const eyeMat = material({ color: NAVY, roughness: 0.3 });
    const eyes = [-0.3, 0.3].map((z) => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(1.36, 1.02, z);
      car.add(eye);
      return eye;
    });

    // The location pin on the roof: a round head with a point down, bobbing.
    const pin = new THREE.Group();
    pin.position.set(0, 2.0, 0);
    car.add(pin);
    const pinHead = new THREE.Mesh(geometry(new THREE.SphereGeometry(0.22, 32, 20)), material({ color: NAVY, roughness: 0.4 }));
    pinHead.position.y = 0.5;
    pinHead.castShadow = true;
    pin.add(pinHead);
    const pinPoint = new THREE.Mesh(geometry(new THREE.ConeGeometry(0.2, 0.42, 28)), material({ color: NAVY, roughness: 0.4 }));
    pinPoint.rotation.x = Math.PI;
    pinPoint.position.y = 0.26;
    pin.add(pinPoint);
    const pinDot = new THREE.Mesh(geometry(new THREE.SphereGeometry(0.08, 16, 12)), material({ color: "#ffffff", roughness: 0.3 }));
    pinDot.position.set(0, 0.5, 0.2);
    pin.add(pinDot);

    // A few sparkles that orbit him.
    const sparkleGeo = geometry(new THREE.SphereGeometry(0.06, 14, 10));
    const sparkleMat = material({ color: BLUE, emissive: BLUE, emissiveIntensity: 0.6 });
    const sparkles = Array.from({ length: 5 }, (_, i) => {
      const s = new THREE.Mesh(sparkleGeo, sparkleMat);
      s.userData.angle = (i / 5) * Math.PI * 2;
      scene.add(s);
      return s;
    });

    // Interaction state.
    let yaw = 0;
    let spin = 0;
    let dragging = false;
    let lastX = 0;
    let travel = 0;
    let hopAt = -10;
    const now = () => performance.now() / 1000;

    const hop = () => {
      hopAt = now();
    };

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      travel = 0;
      el.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      travel += Math.abs(dx);
      spin = dx * 0.012;
      yaw += spin;
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (travel < 6) hop();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        spin = (e.key === "ArrowLeft" ? -1 : 1) * 0.08;
        yaw += spin;
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        hop();
      }
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("keydown", onKey);

    const resize = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      // Sets the on-screen size too; with `false` the canvas would show at its full pixel size (twice as big on a 2x screen).
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);

    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const t = now();

      // Coast after a drag or key turn, and slow down.
      if (!dragging) {
        yaw += spin;
        spin *= 0.92;
        if (Math.abs(spin) < 0.0005) spin = 0;
      }
      const sway = reduced ? 0 : Math.sin(t * 0.8) * 0.12;
      car.rotation.y = yaw + sway;

      // Hop: up, come down, with a little squash on landing.
      const hopT = (t - hopAt) / HOP_SECONDS;
      const hopping = hopT >= 0 && hopT < 1;
      const lift = hopping ? Math.sin(hopT * Math.PI) * 0.9 : 0;
      car.position.y = lift;
      car.scale.y = hopping && !reduced ? 1 + 0.06 * Math.sin(hopT * Math.PI) : 1;

      pin.position.y = 2.0 + (reduced ? 0 : Math.sin(t * 2.4) * 0.07);

      const blinking = !reduced && t % 3.6 < 0.14;
      for (const eye of eyes) eye.scale.y = blinking ? 0.15 : 1;

      for (const s of sparkles) {
        const a = (s.userData.angle as number) + (reduced ? 0 : t * 0.5);
        s.position.set(Math.cos(a) * 2.0, 1.4 + Math.sin(a * 2) * 0.35, Math.sin(a) * 2.0);
        const pulse = reduced ? 1 : 0.7 + 0.3 * Math.sin(t * 3 + (s.userData.angle as number));
        s.scale.setScalar(pulse);
      }

      renderer.render(scene, camera);
    };
    tick();

    // Draw only while the scene is on screen and the tab is visible, so it costs nothing otherwise.
    let onScreen = true;
    const sync = () => {
      const should = onScreen && !document.hidden;
      if (should && !frame) tick();
      if (!should && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = !!entry?.isIntersecting;
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", sync);
      io.disconnect();
      observer.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("keydown", onKey);
      for (const o of owned) o.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [supported]);

  if (!supported) return <>{fallback}</>;

  return (
    <div
      ref={mount}
      role="img"
      tabIndex={0}
      aria-label="Parky, the ParkFinder car, in 3D. Drag to turn him, tap to make him hop."
      className={`cursor-grab touch-pan-y select-none rounded-full outline-none focus-visible:ring-4 focus-visible:ring-blue/40 active:cursor-grabbing ${className}`}
    />
  );
}
