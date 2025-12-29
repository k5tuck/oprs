import dynamic from 'next/dynamic';

// Loading component
function LoadingPlaceholder() {
  return (
    <div className="h-full w-full flex items-center justify-center bg-muted/50">
      <div className="flex flex-col items-center gap-2">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">Loading visualization...</p>
      </div>
    </div>
  );
}

// VTK Viewer that fetches data from experiment ID (for main page)
export const VTKViewer = dynamic(
  () => import('./VTKViewer').then((mod) => ({ default: mod.VTKViewer })),
  { ssr: false, loading: LoadingPlaceholder }
);

// VTK Data Viewer that accepts raw simulation data (for visualize page)
export const VTKDataViewer = dynamic(
  () => import('./vtk-viewer-wrapper').then((mod) => ({ default: mod.VTKViewerWrapper })),
  { ssr: false, loading: LoadingPlaceholder }
);
export type { SimulationData } from './vtk-viewer-client';

// Volume rendering VTK Viewer (for vacuum energy density volumes)
export const VolumeViewer = dynamic(
  () => import('./VolumeViewer').then((mod) => ({ default: mod.VolumeViewer })),
  { ssr: false, loading: LoadingPlaceholder }
);

// 2D Heat Map visualization
export const HeatMap2D = dynamic(
  () => import('./HeatMap2D').then((mod) => ({ default: mod.HeatMap2D })),
  { ssr: false, loading: LoadingPlaceholder }
);

// Geodesic visualization with React Three Fiber
export const GeodesicViz = dynamic(
  () => import('./GeodesicViz').then((mod) => ({ default: mod.GeodesicViz })),
  { ssr: false, loading: LoadingPlaceholder }
);

// VTK data conversion utilities
export {
  casimirDataToVTK,
  casimirFieldToVTK,
  fdtdSnapshotToVTK,
  fdtdFrameToVTK,
  fdtdDataToVTK,
  fdtdWaveToVTK,
  vacuumFieldToVTK,
} from './vtk-converters';

export type {
  CasimirGeometry,
  CasimirVTKParams,
  FDTDWaveParams,
  VacuumFieldVTKParams,
} from './vtk-converters';
