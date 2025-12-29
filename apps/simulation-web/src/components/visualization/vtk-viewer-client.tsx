'use client';

// IMPORTANT: Import Geometry profile FIRST - this registers required render passes
import '@kitware/vtk.js/Rendering/Profiles/Geometry';

import { useEffect, useRef, useState } from 'react';
import vtkFullScreenRenderWindow from '@kitware/vtk.js/Rendering/Misc/FullScreenRenderWindow';
import vtkActor from '@kitware/vtk.js/Rendering/Core/Actor';
import vtkMapper from '@kitware/vtk.js/Rendering/Core/Mapper';
import vtkPolyData from '@kitware/vtk.js/Common/DataModel/PolyData';
import vtkPoints from '@kitware/vtk.js/Common/Core/Points';
import vtkCellArray from '@kitware/vtk.js/Common/Core/CellArray';
import vtkDataArray from '@kitware/vtk.js/Common/Core/DataArray';
import vtkColorTransferFunction from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction';

export interface SimulationData {
  points: number[][]; // [[x, y, z], ...]
  cells: number[][];  // [[p0, p1, p2, p3], ...] for quads
  scalars: {
    name: string;
    values: number[];
  };
  vectors?: {
    name: string;
    values: number[][];
  };
}

interface VTKViewerClientProps {
  data: SimulationData | null;
  colorMap?: 'coolToWarm' | 'rainbow' | 'grayscale' | 'plasma' | 'viridis';
  showScalarBar?: boolean;
  backgroundColor?: [number, number, number];
  className?: string;
}

export function VTKViewerClient({
  data,
  colorMap = 'coolToWarm',
  showScalarBar = true,
  backgroundColor = [0.1, 0.1, 0.15],
  className = '',
}: VTKViewerClientProps) {
  const vtkContainerRef = useRef<HTMLDivElement>(null);
  const context = useRef<any>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize VTK renderer
  useEffect(() => {
    if (!vtkContainerRef.current) return;

    try {
      const fullScreenRenderer = vtkFullScreenRenderWindow.newInstance({
        container: vtkContainerRef.current,
        background: backgroundColor,
      });

      const renderer = fullScreenRenderer.getRenderer();
      const renderWindow = fullScreenRenderer.getRenderWindow();

      context.current = {
        fullScreenRenderer,
        renderer,
        renderWindow,
      };
    } catch (err) {
      console.error('VTK initialization error:', err);
      setError('Failed to initialize 3D visualization. WebGL may not be available.');
    }

    return () => {
      if (context.current) {
        try {
          context.current.fullScreenRenderer.delete();
        } catch (e) {
          console.error('Error cleaning up VTK:', e);
        }
        context.current = null;
      }
    };
  }, [backgroundColor]);

  // Update visualization when data changes
  useEffect(() => {
    if (!context.current || !data) return;

    try {
      const { renderer, renderWindow } = context.current;

      // Validate data
      if (!data.points?.length || !data.cells?.length) {
        console.warn('VTK: Invalid data - no points or cells');
        return;
      }

      // Clear existing actors
      renderer.removeAllActors();

      // Create points
      const points = vtkPoints.newInstance();
      for (const [x, y, z] of data.points) {
        points.insertNextPoint(x, y, z);
      }

      // Create cells (quads or triangles)
      const cells = vtkCellArray.newInstance();
      for (const cell of data.cells) {
        cells.insertNextCell(cell);
      }

      // Create polydata
      const polyData = vtkPolyData.newInstance();
      polyData.setPoints(points);
      polyData.setPolys(cells);

      // Add scalar data
      if (data.scalars?.values?.length) {
        const scalars = vtkDataArray.newInstance({
          name: data.scalars.name,
          values: new Float32Array(data.scalars.values),
          numberOfComponents: 1,
        });
        polyData.getCellData().setScalars(scalars);
      }

      // Create mapper
      const mapper = vtkMapper.newInstance();
      mapper.setInputData(polyData);

      // Set up color mapping
      if (data.scalars?.values?.length) {
        const lut = vtkColorTransferFunction.newInstance();
        const minVal = Math.min(...data.scalars.values);
        const maxVal = Math.max(...data.scalars.values);
        const range = [minVal, maxVal === minVal ? minVal + 1 : maxVal];

        switch (colorMap) {
          case 'coolToWarm':
            lut.addRGBPoint(range[0], 0.231, 0.298, 0.753);
            lut.addRGBPoint((range[0] + range[1]) / 2, 0.865, 0.865, 0.865);
            lut.addRGBPoint(range[1], 0.706, 0.016, 0.150);
            break;
          case 'rainbow':
            lut.addRGBPoint(range[0], 0, 0, 1);
            lut.addRGBPoint(range[0] + (range[1] - range[0]) * 0.25, 0, 1, 1);
            lut.addRGBPoint(range[0] + (range[1] - range[0]) * 0.5, 0, 1, 0);
            lut.addRGBPoint(range[0] + (range[1] - range[0]) * 0.75, 1, 1, 0);
            lut.addRGBPoint(range[1], 1, 0, 0);
            break;
          case 'plasma':
            lut.addRGBPoint(range[0], 0.050, 0.030, 0.528);
            lut.addRGBPoint(range[0] + (range[1] - range[0]) * 0.25, 0.417, 0.120, 0.659);
            lut.addRGBPoint(range[0] + (range[1] - range[0]) * 0.5, 0.798, 0.280, 0.470);
            lut.addRGBPoint(range[0] + (range[1] - range[0]) * 0.75, 0.973, 0.580, 0.254);
            lut.addRGBPoint(range[1], 0.940, 0.975, 0.131);
            break;
          case 'viridis':
            lut.addRGBPoint(range[0], 0.267, 0.005, 0.329);
            lut.addRGBPoint(range[0] + (range[1] - range[0]) * 0.25, 0.282, 0.140, 0.458);
            lut.addRGBPoint(range[0] + (range[1] - range[0]) * 0.5, 0.127, 0.566, 0.551);
            lut.addRGBPoint(range[0] + (range[1] - range[0]) * 0.75, 0.369, 0.789, 0.383);
            lut.addRGBPoint(range[1], 0.993, 0.906, 0.144);
            break;
          case 'grayscale':
          default:
            lut.addRGBPoint(range[0], 0, 0, 0);
            lut.addRGBPoint(range[1], 1, 1, 1);
        }

        mapper.setLookupTable(lut);
        mapper.setScalarRange(range[0], range[1]);
        mapper.setScalarModeToUseCellData();
        mapper.setColorModeToMapScalars();
      }

      // Create actor
      const actor = vtkActor.newInstance();
      actor.setMapper(mapper);
      renderer.addActor(actor);

      // Reset camera and adjust for better 3D view
      renderer.resetCamera();

      // Get active camera and set a better viewing angle
      const camera = renderer.getActiveCamera();
      if (camera) {
        camera.elevation(20);
        camera.azimuth(30);
        renderer.resetCameraClippingRange();
      }

      renderWindow.render();
    } catch (err) {
      console.error('VTK visualization error:', err);
      setError('Failed to render 3D visualization');
    }
  }, [data, colorMap]);

  if (error) {
    return (
      <div className={`flex items-center justify-center bg-muted rounded-lg ${className}`}>
        <p className="text-destructive">{error}</p>
      </div>
    );
  }

  return (
    <div
      ref={vtkContainerRef}
      className={`relative overflow-hidden rounded-lg ${className}`}
      style={{ minHeight: '400px' }}
    />
  );
}
