'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

interface VtkJsScene {
  version: string;
  datasets: VtkJsDataset[];
  camera: {
    position: [number, number, number];
    focalPoint: [number, number, number];
    viewUp: [number, number, number];
  };
  colormap: {
    name: string;
    points: Array<{ x: number; rgb: [number, number, number] }>;
  };
}

interface VtkJsDataset {
  type: 'vtkImageData' | 'vtkPolyData';
  name: string;
  dimensions?: [number, number, number];
  origin?: [number, number, number];
  spacing?: [number, number, number];
  points?: number[];
  lines?: number[];
  pointData: {
    arrays: Array<{
      name: string;
      numberOfComponents: number;
      dataType: string;
      values: number[];
      range: [number, number];
    }>;
  };
}

interface VolumeViewerProps {
  experimentId: string | null;
  sceneData?: VtkJsScene;
  onDataLoad?: (scene: VtkJsScene) => void;
}

export function VolumeViewer({ experimentId, sceneData, onDataLoad }: VolumeViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vtkContext, setVtkContext] = useState<{
    renderWindow: unknown;
    renderer: unknown;
    interactor: unknown;
  } | null>(null);

  // Generate demo scene data for visualization
  const generateDemoScene = useCallback((): VtkJsScene => {
    const nx = 32, ny = 32, nz = 32;
    const values: number[] = [];
    let minVal = Infinity, maxVal = -Infinity;

    // Generate Casimir-like vacuum energy field
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const x = (i - nx / 2) / (nx / 2);
          const y = (j - ny / 2) / (ny / 2);
          const z = (k - nz / 2) / (nz / 2);

          // Casimir-like suppression near z=0 plane
          const zDistance = Math.abs(z);
          const radialDistance = Math.sqrt(x * x + y * y);

          // Energy density (negative in Casimir region)
          let value = 0;
          if (zDistance < 0.3 && radialDistance < 0.8) {
            value = -1 / Math.pow(Math.max(zDistance, 0.05), 4) * 0.001;
          } else {
            value = 0.1 * Math.exp(-radialDistance * 2);
          }

          values.push(value);
          minVal = Math.min(minVal, value);
          maxVal = Math.max(maxVal, value);
        }
      }
    }

    return {
      version: '1.0',
      datasets: [{
        type: 'vtkImageData',
        name: 'vacuum_energy',
        dimensions: [nx, ny, nz],
        origin: [-1, -1, -1],
        spacing: [2 / nx, 2 / ny, 2 / nz],
        pointData: {
          arrays: [{
            name: 'energy_density',
            numberOfComponents: 1,
            dataType: 'Float64Array',
            values,
            range: [minVal, maxVal],
          }],
        },
      }],
      camera: {
        position: [3, 3, 3],
        focalPoint: [0, 0, 0],
        viewUp: [0, 0, 1],
      },
      colormap: {
        name: 'diverging',
        points: [
          { x: 0, rgb: [0, 0, 1] },
          { x: 0.5, rgb: [1, 1, 1] },
          { x: 1, rgb: [1, 0, 0] },
        ],
      },
    };
  }, []);

  // Initialize VTK.js scene
  useEffect(() => {
    if (!containerRef.current) return;

    let cleanup: (() => void) | undefined;

    const initVTK = async () => {
      setIsLoading(true);
      setError(null);

      try {
        // Dynamic import of VTK.js
        const vtkFullScreenRenderWindow = (await import('@kitware/vtk.js/Rendering/Misc/FullScreenRenderWindow')).default;
        const vtkImageData = (await import('@kitware/vtk.js/Common/DataModel/ImageData')).default;
        const vtkDataArray = (await import('@kitware/vtk.js/Common/Core/DataArray')).default;
        const vtkVolume = (await import('@kitware/vtk.js/Rendering/Core/Volume')).default;
        const vtkVolumeMapper = (await import('@kitware/vtk.js/Rendering/Core/VolumeMapper')).default;
        const vtkColorTransferFunction = (await import('@kitware/vtk.js/Rendering/Core/ColorTransferFunction')).default;
        const vtkPiecewiseFunction = (await import('@kitware/vtk.js/Common/DataModel/PiecewiseFunction')).default;

        // Create render window
        const fullScreenRenderer = vtkFullScreenRenderWindow.newInstance({
          container: containerRef.current!,
          background: [0.1, 0.1, 0.15],
        });

        const renderer = fullScreenRenderer.getRenderer();
        const renderWindow = fullScreenRenderer.getRenderWindow();

        // Get scene data
        const scene = sceneData || generateDemoScene();
        if (onDataLoad && !sceneData) {
          onDataLoad(scene);
        }

        // Process image data
        const dataset = scene.datasets[0];
        if (dataset.type === 'vtkImageData' && dataset.dimensions) {
          const imageData = vtkImageData.newInstance();
          imageData.setDimensions(dataset.dimensions);
          imageData.setOrigin(dataset.origin || [0, 0, 0]);
          imageData.setSpacing(dataset.spacing || [1, 1, 1]);

          // Create data array
          const scalars = vtkDataArray.newInstance({
            numberOfComponents: 1,
            values: Float64Array.from(dataset.pointData.arrays[0].values),
            name: dataset.pointData.arrays[0].name,
          });
          imageData.getPointData().setScalars(scalars);

          // Create volume mapper
          const mapper = vtkVolumeMapper.newInstance();
          mapper.setInputData(imageData);
          mapper.setSampleDistance(0.5);

          // Create color transfer function
          const ctfun = vtkColorTransferFunction.newInstance();
          const [minVal, maxVal] = dataset.pointData.arrays[0].range;
          const midVal = (minVal + maxVal) / 2;

          // Diverging colormap: blue -> white -> red
          ctfun.addRGBPoint(minVal, 0, 0, 1);
          ctfun.addRGBPoint(midVal, 1, 1, 1);
          ctfun.addRGBPoint(maxVal, 1, 0, 0);

          // Create opacity transfer function
          const ofun = vtkPiecewiseFunction.newInstance();
          ofun.addPoint(minVal, 0.3);
          ofun.addPoint(midVal * 0.9, 0.0);
          ofun.addPoint(midVal * 1.1, 0.0);
          ofun.addPoint(maxVal, 0.3);

          // Create volume actor
          const volume = vtkVolume.newInstance();
          volume.setMapper(mapper);
          volume.getProperty().setRGBTransferFunction(0, ctfun);
          volume.getProperty().setScalarOpacity(0, ofun);
          volume.getProperty().setInterpolationTypeToLinear();

          // Add to renderer
          renderer.addVolume(volume);
        }

        // Set camera
        const camera = renderer.getActiveCamera();
        camera.setPosition(...scene.camera.position);
        camera.setFocalPoint(...scene.camera.focalPoint);
        camera.setViewUp(...scene.camera.viewUp);
        renderer.resetCameraClippingRange();

        // Store context for cleanup
        setVtkContext({
          renderWindow,
          renderer,
          interactor: fullScreenRenderer.getInteractor(),
        });

        renderWindow.render();

        cleanup = () => {
          fullScreenRenderer.delete();
        };
      } catch (err) {
        console.error('VTK.js initialization error:', err);
        setError(err instanceof Error ? err.message : 'Failed to initialize VTK.js');
      } finally {
        setIsLoading(false);
      }
    };

    initVTK();

    return () => {
      cleanup?.();
    };
  }, [experimentId, sceneData, generateDemoScene, onDataLoad]);

  if (error) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-black text-white">
        <div className="text-center">
          <p className="text-red-400">Error: {error}</p>
          <p className="mt-2 text-sm text-gray-400">
            VTK.js visualization failed to load
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="vtk-container h-full w-full relative">
      {isLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/50">
          <div className="text-center text-white">
            <div className="mb-2 h-8 w-8 animate-spin rounded-full border-2 border-white border-t-transparent mx-auto" />
            <p>Loading VTK.js...</p>
          </div>
        </div>
      )}
      <div ref={containerRef} className="h-full w-full" />

      {/* Legend */}
      <div className="absolute bottom-4 left-4 rounded bg-black/70 p-3 text-xs text-white">
        <div className="mb-2 font-semibold">Energy Density</div>
        <div className="flex items-center gap-2">
          <div className="h-3 w-24 rounded" style={{
            background: 'linear-gradient(to right, blue, white, red)'
          }} />
        </div>
        <div className="mt-1 flex justify-between text-[10px]">
          <span>Suppressed</span>
          <span>Neutral</span>
          <span>Enhanced</span>
        </div>
      </div>
    </div>
  );
}
