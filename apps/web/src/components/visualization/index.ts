export {
  VTKViewer,
  casimirDataToVTK,
  fdtdDataToVTK,
  fdtdWaveToVTK,
  // Real backend data conversion functions
  fdtdSnapshotToVTK,
  fdtdFrameToVTK,
  casimirFieldToVTK,
} from './vtk-viewer';
export type { SimulationData, FDTDWaveParams, CasimirGeometry, CasimirVTKParams } from './vtk-viewer';
