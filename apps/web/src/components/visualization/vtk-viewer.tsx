'use client';

import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';

// Re-export types
export type { SimulationData } from './vtk-viewer-client';

// Dynamically import the VTK viewer with SSR disabled
// This is required because VTK.js uses browser APIs (WebGL, canvas, etc.)
const VTKViewerClient = dynamic(
  () => import('./vtk-viewer-client').then((mod) => mod.VTKViewerClient),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center bg-muted rounded-lg h-[400px]">
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading 3D viewer...</p>
        </div>
      </div>
    ),
  }
);

interface VTKViewerProps {
  data: any;
  colorMap?: 'coolToWarm' | 'rainbow' | 'grayscale' | 'plasma';
  showScalarBar?: boolean;
  backgroundColor?: [number, number, number];
  className?: string;
}

export function VTKViewer(props: VTKViewerProps) {
  return <VTKViewerClient {...props} />;
}

// Casimir geometry types supported by visualization
export type CasimirGeometry = 'parallel_plate' | 'sphere_plate' | 'cylinder' | 'asymmetric_plates';

// Casimir visualization parameters
export interface CasimirVTKParams {
  geometry: CasimirGeometry;
  gap: number;         // Gap distance in meters
  pressure: number;    // Force per area in Pa
  resolution?: number; // Mesh resolution (default 20)
  // Sphere-plate specific
  sphereRadius?: number;
  // Cylinder specific
  innerRadius?: number;
  outerRadius?: number;
  length?: number;
  // Asymmetric plates specific
  leftShapeType?: string;
  rightShapeType?: string;
}

// Utility function to convert Casimir simulation data to VTK format
// Supports parallel_plate, sphere_plate, cylinder, and asymmetric_plates geometries
export function casimirDataToVTK(
  gap: number,
  plateSize: number,
  pressure: number,
  resolution: number = 20,
  geometry: CasimirGeometry = 'parallel_plate',
  extraParams?: Partial<CasimirVTKParams>,
): { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } } {
  switch (geometry) {
    case 'sphere_plate':
      return createSpherePlateVTK(gap, pressure, resolution, extraParams?.sphereRadius);
    case 'cylinder':
      return createCylinderVTK(gap, pressure, resolution, extraParams?.innerRadius, extraParams?.outerRadius, extraParams?.length);
    case 'asymmetric_plates':
      return createAsymmetricPlatesVTK(gap, pressure, resolution, extraParams?.leftShapeType, extraParams?.rightShapeType);
    case 'parallel_plate':
    default:
      return createParallelPlatesVTK(gap, pressure, resolution);
  }
}

// Create parallel plates visualization with field distribution
function createParallelPlatesVTK(
  gap: number,
  pressure: number,
  resolution: number,
): { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } } {
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  const visualScale = 1.0;
  const visualGap = 0.35;
  const fieldRes = Math.max(25, resolution);
  const numZLayers = 6;
  const dx = visualScale / fieldRes;
  const dy = visualScale / fieldRes;
  const plateMargin = 0.1; // Margin around plates

  // Calculate field strength between parallel plates
  // Casimir force is uniform between infinite parallel plates, but edges have fringing
  const calculateField = (x: number, y: number, z: number): number => {
    const cx = 0.5, cy = 0.5;
    const halfSize = 0.5 - plateMargin;

    // Distance from plate edges
    const edgeDistX = Math.max(0, Math.abs(x - cx) - halfSize);
    const edgeDistY = Math.max(0, Math.abs(y - cy) - halfSize);
    const edgeDist = Math.sqrt(edgeDistX * edgeDistX + edgeDistY * edgeDistY);

    // Inside plates region
    const isInside = Math.abs(x - cx) <= halfSize && Math.abs(y - cy) <= halfSize;

    // Z-dependent profile (stronger near surfaces, peak slightly off-center)
    const zNorm = z / visualGap;
    const zProfile = 0.8 + 0.4 * Math.sin(zNorm * Math.PI);

    if (isInside) {
      // Uniform field inside with slight edge enhancement
      const edgeEnhance = 1 + 0.3 * Math.exp(-edgeDist * 10);
      return pressure * zProfile * edgeEnhance;
    } else {
      // Fringing field outside
      return pressure * zProfile * Math.exp(-edgeDist * 5) * 0.5;
    }
  };

  // Generate 3D field volume
  for (let k = 0; k <= numZLayers; k++) {
    const z = (k / numZLayers) * visualGap;
    for (let j = 0; j <= fieldRes; j++) {
      for (let i = 0; i <= fieldRes; i++) {
        points.push([i * dx, j * dy, z]);
      }
    }
  }

  const pointsPerLayer = (fieldRes + 1) * (fieldRes + 1);

  // Generate field cells
  for (let k = 0; k < numZLayers; k++) {
    const z = ((k + 0.5) / numZLayers) * visualGap;
    for (let j = 0; j < fieldRes; j++) {
      for (let i = 0; i < fieldRes; i++) {
        const p0 = k * pointsPerLayer + j * (fieldRes + 1) + i;
        const p1 = p0 + 1;
        const p2 = p0 + (fieldRes + 1) + 1;
        const p3 = p0 + (fieldRes + 1);
        cells.push([p0, p1, p2, p3]);

        const x = (i + 0.5) * dx;
        const y = (j + 0.5) * dy;
        scalars.push(calculateField(x, y, z));
      }
    }
  }

  // Add plate surfaces
  const plateRes = 20;
  const plateDx = (1 - 2 * plateMargin) / plateRes;

  // Bottom plate
  const bottomStart = points.length;
  for (let j = 0; j <= plateRes; j++) {
    for (let i = 0; i <= plateRes; i++) {
      points.push([plateMargin + i * plateDx, plateMargin + j * plateDx, 0]);
    }
  }
  for (let j = 0; j < plateRes; j++) {
    for (let i = 0; i < plateRes; i++) {
      const p0 = bottomStart + j * (plateRes + 1) + i;
      cells.push([p0, p0 + 1, p0 + (plateRes + 1) + 1, p0 + (plateRes + 1)]);
      scalars.push(pressure * 1.5);
    }
  }

  // Top plate
  const topStart = points.length;
  for (let j = 0; j <= plateRes; j++) {
    for (let i = 0; i <= plateRes; i++) {
      points.push([plateMargin + i * plateDx, plateMargin + j * plateDx, visualGap]);
    }
  }
  for (let j = 0; j < plateRes; j++) {
    for (let i = 0; i < plateRes; i++) {
      const p0 = topStart + j * (plateRes + 1) + i;
      cells.push([p0, p0 + 1, p0 + (plateRes + 1) + 1, p0 + (plateRes + 1)]);
      scalars.push(-pressure * 1.5);
    }
  }

  return {
    points,
    cells,
    scalars: { name: 'CasimirField', values: scalars },
  };
}

// Create sphere-plate visualization with field distribution
function createSpherePlateVTK(
  gap: number,
  pressure: number,
  resolution: number,
  sphereRadius?: number,
): { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } } {
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  const visualGap = 0.2;
  const radius = 0.25;
  const sphereCenterZ = visualGap + radius;
  const fieldRes = Math.max(25, resolution);
  const numZLayers = 8;

  // Calculate field for sphere-plate geometry (proximity effect approximation)
  const calculateField = (x: number, y: number, z: number): number => {
    const cx = 0.5, cy = 0.5;
    const dx = x - cx;
    const dy = y - cy;
    const radialDist = Math.sqrt(dx * dx + dy * dy);

    // Distance from sphere surface
    const dz = sphereCenterZ - z;
    const distToSphereCenter = Math.sqrt(radialDist * radialDist + dz * dz);
    const distToSphere = distToSphereCenter - radius;

    // Distance from plate
    const distToPlate = z;

    // Field is strongest in the narrow gap between sphere and plate
    if (distToSphere > 0 && distToPlate > 0) {
      // Between sphere and plate - inversely proportional to local gap
      const localGap = distToSphere + distToPlate;
      const gapFactor = Math.exp(-localGap / visualGap * 2);
      // Radial decay
      const radialFactor = Math.exp(-radialDist * 3);
      return pressure * gapFactor * radialFactor * 2;
    }
    return 0;
  };

  // Generate field volume
  const fieldDx = 1.0 / fieldRes;
  for (let k = 0; k <= numZLayers; k++) {
    const z = (k / numZLayers) * (visualGap + 0.05);
    for (let j = 0; j <= fieldRes; j++) {
      for (let i = 0; i <= fieldRes; i++) {
        points.push([i * fieldDx, j * fieldDx, z]);
      }
    }
  }

  const pointsPerLayer = (fieldRes + 1) * (fieldRes + 1);

  // Generate field cells
  for (let k = 0; k < numZLayers; k++) {
    const z = ((k + 0.5) / numZLayers) * (visualGap + 0.05);
    for (let j = 0; j < fieldRes; j++) {
      for (let i = 0; i < fieldRes; i++) {
        const p0 = k * pointsPerLayer + j * (fieldRes + 1) + i;
        cells.push([p0, p0 + 1, p0 + (fieldRes + 1) + 1, p0 + (fieldRes + 1)]);

        const x = (i + 0.5) * fieldDx;
        const y = (j + 0.5) * fieldDx;
        scalars.push(calculateField(x, y, z));
      }
    }
  }

  // Add plate surface
  const plateRes = 25;
  const plateDx = 1.0 / plateRes;
  const plateStart = points.length;

  for (let j = 0; j <= plateRes; j++) {
    for (let i = 0; i <= plateRes; i++) {
      points.push([i * plateDx, j * plateDx, 0]);
    }
  }

  for (let j = 0; j < plateRes; j++) {
    for (let i = 0; i < plateRes; i++) {
      const p0 = plateStart + j * (plateRes + 1) + i;
      cells.push([p0, p0 + 1, p0 + (plateRes + 1) + 1, p0 + (plateRes + 1)]);

      // Pressure on plate varies with proximity to sphere
      const x = (i + 0.5) * plateDx - 0.5;
      const y = (j + 0.5) * plateDx - 0.5;
      const dist = Math.sqrt(x * x + y * y);
      const proxFactor = Math.exp(-dist * dist / (radius * radius * 2));
      scalars.push(pressure * proxFactor * 1.5);
    }
  }

  // Add sphere surface
  const sphereRes = 20;
  const sphereStart = points.length;

  for (let lat = 0; lat <= sphereRes; lat++) {
    const theta = (lat / sphereRes) * Math.PI;
    for (let lon = 0; lon <= sphereRes * 2; lon++) {
      const phi = (lon / (sphereRes * 2)) * 2 * Math.PI;
      const x = 0.5 + radius * Math.sin(theta) * Math.cos(phi);
      const y = 0.5 + radius * Math.sin(theta) * Math.sin(phi);
      const z = sphereCenterZ - radius * Math.cos(theta);
      points.push([x, y, z]);
    }
  }

  for (let lat = 0; lat < sphereRes; lat++) {
    for (let lon = 0; lon < sphereRes * 2; lon++) {
      const p0 = sphereStart + lat * (sphereRes * 2 + 1) + lon;
      cells.push([p0, p0 + 1, p0 + (sphereRes * 2 + 1) + 1, p0 + (sphereRes * 2 + 1)]);

      // Bottom of sphere has higher pressure
      const theta = (lat + 0.5) / sphereRes * Math.PI;
      const proxFactor = Math.max(0, Math.cos(theta));
      scalars.push(-pressure * proxFactor * 1.5);
    }
  }

  return {
    points,
    cells,
    scalars: { name: 'CasimirField', values: scalars },
  };
}

// Create concentric cylinders visualization with field distribution
function createCylinderVTK(
  gap: number,
  pressure: number,
  resolution: number,
  innerRadius?: number,
  outerRadius?: number,
  length?: number,
): { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } } {
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  const innerR = 0.18;
  const outerR = 0.35;
  const height = 0.7;
  const cx = 0.5, cy = 0.5;

  const angularRes = Math.max(24, resolution);
  const radialRes = 8;
  const heightRes = Math.max(10, resolution / 2);

  // Calculate field between cylinders
  const calculateField = (r: number, z: number): number => {
    // Casimir-like field decays with distance from both surfaces
    const distFromInner = r - innerR;
    const distFromOuter = outerR - r;
    const gapWidth = outerR - innerR;

    if (distFromInner > 0 && distFromOuter > 0) {
      // Field peaks in middle of gap
      const radialProfile = Math.sin((distFromInner / gapWidth) * Math.PI);
      // Slight variation with height (edge effects at ends)
      const zNorm = z / height;
      const heightProfile = 1 - 0.3 * Math.pow(2 * zNorm - 1, 2);
      return pressure * radialProfile * heightProfile;
    }
    return 0;
  };

  // Generate field volume in annular region
  for (let h = 0; h <= heightRes; h++) {
    const z = (h / heightRes) * height;
    for (let r = 0; r <= radialRes; r++) {
      const radius = innerR + (r / radialRes) * (outerR - innerR);
      for (let a = 0; a <= angularRes; a++) {
        const angle = (a / angularRes) * 2 * Math.PI;
        points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle), z]);
      }
    }
  }

  const pointsPerHeight = (radialRes + 1) * (angularRes + 1);

  // Generate field cells
  for (let h = 0; h < heightRes; h++) {
    const z = ((h + 0.5) / heightRes) * height;
    for (let r = 0; r < radialRes; r++) {
      const radius = innerR + ((r + 0.5) / radialRes) * (outerR - innerR);
      for (let a = 0; a < angularRes; a++) {
        const base = h * pointsPerHeight + r * (angularRes + 1) + a;
        cells.push([base, base + 1, base + (angularRes + 1) + 1, base + (angularRes + 1)]);
        scalars.push(calculateField(radius, z));
      }
    }
  }

  // Add inner cylinder surface
  const innerStart = points.length;
  for (let h = 0; h <= heightRes; h++) {
    const z = (h / heightRes) * height;
    for (let a = 0; a <= angularRes; a++) {
      const angle = (a / angularRes) * 2 * Math.PI;
      points.push([cx + innerR * Math.cos(angle), cy + innerR * Math.sin(angle), z]);
    }
  }

  for (let h = 0; h < heightRes; h++) {
    for (let a = 0; a < angularRes; a++) {
      const p0 = innerStart + h * (angularRes + 1) + a;
      cells.push([p0, p0 + 1, p0 + (angularRes + 1) + 1, p0 + (angularRes + 1)]);
      scalars.push(pressure * 1.5);
    }
  }

  // Add outer cylinder surface
  const outerStart = points.length;
  for (let h = 0; h <= heightRes; h++) {
    const z = (h / heightRes) * height;
    for (let a = 0; a <= angularRes; a++) {
      const angle = (a / angularRes) * 2 * Math.PI;
      points.push([cx + outerR * Math.cos(angle), cy + outerR * Math.sin(angle), z]);
    }
  }

  for (let h = 0; h < heightRes; h++) {
    for (let a = 0; a < angularRes; a++) {
      const p0 = outerStart + h * (angularRes + 1) + a;
      cells.push([p0, p0 + 1, p0 + (angularRes + 1) + 1, p0 + (angularRes + 1)]);
      scalars.push(-pressure * 1.5);
    }
  }

  return {
    points,
    cells,
    scalars: { name: 'CasimirField', values: scalars },
  };
}

// Create asymmetric plates visualization with different polygon shapes
// Shows the Casimir/EM field distribution between and around the plates
function createAsymmetricPlatesVTK(
  gap: number,
  pressure: number,
  resolution: number,
  leftShape?: string,
  rightShape?: string,
): { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } } {
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  const visualGap = 0.4;
  const shapeSize = 0.35;
  const fieldRes = Math.max(30, resolution);

  // Get number of sides based on shape type
  const getSides = (shape?: string): number => {
    switch (shape) {
      case 'triangle': return 3;
      case 'isosceles_triangle': return 3;
      case 'square': return 4;
      case 'rectangle': return 4;
      case 'pentagon': return 5;
      case 'hexagon': return 6;
      case 'octagon': return 8;
      case 'circle': return 32;
      case 'ellipse': return 32;
      default: return 4;
    }
  };

  const leftSides = getSides(leftShape);
  const rightSides = getSides(rightShape);

  // Check if point is inside a polygon
  const isInsidePolygon = (x: number, y: number, sides: number, cx: number, cy: number, size: number): boolean => {
    // For regular polygons, use distance from center vs inscribed circle radius
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx);

    // Calculate distance to edge at this angle for regular polygon
    const sectorAngle = (2 * Math.PI) / sides;
    const angleOffset = angle + Math.PI / 2; // Rotate to match our polygon orientation
    const normalizedAngle = ((angleOffset % sectorAngle) + sectorAngle) % sectorAngle;
    const halfSector = sectorAngle / 2;
    const edgeDist = size * Math.cos(halfSector) / Math.cos(Math.abs(normalizedAngle - halfSector));

    return dist <= edgeDist;
  };

  // Calculate field strength at a point based on proximity to both plates
  const calculateField = (x: number, y: number, z: number): number => {
    const cx = 0.5, cy = 0.5;
    const bottomZ = 0;
    const topZ = visualGap;

    // Distance from center axis
    const radialDist = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));

    // Check overlap regions
    const inBottom = isInsidePolygon(x, y, leftSides, cx, cy, shapeSize);
    const inTop = isInsidePolygon(x, y, rightSides, cx, cy, shapeSize * 0.9);

    // Z-dependent field strength (strongest in the middle of the gap)
    const zNorm = z / visualGap;
    const zField = Math.sin(zNorm * Math.PI); // Peak at middle

    // Strong field in overlap region, weaker at edges
    let fieldValue = 0;

    if (inBottom && inTop) {
      // Strong interaction in overlap region
      fieldValue = pressure * zField * (1 - radialDist / shapeSize);
    } else if (inBottom || inTop) {
      // Edge effects - fringing fields
      const edgeFactor = 0.4;
      fieldValue = pressure * zField * edgeFactor * Math.exp(-radialDist / shapeSize);
    } else {
      // Outside both plates - weak fringing field
      const distFactor = Math.exp(-(radialDist - shapeSize) * 3);
      fieldValue = pressure * zField * 0.2 * distFactor;
    }

    return fieldValue;
  };

  // Create 3D field volume between and around plates
  const dx = 1.0 / fieldRes;
  const dy = 1.0 / fieldRes;
  const numZLayers = 8;

  // Generate points for field visualization grid
  for (let k = 0; k <= numZLayers; k++) {
    const z = (k / numZLayers) * visualGap;
    for (let j = 0; j <= fieldRes; j++) {
      for (let i = 0; i <= fieldRes; i++) {
        const x = i * dx;
        const y = j * dy;
        points.push([x, y, z]);
      }
    }
  }

  const pointsPerLayer = (fieldRes + 1) * (fieldRes + 1);

  // Generate cells and field values for each layer (as quads)
  for (let k = 0; k < numZLayers; k++) {
    const z = ((k + 0.5) / numZLayers) * visualGap;
    for (let j = 0; j < fieldRes; j++) {
      for (let i = 0; i < fieldRes; i++) {
        // Bottom face of cell
        const p0 = k * pointsPerLayer + j * (fieldRes + 1) + i;
        const p1 = p0 + 1;
        const p2 = p0 + (fieldRes + 1) + 1;
        const p3 = p0 + (fieldRes + 1);

        cells.push([p0, p1, p2, p3]);

        // Calculate field at cell center
        const x = (i + 0.5) * dx;
        const y = (j + 0.5) * dy;
        const fieldValue = calculateField(x, y, z);
        scalars.push(fieldValue);
      }
    }
  }

  // Add plate surfaces with high contrast
  // Bottom plate (left shape)
  const generatePolygonMesh = (sides: number, cx: number, cy: number, cz: number, size: number, pressureSign: number) => {
    const baseIdx = points.length;
    points.push([cx, cy, cz]);

    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * 2 * Math.PI - Math.PI / 2;
      points.push([cx + size * Math.cos(angle), cy + size * Math.sin(angle), cz]);
    }

    for (let i = 0; i < sides; i++) {
      const nextI = (i + 1) % sides;
      cells.push([baseIdx, baseIdx + 1 + i, baseIdx + 1 + nextI]);
      scalars.push(pressureSign * pressure * 1.5); // Higher intensity for plate surfaces
    }
  };

  generatePolygonMesh(leftSides, 0.5, 0.5, 0, shapeSize, 1);
  generatePolygonMesh(rightSides, 0.5, 0.5, visualGap, shapeSize * 0.9, -1);

  return {
    points,
    cells,
    scalars: { name: 'CasimirField', values: scalars },
  };
}

// Convert real FDTD field_snapshot data from backend to VTK format
// This uses actual computed field data rather than synthetic visualization
export function fdtdSnapshotToVTK(
  fieldSnapshot: number[],
  dimensions: [number, number],
): { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } } {
  const [nx, ny] = dimensions;
  const points: number[][] = [];
  const cells: number[][] = [];

  // Normalize to unit coordinates
  const visualSpacing = 1.0 / Math.max(nx, ny);

  // Generate points for 2D grid
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      points.push([i * visualSpacing, j * visualSpacing, 0]);
    }
  }

  // Generate quad cells
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const base = i + j * (nx + 1);
      cells.push([base, base + 1, base + (nx + 1) + 1, base + (nx + 1)]);
    }
  }

  // Field snapshot is already in row-major order from backend
  return {
    points,
    cells,
    scalars: {
      name: 'E_field_Ez',
      values: fieldSnapshot,
    },
  };
}

// Convert a single frame from FDTD animation frames to VTK format
export function fdtdFrameToVTK(
  frame: number[],
  dimensions: [number, number],
): { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } } {
  return fdtdSnapshotToVTK(frame, dimensions);
}

// Convert real Casimir field_distribution data from backend to VTK format
// This uses actual computed field data rather than synthetic visualization
export function casimirFieldToVTK(
  fieldDistribution: number[],
  dimensions: [number, number],
  zLayers: number,
): { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } } {
  const [nx, ny] = dimensions;
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  // Normalize to unit coordinates
  const dx = 1.0 / nx;
  const dy = 1.0 / ny;
  const dz = 0.5 / zLayers; // Use 0.5 for visual gap height

  // Generate 3D points
  for (let k = 0; k <= zLayers; k++) {
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        points.push([i * dx, j * dy, k * dz]);
      }
    }
  }

  const pointsPerLayer = (nx + 1) * (ny + 1);

  // Generate quad cells for each layer and extract scalar values
  // Field distribution is stored as [z][y][x] in row-major order
  for (let k = 0; k < zLayers; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const p0 = k * pointsPerLayer + j * (nx + 1) + i;
        const p1 = p0 + 1;
        const p2 = p0 + (nx + 1) + 1;
        const p3 = p0 + (nx + 1);
        cells.push([p0, p1, p2, p3]);

        // Extract corresponding value from flat field distribution array
        const fieldIdx = k * (nx * ny) + j * nx + i;
        scalars.push(fieldDistribution[fieldIdx] ?? 0);
      }
    }
  }

  return {
    points,
    cells,
    scalars: {
      name: 'CasimirField',
      values: scalars,
    },
  };
}

// Utility function to convert FDTD simulation data to VTK format
export function fdtdDataToVTK(
  gridSize: [number, number, number],
  spacing: number,
  fieldData: number[][][], // 3D array of field values
): { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } } {
  const [nx, ny, nz] = gridSize;
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  // Normalize spacing to unit coordinates for better visualization
  const visualSpacing = 1.0 / Math.max(nx, ny, nz);

  // Generate points
  for (let k = 0; k <= nz; k++) {
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        points.push([i * visualSpacing, j * visualSpacing, k * visualSpacing * 0.3]); // Flatten Z for better view
      }
    }
  }

  // For 2D case (nz=1), generate quad cells instead of hexahedra
  if (nz === 1) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const base = i + j * (nx + 1);
        cells.push([
          base,
          base + 1,
          base + (nx + 1) + 1,
          base + (nx + 1),
        ]);

        // Get field value for this cell
        const fieldValue = fieldData[i]?.[j]?.[0] ?? 0;
        scalars.push(fieldValue);
      }
    }
  } else {
    // Generate hexahedral cells for 3D
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const base = i + j * (nx + 1) + k * (nx + 1) * (ny + 1);
          cells.push([
            base,
            base + 1,
            base + (nx + 1) + 1,
            base + (nx + 1),
            base + (nx + 1) * (ny + 1),
            base + (nx + 1) * (ny + 1) + 1,
            base + (nx + 1) * (ny + 1) + (nx + 1) + 1,
            base + (nx + 1) * (ny + 1) + (nx + 1),
          ]);

          // Get field value for this cell
          const fieldValue = fieldData[i]?.[j]?.[k] ?? 0;
          scalars.push(fieldValue);
        }
      }
    }
  }

  return {
    points,
    cells,
    scalars: {
      name: 'E_field_magnitude',
      values: scalars,
    },
  };
}

// Interface for FDTD wave visualization parameters
export interface FDTDWaveParams {
  nx: number;
  ny: number;
  dx_nm: number;
  sourceX?: number;
  sourceY?: number;
  timeStep: number;        // Current animation time step (0-1 normalized)
  maxAmplitude?: number;   // Max field amplitude for scaling
  wavelengthCells?: number; // Wavelength in grid cells
}

// Generate a physically meaningful 2D wave pattern from FDTD parameters
// This creates a synthetic wave visualization showing electromagnetic wave propagation
export function fdtdWaveToVTK(params: FDTDWaveParams): {
  points: number[][];
  cells: number[][];
  scalars: { name: string; values: number[] };
} {
  const {
    nx,
    ny,
    sourceX = nx / 2,
    sourceY = ny / 2,
    timeStep = 0,
    maxAmplitude = 1.0,
    wavelengthCells = 10,
  } = params;

  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  // Normalize to unit coordinates
  const visualSpacing = 1.0 / Math.max(nx, ny);

  // Generate points for 2D grid
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      points.push([i * visualSpacing, j * visualSpacing, 0]);
    }
  }

  // Wave propagation parameters
  const k = (2 * Math.PI) / wavelengthCells; // Wave number
  const omega = 2 * Math.PI; // Angular frequency (normalized)
  const phase = omega * timeStep; // Phase based on time step
  const decayRate = 0.02; // Exponential decay for realistic spreading

  // Generate cells and compute wave field
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const base = i + j * (nx + 1);
      cells.push([base, base + 1, base + (nx + 1) + 1, base + (nx + 1)]);

      // Distance from source (in cell units)
      const dx = i - sourceX;
      const dy = j - sourceY;
      const r = Math.sqrt(dx * dx + dy * dy);

      // Compute wave field value
      // Uses cylindrical wave spreading from a point source
      // E(r, t) = (A / sqrt(r)) * cos(k*r - omega*t) * exp(-decay*r)
      let fieldValue = 0;
      if (r > 0.5) {
        // Avoid singularity at source
        const amplitude = maxAmplitude / Math.sqrt(r);
        const spreading = Math.exp(-decayRate * r);
        const wavefront = Math.cos(k * r - phase);
        fieldValue = amplitude * spreading * wavefront;

        // Add envelope to show pulse shape (Gaussian modulation)
        const pulseWidth = wavelengthCells * 3;
        const pulseCenter = timeStep * nx * 0.8; // Wave front position
        const envelopeArg = (r - pulseCenter) / pulseWidth;
        const envelope = Math.exp(-envelopeArg * envelopeArg);
        fieldValue *= envelope;
      } else {
        // Source point - oscillating value
        fieldValue = maxAmplitude * Math.sin(phase);
      }

      scalars.push(fieldValue);
    }
  }

  return {
    points,
    cells,
    scalars: {
      name: 'E_field_Ez',
      values: scalars,
    },
  };
}
