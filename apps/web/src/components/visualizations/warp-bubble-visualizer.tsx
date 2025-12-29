'use client';

import { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  OrbitControls,
  PerspectiveCamera,
  Html,
  Stars,
  Trail,
  MeshDistortMaterial,
  Sphere,
  Box,
  Cylinder,
  Ring,
  Text,
  Environment,
  useTexture,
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
  Maximize2,
  Settings,
  Eye,
  Zap,
  Activity,
} from 'lucide-react';

// ============================================================================
// TYPES
// ============================================================================

interface WarpBubbleConfig {
  bubbleRadius: number;
  wallThickness: number;
  velocity: number; // fraction of c
  shipLength: number;
  cavitySeparation: number; // nm
  numCavities: number;
}

interface AnimationState {
  phase: 'idle' | 'charging' | 'forming' | 'stable' | 'traveling' | 'collapsing';
  progress: number; // 0-1 for current phase
  totalTime: number;
  isPlaying: boolean;
}

interface EnergyMetrics {
  casimirDensity: number;
  warpEnergy: number;
  satisfactionRatio: number;
  couplingRegime: string;
}

// ============================================================================
// SHIP MODEL COMPONENT
// ============================================================================

function SpaceShip({
  length = 5,
  opacity = 1,
  glowIntensity = 0
}: {
  length?: number;
  opacity?: number;
  glowIntensity?: number;
}) {
  const shipRef = useRef<THREE.Group>(null);

  // Ship dimensions based on length
  const bodyLength = length * 0.7;
  const bodyRadius = length * 0.08;
  const noseLength = length * 0.2;
  const engineLength = length * 0.15;
  const wingSpan = length * 0.4;

  return (
    <group ref={shipRef}>
      {/* Main hull - elongated cylinder */}
      <Cylinder
        args={[bodyRadius, bodyRadius * 1.2, bodyLength, 16]}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
      >
        <meshStandardMaterial
          color="#4a5568"
          metalness={0.8}
          roughness={0.2}
          opacity={opacity}
          transparent={opacity < 1}
        />
      </Cylinder>

      {/* Nose cone */}
      <Cylinder
        args={[0, bodyRadius, noseLength, 16]}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, bodyLength / 2 + noseLength / 2]}
      >
        <meshStandardMaterial
          color="#2d3748"
          metalness={0.9}
          roughness={0.1}
          opacity={opacity}
          transparent={opacity < 1}
        />
      </Cylinder>

      {/* Engine section */}
      <Cylinder
        args={[bodyRadius * 1.3, bodyRadius * 1.2, engineLength, 16]}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, -bodyLength / 2 - engineLength / 2]}
      >
        <meshStandardMaterial
          color="#1a202c"
          metalness={0.7}
          roughness={0.3}
          opacity={opacity}
          transparent={opacity < 1}
        />
      </Cylinder>

      {/* Engine glow */}
      <Sphere
        args={[bodyRadius * 0.8, 16, 16]}
        position={[0, 0, -bodyLength / 2 - engineLength]}
      >
        <meshBasicMaterial
          color="#00ffff"
          opacity={0.3 + glowIntensity * 0.7}
          transparent
        />
      </Sphere>

      {/* Wings - top */}
      <Box
        args={[wingSpan, bodyRadius * 0.1, bodyLength * 0.3]}
        position={[0, bodyRadius * 1.5, -bodyLength * 0.1]}
      >
        <meshStandardMaterial
          color="#4a5568"
          metalness={0.8}
          roughness={0.2}
          opacity={opacity}
          transparent={opacity < 1}
        />
      </Box>

      {/* Wings - sides */}
      <Box
        args={[bodyRadius * 0.1, wingSpan * 0.5, bodyLength * 0.25]}
        position={[bodyRadius * 1.5, 0, -bodyLength * 0.1]}
        rotation={[0, 0, Math.PI / 6]}
      >
        <meshStandardMaterial
          color="#4a5568"
          metalness={0.8}
          roughness={0.2}
          opacity={opacity}
          transparent={opacity < 1}
        />
      </Box>
      <Box
        args={[bodyRadius * 0.1, wingSpan * 0.5, bodyLength * 0.25]}
        position={[-bodyRadius * 1.5, 0, -bodyLength * 0.1]}
        rotation={[0, 0, -Math.PI / 6]}
      >
        <meshStandardMaterial
          color="#4a5568"
          metalness={0.8}
          roughness={0.2}
          opacity={opacity}
          transparent={opacity < 1}
        />
      </Box>

      {/* Cockpit window */}
      <Sphere
        args={[bodyRadius * 0.6, 16, 16]}
        position={[0, bodyRadius * 0.8, bodyLength * 0.2]}
        scale={[1, 0.5, 0.8]}
      >
        <meshStandardMaterial
          color="#63b3ed"
          metalness={0.1}
          roughness={0.1}
          opacity={0.8}
          transparent
        />
      </Sphere>

      {/* Running lights */}
      {[1, -1].map((side) => (
        <pointLight
          key={side}
          position={[side * wingSpan * 0.4, bodyRadius, -bodyLength * 0.1]}
          color={side > 0 ? '#00ff00' : '#ff0000'}
          intensity={0.5 + glowIntensity}
          distance={3}
        />
      ))}
    </group>
  );
}

// ============================================================================
// WARP BUBBLE COMPONENT
// ============================================================================

function WarpBubble({
  radius = 10,
  wallThickness = 1,
  formationProgress = 1,
  velocity = 0,
  showField = true,
}: {
  radius?: number;
  wallThickness?: number;
  formationProgress?: number;
  velocity?: number;
  showField?: boolean;
}) {
  const bubbleRef = useRef<THREE.Group>(null);
  const fieldMaterialRef = useRef<THREE.ShaderMaterial>(null);

  // Animate bubble distortion based on velocity
  useFrame((state) => {
    if (fieldMaterialRef.current) {
      if (fieldMaterialRef.current.uniforms) {
        fieldMaterialRef.current.uniforms.time.value = state.clock.elapsedTime;
        fieldMaterialRef.current.uniforms.velocity.value = velocity;
      }
    }
  });

  // Custom shader for warp field visualization
  const warpFieldShader = useMemo(() => ({
    uniforms: {
      time: { value: 0 },
      velocity: { value: velocity },
      innerRadius: { value: radius - wallThickness },
      outerRadius: { value: radius },
      formationProgress: { value: formationProgress },
    },
    vertexShader: `
      varying vec3 vPosition;
      varying vec3 vNormal;
      varying vec2 vUv;

      void main() {
        vPosition = position;
        vNormal = normal;
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float velocity;
      uniform float innerRadius;
      uniform float outerRadius;
      uniform float formationProgress;

      varying vec3 vPosition;
      varying vec3 vNormal;
      varying vec2 vUv;

      void main() {
        float dist = length(vPosition);
        float wallPos = (dist - innerRadius) / (outerRadius - innerRadius);

        // Energy density visualization - peaks in the wall
        float energy = exp(-pow((wallPos - 0.5) * 4.0, 2.0));

        // Velocity-dependent distortion
        float distortion = sin(vPosition.z * 2.0 + time * 3.0) * velocity * 0.1;

        // Formation animation
        float alpha = formationProgress * energy * 0.6;

        // Color based on energy density (blue = negative energy)
        vec3 lowEnergy = vec3(0.1, 0.3, 0.8);
        vec3 highEnergy = vec3(0.0, 1.0, 1.0);
        vec3 color = mix(lowEnergy, highEnergy, energy + distortion);

        // Pulsing effect
        float pulse = 0.8 + 0.2 * sin(time * 2.0);

        gl_FragColor = vec4(color * pulse, alpha * formationProgress);
      }
    `,
  }), [radius, wallThickness, velocity, formationProgress]);

  const currentRadius = radius * formationProgress;

  return (
    <group ref={bubbleRef}>
      {/* Outer bubble surface */}
      <Sphere args={[currentRadius, 64, 64]}>
        <shaderMaterial
          ref={fieldMaterialRef}
          {...warpFieldShader}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </Sphere>

      {/* Inner boundary */}
      <Sphere args={[currentRadius - wallThickness * formationProgress, 32, 32]}>
        <meshBasicMaterial
          color="#001133"
          opacity={0.1 * formationProgress}
          transparent
          side={THREE.BackSide}
        />
      </Sphere>

      {/* Bubble wall energy ring */}
      <Ring
        args={[currentRadius - wallThickness, currentRadius, 64]}
        rotation={[Math.PI / 2, 0, 0]}
      >
        <meshBasicMaterial
          color="#00ffff"
          opacity={0.3 * formationProgress}
          transparent
          side={THREE.DoubleSide}
        />
      </Ring>

      {/* Field lines - show spacetime distortion */}
      {showField && formationProgress > 0.5 && (
        <>
          {Array.from({ length: 12 }).map((_, i) => {
            const angle = (i / 12) * Math.PI * 2;
            return (
              <group key={i} rotation={[0, angle, 0]}>
                <Trail
                  width={0.05}
                  length={5}
                  color="#00ffff"
                  attenuation={(t) => t * t}
                >
                  <mesh position={[currentRadius, 0, 0]}>
                    <sphereGeometry args={[0.05, 8, 8]} />
                    <meshBasicMaterial color="#00ffff" />
                  </mesh>
                </Trail>
              </group>
            );
          })}
        </>
      )}
    </group>
  );
}

// ============================================================================
// CASIMIR CAVITY ARRAY
// ============================================================================

function CasimirCavityArray({
  bubbleRadius = 10,
  numCavities = 100,
  visible = true,
  energyLevel = 0,
}: {
  bubbleRadius?: number;
  numCavities?: number;
  visible?: boolean;
  energyLevel?: number;
}) {
  const cavityPositions = useMemo(() => {
    const positions: [number, number, number][] = [];
    const goldenRatio = (1 + Math.sqrt(5)) / 2;

    // Fibonacci sphere distribution for even coverage
    for (let i = 0; i < numCavities; i++) {
      const theta = 2 * Math.PI * i / goldenRatio;
      const phi = Math.acos(1 - 2 * (i + 0.5) / numCavities);

      const x = bubbleRadius * Math.sin(phi) * Math.cos(theta);
      const y = bubbleRadius * Math.sin(phi) * Math.sin(theta);
      const z = bubbleRadius * Math.cos(phi);

      positions.push([x, y, z]);
    }

    return positions;
  }, [bubbleRadius, numCavities]);

  if (!visible) return null;

  return (
    <group>
      {cavityPositions.map((pos, i) => (
        <group key={i} position={pos}>
          {/* Cavity marker */}
          <Sphere args={[0.05, 8, 8]}>
            <meshBasicMaterial
              color="#ffff00"
              opacity={0.3 + energyLevel * 0.7}
              transparent
            />
          </Sphere>
          {/* Energy beam to center */}
          {energyLevel > 0.5 && (
            <line>
              <bufferGeometry>
                <bufferAttribute
                  attach="attributes-position"
                  count={2}
                  array={new Float32Array([0, 0, 0, -pos[0], -pos[1], -pos[2]])}
                  itemSize={3}
                />
              </bufferGeometry>
              <lineBasicMaterial
                color="#00ffff"
                opacity={energyLevel * 0.3}
                transparent
              />
            </line>
          )}
        </group>
      ))}
    </group>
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
  config: WarpBubbleConfig;
  animation: AnimationState;
  metrics: EnergyMetrics;
}) {
  const phaseColors: Record<string, string> = {
    idle: 'bg-gray-500',
    charging: 'bg-yellow-500',
    forming: 'bg-blue-500',
    stable: 'bg-green-500',
    traveling: 'bg-cyan-500',
    collapsing: 'bg-red-500',
  };

  const formatNumber = (n: number) => {
    if (Math.abs(n) < 0.001 || Math.abs(n) > 1e6) {
      return n.toExponential(2);
    }
    return n.toFixed(3);
  };

  return (
    <Html position={[0, config.bubbleRadius + 3, 0]} center>
      <div className="bg-black/80 backdrop-blur-sm rounded-lg p-4 text-white min-w-[300px] border border-cyan-500/30">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-cyan-400">Warp Bubble Status</h3>
          <Badge className={`${phaseColors[animation.phase]} text-white`}>
            {animation.phase.toUpperCase()}
          </Badge>
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-400">Bubble Radius:</span>
            <span>{config.bubbleRadius.toFixed(1)} m</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">Velocity:</span>
            <span>{(config.velocity * 100).toFixed(1)}% c</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">Casimir Cavities:</span>
            <span>{config.numCavities.toLocaleString()}</span>
          </div>

          <div className="border-t border-gray-700 my-2 pt-2">
            <div className="flex justify-between">
              <span className="text-gray-400">Energy Density:</span>
              <span className="text-cyan-400">{formatNumber(metrics.casimirDensity)} J/m³</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Warp Energy:</span>
              <span className="text-yellow-400">{formatNumber(metrics.warpEnergy)} J</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Satisfaction:</span>
              <span className="text-green-400">{formatNumber(metrics.satisfactionRatio * 100)}%</span>
            </div>
          </div>

          <div className="border-t border-gray-700 my-2 pt-2">
            <div className="flex justify-between">
              <span className="text-gray-400">Phase Progress:</span>
              <div className="w-24 bg-gray-700 rounded-full h-2">
                <div
                  className="bg-cyan-500 h-2 rounded-full transition-all"
                  style={{ width: `${animation.progress * 100}%` }}
                />
              </div>
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-gray-400">Time:</span>
              <span>{animation.totalTime.toFixed(1)}s</span>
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

function WarpScene({
  config,
  animation,
  setAnimation,
  metrics,
  showCavities,
  showField,
  showInfo,
}: {
  config: WarpBubbleConfig;
  animation: AnimationState;
  setAnimation: React.Dispatch<React.SetStateAction<AnimationState>>;
  metrics: EnergyMetrics;
  showCavities: boolean;
  showField: boolean;
  showInfo: boolean;
}) {
  const { clock } = useThree();

  // Animation loop
  useFrame((state, delta) => {
    if (!animation.isPlaying) return;

    setAnimation((prev) => {
      let newProgress = prev.progress + delta * 0.3; // Adjust speed
      let newPhase = prev.phase;
      let newTotalTime = prev.totalTime + delta;

      // Phase transitions
      if (newProgress >= 1) {
        newProgress = 0;
        switch (prev.phase) {
          case 'idle':
            newPhase = 'charging';
            break;
          case 'charging':
            newPhase = 'forming';
            break;
          case 'forming':
            newPhase = 'stable';
            break;
          case 'stable':
            newPhase = 'traveling';
            break;
          case 'traveling':
            // Stay in traveling
            newProgress = 1;
            break;
          case 'collapsing':
            newPhase = 'idle';
            break;
        }
      }

      return {
        ...prev,
        phase: newPhase,
        progress: newProgress,
        totalTime: newTotalTime,
      };
    });
  });

  // Calculate visual parameters based on animation state
  const bubbleFormation = useMemo(() => {
    switch (animation.phase) {
      case 'idle':
        return 0;
      case 'charging':
        return animation.progress * 0.3;
      case 'forming':
        return 0.3 + animation.progress * 0.7;
      case 'stable':
      case 'traveling':
        return 1;
      case 'collapsing':
        return 1 - animation.progress;
      default:
        return 0;
    }
  }, [animation.phase, animation.progress]);

  const cavityEnergy = useMemo(() => {
    switch (animation.phase) {
      case 'idle':
        return 0;
      case 'charging':
        return animation.progress;
      case 'forming':
      case 'stable':
      case 'traveling':
        return 1;
      case 'collapsing':
        return 1 - animation.progress;
      default:
        return 0;
    }
  }, [animation.phase, animation.progress]);

  const shipGlow = useMemo(() => {
    if (animation.phase === 'traveling') return 1;
    if (animation.phase === 'stable') return animation.progress * 0.5;
    return 0;
  }, [animation.phase, animation.progress]);

  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.3} />
      <pointLight position={[10, 10, 10]} intensity={1} />
      <pointLight position={[-10, -10, -10]} intensity={0.5} color="#4488ff" />

      {/* Stars background */}
      <Stars
        radius={100}
        depth={50}
        count={5000}
        factor={4}
        saturation={0}
        fade
        speed={animation.phase === 'traveling' ? 5 : 0.5}
      />

      {/* Warp Bubble */}
      <WarpBubble
        radius={config.bubbleRadius}
        wallThickness={config.wallThickness}
        formationProgress={bubbleFormation}
        velocity={animation.phase === 'traveling' ? config.velocity : 0}
        showField={showField}
      />

      {/* Casimir Cavity Array */}
      <CasimirCavityArray
        bubbleRadius={config.bubbleRadius}
        numCavities={Math.min(config.numCavities, 200)} // Limit for performance
        visible={showCavities && cavityEnergy > 0}
        energyLevel={cavityEnergy}
      />

      {/* Spaceship */}
      <SpaceShip
        length={config.shipLength}
        opacity={1}
        glowIntensity={shipGlow}
      />

      {/* Info overlay */}
      {showInfo && (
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
        autoRotate={animation.phase === 'stable' || animation.phase === 'traveling'}
        autoRotateSpeed={0.5}
      />

      <PerspectiveCamera
        makeDefault
        position={[config.bubbleRadius * 2.5, config.bubbleRadius * 1.5, config.bubbleRadius * 2.5]}
        fov={50}
      />
    </>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function WarpBubbleVisualizer({
  initialConfig,
}: {
  initialConfig?: Partial<WarpBubbleConfig>;
}) {
  const [config, setConfig] = useState<WarpBubbleConfig>({
    bubbleRadius: 10,
    wallThickness: 1,
    velocity: 0.1,
    shipLength: 5,
    cavitySeparation: 100, // nm
    numCavities: 1000,
    ...initialConfig,
  });

  const [animation, setAnimation] = useState<AnimationState>({
    phase: 'idle',
    progress: 0,
    totalTime: 0,
    isPlaying: false,
  });

  const [showCavities, setShowCavities] = useState(true);
  const [showField, setShowField] = useState(true);
  const [showInfo, setShowInfo] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  // Calculate energy metrics
  const metrics = useMemo((): EnergyMetrics => {
    const HBAR = 1.054571817e-34;
    const C = 299792458;
    const G = 6.6743e-11;
    const PI = Math.PI;

    const a = config.cavitySeparation * 1e-9; // Convert to meters
    const casimirDensity = -(PI * PI * HBAR * C) / (720 * Math.pow(a, 4));

    const v = config.velocity * C;
    const warpEnergy = -(Math.pow(C, 4) / G) * Math.pow(v, 2) *
      Math.pow(config.bubbleRadius, 2) / config.wallThickness;

    const cavityVolume = 0.01 * 0.01 * a; // 1cm² plates
    const totalCasimir = casimirDensity * cavityVolume * config.numCavities;
    const satisfactionRatio = Math.abs(totalCasimir) / Math.abs(warpEnergy);

    let regime = 'negligible';
    if (satisfactionRatio > 1e-20) regime = 'weak';
    if (satisfactionRatio > 1e-10) regime = 'moderate';
    if (satisfactionRatio > 0.01) regime = 'strong';

    return {
      casimirDensity,
      warpEnergy,
      satisfactionRatio,
      couplingRegime: regime,
    };
  }, [config]);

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
    });
  };

  return (
    <div className="relative w-full h-[800px] bg-black rounded-lg overflow-hidden">
      {/* 3D Canvas */}
      <Canvas>
        <WarpScene
          config={config}
          animation={animation}
          setAnimation={setAnimation}
          metrics={metrics}
          showCavities={showCavities}
          showField={showField}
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
            className="bg-black/50 border-cyan-500/50 hover:bg-cyan-500/20"
          >
            {animation.isPlaying ? (
              <Pause className="h-4 w-4 text-cyan-400" />
            ) : (
              <Play className="h-4 w-4 text-cyan-400" />
            )}
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={handleReset}
            className="bg-black/50 border-cyan-500/50 hover:bg-cyan-500/20"
          >
            <RotateCcw className="h-4 w-4 text-cyan-400" />
          </Button>
          <div className="text-white text-sm ml-4">
            Phase: <span className="text-cyan-400 font-bold">{animation.phase}</span>
          </div>
        </div>

        {/* Toggle buttons */}
        <div className="flex items-center gap-2">
          <Button
            variant={showCavities ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowCavities(!showCavities)}
            className={showCavities ? 'bg-cyan-600' : 'bg-black/50 border-cyan-500/50'}
          >
            <Zap className="h-4 w-4 mr-1" />
            Cavities
          </Button>
          <Button
            variant={showField ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowField(!showField)}
            className={showField ? 'bg-cyan-600' : 'bg-black/50 border-cyan-500/50'}
          >
            <Activity className="h-4 w-4 mr-1" />
            Field
          </Button>
          <Button
            variant={showInfo ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowInfo(!showInfo)}
            className={showInfo ? 'bg-cyan-600' : 'bg-black/50 border-cyan-500/50'}
          >
            <Eye className="h-4 w-4 mr-1" />
            Info
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowSettings(!showSettings)}
            className="bg-black/50 border-cyan-500/50"
          >
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Settings panel */}
      {showSettings && (
        <Card className="absolute top-4 right-4 w-80 bg-black/90 border-cyan-500/30 text-white">
          <CardHeader className="pb-2">
            <CardTitle className="text-cyan-400 text-lg">Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm text-gray-400">Bubble Radius: {config.bubbleRadius}m</label>
              <Slider
                value={[config.bubbleRadius]}
                onValueChange={([v]) => setConfig((p) => ({ ...p, bubbleRadius: v }))}
                min={5}
                max={50}
                step={1}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm text-gray-400">Velocity: {(config.velocity * 100).toFixed(0)}% c</label>
              <Slider
                value={[config.velocity * 100]}
                onValueChange={([v]) => setConfig((p) => ({ ...p, velocity: v / 100 }))}
                min={1}
                max={99}
                step={1}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm text-gray-400">Cavity Separation: {config.cavitySeparation}nm</label>
              <Slider
                value={[config.cavitySeparation]}
                onValueChange={([v]) => setConfig((p) => ({ ...p, cavitySeparation: v }))}
                min={10}
                max={500}
                step={10}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm text-gray-400">Number of Cavities: {config.numCavities}</label>
              <Slider
                value={[config.numCavities]}
                onValueChange={([v]) => setConfig((p) => ({ ...p, numCavities: v }))}
                min={100}
                max={10000}
                step={100}
                className="mt-1"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Phase legend */}
      <div className="absolute top-4 left-4 bg-black/80 rounded-lg p-3 text-sm">
        <div className="text-gray-400 mb-2">Animation Phases:</div>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-gray-500" />
            <span className={animation.phase === 'idle' ? 'text-white' : 'text-gray-500'}>Idle</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-yellow-500" />
            <span className={animation.phase === 'charging' ? 'text-white' : 'text-gray-500'}>Charging Cavities</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-blue-500" />
            <span className={animation.phase === 'forming' ? 'text-white' : 'text-gray-500'}>Bubble Forming</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-green-500" />
            <span className={animation.phase === 'stable' ? 'text-white' : 'text-gray-500'}>Stable Bubble</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-cyan-500" />
            <span className={animation.phase === 'traveling' ? 'text-white' : 'text-gray-500'}>FTL Travel</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default WarpBubbleVisualizer;
