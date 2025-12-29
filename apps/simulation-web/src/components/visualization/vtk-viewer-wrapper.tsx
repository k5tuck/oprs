'use client';

import dynamic from 'next/dynamic';

// Re-export types
export type { SimulationData } from './vtk-viewer-client';

// Dynamically import the VTK viewer with SSR disabled
const VTKViewerClient = dynamic(
  () => import('./vtk-viewer-client').then((mod) => mod.VTKViewerClient),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center bg-muted rounded-lg h-[400px]">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-muted-foreground">Loading 3D viewer...</p>
        </div>
      </div>
    ),
  }
);

interface VTKViewerWrapperProps {
  data: any;
  colorMap?: 'coolToWarm' | 'rainbow' | 'grayscale' | 'plasma' | 'viridis';
  showScalarBar?: boolean;
  backgroundColor?: [number, number, number];
  className?: string;
}

export function VTKViewerWrapper(props: VTKViewerWrapperProps) {
  return <VTKViewerClient {...props} />;
}
