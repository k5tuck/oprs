'use client';

import { useState, useEffect } from 'react';
import { VTKViewerWrapper } from './vtk-viewer-wrapper';

interface VTKViewerProps {
  experimentId?: string | null;
  className?: string;
}

export function VTKViewer({ experimentId, className }: VTKViewerProps) {
  const [data, setData] = useState<unknown | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!experimentId) {
      setData(null);
      return;
    }

    const fetchExperimentData = async () => {
      setLoading(true);
      setError(null);
      try {
        // Fetch experiment visualization data from API
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
        const response = await fetch(`${apiUrl}/api/v1/vacuum-simulations/experiments/${experimentId}/visualization`);

        if (!response.ok) {
          throw new Error('Failed to load experiment visualization data');
        }

        const result = await response.json();
        if (result.success && result.data) {
          setData(result.data);
        } else {
          throw new Error(result.error?.message || 'Failed to load data');
        }
      } catch (err) {
        console.error('Failed to fetch experiment data:', err);
        setError(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        setLoading(false);
      }
    };

    fetchExperimentData();
  }, [experimentId]);

  if (!experimentId) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-gray-900 text-gray-400 rounded-lg">
        <svg
          className="w-16 h-16 mb-4 opacity-50"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
          />
        </svg>
        <p className="text-center">Select an experiment to visualize</p>
        <p className="text-sm mt-2 opacity-70">Run a simulation or load a saved experiment</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-gray-900 rounded-lg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
        <p className="text-gray-400 mt-4">Loading visualization...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-gray-900 text-red-400 rounded-lg">
        <svg
          className="w-12 h-12 mb-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
          />
        </svg>
        <p className="text-center">{error}</p>
        <button
          className="mt-4 px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-sm"
          onClick={() => setError(null)}
        >
          Dismiss
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-gray-900 text-gray-400 rounded-lg">
        <p>No visualization data available</p>
      </div>
    );
  }

  return (
    <VTKViewerWrapper
      data={data}
      colorMap="coolToWarm"
      showScalarBar={true}
      backgroundColor={[0.1, 0.1, 0.15]}
      className={className}
    />
  );
}
