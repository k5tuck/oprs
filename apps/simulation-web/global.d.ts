/* eslint-disable @typescript-eslint/no-explicit-any */
// React Three Fiber JSX type declarations
// This file extends JSX IntrinsicElements to support @react-three/fiber components

import '@react-three/fiber';

declare global {
  namespace JSX {
    interface IntrinsicElements {
      mesh: any;
      sphereGeometry: any;
      boxGeometry: any;
      planeGeometry: any;
      meshStandardMaterial: any;
      meshBasicMaterial: any;
      lineBasicMaterial: any;
      pointLight: any;
      ambientLight: any;
      gridHelper: any;
      bufferGeometry: any;
      line: any;
      group: any;
      primitive: any;
      color: any;
    }
  }
}

export {};
