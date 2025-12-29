'use client';

import { useRef, useState, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  OrbitControls,
  PerspectiveCamera,
  Html,
  Stars,
  Sphere,
  Cylinder,
  Torus,
  Ring,
} from '@react-three/drei';
import * as THREE from 'three';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Play,
  Pause,
  RotateCcw,
  Settings,
  Eye,
  Zap,
  Activity,
  Flame,
  Thermometer,
} from 'lucide-react';

// ============================================================================
// TYPES
// ============================================================================

export type ReactorGeometry =
  | 'tokamak'
  | 'stellarator'
  | 'spherical_tokamak'
  | 'mirror'
  | 'frc'
  | 'icf'
  | 'z_pinch'
  | 'dense_plasma_focus'
  | 'polywell'
  | 'generic';

interface FusionReactorConfig {
  reactorType: ReactorGeometry;
  plasmaRadius: number; // meters (scaled for visualization)
  temperature: number; // keV
  density: number; // 10^20 m^-3
  magneticField: number; // Tesla
  isAneutronic: boolean;
}

interface AnimationState {
  phase: 'idle' | 'startup' | 'heating' | 'burning' | 'ignition' | 'shutdown';
  progress: number;
  totalTime: number;
  isPlaying: boolean;
  fusionRate: number; // reactions per second (normalized 0-1)
}

interface FusionMetrics {
  tripleProduct: number;
  requiredTripleProduct: number;
  ignitionFraction: number;
  qFactor: number;
  confinementTime: number;
  fusionPower: number;
  isIgnited: boolean;
}

// ============================================================================
// PLASMA CORE COMPONENT
// ============================================================================

function PlasmaCore({
  geometry,
  radius = 3,
  temperature = 10,
  fusionRate = 0,
  formationProgress = 1,
}: {
  geometry: ReactorGeometry;
  radius?: number;
  temperature?: number;
  fusionRate?: number;
  formationProgress?: number;
}) {
  const plasmaRef = useRef<THREE.Group>(null);
  const coreMaterialRef = useRef<THREE.MeshBasicMaterial>(null);
  const timeRef = useRef(0);

  // Temperature to color mapping (keV -> color)
  const plasmaColor = useMemo(() => {
    if (temperature < 1) return new THREE.Color('#3366ff'); // Cold - blue
    if (temperature < 5) return new THREE.Color('#6699ff'); // Warm - light blue
    if (temperature < 10) return new THREE.Color('#ffcc00'); // Hot - yellow
    if (temperature < 50) return new THREE.Color('#ff9900'); // Very hot - orange
    return new THREE.Color('#ffffff'); // Fusion temp - white
  }, [temperature]);

  const glowColor = useMemo(() => {
    if (temperature < 10) return '#4488ff';
    if (temperature < 50) return '#ffaa00';
    return '#ffffff';
  }, [temperature]);

  // Animate plasma
  useFrame((state, delta) => {
    timeRef.current += delta;
    if (coreMaterialRef.current) {
      const pulse = 0.6 + 0.4 * Math.sin(timeRef.current * 3 + fusionRate * 10);
      coreMaterialRef.current.opacity = formationProgress * pulse * (0.4 + fusionRate * 0.6);
    }
    if (plasmaRef.current) {
      plasmaRef.current.rotation.y += delta * 0.5;
    }
  });

  const renderGeometry = () => {
    const scaledRadius = radius * formationProgress;

    switch (geometry) {
      case 'tokamak':
      case 'spherical_tokamak':
        // Torus plasma
        const aspectRatio = geometry === 'spherical_tokamak' ? 1.5 : 3;
        return (
          <group ref={plasmaRef}>
            <Torus args={[scaledRadius, scaledRadius / aspectRatio, 32, 64]}>
              <meshBasicMaterial
                ref={coreMaterialRef}
                color={plasmaColor}
                transparent
                opacity={0.6}
              />
            </Torus>
            {/* Hot core */}
            <Torus args={[scaledRadius, scaledRadius / aspectRatio / 2, 16, 32]}>
              <meshBasicMaterial
                color="#ffffff"
                transparent
                opacity={0.3 * fusionRate * formationProgress}
              />
            </Torus>
          </group>
        );

      case 'stellarator':
        // Twisted torus - simplified as multiple tori
        return (
          <group ref={plasmaRef}>
            {[0, 1, 2, 3, 4].map((i) => (
              <group key={i} rotation={[0, (i / 5) * Math.PI * 2, 0]}>
                <Torus
                  args={[scaledRadius, scaledRadius / 4, 16, 32]}
                  rotation={[Math.PI / 6, 0, 0]}
                >
                  <meshBasicMaterial
                    color={plasmaColor}
                    transparent
                    opacity={0.4 * formationProgress}
                  />
                </Torus>
              </group>
            ))}
          </group>
        );

      case 'mirror':
        // Elongated plasma between mirrors
        return (
          <group ref={plasmaRef}>
            <Cylinder args={[scaledRadius * 0.3, scaledRadius * 0.3, scaledRadius * 3, 32]}>
              <meshBasicMaterial
                ref={coreMaterialRef}
                color={plasmaColor}
                transparent
                opacity={0.5}
              />
            </Cylinder>
            {/* Pinched ends */}
            <Sphere args={[scaledRadius * 0.4, 16, 16]} position={[0, scaledRadius * 1.5, 0]}>
              <meshBasicMaterial color={plasmaColor} transparent opacity={0.3} />
            </Sphere>
            <Sphere args={[scaledRadius * 0.4, 16, 16]} position={[0, -scaledRadius * 1.5, 0]}>
              <meshBasicMaterial color={plasmaColor} transparent opacity={0.3} />
            </Sphere>
          </group>
        );

      case 'frc':
        // Field-reversed configuration - compact football shape
        return (
          <group ref={plasmaRef}>
            <Sphere args={[scaledRadius * 0.8, 32, 32]} scale={[1, 1.5, 1]}>
              <meshBasicMaterial
                ref={coreMaterialRef}
                color={plasmaColor}
                transparent
                opacity={0.5}
              />
            </Sphere>
            {/* Internal structure */}
            <Ring
              args={[scaledRadius * 0.3, scaledRadius * 0.5, 32]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <meshBasicMaterial color="#ffffff" transparent opacity={0.3 * fusionRate} />
            </Ring>
          </group>
        );

      case 'icf':
        // Inertial confinement - spherical target
        return (
          <group ref={plasmaRef}>
            <Sphere args={[scaledRadius * 0.3, 32, 32]}>
              <meshBasicMaterial
                ref={coreMaterialRef}
                color={plasmaColor}
                transparent
                opacity={0.8 * formationProgress}
              />
            </Sphere>
            {/* Laser beams - 6 directions */}
            {[[1,0,0], [-1,0,0], [0,1,0], [0,-1,0], [0,0,1], [0,0,-1]].map((dir, i) => (
              <group key={i}>
                <Cylinder
                  args={[0.02, 0.02, scaledRadius * 2, 8]}
                  position={[dir[0] * scaledRadius, dir[1] * scaledRadius, dir[2] * scaledRadius]}
                  rotation={[
                    dir[1] ? 0 : Math.PI / 2,
                    0,
                    dir[0] ? Math.PI / 2 : 0
                  ]}
                >
                  <meshBasicMaterial
                    color="#ff0000"
                    transparent
                    opacity={0.7 * formationProgress}
                  />
                </Cylinder>
              </group>
            ))}
          </group>
        );

      case 'z_pinch':
        // Z-pinch - cylindrical compression
        return (
          <group ref={plasmaRef}>
            <Cylinder args={[scaledRadius * 0.2, scaledRadius * 0.2, scaledRadius * 2, 32]}>
              <meshBasicMaterial
                ref={coreMaterialRef}
                color={plasmaColor}
                transparent
                opacity={0.6}
              />
            </Cylinder>
            {/* Compression rings */}
            {[-0.5, 0, 0.5].map((y, i) => (
              <Ring
                key={i}
                args={[scaledRadius * 0.25, scaledRadius * 0.4, 32]}
                position={[0, y * scaledRadius * 2, 0]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <meshBasicMaterial color="#00ffff" transparent opacity={0.4} />
              </Ring>
            ))}
          </group>
        );

      case 'polywell':
        // Polywell - cubic arrangement
        return (
          <group ref={plasmaRef}>
            <Sphere args={[scaledRadius * 0.5, 32, 32]}>
              <meshBasicMaterial
                ref={coreMaterialRef}
                color={plasmaColor}
                transparent
                opacity={0.5}
              />
            </Sphere>
            {/* Magnetic coils on faces */}
            {[[1,0,0], [-1,0,0], [0,1,0], [0,-1,0], [0,0,1], [0,0,-1]].map((pos, i) => (
              <Ring
                key={i}
                args={[scaledRadius * 0.4, scaledRadius * 0.5, 32]}
                position={[pos[0] * scaledRadius * 0.8, pos[1] * scaledRadius * 0.8, pos[2] * scaledRadius * 0.8]}
                rotation={[
                  pos[1] ? 0 : Math.PI / 2,
                  pos[0] ? Math.PI / 2 : 0,
                  0
                ]}
              >
                <meshBasicMaterial color="#4488ff" transparent opacity={0.3} />
              </Ring>
            ))}
          </group>
        );

      case 'dense_plasma_focus':
        // Dense plasma focus - pinch at electrode
        return (
          <group ref={plasmaRef}>
            {/* Central electrode */}
            <Cylinder args={[scaledRadius * 0.1, scaledRadius * 0.1, scaledRadius * 2, 16]}>
              <meshStandardMaterial color="#888888" metalness={0.8} roughness={0.2} />
            </Cylinder>
            {/* Plasma pinch at top */}
            <Sphere args={[scaledRadius * 0.3, 16, 16]} position={[0, scaledRadius, 0]}>
              <meshBasicMaterial
                ref={coreMaterialRef}
                color={plasmaColor}
                transparent
                opacity={0.7}
              />
            </Sphere>
            {/* Outer electrode */}
            <Cylinder args={[scaledRadius * 0.8, scaledRadius * 0.8, scaledRadius * 1.5, 32, 1, true]}>
              <meshStandardMaterial
                color="#666666"
                metalness={0.7}
                roughness={0.3}
                transparent
                opacity={0.3}
                side={THREE.DoubleSide}
              />
            </Cylinder>
          </group>
        );

      default:
        // Generic spherical plasma
        return (
          <group ref={plasmaRef}>
            <Sphere args={[scaledRadius, 32, 32]}>
              <meshBasicMaterial
                ref={coreMaterialRef}
                color={plasmaColor}
                transparent
                opacity={0.5}
              />
            </Sphere>
          </group>
        );
    }
  };

  return (
    <group>
      {renderGeometry()}
      {/* Glow effect */}
      <pointLight
        position={[0, 0, 0]}
        color={glowColor}
        intensity={fusionRate * 5 * formationProgress}
        distance={radius * 5}
      />
    </group>
  );
}

// ============================================================================
// MAGNETIC FIELD LINES
// ============================================================================

function MagneticFieldLines({
  geometry,
  radius,
  fieldStrength,
  visible = true,
}: {
  geometry: ReactorGeometry;
  radius: number;
  fieldStrength: number;
  visible?: boolean;
}) {
  const linesRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (linesRef.current) {
      linesRef.current.rotation.y = state.clock.elapsedTime * 0.2;
    }
  });

  if (!visible) return null;

  const numLines = Math.min(Math.floor(fieldStrength * 3), 12);
  const lineOpacity = Math.min(fieldStrength * 0.1, 0.5);

  const renderFieldLines = () => {
    switch (geometry) {
      case 'tokamak':
      case 'spherical_tokamak':
      case 'stellarator':
        // Toroidal field lines
        return (
          <>
            {Array.from({ length: numLines }).map((_, i) => {
              const angle = (i / numLines) * Math.PI * 2;
              return (
                <group key={i} rotation={[0, angle, 0]}>
                  <Torus args={[radius, 0.02, 8, 32]} rotation={[Math.PI / 2, 0, 0]}>
                    <meshBasicMaterial color="#00aaff" transparent opacity={lineOpacity} />
                  </Torus>
                </group>
              );
            })}
          </>
        );

      case 'mirror':
        // Axial field lines with mirror points
        return (
          <>
            {Array.from({ length: numLines }).map((_, i) => {
              const angle = (i / numLines) * Math.PI * 2;
              const r = radius * 0.3;
              return (
                <Cylinder
                  key={i}
                  args={[0.02, 0.02, radius * 3, 8]}
                  position={[Math.cos(angle) * r, 0, Math.sin(angle) * r]}
                >
                  <meshBasicMaterial color="#00aaff" transparent opacity={lineOpacity} />
                </Cylinder>
              );
            })}
          </>
        );

      default:
        // Radial field lines
        return (
          <>
            {Array.from({ length: numLines }).map((_, i) => {
              const phi = (i / numLines) * Math.PI * 2;
              return (
                <group key={i} rotation={[0, phi, 0]}>
                  <Cylinder
                    args={[0.02, 0.02, radius * 2, 8]}
                    rotation={[0, 0, Math.PI / 2]}
                  >
                    <meshBasicMaterial color="#00aaff" transparent opacity={lineOpacity} />
                  </Cylinder>
                </group>
              );
            })}
          </>
        );
    }
  };

  return <group ref={linesRef}>{renderFieldLines()}</group>;
}

// ============================================================================
// FUSION PARTICLES
// ============================================================================

function FusionParticles({
  radius,
  fusionRate,
  isAneutronic,
  visible = true,
}: {
  radius: number;
  fusionRate: number;
  isAneutronic: boolean;
  visible?: boolean;
}) {
  const particlesRef = useRef<THREE.Points>(null);
  const particleCount = Math.floor(fusionRate * 200);

  const particlePositions = useMemo(() => {
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = radius * (0.3 + Math.random() * 0.7);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    return positions;
  }, [particleCount, radius]);

  useFrame((state, delta) => {
    if (particlesRef.current) {
      const positions = particlesRef.current.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < particleCount; i++) {
        // Move particles outward (alpha particles escaping)
        const idx = i * 3;
        const x = positions[idx];
        const y = positions[idx + 1];
        const z = positions[idx + 2];
        const dist = Math.sqrt(x * x + y * y + z * z);
        if (dist > 0) {
          const speed = delta * 2;
          positions[idx] += (x / dist) * speed;
          positions[idx + 1] += (y / dist) * speed;
          positions[idx + 2] += (z / dist) * speed;

          // Reset if too far
          if (dist > radius * 2) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            const r = radius * 0.3;
            positions[idx] = r * Math.sin(phi) * Math.cos(theta);
            positions[idx + 1] = r * Math.sin(phi) * Math.sin(theta);
            positions[idx + 2] = r * Math.cos(phi);
          }
        }
      }
      particlesRef.current.geometry.attributes.position.needsUpdate = true;
    }
  });

  if (!visible || particleCount === 0) return null;

  return (
    <points ref={particlesRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={particleCount}
          array={particlePositions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        color={isAneutronic ? '#ffff00' : '#ff6600'}
        size={0.1}
        transparent
        opacity={0.8}
        sizeAttenuation
      />
    </points>
  );
}

// ============================================================================
// INFO OVERLAY
// ============================================================================

function InfoOverlay({
  config,
  animation,
  metrics,
}: {
  config: FusionReactorConfig;
  animation: AnimationState;
  metrics: FusionMetrics;
}) {
  const phaseColors: Record<string, string> = {
    idle: 'bg-gray-500',
    startup: 'bg-yellow-500',
    heating: 'bg-orange-500',
    burning: 'bg-red-500',
    ignition: 'bg-green-500',
    shutdown: 'bg-blue-500',
  };

  const formatNumber = (n: number) => {
    if (Math.abs(n) < 0.001 || Math.abs(n) > 1e6) {
      return n.toExponential(2);
    }
    return n.toFixed(3);
  };

  return (
    <Html position={[0, config.plasmaRadius + 4, 0]} center>
      <div className="bg-black/80 backdrop-blur-sm rounded-lg p-4 text-white min-w-[320px] border border-orange-500/30">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-orange-400">Fusion Reactor Status</h3>
          <Badge className={`${phaseColors[animation.phase]} text-white`}>
            {animation.phase.toUpperCase()}
          </Badge>
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-400">Temperature:</span>
            <span>{config.temperature.toFixed(1)} keV</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">Density:</span>
            <span>{config.density.toFixed(2)} × 10²⁰ m⁻³</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">Magnetic Field:</span>
            <span>{config.magneticField.toFixed(1)} T</span>
          </div>

          <div className="border-t border-gray-700 my-2 pt-2">
            <div className="flex justify-between">
              <span className="text-gray-400">Triple Product:</span>
              <span className="text-orange-400">{formatNumber(metrics.tripleProduct)} keV·s/m³</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Q Factor:</span>
              <span className={metrics.qFactor >= 1 ? 'text-green-400' : 'text-yellow-400'}>
                {metrics.qFactor.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Ignition:</span>
              <span className={metrics.isIgnited ? 'text-green-400' : 'text-red-400'}>
                {(metrics.ignitionFraction * 100).toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="border-t border-gray-700 my-2 pt-2">
            <div className="flex justify-between">
              <span className="text-gray-400">Confinement τ:</span>
              <span>{formatNumber(metrics.confinementTime)} s</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Fusion Power:</span>
              <span className="text-red-400">{formatNumber(metrics.fusionPower / 1e6)} MW</span>
            </div>
          </div>

          <div className="border-t border-gray-700 my-2 pt-2">
            <div className="flex justify-between">
              <span className="text-gray-400">Fusion Rate:</span>
              <div className="w-24 bg-gray-700 rounded-full h-2">
                <div
                  className="bg-orange-500 h-2 rounded-full transition-all"
                  style={{ width: `${animation.fusionRate * 100}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </Html>
  );
}

// ============================================================================
// MAIN SCENE
// ============================================================================

function FusionScene({
  config,
  animation,
  setAnimation,
  metrics,
  showField,
  showParticles,
  showInfo,
}: {
  config: FusionReactorConfig;
  animation: AnimationState;
  setAnimation: React.Dispatch<React.SetStateAction<AnimationState>>;
  metrics: FusionMetrics;
  showField: boolean;
  showParticles: boolean;
  showInfo: boolean;
}) {
  // Animation loop
  useFrame((state, delta) => {
    if (!animation.isPlaying) return;

    setAnimation((prev) => {
      let newProgress = prev.progress + delta * 0.2;
      let newPhase = prev.phase;
      let newTotalTime = prev.totalTime + delta;
      let newFusionRate = prev.fusionRate;

      // Phase transitions
      if (newProgress >= 1) {
        newProgress = 0;
        switch (prev.phase) {
          case 'idle':
            newPhase = 'startup';
            break;
          case 'startup':
            newPhase = 'heating';
            break;
          case 'heating':
            newPhase = 'burning';
            break;
          case 'burning':
            if (metrics.isIgnited) {
              newPhase = 'ignition';
            } else {
              newProgress = 0.5; // Stay in burning
            }
            break;
          case 'ignition':
            newProgress = 1; // Stay in ignition
            break;
          case 'shutdown':
            newPhase = 'idle';
            break;
        }
      }

      // Update fusion rate based on phase
      switch (newPhase) {
        case 'idle':
          newFusionRate = 0;
          break;
        case 'startup':
          newFusionRate = newProgress * 0.1;
          break;
        case 'heating':
          newFusionRate = 0.1 + newProgress * 0.3;
          break;
        case 'burning':
          newFusionRate = 0.4 + newProgress * 0.3;
          break;
        case 'ignition':
          newFusionRate = 0.8 + 0.2 * Math.sin(newTotalTime * 2);
          break;
        case 'shutdown':
          newFusionRate = (1 - newProgress) * 0.5;
          break;
      }

      return {
        ...prev,
        phase: newPhase,
        progress: newProgress,
        totalTime: newTotalTime,
        fusionRate: newFusionRate,
      };
    });
  });

  // Calculate formation progress
  const formationProgress = useMemo(() => {
    switch (animation.phase) {
      case 'idle':
        return 0;
      case 'startup':
        return animation.progress;
      case 'shutdown':
        return 1 - animation.progress;
      default:
        return 1;
    }
  }, [animation.phase, animation.progress]);

  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.2} />
      <pointLight position={[10, 10, 10]} intensity={0.5} />

      {/* Stars background */}
      <Stars
        radius={100}
        depth={50}
        count={3000}
        factor={4}
        saturation={0}
        fade
        speed={0.2}
      />

      {/* Plasma Core */}
      <PlasmaCore
        geometry={config.reactorType}
        radius={config.plasmaRadius}
        temperature={config.temperature}
        fusionRate={animation.fusionRate}
        formationProgress={formationProgress}
      />

      {/* Magnetic Field Lines */}
      <MagneticFieldLines
        geometry={config.reactorType}
        radius={config.plasmaRadius}
        fieldStrength={config.magneticField}
        visible={showField && formationProgress > 0.3}
      />

      {/* Fusion Particles */}
      <FusionParticles
        radius={config.plasmaRadius}
        fusionRate={animation.fusionRate}
        isAneutronic={config.isAneutronic}
        visible={showParticles}
      />

      {/* Info overlay */}
      {showInfo && formationProgress > 0.5 && (
        <InfoOverlay
          config={config}
          animation={animation}
          metrics={metrics}
        />
      )}

      {/* Camera controls */}
      <OrbitControls
        enablePan={true}
        enableZoom={true}
        enableRotate={true}
        autoRotate={animation.phase === 'ignition'}
        autoRotateSpeed={0.5}
      />

      <PerspectiveCamera
        makeDefault
        position={[config.plasmaRadius * 3, config.plasmaRadius * 2, config.plasmaRadius * 3]}
        fov={50}
      />
    </>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function FusionReactorVisualizer({
  initialConfig,
  onConfigChange,
}: {
  initialConfig?: Partial<FusionReactorConfig>;
  onConfigChange?: (config: FusionReactorConfig) => void;
}) {
  const [config, setConfig] = useState<FusionReactorConfig>({
    reactorType: 'tokamak',
    plasmaRadius: 3,
    temperature: 15,
    density: 1,
    magneticField: 5,
    isAneutronic: false,
    ...initialConfig,
  });

  const [animation, setAnimation] = useState<AnimationState>({
    phase: 'idle',
    progress: 0,
    totalTime: 0,
    isPlaying: false,
    fusionRate: 0,
  });

  const [showField, setShowField] = useState(true);
  const [showParticles, setShowParticles] = useState(true);
  const [showInfo, setShowInfo] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  // Update parent when config changes
  const updateConfig = (updates: Partial<FusionReactorConfig>) => {
    const newConfig = { ...config, ...updates };
    setConfig(newConfig);
    onConfigChange?.(newConfig);
  };

  // Calculate fusion metrics
  const metrics = useMemo((): FusionMetrics => {
    const n = config.density * 1e20; // density in m^-3
    const T = config.temperature; // keV
    const B = config.magneticField;
    const r = config.plasmaRadius;

    // Simplified confinement time (IPB98-like)
    const tau = 0.05 * Math.pow(r, 2) * Math.pow(B, 0.5) / Math.pow(T, 0.5);

    // Triple product
    const tripleProduct = n * T * tau;

    // Required triple product depends on fuel
    const requiredTriple = config.isAneutronic ? 5e23 : 3e21;

    const ignitionFraction = Math.min(tripleProduct / requiredTriple, 2);
    const isIgnited = ignitionFraction >= 1;

    // Q factor (simplified)
    const qFactor = Math.pow(ignitionFraction, 1.5);

    // Fusion power (simplified D-T)
    const volume = (4 / 3) * Math.PI * Math.pow(r, 3);
    const reactivity = 1e-22 * Math.exp(-20 / T); // Approximate
    const fusionPower = n * n * reactivity * 17.6e6 * 1.6e-19 * volume;

    return {
      tripleProduct,
      requiredTripleProduct: requiredTriple,
      ignitionFraction,
      qFactor: Math.min(qFactor, 100),
      confinementTime: tau,
      fusionPower: fusionPower * animation.fusionRate,
      isIgnited,
    };
  }, [config, animation.fusionRate]);

  const handlePlay = () => {
    setAnimation((prev) => ({ ...prev, isPlaying: true }));
  };

  const handlePause = () => {
    setAnimation((prev) => ({ ...prev, isPlaying: false }));
  };

  const handleReset = () => {
    setAnimation({
      phase: 'idle',
      progress: 0,
      totalTime: 0,
      isPlaying: false,
      fusionRate: 0,
    });
  };

  const geometryOptions: { value: ReactorGeometry; label: string }[] = [
    { value: 'tokamak', label: 'Tokamak' },
    { value: 'spherical_tokamak', label: 'Spherical Tokamak' },
    { value: 'stellarator', label: 'Stellarator' },
    { value: 'mirror', label: 'Mirror Machine' },
    { value: 'frc', label: 'FRC' },
    { value: 'icf', label: 'ICF (Laser)' },
    { value: 'z_pinch', label: 'Z-Pinch' },
    { value: 'polywell', label: 'Polywell' },
    { value: 'dense_plasma_focus', label: 'Dense Plasma Focus' },
    { value: 'generic', label: 'Generic' },
  ];

  return (
    <div className="relative w-full h-[700px] bg-black rounded-lg overflow-hidden">
      {/* 3D Canvas */}
      <Canvas>
        <FusionScene
          config={config}
          animation={animation}
          setAnimation={setAnimation}
          metrics={metrics}
          showField={showField}
          showParticles={showParticles}
          showInfo={showInfo}
        />
      </Canvas>

      {/* Controls overlay */}
      <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between">
        {/* Playback controls */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={animation.isPlaying ? handlePause : handlePlay}
            className="bg-black/50 border-orange-500/50 hover:bg-orange-500/20"
          >
            {animation.isPlaying ? (
              <Pause className="h-4 w-4 text-orange-400" />
            ) : (
              <Play className="h-4 w-4 text-orange-400" />
            )}
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={handleReset}
            className="bg-black/50 border-orange-500/50 hover:bg-orange-500/20"
          >
            <RotateCcw className="h-4 w-4 text-orange-400" />
          </Button>
          <div className="text-white text-sm ml-4">
            Phase: <span className="text-orange-400 font-bold">{animation.phase}</span>
          </div>
        </div>

        {/* Toggle buttons */}
        <div className="flex items-center gap-2">
          <Button
            variant={showField ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowField(!showField)}
            className={showField ? 'bg-orange-600' : 'bg-black/50 border-orange-500/50'}
          >
            <Activity className="h-4 w-4 mr-1" />
            B-Field
          </Button>
          <Button
            variant={showParticles ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowParticles(!showParticles)}
            className={showParticles ? 'bg-orange-600' : 'bg-black/50 border-orange-500/50'}
          >
            <Zap className="h-4 w-4 mr-1" />
            Particles
          </Button>
          <Button
            variant={showInfo ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowInfo(!showInfo)}
            className={showInfo ? 'bg-orange-600' : 'bg-black/50 border-orange-500/50'}
          >
            <Eye className="h-4 w-4 mr-1" />
            Info
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowSettings(!showSettings)}
            className="bg-black/50 border-orange-500/50"
          >
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Settings panel */}
      {showSettings && (
        <Card className="absolute top-4 right-4 w-80 bg-black/90 border-orange-500/30 text-white">
          <CardHeader className="pb-2">
            <CardTitle className="text-orange-400 text-lg">Reactor Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm text-gray-400">Reactor Type</label>
              <select
                value={config.reactorType}
                onChange={(e) => updateConfig({ reactorType: e.target.value as ReactorGeometry })}
                className="w-full mt-1 bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white"
              >
                {geometryOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm text-gray-400 flex items-center gap-2">
                <Thermometer className="h-4 w-4" />
                Temperature: {config.temperature.toFixed(0)} keV
              </label>
              <Slider
                value={[config.temperature]}
                onValueChange={([v]) => updateConfig({ temperature: v })}
                min={1}
                max={100}
                step={1}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm text-gray-400">Density: {config.density.toFixed(2)} × 10²⁰ m⁻³</label>
              <Slider
                value={[config.density]}
                onValueChange={([v]) => updateConfig({ density: v })}
                min={0.1}
                max={10}
                step={0.1}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm text-gray-400">Magnetic Field: {config.magneticField.toFixed(1)} T</label>
              <Slider
                value={[config.magneticField]}
                onValueChange={([v]) => updateConfig({ magneticField: v })}
                min={0.5}
                max={20}
                step={0.5}
                className="mt-1"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="aneutronic"
                checked={config.isAneutronic}
                onChange={(e) => updateConfig({ isAneutronic: e.target.checked })}
                className="rounded"
              />
              <label htmlFor="aneutronic" className="text-sm text-gray-400">
                Aneutronic Fuel (p-B11)
              </label>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Phase legend */}
      <div className="absolute top-4 left-4 bg-black/80 rounded-lg p-3 text-sm">
        <div className="text-gray-400 mb-2 flex items-center gap-2">
          <Flame className="h-4 w-4 text-orange-400" />
          Reactor Phases:
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-gray-500" />
            <span className={animation.phase === 'idle' ? 'text-white' : 'text-gray-500'}>Idle</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-yellow-500" />
            <span className={animation.phase === 'startup' ? 'text-white' : 'text-gray-500'}>Startup</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-orange-500" />
            <span className={animation.phase === 'heating' ? 'text-white' : 'text-gray-500'}>Heating</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-red-500" />
            <span className={animation.phase === 'burning' ? 'text-white' : 'text-gray-500'}>Burning</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-green-500" />
            <span className={animation.phase === 'ignition' ? 'text-white' : 'text-gray-500'}>Ignition</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default FusionReactorVisualizer;
