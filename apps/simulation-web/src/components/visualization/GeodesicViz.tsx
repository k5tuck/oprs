// @ts-nocheck - React Three Fiber JSX elements
'use client';

import { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Line, Html } from '@react-three/drei';
import * as THREE from 'three';

interface TrajectoryPoint {
  position: [number, number, number];
  tau: number;
  velocity: [number, number, number];
}

interface Trajectory {
  id: string;
  name: string;
  color: string;
  points: TrajectoryPoint[];
}

interface GeodesicVizProps {
  experimentId: string | null;
  trajectories?: Trajectory[];
}

// Compute geodesic in curved spacetime using RK4 integration
function computeGeodesic(
  initialPosition: [number, number, number],
  initialVelocity: [number, number, number],
  numSteps: number = 200,
  stepSize: number = 0.02
): TrajectoryPoint[] {
  const points: TrajectoryPoint[] = [];

  let x = initialPosition[0];
  let y = initialPosition[1];
  let z = initialPosition[2];
  let vx = initialVelocity[0];
  let vy = initialVelocity[1];
  let vz = initialVelocity[2];
  let tau = 0;

  // Christoffel symbols approximation for vacuum energy gradient
  const christoffel = (px: number, py: number, pz: number): [number, number, number] => {
    // Simplified metric perturbation from Casimir-like field
    const radial = Math.sqrt(px * px + py * py);
    const zDist = Math.abs(pz);

    // Vacuum energy gradient creates effective curvature
    let ax = 0, ay = 0, az = 0;

    if (zDist < 0.5 && radial < 1.0) {
      // Casimir region - gradient points outward
      const gradStrength = 0.1 / Math.pow(Math.max(zDist, 0.1), 3);
      az = Math.sign(pz) * gradStrength;
      ax = -px * gradStrength * 0.2;
      ay = -py * gradStrength * 0.2;
    }

    return [ax, ay, az];
  };

  for (let i = 0; i < numSteps; i++) {
    points.push({
      position: [x, y, z],
      tau,
      velocity: [vx, vy, vz],
    });

    // RK4 integration
    const [ax1, ay1, az1] = christoffel(x, y, z);

    const x2 = x + vx * stepSize / 2;
    const y2 = y + vy * stepSize / 2;
    const z2 = z + vz * stepSize / 2;
    const vx2 = vx + ax1 * stepSize / 2;
    const vy2 = vy + ay1 * stepSize / 2;
    const vz2 = vz + az1 * stepSize / 2;
    const [ax2, ay2, az2] = christoffel(x2, y2, z2);

    const x3 = x + vx2 * stepSize / 2;
    const y3 = y + vy2 * stepSize / 2;
    const z3 = z + vz2 * stepSize / 2;
    const vx3 = vx + ax2 * stepSize / 2;
    const vy3 = vy + ay2 * stepSize / 2;
    const vz3 = vz + az2 * stepSize / 2;
    const [ax3, ay3, az3] = christoffel(x3, y3, z3);

    const x4 = x + vx3 * stepSize;
    const y4 = y + vy3 * stepSize;
    const z4 = z + vz3 * stepSize;
    const vx4 = vx + ax3 * stepSize;
    const vy4 = vy + ay3 * stepSize;
    const vz4 = vz + az3 * stepSize;
    const [ax4, ay4, az4] = christoffel(x4, y4, z4);

    x += (vx + 2 * vx2 + 2 * vx3 + vx4) * stepSize / 6;
    y += (vy + 2 * vy2 + 2 * vy3 + vy4) * stepSize / 6;
    z += (vz + 2 * vz2 + 2 * vz3 + vz4) * stepSize / 6;
    vx += (ax1 + 2 * ax2 + 2 * ax3 + ax4) * stepSize / 6;
    vy += (ay1 + 2 * ay2 + 2 * ay3 + ay4) * stepSize / 6;
    vz += (az1 + 2 * az2 + 2 * az3 + az4) * stepSize / 6;
    tau += stepSize;

    // Boundary check
    if (Math.abs(x) > 2 || Math.abs(y) > 2 || Math.abs(z) > 2) break;
  }

  return points;
}

// Animated particle along trajectory
function AnimatedParticle({ trajectory, color }: { trajectory: TrajectoryPoint[]; color: string }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [index, setIndex] = useState(0);

  useFrame((_, delta) => {
    const newIndex = (index + delta * 50) % trajectory.length;
    setIndex(newIndex);

    if (meshRef.current && trajectory.length > 0) {
      const i = Math.floor(newIndex);
      const pos = trajectory[i].position;
      meshRef.current.position.set(pos[0], pos[1], pos[2]);
    }
  });

  if (trajectory.length === 0) return null;

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[0.03, 16, 16]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} />
    </mesh>
  );
}

// Trajectory line component
function TrajectoryLine({
  trajectory,
  color,
  showVelocity = false,
}: {
  trajectory: Trajectory;
  color: string;
  showVelocity?: boolean;
}) {
  const points = useMemo(() => {
    return trajectory.points.map((p) => new THREE.Vector3(...p.position));
  }, [trajectory.points]);

  return (
    <group>
      <Line
        points={points}
        color={color}
        lineWidth={2}
        dashed={false}
      />
      <AnimatedParticle trajectory={trajectory.points} color={color} />

      {/* Starting point marker */}
      {trajectory.points.length > 0 && (
        <mesh position={trajectory.points[0].position}>
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshStandardMaterial color="green" />
        </mesh>
      )}
    </group>
  );
}

// Vacuum region visualization
function VacuumRegion() {
  return (
    <group>
      {/* Casimir cavity representation */}
      <mesh position={[0, 0, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.6, 1.6]} />
        <meshStandardMaterial
          color="#3B82F6"
          transparent
          opacity={0.2}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, 0, -0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.6, 1.6]} />
        <meshStandardMaterial
          color="#3B82F6"
          transparent
          opacity={0.2}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Suppressed region indicator */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[1.6, 1.6, 0.4]} />
        <meshStandardMaterial
          color="#1E40AF"
          transparent
          opacity={0.05}
          wireframe
        />
      </mesh>
    </group>
  );
}

// Coordinate axes
function Axes() {
  return (
    <group>
      <Line points={[[0, 0, 0], [1.5, 0, 0]]} color="red" lineWidth={1} />
      <Line points={[[0, 0, 0], [0, 1.5, 0]]} color="green" lineWidth={1} />
      <Line points={[[0, 0, 0], [0, 0, 1.5]]} color="blue" lineWidth={1} />

      <Html position={[1.6, 0, 0]}>
        <span className="text-xs text-red-500">X</span>
      </Html>
      <Html position={[0, 1.6, 0]}>
        <span className="text-xs text-green-500">Y</span>
      </Html>
      <Html position={[0, 0, 1.6]}>
        <span className="text-xs text-blue-500">Z</span>
      </Html>
    </group>
  );
}

export function GeodesicViz({ experimentId, trajectories }: GeodesicVizProps) {
  // Generate demo trajectories if none provided
  const demoTrajectories = useMemo<Trajectory[]>(() => {
    if (trajectories) return trajectories;

    return [
      {
        id: 'traj1',
        name: 'Particle 1 (passing through)',
        color: '#F59E0B',
        points: computeGeodesic([-1.5, 0, 0.3], [0.5, 0.1, 0], 300, 0.02),
      },
      {
        id: 'traj2',
        name: 'Particle 2 (grazing)',
        color: '#10B981',
        points: computeGeodesic([-1.5, 0.3, 0.5], [0.5, 0, -0.1], 300, 0.02),
      },
      {
        id: 'traj3',
        name: 'Particle 3 (deflected)',
        color: '#EC4899',
        points: computeGeodesic([0, -1.5, 0.15], [0.1, 0.5, 0], 300, 0.02),
      },
    ];
  }, [trajectories, experimentId]);

  return (
    <div className="h-full w-full">
      <Canvas camera={{ position: [3, 3, 3], fov: 50 }}>
        <color attach="background" args={['#0a0a0f']} />
        <ambientLight intensity={0.5} />
        <pointLight position={[10, 10, 10]} intensity={1} />

        <VacuumRegion />
        <Axes />

        {demoTrajectories.map((traj) => (
          <TrajectoryLine key={traj.id} trajectory={traj} color={traj.color} />
        ))}

        <OrbitControls
          enablePan
          enableZoom
          enableRotate
          minDistance={2}
          maxDistance={10}
        />

        <gridHelper args={[4, 20, '#333', '#222']} rotation={[Math.PI / 2, 0, 0]} />
      </Canvas>

      {/* Legend */}
      <div className="absolute bottom-4 left-4 rounded bg-black/70 p-3 text-xs text-white">
        <div className="mb-2 font-semibold">Geodesic Trajectories</div>
        {demoTrajectories.map((traj) => (
          <div key={traj.id} className="flex items-center gap-2">
            <div
              className="h-2 w-4 rounded"
              style={{ backgroundColor: traj.color }}
            />
            <span>{traj.name}</span>
          </div>
        ))}
        <div className="mt-2 border-t border-white/20 pt-2">
          <span className="text-blue-400">Blue region</span>: Casimir cavity
        </div>
      </div>
    </div>
  );
}
