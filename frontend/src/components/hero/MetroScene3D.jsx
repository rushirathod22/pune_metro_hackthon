import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

function SkyBackdrop({ isDay }) {
  const skyTexture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    if (isDay) {
      grad.addColorStop(0.0, "#38BDF8");
      grad.addColorStop(0.45, "#7DD3FC");
      grad.addColorStop(0.8, "#E0F2FE");
      grad.addColorStop(1.0, "#FEF3C7");
    } else {
      grad.addColorStop(0.0, "#141B3A");
      grad.addColorStop(0.45, "#252B63");
      grad.addColorStop(0.75, "#5B3B8C");
      grad.addColorStop(0.92, "#BE4B88");
      grad.addColorStop(1.0, "#F59E6C");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [isDay]);

  return (
    <mesh position={[0, 4.5, -24]}>
      <planeGeometry args={[120, 44]} />
      <meshBasicMaterial map={skyTexture} depthWrite={false} fog={false} />
    </mesh>
  );
}

function SoftClouds({ isDay, reducedMotion }) {
  const groupRef = useRef();
  const clouds = useMemo(
    () => [
      { x: -7, y: 4.8, z: -11, s: 1.1 },
      { x: 0.5, y: 5.4, z: -13, s: 1.3 },
      { x: 8, y: 4.5, z: -10, s: 1.0 },
    ],
    []
  );

  useFrame((state) => {
    if (reducedMotion || !groupRef.current) return;
    groupRef.current.position.x = Math.sin(state.clock.getElapsedTime() * 0.08) * 1.2;
  });

  if (!isDay) return null;

  return (
    <group ref={groupRef}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[0.9, 12, 12]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.95} />
          </mesh>
          <mesh position={[-0.7, -0.15, 0]}>
            <sphereGeometry args={[0.65, 10, 10]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.95} />
          </mesh>
          <mesh position={[0.75, -0.1, 0]}>
            <sphereGeometry args={[0.7, 10, 10]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function PuneMetroCoach({ isLead = false, isTail = false, isDay }) {
  return (
    <group>
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[2.8, 0.72, 0.86]} />
        <meshStandardMaterial color={isDay ? "#F8FAFC" : "#E2E8F0"} metalness={0.35} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.81, 0]}>
        <boxGeometry args={[2.76, 0.08, 0.8]} />
        <meshStandardMaterial color="#64748B" metalness={0.45} roughness={0.35} />
      </mesh>
      {[-0.65, 0.65].map((x) => (
        <mesh key={x} position={[x, 0.89, 0]}>
          <boxGeometry args={[0.68, 0.1, 0.54]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.4} roughness={0.3} />
        </mesh>
      ))}
      {!isLead && !isTail && (
        <group position={[0, 0.96, 0]}>
          <mesh position={[0, 0.14, 0]} rotation={[0, 0, 0.35]}>
            <boxGeometry args={[0.04, 0.34, 0.04]} />
            <meshStandardMaterial color="#64748B" metalness={0.75} />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <boxGeometry args={[0.12, 0.03, 0.56]} />
            <meshStandardMaterial color="#475569" metalness={0.8} />
          </mesh>
        </group>
      )}
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[2.82, 0.22, 0.88]} />
        <meshStandardMaterial
          color="#E83E8C"
          emissive="#B81768"
          emissiveIntensity={isDay ? 0.15 : 0.45}
          roughness={0.25}
        />
      </mesh>
      <mesh position={[0, 0.68, 0]}>
        <boxGeometry args={[2.82, 0.06, 0.875]} />
        <meshStandardMaterial color="#9333EA" />
      </mesh>
      {[-0.85, 0, 0.85].map((wx, i) => (
        <mesh key={`win-${i}`} position={[wx, 0.48, 0]}>
          <boxGeometry args={[0.42, 0.24, 0.885]} />
          <meshStandardMaterial
            color={isDay ? "#1E293B" : "#FEF3C7"}
            emissive={isDay ? "#000000" : "#F59E0B"}
            emissiveIntensity={isDay ? 0 : 0.65}
            metalness={isDay ? 0.75 : 0.2}
            roughness={0.15}
          />
        </mesh>
      ))}
      {[-0.42, 0.42].map((dx, i) => (
        <mesh key={`door-${i}`} position={[dx, 0.41, 0]}>
          <boxGeometry args={[0.32, 0.52, 0.882]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.25} roughness={0.35} />
        </mesh>
      ))}
      {isLead && (
        <group position={[0.58, 0.42, 0]} rotation={[0, 0, -0.45]}>
          <mesh position={[-0.08, 0, 0]}>
            <boxGeometry args={[0.06, 0.66, 0.89]} />
            <meshStandardMaterial color="#F97316" />
          </mesh>
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.06, 0.66, 0.89]} />
            <meshStandardMaterial color="#9333EA" />
          </mesh>
          <mesh position={[0.08, 0, 0]}>
            <boxGeometry args={[0.06, 0.66, 0.89]} />
            <meshStandardMaterial color="#22C55E" />
          </mesh>
        </group>
      )}
      {(isLead || isTail) && (
        <group position={[isLead ? 1.56 : -1.56, 0.38, 0]} scale={[isLead ? 1 : -1, 1, 1]}>
          <mesh position={[0.05, -0.04, 0]} rotation={[0, 0, -0.22]}>
            <boxGeometry args={[0.52, 0.64, 0.84]} />
            <meshStandardMaterial color={isDay ? "#F8FAFC" : "#E2E8F0"} metalness={0.3} roughness={0.24} />
          </mesh>
          <mesh position={[0.18, 0.12, 0]} rotation={[0, 0, -0.32]}>
            <boxGeometry args={[0.32, 0.36, 0.72]} />
            <meshStandardMaterial color="#0F172A" metalness={0.9} roughness={0.08} />
          </mesh>
          <mesh position={[0.28, -0.18, 0]}>
            <boxGeometry args={[0.16, 0.1, 0.78]} />
            <meshStandardMaterial color="#E83E8C" emissive="#E83E8C" emissiveIntensity={isDay ? 0.3 : 0.7} />
          </mesh>
          {[-0.26, 0.26].map((hz) => (
            <mesh key={hz} position={[0.33, -0.14, hz]}>
              <boxGeometry args={[0.05, 0.08, 0.14]} />
              <meshStandardMaterial color="#FFFBEB" emissive="#FF65B4" emissiveIntensity={isDay ? 1.0 : 2.4} />
            </mesh>
          ))}
        </group>
      )}
      {[-0.85, 0.85].map((bx) => (
        <group key={bx} position={[bx, 0.04, 0]}>
          <mesh>
            <boxGeometry args={[0.62, 0.12, 0.7]} />
            <meshStandardMaterial color="#334155" roughness={0.75} />
          </mesh>
          {[-0.18, 0.18].map((wx) => (
            <mesh key={wx} position={[wx, -0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.09, 0.09, 0.78, 12]} />
              <meshStandardMaterial color="#64748B" metalness={0.7} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function PuneMetroTrain({ reducedMotion, isDay }) {
  const trainRef = useRef();
  const pulseRef = useRef();

  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.getElapsedTime();
    if (trainRef.current) {
      trainRef.current.position.x = ((t * 2.1 + 16) % 34) - 17;
    }
    if (pulseRef.current) {
      pulseRef.current.position.x = ((t * 4.8 + 16) % 34) - 17;
    }
  });

  return (
    <group>
      <group ref={trainRef} position={[1.8, 1.15, 0.35]}>
        <group position={[-2.95, 0, 0]}>
          <PuneMetroCoach isTail isDay={isDay} />
        </group>
        <group position={[0, 0, 0]}>
          <PuneMetroCoach isDay={isDay} />
        </group>
        <group position={[2.95, 0, 0]}>
          <PuneMetroCoach isLead isDay={isDay} />
        </group>
      </group>
      <mesh ref={pulseRef} position={[0, 1.08, 1.18]}>
        <boxGeometry args={[3.4, 0.045, 0.06]} />
        <meshStandardMaterial color="#FF65B4" emissive="#FF65B4" emissiveIntensity={isDay ? 1.4 : 2.4} />
      </mesh>
    </group>
  );
}

function ViaductAndTracks({ isDay }) {
  const pillars = [-14, -9.5, -5, -0.5, 4, 8.5, 13];
  const sleepers = useMemo(() => {
    const arr = [];
    for (let x = -18; x <= 18; x += 0.65) arr.push(x);
    return arr;
  }, []);

  return (
    <group>
      <mesh position={[0, 0.85, 0.35]}>
        <boxGeometry args={[42, 0.36, 1.7]} />
        <meshStandardMaterial color={isDay ? "#CBD5E1" : "#94A3B8"} roughness={0.65} metalness={0.15} />
      </mesh>
      {[-0.24, 0.24].map((rz) => (
        <mesh key={rz} position={[0, 1.07, 0.35 + rz]}>
          <boxGeometry args={[42, 0.04, 0.05]} />
          <meshStandardMaterial color={isDay ? "#475569" : "#E2E8F0"} metalness={0.85} roughness={0.2} />
        </mesh>
      ))}
      {sleepers.map((sx) => (
        <mesh key={sx} position={[sx, 1.04, 0.35]}>
          <boxGeometry args={[0.18, 0.03, 0.92]} />
          <meshStandardMaterial color={isDay ? "#94A3B8" : "#64748B"} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 1.05, 1.18]}>
        <boxGeometry args={[42, 0.04, 0.05]} />
        <meshStandardMaterial color="#E83E8C" emissive="#E83E8C" emissiveIntensity={isDay ? 0.9 : 1.5} />
      </mesh>
      <mesh position={[0, 2.55, 0.35]}>
        <boxGeometry args={[42, 0.015, 0.015]} />
        <meshStandardMaterial color={isDay ? "#64748B" : "#CBD5E1"} metalness={0.8} />
      </mesh>
      {[-12, -6, 6, 12].map((mx) => (
        <group key={mx} position={[mx, 1.85, 1.05]}>
          <mesh>
            <boxGeometry args={[0.06, 1.7, 0.06]} />
            <meshStandardMaterial color={isDay ? "#E2E8F0" : "#CBD5E1"} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.72, -0.35]}>
            <boxGeometry args={[0.04, 0.04, 0.75]} />
            <meshStandardMaterial color={isDay ? "#E2E8F0" : "#CBD5E1"} metalness={0.5} />
          </mesh>
        </group>
      ))}
      {pillars.map((x) => (
        <mesh key={x} position={[x, -0.8, 0.35]}>
          <boxGeometry args={[0.58, 3.1, 0.8]} />
          <meshStandardMaterial color={isDay ? "#94A3B8" : "#64748B"} roughness={0.75} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.2, -3]}>
        <planeGeometry args={[90, 32]} />
        <meshStandardMaterial color={isDay ? "#4ADE80" : "#1A332A"} roughness={0.9} />
      </mesh>
      <mesh position={[0, -1.98, 2.5]}>
        <boxGeometry args={[90, 0.45, 0.35]} />
        <meshStandardMaterial color={isDay ? "#E2E8F0" : "#64748B"} roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.14, 6.2]}>
        <planeGeometry args={[90, 7.2]} />
        <meshStandardMaterial color={isDay ? "#38BDF8" : "#1D3557"} metalness={0.6} roughness={0.18} />
      </mesh>
    </group>
  );
}

const DAY_PALETTE = ["#E2E8F0", "#BAE6FD", "#FEF3C7", "#A7F3D0"];
const NIGHT_PALETTE = ["#475569", "#64748B", "#3B4A6B", "#52607D"];

function PuneHillAndCity({ reducedMotion, isDay }) {
  const skylineRef = useRef();

  const buildings = useMemo(() => {
    const items = [];
    for (let i = -15; i <= 15; i += 2.2) {
      const h = 2.6 + ((Math.abs(i * 19) % 7) * 0.65);
      const w = 1.45 + ((Math.abs(i * 7) % 3) * 0.25);
      const z = -5.2 - ((Math.abs(i * 11) % 4) * 1.4);
      items.push({ x: i, h, w, z, idx: Math.abs(Math.round(i)), lit: Math.abs(Math.round(i)) % 2 === 0 });
    }
    return items;
  }, []);

  useFrame((state) => {
    if (reducedMotion || !skylineRef.current) return;
    skylineRef.current.position.x = Math.sin(state.clock.getElapsedTime() * 0.12) * 0.2;
  });

  return (
    <group ref={skylineRef}>
      <group position={[-1.0, -0.6, -12.5]}>
        <mesh position={[0, 1.5, 0]}>
          <coneGeometry args={[7.5, 5.2, 8]} />
          <meshStandardMaterial color={isDay ? "#22C55E" : "#1E3A2F"} roughness={0.88} />
        </mesh>
        <mesh position={[0, 4.05, 0]}>
          <boxGeometry args={[2.8, 0.55, 1.4]} />
          <meshStandardMaterial color={isDay ? "#D97706" : "#785A40"} roughness={0.78} />
        </mesh>
        {!isDay && (
          <mesh position={[0, 4.35, 0.72]}>
            <boxGeometry args={[2.4, 0.1, 0.05]} />
            <meshStandardMaterial color="#FDE68A" emissive="#F59E0B" emissiveIntensity={1.4} />
          </mesh>
        )}
      </group>

      {buildings.map((b, i) => {
        const wall = isDay
          ? DAY_PALETTE[b.idx % DAY_PALETTE.length]
          : NIGHT_PALETTE[b.idx % NIGHT_PALETTE.length];
        return (
          <group key={i} position={[b.x, b.h / 2 - 2.2, b.z]}>
            <mesh>
              <boxGeometry args={[b.w, b.h, b.w]} />
              <meshStandardMaterial color={wall} roughness={0.62} metalness={0.18} />
            </mesh>
            <mesh position={[0, b.h / 2 + 0.05, 0]}>
              <boxGeometry args={[b.w + 0.06, 0.1, b.w + 0.06]} />
              <meshStandardMaterial color={isDay ? "#94A3B8" : "#64748B"} roughness={0.5} />
            </mesh>
            {(isDay || b.lit) &&
              [-0.18, 0.16].map((wy, wi) => (
                <mesh key={wi} position={[0, b.h * wy, b.w / 2 + 0.01]}>
                  <boxGeometry args={[b.w * 0.65, 0.16, 0.02]} />
                  <meshStandardMaterial
                    color={isDay ? "#334155" : "#FDE68A"}
                    emissive={isDay ? "#000000" : "#F59E0B"}
                    emissiveIntensity={isDay ? 0 : 0.95}
                  />
                </mesh>
              ))}
          </group>
        );
      })}
    </group>
  );
}

export default function MetroScene3D({ reducedMotion = false, mode = "day" }) {
  const isDay = mode === "day";

  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [3.2, 2.3, 11.4], fov: 42 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      className="w-full h-full"
    >
      <color attach="background" args={[isDay ? "#7DD3FC" : "#1D234A"]} />
      <fog attach="fog" args={[isDay ? "#DBEAFE" : "#2D285B", 24, 65]} />

      <hemisphereLight
        intensity={isDay ? 2.1 : 1.7}
        color={isDay ? "#FFFFFF" : "#FEF3C7"}
        groundColor={isDay ? "#CBD5E1" : "#1E293B"}
      />
      <directionalLight
        position={[12, 16, 12]}
        intensity={isDay ? 2.6 : 2.2}
        color="#FFFDF7"
      />
      {!isDay && <pointLight position={[3, 4, 6]} intensity={2.6} color="#FF65B4" distance={24} />}

      <SkyBackdrop isDay={isDay} />
      <SoftClouds isDay={isDay} reducedMotion={reducedMotion} />
      <group position={[2.4, -1.05, 0]} rotation={[0, -0.18, 0]}>
        <ViaductAndTracks isDay={isDay} />
        <PuneMetroTrain reducedMotion={reducedMotion} isDay={isDay} />
        <PuneHillAndCity reducedMotion={reducedMotion} isDay={isDay} />
      </group>
    </Canvas>
  );
}
