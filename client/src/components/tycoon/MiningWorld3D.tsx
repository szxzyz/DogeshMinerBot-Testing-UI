// Original 3D cartoon mining island (Phase 2 of the tycoon transformation).
// Built exclusively from Three.js primitive geometries — no imported models,
// textures or copied game assets. Lazy-loaded by MiningHomeScreen so the
// three/fiber chunk only downloads on the Mine page; the existing SVG scene
// remains the loading + WebGL-unavailable fallback.
// Performance (low-end Android): ~60 small meshes, one point light, fake blob
// shadows (no shadow maps), no post-processing, capped DPR, render loop
// paused when the document is hidden or reduced-motion is preferred.
// Visual placeholders only — this component fetches no data and invents no
// balances, hashrate or rewards (backend wiring arrives in Phase 4).
import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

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

function Lantern({ position }: { position: V3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.035, 0.045, 0.9, 8]} />
        <meshStandardMaterial color="#5d4226" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <sphereGeometry args={[0.11, 12, 9]} />
        <meshStandardMaterial color="#ffd97a" emissive="#ffb93d" emissiveIntensity={1.6} roughness={0.4} />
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
    if (bit.current) bit.current.position.y = Math.sin(clock.elapsedTime * 5) * 0.045;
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
        <mesh position={[0, 0.55, 0]} rotation-x={Math.PI}>
          <coneGeometry args={[0.13, 0.32, 10]} />
          <meshStandardMaterial color="#c7d0da" metalness={0.75} roughness={0.3} flatShading />
        </mesh>
      </group>
    </group>
  );
}

function MineCart({ position }: { position: V3 }) {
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
      <mesh position={[0, 0.46, 0]}>
        <boxGeometry args={[1.05, 0.5, 0.65]} />
        <meshStandardMaterial color="#8a5a33" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.72, 0]}>
        <boxGeometry args={[1.15, 0.08, 0.75]} />
        <meshStandardMaterial color="#6e4a2f" roughness={0.9} />
      </mesh>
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
      {nuggets.map((n, i) => (
        <mesh key={i} position={n.p} rotation={[n.s, n.s * 1.3, 0]}>
          <dodecahedronGeometry args={[n.r, 0]} />
          <meshStandardMaterial color="#f5c542" metalness={0.5} roughness={0.3} flatShading />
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
      const s = 1 + Math.sin(t * 1.6) * 0.03;
      group.current.scale.set(s, 1 + Math.sin(t * 1.6) * 0.045, s);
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
      <BlobShadow position={[0, 0.02, 0]} radius={1.05} />
      <mesh position={[0, 0.12, 0]} rotation={[0.3, 1.1, 0.2]} scale={[1, 0.45, 1]}>
        <dodecahedronGeometry args={[0.85, 0]} />
        <meshStandardMaterial color="#8a6a4a" roughness={0.95} flatShading />
      </mesh>
      <group ref={group}>
        <mesh position={[0, 1.5, 0]} scale={[1, 2.1, 1]}>
          <octahedronGeometry args={[0.82, 0]} />
          {gold(0.5)}
        </mesh>
        <mesh position={[-0.68, 0.85, 0.12]} rotation-z={0.38} scale={[1, 1.9, 1]}>
          <octahedronGeometry args={[0.42, 0]} />
          {gold(0.4)}
        </mesh>
        <mesh position={[0.66, 0.8, -0.08]} rotation-z={-0.34} scale={[1, 1.8, 1]}>
          <octahedronGeometry args={[0.4, 0]} />
          {gold(0.4)}
        </mesh>
        <mesh position={[0.18, 0.55, 0.5]} rotation-z={-0.15} scale={[1, 1.6, 1]}>
          <octahedronGeometry args={[0.3, 0]} />
          {gold(0.45)}
        </mesh>
      </group>
      <group ref={sparks} position={[0, 1.7, 0]}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const a = (i / 8) * Math.PI * 2;
          const r = 1.25 + (i % 2) * 0.3;
          return (
            <mesh key={i} position={[Math.cos(a) * r, Math.sin(i * 2.3) * 0.45, Math.sin(a) * r]} scale={[1, 1.8, 1]}>
              <octahedronGeometry args={[0.055, 0]} />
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
    group.current.rotation.y = t * 0.35;
    group.current.position.y = 3.05 + Math.sin(t * 1.3) * 0.07;
  });
  const coins: Array<{ p: V3; ry: number }> = [
    { p: [-1.15, -0.05, 0], ry: 0.4 },
    { p: [-0.58, 0.3, 0.28], ry: 1.1 },
    { p: [0, 0.48, 0], ry: 0 },
    { p: [0.58, 0.3, -0.28], ry: 1.9 },
    { p: [1.15, -0.05, 0.05], ry: 2.7 },
  ];
  return (
    <group ref={group} position={[0, 3.05, -0.25]}>
      {coins.map((c, i) => (
        <group key={i} position={c.p} rotation={[0.45, c.ry, 0]}>
          <mesh>
            <cylinderGeometry args={[0.21, 0.21, 0.05, 20]} />
            <meshStandardMaterial color="#f5b81e" metalness={0.6} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.028, 0]}>
            <cylinderGeometry args={[0.125, 0.125, 0.012, 16]} />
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

function IslandWorld() {
  return (
    <group>
      {/* backdrop: sun + fantasy mountains */}
      <mesh position={[-3.5, 3.3, -3.6]}>
        <sphereGeometry args={[0.38, 16, 12]} />
        <meshBasicMaterial color="#ffe9a8" />
      </mesh>
      <mesh position={[-3.5, 3.3, -3.65]}>
        <sphereGeometry args={[0.62, 16, 12]} />
        <meshBasicMaterial color="#ffecb3" transparent opacity={0.35} />
      </mesh>
      {([
        [-3.7, 0.1, -4.6, 1.6, 2.3],
        [3.9, 0.0, -4.9, 1.9, 2.5],
        [0.3, -0.2, -5.6, 2.4, 2.9],
      ] as Array<[number, number, number, number, number]>).map(([x, y, z, r, h], i) => (
        <mesh key={i} position={[x, y, z]}>
          <coneGeometry args={[r, h, 7]} />
          <meshStandardMaterial color="#8e7cc3" roughness={0.95} flatShading transparent opacity={0.9} />
        </mesh>
      ))}
      <Cloud base={-2.9} y={3.25} z={-2.6} phase={0} />
      <Cloud base={3.1} y={3.55} z={-3.1} phase={2.1} />

      {/* floating island: grass top, dirt band, rocky underside cone */}
      <mesh position={[0, 0.28, 0]}>
        <cylinderGeometry args={[3.3, 3.0, 0.55, 26]} />
        <meshStandardMaterial color="#57b368" roughness={0.9} />
      </mesh>
      <mesh position={[0, -0.18, 0]}>
        <cylinderGeometry args={[3.0, 2.55, 0.36, 26]} />
        <meshStandardMaterial color="#8a5a33" roughness={0.95} />
      </mesh>
      <mesh position={[0, -1.35, 0]} rotation-x={Math.PI}>
        <coneGeometry args={[2.55, 2.0, 26]} />
        <meshStandardMaterial color="#6e4a2f" roughness={0.95} flatShading />
      </mesh>
      <mesh position={[1.1, -1.15, 0.5]} rotation-x={Math.PI}>
        <coneGeometry args={[0.55, 1.1, 8]} />
        <meshStandardMaterial color="#7d5636" roughness={0.95} flatShading />
      </mesh>
      <mesh position={[-1.25, -1.0, -0.35]} rotation-x={Math.PI} rotation-z={0.3}>
        <coneGeometry args={[0.45, 0.95, 8]} />
        <meshStandardMaterial color="#5f4630" roughness={0.95} flatShading />
      </mesh>

      {/* dirt path to the crystal */}
      <mesh position={[0, 0.575, 1.05]} scale={[1, 1, 0.78]}>
        <cylinderGeometry args={[1.05, 1.12, 0.05, 22]} />
        <meshStandardMaterial color="#e3c188" roughness={0.95} />
      </mesh>

      <CrystalCluster />
      <CoinRing />
      <DrillRig position={[-2.05, 0.55, -0.35]} />
      <MineCart position={[2.1, 0.55, 0.4]} />
      <Lantern position={[-1.25, 0.55, 1.55]} />
      <Lantern position={[1.55, 0.55, 1.35]} />

      {/* crates */}
      <group position={[-1.75, 0.55, 1.35]} rotation-y={0.3}>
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

      <Tree position={[-2.65, 0.55, -1.45]} />
      <Tree position={[2.8, 0.55, -1.75]} s={1.12} />
      <Tree position={[-2.45, 0.55, 1.95]} s={0.72} />

      {/* scattered rocks + flowers */}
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
      camera={{ position: [0, 2.5, 9.4], fov: 40, near: 0.1, far: 60 }}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      style={{ touchAction: "pan-y" }}
      onCreated={({ camera, gl }) => {
        camera.lookAt(0, 0.45, 0);
        gl.setClearColor(0x000000, 0);
      }}
    >
      <hemisphereLight args={["#cfeaff", "#7a5c3e", 1.15]} />
      <directionalLight position={[4.5, 6.5, 4]} intensity={1.7} color="#fff2d9" />
      <pointLight position={[0, 2.3, 1.1]} intensity={14} distance={7} color="#ffcf5c" />
      <IslandWorld />
    </Canvas>
  );
}
