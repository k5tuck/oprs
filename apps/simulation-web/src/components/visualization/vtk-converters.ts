import type { SimulationData } from './vtk-viewer-client';

// Casimir geometry types supported by visualization
export type CasimirGeometry = 'parallel_plate' | 'sphere_plate' | 'cylinder' | 'asymmetric_plates';

// Casimir visualization parameters
export interface CasimirVTKParams {
  geometry: CasimirGeometry;
  gap: number;
  pressure: number;
  resolution?: number;
  sphereRadius?: number;
  innerRadius?: number;
  outerRadius?: number;
  length?: number;
  leftShapeType?: string;
  rightShapeType?: string;
}

// Interface for FDTD wave visualization parameters
export interface FDTDWaveParams {
  nx: number;
  ny: number;
  dx_nm: number;
  sourceX?: number;
  sourceY?: number;
  timeStep: number;
  maxAmplitude?: number;
  wavelengthCells?: number;
}

// Vacuum field visualization parameters
export interface VacuumFieldVTKParams {
  gridResolution: number;
  massDistribution: 'spherical' | 'toroidal' | 'cylindrical' | 'custom';
  mass: number;
  fieldExtent: number;
}

// Utility function to convert Casimir simulation data to VTK format
export function casimirDataToVTK(
  gap: number,
  plateSize: number,
  pressure: number,
  resolution: number = 20,
  geometry: CasimirGeometry = 'parallel_plate',
  extraParams?: Partial<CasimirVTKParams>,
): SimulationData {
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
): SimulationData {
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  const visualScale = 1.0;
  const visualGap = 0.35;
  const fieldRes = Math.max(25, resolution);
  const numZLayers = 6;
  const dx = visualScale / fieldRes;
  const dy = visualScale / fieldRes;
  const plateMargin = 0.1;

  const calculateField = (x: number, y: number, z: number): number => {
    const cx = 0.5, cy = 0.5;
    const halfSize = 0.5 - plateMargin;
    const edgeDistX = Math.max(0, Math.abs(x - cx) - halfSize);
    const edgeDistY = Math.max(0, Math.abs(y - cy) - halfSize);
    const edgeDist = Math.sqrt(edgeDistX * edgeDistX + edgeDistY * edgeDistY);
    const isInside = Math.abs(x - cx) <= halfSize && Math.abs(y - cy) <= halfSize;
    const zNorm = z / visualGap;
    const zProfile = 0.8 + 0.4 * Math.sin(zNorm * Math.PI);

    if (isInside) {
      const edgeEnhance = 1 + 0.3 * Math.exp(-edgeDist * 10);
      return pressure * zProfile * edgeEnhance;
    } else {
      return pressure * zProfile * Math.exp(-edgeDist * 5) * 0.5;
    }
  };

  for (let k = 0; k <= numZLayers; k++) {
    const z = (k / numZLayers) * visualGap;
    for (let j = 0; j <= fieldRes; j++) {
      for (let i = 0; i <= fieldRes; i++) {
        points.push([i * dx, j * dy, z]);
      }
    }
  }

  const pointsPerLayer = (fieldRes + 1) * (fieldRes + 1);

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

  const plateRes = 20;
  const plateDx = (1 - 2 * plateMargin) / plateRes;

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

  return { points, cells, scalars: { name: 'CasimirField', values: scalars } };
}

// Create sphere-plate visualization
function createSpherePlateVTK(
  gap: number,
  pressure: number,
  resolution: number,
  sphereRadius?: number,
): SimulationData {
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  const visualGap = 0.2;
  const radius = 0.25;
  const sphereCenterZ = visualGap + radius;
  const fieldRes = Math.max(25, resolution);
  const numZLayers = 8;

  const calculateField = (x: number, y: number, z: number): number => {
    const cx = 0.5, cy = 0.5;
    const dx = x - cx;
    const dy = y - cy;
    const radialDist = Math.sqrt(dx * dx + dy * dy);
    const dz = sphereCenterZ - z;
    const distToSphereCenter = Math.sqrt(radialDist * radialDist + dz * dz);
    const distToSphere = distToSphereCenter - radius;
    const distToPlate = z;

    if (distToSphere > 0 && distToPlate > 0) {
      const localGap = distToSphere + distToPlate;
      const gapFactor = Math.exp(-localGap / visualGap * 2);
      const radialFactor = Math.exp(-radialDist * 3);
      return pressure * gapFactor * radialFactor * 2;
    }
    return 0;
  };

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

  // Add plate and sphere surfaces (simplified)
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
      const x = (i + 0.5) * plateDx - 0.5;
      const y = (j + 0.5) * plateDx - 0.5;
      const dist = Math.sqrt(x * x + y * y);
      const proxFactor = Math.exp(-dist * dist / (radius * radius * 2));
      scalars.push(pressure * proxFactor * 1.5);
    }
  }

  return { points, cells, scalars: { name: 'CasimirField', values: scalars } };
}

// Create cylinder visualization
function createCylinderVTK(
  gap: number,
  pressure: number,
  resolution: number,
  innerRadius?: number,
  outerRadius?: number,
  length?: number,
): SimulationData {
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

  const calculateField = (r: number, z: number): number => {
    const distFromInner = r - innerR;
    const distFromOuter = outerR - r;
    const gapWidth = outerR - innerR;

    if (distFromInner > 0 && distFromOuter > 0) {
      const radialProfile = Math.sin((distFromInner / gapWidth) * Math.PI);
      const zNorm = z / height;
      const heightProfile = 1 - 0.3 * Math.pow(2 * zNorm - 1, 2);
      return pressure * radialProfile * heightProfile;
    }
    return 0;
  };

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

  return { points, cells, scalars: { name: 'CasimirField', values: scalars } };
}

// Create asymmetric plates visualization
function createAsymmetricPlatesVTK(
  gap: number,
  pressure: number,
  resolution: number,
  leftShape?: string,
  rightShape?: string,
): SimulationData {
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  const visualGap = 0.4;
  const shapeSize = 0.35;
  const fieldRes = Math.max(30, resolution);

  const getSides = (shape?: string): number => {
    switch (shape) {
      case 'triangle': return 3;
      case 'square': return 4;
      case 'pentagon': return 5;
      case 'hexagon': return 6;
      case 'octagon': return 8;
      case 'circle': return 32;
      default: return 4;
    }
  };

  const leftSides = getSides(leftShape);
  const rightSides = getSides(rightShape);

  const isInsidePolygon = (x: number, y: number, sides: number, cx: number, cy: number, size: number): boolean => {
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx);
    const sectorAngle = (2 * Math.PI) / sides;
    const angleOffset = angle + Math.PI / 2;
    const normalizedAngle = ((angleOffset % sectorAngle) + sectorAngle) % sectorAngle;
    const halfSector = sectorAngle / 2;
    const edgeDist = size * Math.cos(halfSector) / Math.cos(Math.abs(normalizedAngle - halfSector));
    return dist <= edgeDist;
  };

  const calculateField = (x: number, y: number, z: number): number => {
    const cx = 0.5, cy = 0.5;
    const radialDist = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
    const inBottom = isInsidePolygon(x, y, leftSides, cx, cy, shapeSize);
    const inTop = isInsidePolygon(x, y, rightSides, cx, cy, shapeSize * 0.9);
    const zNorm = z / visualGap;
    const zField = Math.sin(zNorm * Math.PI);
    let fieldValue = 0;

    if (inBottom && inTop) {
      fieldValue = pressure * zField * (1 - radialDist / shapeSize);
    } else if (inBottom || inTop) {
      const edgeFactor = 0.4;
      fieldValue = pressure * zField * edgeFactor * Math.exp(-radialDist / shapeSize);
    } else {
      const distFactor = Math.exp(-(radialDist - shapeSize) * 3);
      fieldValue = pressure * zField * 0.2 * distFactor;
    }

    return fieldValue;
  };

  const dx = 1.0 / fieldRes;
  const dy = 1.0 / fieldRes;
  const numZLayers = 8;

  for (let k = 0; k <= numZLayers; k++) {
    const z = (k / numZLayers) * visualGap;
    for (let j = 0; j <= fieldRes; j++) {
      for (let i = 0; i <= fieldRes; i++) {
        points.push([i * dx, j * dy, z]);
      }
    }
  }

  const pointsPerLayer = (fieldRes + 1) * (fieldRes + 1);

  for (let k = 0; k < numZLayers; k++) {
    const z = ((k + 0.5) / numZLayers) * visualGap;
    for (let j = 0; j < fieldRes; j++) {
      for (let i = 0; i < fieldRes; i++) {
        const p0 = k * pointsPerLayer + j * (fieldRes + 1) + i;
        cells.push([p0, p0 + 1, p0 + (fieldRes + 1) + 1, p0 + (fieldRes + 1)]);
        scalars.push(calculateField((i + 0.5) * dx, (j + 0.5) * dy, z));
      }
    }
  }

  return { points, cells, scalars: { name: 'CasimirField', values: scalars } };
}

// Convert FDTD field snapshot to VTK format
export function fdtdSnapshotToVTK(
  fieldSnapshot: number[],
  dimensions: [number, number],
): SimulationData {
  const [nx, ny] = dimensions;
  const points: number[][] = [];
  const cells: number[][] = [];
  const visualSpacing = 1.0 / Math.max(nx, ny);

  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      points.push([i * visualSpacing, j * visualSpacing, 0]);
    }
  }

  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const base = i + j * (nx + 1);
      cells.push([base, base + 1, base + (nx + 1) + 1, base + (nx + 1)]);
    }
  }

  return { points, cells, scalars: { name: 'E_field_Ez', values: fieldSnapshot } };
}

// Generate FDTD wave visualization
export function fdtdWaveToVTK(params: FDTDWaveParams): SimulationData {
  const {
    nx, ny,
    sourceX = nx / 2,
    sourceY = ny / 2,
    timeStep = 0,
    maxAmplitude = 1.0,
    wavelengthCells = 10,
  } = params;

  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];
  const visualSpacing = 1.0 / Math.max(nx, ny);

  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      points.push([i * visualSpacing, j * visualSpacing, 0]);
    }
  }

  const k = (2 * Math.PI) / wavelengthCells;
  const omega = 2 * Math.PI;
  const phase = omega * timeStep;
  const decayRate = 0.02;

  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const base = i + j * (nx + 1);
      cells.push([base, base + 1, base + (nx + 1) + 1, base + (nx + 1)]);

      const dx = i - sourceX;
      const dy = j - sourceY;
      const r = Math.sqrt(dx * dx + dy * dy);
      let fieldValue = 0;

      if (r > 0.5) {
        const amplitude = maxAmplitude / Math.sqrt(r);
        const spreading = Math.exp(-decayRate * r);
        const wavefront = Math.cos(k * r - phase);
        fieldValue = amplitude * spreading * wavefront;
        const pulseWidth = wavelengthCells * 3;
        const pulseCenter = timeStep * nx * 0.8;
        const envelopeArg = (r - pulseCenter) / pulseWidth;
        fieldValue *= Math.exp(-envelopeArg * envelopeArg);
      } else {
        fieldValue = maxAmplitude * Math.sin(phase);
      }

      scalars.push(fieldValue);
    }
  }

  return { points, cells, scalars: { name: 'E_field_Ez', values: scalars } };
}

// Generate vacuum field visualization
export function vacuumFieldToVTK(params: VacuumFieldVTKParams): SimulationData {
  const { gridResolution, massDistribution, mass, fieldExtent } = params;
  const nx = gridResolution;
  const ny = gridResolution;
  const nz = Math.max(16, gridResolution / 4);

  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  const dx = 1.0 / nx;
  const dy = 1.0 / ny;
  const dz = 0.5 / nz;

  for (let k = 0; k <= nz; k++) {
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        points.push([i * dx, j * dy, k * dz]);
      }
    }
  }

  const pointsPerLayer = (nx + 1) * (ny + 1);
  const cx = 0.5, cy = 0.5, cz = 0.25;

  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const p0 = k * pointsPerLayer + j * (nx + 1) + i;
        cells.push([p0, p0 + 1, p0 + (nx + 1) + 1, p0 + (nx + 1)]);

        const x = (i + 0.5) * dx - cx;
        const y = (j + 0.5) * dy - cy;
        const z = (k + 0.5) * dz - cz;
        const r = Math.sqrt(x * x + y * y + z * z);

        let energyDensity = 0;
        switch (massDistribution) {
          case 'spherical':
            energyDensity = -mass / (4 * Math.PI * Math.pow(Math.max(r, 0.05), 4));
            break;
          case 'toroidal':
            const torusR = 0.2;
            const tubeR = 0.08;
            const torusDist = Math.sqrt(Math.pow(Math.sqrt(x * x + y * y) - torusR, 2) + z * z);
            energyDensity = -mass / (4 * Math.PI * Math.pow(Math.max(torusDist - tubeR, 0.02), 4));
            break;
          case 'cylindrical':
            const cylR = Math.sqrt(x * x + y * y);
            energyDensity = -mass / (4 * Math.PI * Math.pow(Math.max(cylR, 0.05), 3) * (1 + Math.abs(z)));
            break;
          default:
            energyDensity = -mass * Math.exp(-r * r * 10);
        }

        scalars.push(energyDensity);
      }
    }
  }

  return { points, cells, scalars: { name: 'VacuumEnergyDensity', values: scalars } };
}

// Convert a single frame from FDTD animation frames to VTK format
export function fdtdFrameToVTK(
  frame: number[],
  dimensions: [number, number],
): SimulationData {
  return fdtdSnapshotToVTK(frame, dimensions);
}

// Convert real Casimir field_distribution data from backend to VTK format
export function casimirFieldToVTK(
  fieldDistribution: number[],
  dimensions: [number, number],
  zLayers: number,
): SimulationData {
  const [nx, ny] = dimensions;
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  const dx = 1.0 / nx;
  const dy = 1.0 / ny;
  const dz = 0.5 / zLayers;

  for (let k = 0; k <= zLayers; k++) {
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        points.push([i * dx, j * dy, k * dz]);
      }
    }
  }

  const pointsPerLayer = (nx + 1) * (ny + 1);

  for (let k = 0; k < zLayers; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const p0 = k * pointsPerLayer + j * (nx + 1) + i;
        cells.push([p0, p0 + 1, p0 + (nx + 1) + 1, p0 + (nx + 1)]);
        const fieldIdx = k * (nx * ny) + j * nx + i;
        scalars.push(fieldDistribution[fieldIdx] ?? 0);
      }
    }
  }

  return { points, cells, scalars: { name: 'CasimirField', values: scalars } };
}

// Utility function to convert FDTD 3D simulation data to VTK format
export function fdtdDataToVTK(
  gridSize: [number, number, number],
  spacing: number,
  fieldData: number[][][],
): SimulationData {
  const [nx, ny, nz] = gridSize;
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  const visualSpacing = 1.0 / Math.max(nx, ny, nz);

  for (let k = 0; k <= nz; k++) {
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        points.push([i * visualSpacing, j * visualSpacing, k * visualSpacing * 0.3]);
      }
    }
  }

  if (nz === 1) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const base = i + j * (nx + 1);
        cells.push([base, base + 1, base + (nx + 1) + 1, base + (nx + 1)]);
        scalars.push(fieldData[i]?.[j]?.[0] ?? 0);
      }
    }
  } else {
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const base = i + j * (nx + 1) + k * (nx + 1) * (ny + 1);
          cells.push([
            base, base + 1,
            base + (nx + 1) + 1, base + (nx + 1),
            base + (nx + 1) * (ny + 1), base + (nx + 1) * (ny + 1) + 1,
            base + (nx + 1) * (ny + 1) + (nx + 1) + 1, base + (nx + 1) * (ny + 1) + (nx + 1),
          ]);
          scalars.push(fieldData[i]?.[j]?.[k] ?? 0);
        }
      }
    }
  }

  return { points, cells, scalars: { name: 'E_field_magnitude', values: scalars } };
}
