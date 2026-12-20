// Original 3D cartoon mining island (Phases 2–3 of the tycoon transformation).
// Built exclusively from Three.js primitive geometries — no imported models,
// textures or copied game assets. Lazy-loaded by MiningHomeScreen so the
// three/fiber chunk only downloads on the Mine page; the existing SVG scene
// remains the loading + WebGL fallback.
// Performance (low-end Android): small meshes only, one point light, fake blob
// shadows (no shadow maps), no post-processing, capped DPR, render loop paused
// when the document is hidden or reduced-motion is preferred.
// Visual placeholders only — this component fetches no data and invents no
// balances, hashrate or rewards (backend wiring arrives in Phase 4).
import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import gsap from "gsap";

type V3 = [number, number, number];

/* Soft fake shadow disc on the grass (cheaper than shadow maps). */
function BlobShadow({ position, radius }: { position: V3; radius: number }) {
  return (
    <mesh position={position} rotation-x={-Math.PI / 2}>
      <circleGeometry args={[radius, 20]} />
      <meshBasicMaterial color="#1c3d1e" transparent opacity={0.22} depthWrite={false} />
    </mesh>
  );
}

function Tree({ position, s = 1 }: { position: V3; s?: number }) {
  return (
    <group position={position} scale={s}>
      <BlobShadow position={[0, 0.02, 0]} radius={0.42} />
      <mesh position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.07, 0.1, 0.55, 8]} />
        <meshStandardMaterial color="#6b4e2e" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.82, 0]}>
        <sphereGeometry args={[0.46, 14, 10]} />
        <meshStandardMaterial color="#3e9b4f" roughness={0.85} flatShading />
      </mesh>
      <mesh position={[-0.3, 0.62, 0.08]}>
        <sphereGeometry args={[0.3, 12, 9]} />
        <meshStandardMaterial color="#57b368" roughness={0.85} flatShading />
      </mesh>
      <mesh position={[0.3, 0.66, -0.06]}>
        <sphereGeometry args={[0.3, 12, 9]} />
        <meshStandardMaterial color="#2f7d3e" roughness={0.85} flatShading />
      </mesh>
    </group>
  );
}

function Lantern({ position, seed }: { position: V3; seed: number }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (!mat.current) return;
    const t = clock.elapsedTime;
    mat.current.emissiveIntensity = 1.55 + Math.sin(t * 13 + seed) * 0.14 + Math.sin(t * 7.3 + seed * 2) * 0.1;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.035, 0.045, 0.9, 8]} />
        <meshStandardMaterial color="#5d4226" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <sphereGeometry args={[0.11, 12, 9]} />
        <meshStandardMaterial ref={mat} color="#ffd97a" emissive="#ffb93d" emissiveIntensity={1.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.12, 0]} rotation-x={Math.PI}>
        <coneGeometry args={[0.15, 0.12, 10]} />
        <meshStandardMaterial color="#7a4a21" roughness={0.85} flatShading />
      </mesh>
    </group>
  );
}

function DrillRig({ position }: { position: V3 }) {
  const bit = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!bit.current) return;
    const t = clock.elapsedTime;
    bit.current.position.y = Math.sin(t * 5) * 0.04;
    bit.current.rotation.y = t * 6; // spinning drill rod + crank reads clearly
  });
  return (
    <group position={position} rotation-y={0.45}>
      <BlobShadow position={[0, 0.02, 0]} radius={0.62} />
      <mesh position={[-0.34, 0.72, 0]} rotation-z={0.3}>
        <boxGeometry args={[0.09, 1.55, 0.09]} />
        <meshStandardMaterial color="#8a5a33" roughness={0.9} />
      </mesh>
      <mesh position={[0.34, 0.72, 0]} rotation-z={-0.3}>
        <boxGeometry args={[0.09, 1.55, 0.09]} />
        <meshStandardMaterial color="#8a5a33" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.42, 0]}>
        <boxGeometry args={[0.95, 0.09, 0.09]} />
        <meshStandardMaterial color="#6e4a2f" roughness={0.9} />
      </mesh>
      <group ref={bit} position={[0, 0, 0]}>
        <mesh position={[0, 1.05, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 0.75, 8]} />
          <meshStandardMaterial color="#9aa5b1" metalness={0.7} roughness={0.35} />
        </mesh>
        <mesh position={[0.1, 1.18, 0]}>
          <boxGeometry args={[0.14, 0.05, 0.05]} />
          <meshStandardMaterial color="#6e4a2f" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.55, 0]} rotation-x={Math.PI}>
          <coneGeometry args={[0.13, 0.32, 10]} />
          <meshStandardMaterial color="#c7d0da" metalness={0.75} roughness={0.3} flatShading />
        </mesh>
      </group>
    </group>
  );
}

function MineCart({ position }: { position: V3 }) {
  const body = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (body.current) body.current.rotation.z = Math.sin(clock.elapsedTime * 1.7) * 0.02;
  });
  const nuggets: Array<{ p: V3; r: number; s: number }> = [
    { p: [-0.3, 0.76, 0.05], r: 0.13, s: 0.4 },
    { p: [0.05, 0.8, -0.12], r: 0.11, s: 1.2 },
    { p: [0.32, 0.75, 0.1], r: 0.12, s: 2.1 },
    { p: [-0.08, 0.74, 0.18], r: 0.09, s: 2.8 },
    { p: [0.18, 0.78, -0.02], r: 0.1, s: 0.9 },
  ];
  return (
    <group position={position} rotation-y={-0.5}>
      <BlobShadow position={[0, 0.02, 0]} radius={0.78} />
      <group ref={body}>
        <mesh position={[0, 0.46, 0]}>
          <boxGeometry args={[1.05, 0.5, 0.65]} />
          <meshStandardMaterial color="#8a5a33" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.72, 0]}>
          <boxGeometry args={[1.15, 0.08, 0.75]} />
          <meshStandardMaterial color="#6e4a2f" roughness={0.9} />
        </mesh>
        {nuggets.map((n, i) => (
          <mesh key={i} position={n.p} rotation={[n.s, n.s * 1.3, 0]}>
            <dodecahedronGeometry args={[n.r, 0]} />
            <meshStandardMaterial color="#f5c542" metalness={0.5} roughness={0.3} flatShading />
          </mesh>
        ))}
      </group>
      {([
        [-0.38, 0.16, 0.37],
        [0.38, 0.16, 0.37],
        [-0.38, 0.16, -0.37],
        [0.38, 0.16, -0.37],
      ] as V3[]).map((p, i) => (
        <mesh key={i} position={p} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.16, 0.16, 0.08, 14]} />
          <meshStandardMaterial color="#4a3521" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

function CrystalCluster() {
  const group = useRef<THREE.Group>(null);
  const sparks = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (group.current) {
      const s = 1 + Math.sin(t * 1.6) * 0.025;
      group.current.scale.set(s, 1 + Math.sin(t * 1.6) * 0.04, s);
    }
    if (sparks.current) sparks.current.rotation.y = t * 0.5;
  });
  const gold = (emissiveIntensity: number) => (
    <meshStandardMaterial
      color="#ffd93d"
      metalness={0.35}
      roughness={0.22}
      emissive="#c47f00"
      emissiveIntensity={emissiveIntensity}
      flatShading
    />
  );
  return (
    <group position={[0, 0.55, -0.25]}>
      <BlobShadow position={[0, 0.02, 0]} radius={1.3} />
      <mesh position={[0, 0.1, 0]} rotation={[0.3, 1.1, 0.2]} scale={[1.05, 0.45, 1.05]}>
        <dodecahedronGeometry args={[0.98, 0]} />
        <meshStandardMaterial color="#8a6a4a" roughness={0.95} flatShading />
      </mesh>
      <group ref={group}>
        <mesh position={[0, 1.08, 0]} rotation-y={0.4} scale={[1.15, 1.5, 1.15]}>
          <octahedronGeometry args={[0.92, 0]} />
          {gold(0.5)}
        </mesh>
        <mesh position={[-0.82, 0.66, 0.15]} rotation-z={0.38} scale={[1, 1.55, 1]}>
          <octahedronGeometry args={[0.45, 0]} />
          {gold(0.4)}
        </mesh>
        <mesh position={[0.8, 0.62, -0.1]} rotation-z={-0.34} scale={[1, 1.5, 1]}>
          <octahedronGeometry args={[0.42, 0]} />
          {gold(0.4)}
        </mesh>
        <mesh position={[0.2, 0.48, 0.58]} rotation-z={-0.15} scale={[1, 1.4, 1]}>
          <octahedronGeometry args={[0.3, 0]} />
          {gold(0.45)}
        </mesh>
      </group>
      <group ref={sparks} position={[0, 1.55, 0]}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const a = (i / 8) * Math.PI * 2;
          const r = 1.3 + (i % 2) * 0.25;
          return (
            <mesh key={i} position={[Math.cos(a) * r, Math.sin(i * 2.3) * 0.4, Math.sin(a) * r]} scale={[1, 1.8, 1]}>
              <octahedronGeometry args={[0.045, 0]} />
              <meshStandardMaterial color="#ffe9a8" emissive="#ffcf5c" emissiveIntensity={1.4} roughness={0.3} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

function CoinRing() {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!group.current) return;
    // Gentle sway (±17°) instead of a full spin: coins stay face-readable as
    // gold discs instead of passing edge-on like thin dashes (audit fix 1).
    group.current.rotation.y = Math.sin(t * 0.4) * 0.3;
    group.current.position.y = 3.2 + Math.sin(t * 1.3) * 0.06;
  });
  const coins: Array<{ p: V3; ry: number }> = [
    { p: [-1.15, -0.05, 0], ry: 0.25 },
    { p: [-0.58, 0.28, 0.28], ry: -0.2 },
    { p: [0, 0.44, 0], ry: 0.1 },
    { p: [0.58, 0.28, -0.28], ry: -0.3 },
    { p: [1.15, -0.05, 0.05], ry: 0.2 },
  ];
  return (
    <group ref={group} position={[0, 3.2, -0.25]}>
      {coins.map((c, i) => (
        <group key={i} position={c.p} rotation={[1.05, c.ry, 0]}>
          <mesh>
            <cylinderGeometry args={[0.24, 0.24, 0.055, 20]} />
            <meshStandardMaterial color="#f5b81e" metalness={0.6} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.032, 0]}>
            <cylinderGeometry args={[0.145, 0.145, 0.014, 16]} />
            <meshStandardMaterial color="#d48806" metalness={0.55} roughness={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Cloud({ base, y, z, phase }: { base: number; y: number; z: number; phase: number }) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (group.current) group.current.position.x = base + Math.sin(clock.elapsedTime * 0.16 + phase) * 0.3;
  });
  return (
    <group ref={group} position={[base, y, z]}>
      {[
        [0, 0, 0, 0.5],
        [-0.42, -0.05, 0.05, 0.36],
        [0.42, -0.04, -0.04, 0.38],
      ].map(([x, yy, zz, r], i) => (
        <mesh key={i} position={[x, yy, zz]} scale={[1.25, 0.62, 1]}>
          <sphereGeometry args={[r, 14, 10]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.92} />
        </mesh>
      ))}
    </group>
  );
}

/* ───────────────────────── chibi workers (Phase 3) ───────────────────────── */

type WorkerVariant = "farmer" | "digger" | "laborer" | "hero";

const WORKER_STYLE: Record<WorkerVariant, { pants: string; shirt: string; skin: string }> = {
  farmer: { pants: "#33549e", shirt: "#e8d9ae", skin: "#ffc9a1" },
  digger: { pants: "#2f6db3", shirt: "#e8722a", skin: "#ffc9a1" },
  laborer: { pants: "#7a6a55", shirt: "#b09a76", skin: "#f0b48a" },
  hero: { pants: "#1e3a8a", shirt: "#2563eb", skin: "#ffc9a1" },
};

function WorkerTool({ variant }: { variant: WorkerVariant }) {
  if (variant === "hero") {
    return (
      <group>
        <mesh position={[0, 0.1, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.22, 8]} />
          <meshStandardMaterial color="#5d4226" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[0.17, 0.045, 0.06]} />
          <meshStandardMaterial color="#f5b81e" metalness={0.5} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.44, 0]}>
          <boxGeometry args={[0.055, 0.46, 0.025]} />
          <meshStandardMaterial color="#c7d0da" metalness={0.7} roughness={0.3} />
        </mesh>
      </group>
    );
  }
  if (variant === "digger") {
    return (
      <group>
        <mesh position={[0, 0.15, 0]}>
          <cylinderGeometry args={[0.028, 0.028, 0.45, 8]} />
          <meshStandardMaterial color="#8a5a33" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.44, 0.02]} rotation-x={0.35}>
          <boxGeometry args={[0.14, 0.2, 0.035]} />
          <meshStandardMaterial color="#b9c4cf" metalness={0.6} roughness={0.35} />
        </mesh>
      </group>
    );
  }
  if (variant === "laborer") {
    return (
      <group>
        <mesh position={[0, 0.14, 0]}>
          <cylinderGeometry args={[0.028, 0.028, 0.42, 8]} />
          <meshStandardMaterial color="#7a5a34" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.37, 0]} rotation={[0.2, 0, -0.5]}>
          <torusGeometry args={[0.15, 0.026, 8, 14, Math.PI * 0.95]} />
          <meshStandardMaterial color="#7d8894" metalness={0.7} roughness={0.35} />
        </mesh>
      </group>
    );
  }
  // farmer pitchfork
  return (
    <group>
      <mesh position={[0, 0.18, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.55, 8]} />
        <meshStandardMaterial color="#8a5a33" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.47, 0]}>
        <boxGeometry args={[0.13, 0.03, 0.03]} />
        <meshStandardMaterial color="#9aa5b1" metalness={0.65} roughness={0.35} />
      </mesh>
      {[-0.05, 0, 0.05].map((x) => (
        <mesh key={x} position={[x, 0.56, 0]}>
          <cylinderGeometry args={[0.012, 0.008, 0.16, 6]} />
          <meshStandardMaterial color="#c7d0da" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

function Worker({
  variant,
  position,
  rotationY,
  phase,
}: {
  variant: WorkerVariant;
  position: V3;
  rotationY: number;
  phase: number;
}) {
  const body = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const st = WORKER_STYLE[variant];
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 2.3 + phase;
    const swing = Math.sin(t);
    if (armR.current) armR.current.rotation.x = -0.95 + swing * 0.55;
    if (armL.current) armL.current.rotation.x = -0.35 - swing * 0.15;
    if (body.current) {
      body.current.position.y = Math.abs(Math.sin(t)) * 0.03;
      body.current.rotation.z = swing * 0.035;
      body.current.rotation.x = Math.sin(t - 0.7) * 0.05;
    }
  });
  return (
    <group position={position} rotation-y={rotationY}>
      <BlobShadow position={[0, 0.02, 0]} radius={0.3} />
      <group ref={body}>
        {/* boots + legs */}
        {([-1, 1] as const).map((s) => (
          <group key={s}>
            <mesh position={[s * 0.09, 0.035, 0.03]}>
              <boxGeometry args={[0.11, 0.07, 0.18]} />
              <meshStandardMaterial color="#5d4226" roughness={0.9} />
            </mesh>
            <mesh position={[s * 0.09, 0.18, 0]}>
              <cylinderGeometry args={[0.055, 0.06, 0.24, 8]} />
              <meshStandardMaterial color={st.pants} roughness={0.9} />
            </mesh>
          </group>
        ))}
        {/* torso + belt (+ farmer bib, hero cape) */}
        {variant === "hero" && (
          <mesh position={[0, 0.44, -0.17]} rotation-x={0.1}>
            <boxGeometry args={[0.36, 0.52, 0.05]} />
            <meshStandardMaterial color="#dc2626" roughness={0.8} />
          </mesh>
        )}
        <mesh position={[0, 0.47, 0]}>
          <cylinderGeometry args={[0.135, 0.165, 0.34, 12]} />
          <meshStandardMaterial color={st.shirt} roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.33, 0]}>
          <cylinderGeometry args={[0.168, 0.168, 0.07, 12]} />
          <meshStandardMaterial color="#6e4a2f" roughness={0.9} />
        </mesh>
        {variant === "farmer" && (
          <mesh position={[0, 0.5, 0.125]}>
            <boxGeometry args={[0.17, 0.24, 0.05]} />
            <meshStandardMaterial color="#33549e" roughness={0.9} />
          </mesh>
        )}
        {/* arms (shoulder pivots; right arm swings the tool) */}
        <group ref={armL} position={[-0.2, 0.59, 0]}>
          <mesh position={[0, -0.14, 0]}>
            <cylinderGeometry args={[0.045, 0.04, 0.28, 8]} />
            <meshStandardMaterial color={st.shirt} roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.3, 0]}>
            <sphereGeometry args={[0.05, 8, 6]} />
            <meshStandardMaterial color={st.skin} roughness={0.7} />
          </mesh>
        </group>
        <group ref={armR} position={[0.2, 0.59, 0]}>
          <mesh position={[0, -0.14, 0]}>
            <cylinderGeometry args={[0.045, 0.04, 0.28, 8]} />
            <meshStandardMaterial color={st.shirt} roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.3, 0]}>
            <sphereGeometry args={[0.05, 8, 6]} />
            <meshStandardMaterial color={st.skin} roughness={0.7} />
          </mesh>
          <group position={[0, -0.3, 0.02]} rotation-x={-1.15}>
            <WorkerTool variant={variant} />
          </group>
        </group>
        {/* head: eyes, cheeks, per-class hat/hair */}
        <group position={[0, 0.8, 0]}>
          <mesh>
            <sphereGeometry args={[0.17, 16, 12]} />
            <meshStandardMaterial color={st.skin} roughness={0.65} />
          </mesh>
          {([-1, 1] as const).map((s) => (
            <mesh key={s} position={[s * 0.062, 0.025, 0.15]}>
              <sphereGeometry args={[0.024, 8, 6]} />
              <meshStandardMaterial color="#22222a" roughness={0.4} />
            </mesh>
          ))}
          {([-1, 1] as const).map((s) => (
            <mesh key={s} position={[s * 0.105, -0.035, 0.135]} scale={[1, 0.7, 0.5]}>
              <sphereGeometry args={[0.032, 8, 6]} />
              <meshStandardMaterial color="#ff9d9d" roughness={0.6} />
            </mesh>
          ))}
          {variant === "farmer" && (
            <group>
              <mesh position={[0, 0.09, 0]}>
                <cylinderGeometry args={[0.25, 0.25, 0.03, 16]} />
                <meshStandardMaterial color="#ecc766" roughness={0.85} />
              </mesh>
              <mesh position={[0, 0.19, 0]}>
                <coneGeometry args={[0.15, 0.17, 14]} />
                <meshStandardMaterial color="#ecc766" roughness={0.85} />
              </mesh>
            </group>
          )}
          {variant === "digger" && (
            <group>
              <mesh position={[0, 0.06, 0]} scale={[1, 0.62, 1]}>
                <sphereGeometry args={[0.19, 14, 10]} />
                <meshStandardMaterial color="#ffd21f" roughness={0.45} />
              </mesh>
              <mesh position={[0, 0.03, 0]}>
                <cylinderGeometry args={[0.21, 0.21, 0.025, 16]} />
                <meshStandardMaterial color="#f0b90b" roughness={0.5} />
              </mesh>
            </group>
          )}
          {variant !== "farmer" && variant !== "digger" && (
            <group>
              <mesh position={[0, 0.06, -0.015]} scale={[1, 0.75, 1]}>
                <sphereGeometry args={[0.178, 14, 10]} />
                <meshStandardMaterial color="#6b4a2f" roughness={0.95} />
              </mesh>
              <mesh position={[0.06, 0.2, 0]} rotation-z={-0.4}>
                <coneGeometry args={[0.07, 0.14, 8]} />
                <meshStandardMaterial color="#6b4a2f" roughness={0.95} flatShading />
              </mesh>
            </group>
          )}
        </group>
      </group>
    </group>
  );
}

/* Workers drop in with a GSAP bounce on mount (skipped for reduced-motion). */
function WorkerRig({ animate }: { animate: boolean }) {
  const group = useRef<THREE.Group>(null);
  useEffect(() => {
    if (!animate || !group.current) return;
    const tween = gsap.fromTo(
      group.current.position,
      { y: -0.55 },
      { y: 0, duration: 1.15, ease: "bounce.out", delay: 0.2 },
    );
    return () => {
      tween.kill();
    };
  }, [animate]);
  return (
    <group ref={group}>
      <Worker variant="farmer" position={[-1.55, 0.55, 1.55]} rotationY={1.25} phase={0} />
      <Worker variant="digger" position={[1.4, 0.55, 0.9]} rotationY={-1.15} phase={2.1} />
      <Worker variant="laborer" position={[1.55, 0.55, -1.15]} rotationY={-0.6} phase={4.0} />
      <Worker variant="hero" position={[-0.95, 0.55, 1.75]} rotationY={1.15} phase={5.2} />
      <Worker variant="farmer" position={[-1.7, 0.55, -1.5]} rotationY={0.9} phase={1.2} />
      <Worker variant="farmer" position={[1.15, 0.55, -2.15]} rotationY={-0.5} phase={3.3} />
    </group>
  );
}

/* ───────────────────────── island scenery ───────────────────────── */

const FLOWERS: Array<{ p: V3; c: string }> = [
  { p: [-1.5, 0.6, 1.5], c: "#ff6b81" },
  { p: [-1.1, 0.6, 2.0], c: "#ffd93d" },
  { p: [1.7, 0.6, 1.3], c: "#ffffff" },
  { p: [2.2, 0.6, 0.9], c: "#ff6b81" },
  { p: [0.9, 0.6, 2.3], c: "#ff8fab" },
  { p: [-2.3, 0.6, 0.6], c: "#ffd93d" },
  { p: [2.6, 0.6, -0.6], c: "#ffffff" },
  { p: [-0.6, 0.6, 2.5], c: "#ff6b81" },
  { p: [1.3, 0.6, -1.9], c: "#ffd93d" },
  { p: [-1.9, 0.6, -1.2], c: "#ff8fab" },
];

const TUFTS: V3[] = [
  [-2.7, 0.62, 0.9],
  [2.45, 0.62, 1.9],
  [-0.9, 0.62, -2.3],
  [1.8, 0.62, -2.0],
  [-2.0, 0.62, -0.8],
  [0.65, 0.62, 2.6],
];

function Barrel({ position }: { position: V3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.19, 0.17, 0.48, 12]} />
        <meshStandardMaterial color="#9a6a35" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.195, 0.195, 0.05, 12]} />
        <meshStandardMaterial color="#5d4226" roughness={0.9} />
      </mesh>
    </group>
  );
}

function IslandWorld({ animateWorkers }: { animateWorkers: boolean }) {
  return (
    <group>
      {/* backdrop: sun + fantasy mountains (raised peaks + snow caps so they
          clear the island silhouette; sun/clouds inset from shortcut tiles) */}
      <mesh position={[-2.4, 3.55, -3.8]}>
        <sphereGeometry args={[0.38, 16, 12]} />
        <meshBasicMaterial color="#ffe9a8" />
      </mesh>
      <mesh position={[-2.4, 3.55, -3.85]}>
        <sphereGeometry args={[0.62, 16, 12]} />
        <meshBasicMaterial color="#ffecb3" transparent opacity={0.35} />
      </mesh>
      {([
        [-3.2, 0.55, -5.2, 1.7, 3.0],
        [3.3, 0.5, -5.4, 1.9, 3.2],
        [0, 0.35, -6.2, 2.6, 3.6],
      ] as Array<[number, number, number, number, number]>).map(([x, y, z, r, h], i) => (
        <group key={i} position={[x, y, z]}>
          <mesh>
            <coneGeometry args={[r, h, 7]} />
            <meshStandardMaterial color="#3d5c48" roughness={0.95} flatShading transparent opacity={0.92} />
          </mesh>
          <mesh position={[0, h / 2 - h * 0.16, 0]}>
            <coneGeometry args={[r * 0.38, h * 0.32, 7]} />
            <meshStandardMaterial color="#d7ecdc" roughness={0.85} flatShading />
          </mesh>
        </group>
      ))}
      <Cloud base={-2.2} y={3.15} z={-2.8} phase={0} />
      <Cloud base={2.6} y={3.5} z={-3.1} phase={2.1} />

      {/* floating island: grass top, stepped rim, dirt band, rocky underside */}
      {/* full-bleed meadow ground (reference: landscape fills the frame,
          no floating-island disc or underside) */}
      <mesh position={[0, 0.27, 0]}>
        <cylinderGeometry args={[15, 15.5, 0.55, 36]} />
        <meshStandardMaterial color="#2e7d3a" roughness={0.95} />
      </mesh>
      {/* layered horizon hills */}
      {([
        [-4.6, -0.15, -5.6, 4.6, 1.15, "#256b31"],
        [4.4, -0.2, -6.2, 5.2, 1.35, "#1d5527"],
        [0, -0.4, -7.6, 7.2, 1.55, "#143d1e"],
      ] as Array<[number, number, number, number, number, string]>).map(([x, y, z, sx, sy, c], i) => (
        <mesh key={i} position={[x, y, z]} scale={[sx, sy, 1.7]}>
          <sphereGeometry args={[1, 20, 14]} />
          <meshStandardMaterial color={c} roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0.85, 0.64, 1.35]} rotation-z={0.4} scale={[1, 1.6, 1]}>
        <octahedronGeometry args={[0.09, 0]} />
        <meshStandardMaterial color="#ffd93d" metalness={0.35} roughness={0.25} emissive="#c47f00" emissiveIntensity={0.35} flatShading />
      </mesh>
      <mesh position={[-0.7, 0.62, 1.5]} rotation-z={-0.35} scale={[1, 1.6, 1]}>
        <octahedronGeometry args={[0.07, 0]} />
        <meshStandardMaterial color="#ffd93d" metalness={0.35} roughness={0.25} emissive="#c47f00" emissiveIntensity={0.35} flatShading />
      </mesh>

      {/* dirt path + stepping stones (smaller/warmer disc, darker stones) */}
      <mesh position={[0, 0.575, 0.95]} scale={[1, 1, 0.78]}>
        <cylinderGeometry args={[0.8, 0.86, 0.05, 22]} />
        <meshStandardMaterial color="#d9a35f" roughness={0.95} />
      </mesh>
      {([
        [0.14, 0.57, 2.5],
        [-0.16, 0.57, 2.12],
        [0.12, 0.57, 1.78],
      ] as V3[]).map((p, i) => (
        <mesh key={i} position={p}>
          <cylinderGeometry args={[0.22, 0.24, 0.045, 10]} />
          <meshStandardMaterial color="#b57e3e" roughness={0.95} />
        </mesh>
      ))}

      {/* mine tunnel entrance (back-left) with loose gold shards */}
      <group position={[-1.35, 0.55, -2.0]} rotation-y={0.35}>
        <mesh position={[0, 0.5, 0]}>
          <boxGeometry args={[0.95, 1.0, 0.14]} />
          <meshStandardMaterial color="#2b1d12" roughness={1} />
        </mesh>
        <mesh position={[-0.55, 0.45, 0.05]}>
          <boxGeometry args={[0.12, 0.9, 0.12]} />
          <meshStandardMaterial color="#6e4a2f" roughness={0.9} />
        </mesh>
        <mesh position={[0.55, 0.45, 0.05]}>
          <boxGeometry args={[0.12, 0.9, 0.12]} />
          <meshStandardMaterial color="#6e4a2f" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.95, 0.05]}>
          <boxGeometry args={[1.25, 0.12, 0.14]} />
          <meshStandardMaterial color="#8a5a33" roughness={0.9} />
        </mesh>
      </group>

      <CrystalCluster />
      <CoinRing />
      <DrillRig position={[-2.05, 0.55, -0.35]} />
      <MineCart position={[2.1, 0.55, 0.4]} />
      <WorkerRig animate={animateWorkers} />
      <Lantern position={[-2.0, 0.55, 1.05]} seed={1} />
      <Lantern position={[1.95, 0.55, 1.55]} seed={4} />

      {/* crates + barrels */}
      <group position={[-2.4, 0.55, 0.7]} rotation-y={0.3}>
        <BlobShadow position={[0, 0.02, 0]} radius={0.5} />
        <mesh position={[0, 0.27, 0]}>
          <boxGeometry args={[0.54, 0.54, 0.54]} />
          <meshStandardMaterial color="#a06a35" roughness={0.9} />
        </mesh>
        <mesh position={[0.08, 0.8, -0.04]} rotation-y={0.5}>
          <boxGeometry args={[0.44, 0.44, 0.44]} />
          <meshStandardMaterial color="#8a5a33" roughness={0.9} />
        </mesh>
      </group>
      <group position={[2.55, 0.55, -1.25]} rotation-y={-0.4}>
        <BlobShadow position={[0, 0.02, 0]} radius={0.42} />
        <mesh position={[0, 0.23, 0]}>
          <boxGeometry args={[0.46, 0.46, 0.46]} />
          <meshStandardMaterial color="#a06a35" roughness={0.9} />
        </mesh>
      </group>
      <Barrel position={[-2.2, 0.55, 2.2]} />
      <Barrel position={[-2.55, 0.55, -0.5]} />

      {/* wooden sign at the path start */}
      <group position={[0.78, 0.55, 2.5]} rotation-y={-0.4}>
        <mesh position={[0, 0.35, 0]}>
          <cylinderGeometry args={[0.04, 0.05, 0.7, 8]} />
          <meshStandardMaterial color="#6e4a2f" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.72, 0]}>
          <boxGeometry args={[0.52, 0.26, 0.05]} />
          <meshStandardMaterial color="#a06a35" roughness={0.9} />
        </mesh>
      </group>

      <Tree position={[-2.65, 0.55, -1.45]} />
      <Tree position={[2.8, 0.55, -1.75]} s={1.12} />
      <Tree position={[-2.6, 0.55, 1.75]} s={0.72} />

      {/* bushes, grass tufts, rocks, stray gold shards, flowers */}
      {([
        [-2.95, 0.66, -0.65, 0.3],
        [2.45, 0.68, -2.25, 0.34],
        [-0.45, 0.64, -2.65, 0.26],
      ] as Array<[number, number, number, number]>).map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} scale={[1.25, 0.8, 1]}>
          <sphereGeometry args={[r, 12, 9]} />
          <meshStandardMaterial color="#2f7d3e" roughness={0.9} flatShading />
        </mesh>
      ))}
      {TUFTS.map((p, i) => (
        <mesh key={i} position={p} rotation-z={i % 2 ? 0.18 : -0.18}>
          <coneGeometry args={[0.065, 0.17, 7]} />
          <meshStandardMaterial color="#3e9b4f" roughness={0.9} flatShading />
        </mesh>
      ))}
      {([
        [-1.35, 0.62, -1.7, 0.24],
        [1.6, 0.6, -0.9, 0.18],
        [2.35, 0.63, 1.55, 0.2],
        [-2.15, 0.6, -0.15, 0.16],
      ] as Array<[number, number, number, number]>).map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[i * 1.3, i * 2.1, 0]} scale={[1, 0.72, 1]}>
          <dodecahedronGeometry args={[r, 0]} />
          <meshStandardMaterial color="#9a8f85" roughness={0.95} flatShading />
        </mesh>
      ))}
      {([
        [1.9, 0.66, -1.55],
        [-2.55, 0.64, -2.0],
        [2.75, 0.63, 0.25],
      ] as V3[]).map((p, i) => (
        <mesh key={i} position={p} rotation-z={i % 2 ? 0.3 : -0.25} scale={[1, 1.7, 1]}>
          <octahedronGeometry args={[0.11, 0]} />
          <meshStandardMaterial color="#ffd93d" metalness={0.35} roughness={0.25} emissive="#c47f00" emissiveIntensity={0.35} flatShading />
        </mesh>
      ))}
      {FLOWERS.map((f, i) => (
        <mesh key={i} position={f.p}>
          <sphereGeometry args={[0.05, 8, 6]} />
          <meshStandardMaterial color={f.c} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

export default function MiningWorld3D() {
  const [reducedMotion] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [frameloop, setFrameloop] = useState<"always" | "never">(reducedMotion ? "never" : "always");

  useEffect(() => {
    if (reducedMotion) return;
    const onVisibility = () => setFrameloop(document.hidden ? "never" : "always");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [reducedMotion]);

  return (
    <Canvas
      flat
      dpr={[1, 1.75]}
      frameloop={frameloop}
      camera={{ position: [0, 3.2, 10.8], fov: 42, near: 0.1, far: 60 }}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      style={{ touchAction: "pan-y" }}
      onCreated={({ camera, gl }) => {
        camera.lookAt(0, 1.0, 0);
        gl.setClearColor(0x000000, 0);
      }}
    >
      <hemisphereLight args={["#b9e6c8", "#14351d", 1.25]} />
      <directionalLight position={[4.5, 6.5, 4]} intensity={1.7} color="#fff2d9" />
      <pointLight position={[0, 2.3, 1.1]} intensity={12} distance={7} color="#ffcf5c" />
      <fog attach="fog" args={["#0d2b18", 16, 38]} />
      <IslandWorld animateWorkers={!reducedMotion} />
    </Canvas>
  );
}
