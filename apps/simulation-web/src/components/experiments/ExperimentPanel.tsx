'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

interface ExperimentConfig {
  id: string;
  name: string;
  description: string;
  type: 'static_casimir' | 'dynamic_casimir' | 'asymmetric_gradient' | 'warp_energy' | 'gravity_correlation';
  parameters: ExperimentParameter[];
  status: 'ready' | 'running' | 'completed' | 'error';
}

interface ExperimentParameter {
  name: string;
  label: string;
  type: 'number' | 'select' | 'boolean';
  value: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
  unit?: string;
}

interface ExperimentPanelProps {
  onExperimentSelect: (id: string | null) => void;
}

const DEFAULT_EXPERIMENTS: ExperimentConfig[] = [
  {
    id: 'static_casimir_mapping',
    name: 'Static Casimir Cavity Mapping',
    description: 'Map vacuum energy density distribution for various cavity geometries',
    type: 'static_casimir',
    parameters: [
      { name: 'separation', label: 'Plate Separation', type: 'number', value: 100, min: 10, max: 1000, step: 10, unit: 'nm' },
      { name: 'geometry', label: 'Geometry', type: 'select', value: 'parallel_plates', options: [
        { value: 'parallel_plates', label: 'Parallel Plates' },
        { value: 'spherical', label: 'Spherical Cavity' },
        { value: 'cylindrical', label: 'Cylindrical Cavity' },
        { value: 'toroidal', label: 'Toroidal Cavity' },
      ]},
      { name: 'resolution', label: 'Grid Resolution', type: 'number', value: 32, min: 8, max: 128, step: 8 },
    ],
    status: 'ready',
  },
  {
    id: 'dynamic_casimir_photons',
    name: 'Dynamic Casimir Photon Production',
    description: 'Simulate photon production rates for oscillating boundaries',
    type: 'dynamic_casimir',
    parameters: [
      { name: 'frequency', label: 'Oscillation Frequency', type: 'number', value: 10.3, min: 1, max: 20, step: 0.1, unit: 'GHz' },
      { name: 'amplitude', label: 'Amplitude', type: 'number', value: 0.1, min: 0.01, max: 1, step: 0.01, unit: 'nm' },
      { name: 'q_factor', label: 'Cavity Q Factor', type: 'number', value: 10000, min: 1000, max: 100000, step: 1000 },
      { name: 'duration', label: 'Simulation Duration', type: 'number', value: 100, min: 10, max: 1000, step: 10, unit: 'ns' },
    ],
    status: 'ready',
  },
  {
    id: 'asymmetric_gradient',
    name: 'Asymmetric Vacuum Gradient',
    description: 'Explore configurations producing net directional vacuum gradients',
    type: 'asymmetric_gradient',
    parameters: [
      { name: 'asymmetry', label: 'Cavity Asymmetry', type: 'number', value: 0.2, min: 0, max: 1, step: 0.05 },
      { name: 'material', label: 'Cavity Material', type: 'select', value: 'gold', options: [
        { value: 'gold', label: 'Gold' },
        { value: 'aluminum', label: 'Aluminum' },
        { value: 'copper', label: 'Copper' },
        { value: 'superconductor', label: 'Superconductor' },
      ]},
      { name: 'temperature', label: 'Temperature', type: 'number', value: 4, min: 0.1, max: 300, step: 0.1, unit: 'K' },
    ],
    status: 'ready',
  },
  {
    id: 'warp_energy_requirements',
    name: 'Warp Bubble Energy Requirements',
    description: 'Calculate energy requirements for various warp bubble configurations',
    type: 'warp_energy',
    parameters: [
      { name: 'bubble_radius', label: 'Bubble Radius', type: 'number', value: 10, min: 1, max: 100, step: 1, unit: 'm' },
      { name: 'wall_thickness', label: 'Wall Thickness', type: 'number', value: 1, min: 0.1, max: 10, step: 0.1, unit: 'm' },
      { name: 'velocity', label: 'Target Velocity', type: 'number', value: 0.1, min: 0.01, max: 10, step: 0.01, unit: 'c' },
      { name: 'geometry', label: 'Bubble Geometry', type: 'select', value: 'spherical', options: [
        { value: 'spherical', label: 'Spherical (Alcubierre)' },
        { value: 'toroidal', label: 'Toroidal (White)' },
        { value: 'ellipsoidal', label: 'Ellipsoidal' },
      ]},
    ],
    status: 'ready',
  },
  {
    id: 'gravity_vacuum_correlation',
    name: 'Gravity-Vacuum Correlation Search',
    description: 'Predict measurable gravitational anomalies near Casimir cavities',
    type: 'gravity_correlation',
    parameters: [
      { name: 'cavity_scale', label: 'Cavity Scale', type: 'number', value: 100, min: 10, max: 1000, step: 10, unit: 'µm' },
      { name: 'array_size', label: 'Array Size', type: 'number', value: 100, min: 10, max: 1000, step: 10 },
      { name: 'precision', label: 'Measurement Precision', type: 'number', value: 1e-15, min: 1e-18, max: 1e-12, step: 1e-16, unit: 'g' },
    ],
    status: 'ready',
  },
];

export function ExperimentPanel({ onExperimentSelect }: ExperimentPanelProps) {
  const [experiments, setExperiments] = useState<ExperimentConfig[]>(DEFAULT_EXPERIMENTS);
  const [selectedExperiment, setSelectedExperiment] = useState<string | null>(null);
  const [expandedExperiment, setExpandedExperiment] = useState<string | null>(null);

  const handleSelectExperiment = (id: string) => {
    setSelectedExperiment(id);
    setExpandedExperiment(id);
    onExperimentSelect(id);
  };

  const handleParameterChange = (experimentId: string, paramName: string, value: number | string | boolean) => {
    setExperiments((prev) =>
      prev.map((exp) => {
        if (exp.id !== experimentId) return exp;
        return {
          ...exp,
          parameters: exp.parameters.map((param) => {
            if (param.name !== paramName) return param;
            return { ...param, value };
          }),
        };
      })
    );
  };

  const handleRunExperiment = async (experimentId: string) => {
    setExperiments((prev) =>
      prev.map((exp) =>
        exp.id === experimentId ? { ...exp, status: 'running' } : exp
      )
    );

    // Simulate running the experiment
    await new Promise((resolve) => setTimeout(resolve, 2000));

    setExperiments((prev) =>
      prev.map((exp) =>
        exp.id === experimentId ? { ...exp, status: 'completed' } : exp
      )
    );
  };

  return (
    <div className="rounded-lg border bg-card">
      <div className="border-b p-4">
        <h2 className="text-lg font-semibold">Experiments</h2>
        <p className="text-sm text-muted-foreground">
          Configure and run vacuum energy experiments
        </p>
      </div>

      <div className="divide-y">
        {experiments.map((experiment) => (
          <div key={experiment.id} className="p-4">
            <button
              onClick={() => handleSelectExperiment(experiment.id)}
              className={cn(
                'w-full text-left transition-colors',
                selectedExperiment === experiment.id && 'text-primary'
              )}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-medium">{experiment.name}</h3>
                <StatusBadge status={experiment.status} />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {experiment.description}
              </p>
            </button>

            {expandedExperiment === experiment.id && (
              <div className="mt-4 space-y-4 border-t pt-4">
                {experiment.parameters.map((param) => (
                  <div key={param.name} className="space-y-1">
                    <label className="text-sm font-medium">
                      {param.label}
                      {param.unit && (
                        <span className="ml-1 text-muted-foreground">
                          ({param.unit})
                        </span>
                      )}
                    </label>

                    {param.type === 'number' && (
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={param.min}
                          max={param.max}
                          step={param.step}
                          value={param.value as number}
                          onChange={(e) =>
                            handleParameterChange(
                              experiment.id,
                              param.name,
                              parseFloat(e.target.value)
                            )
                          }
                          className="flex-1"
                        />
                        <input
                          type="number"
                          min={param.min}
                          max={param.max}
                          step={param.step}
                          value={param.value as number}
                          onChange={(e) =>
                            handleParameterChange(
                              experiment.id,
                              param.name,
                              parseFloat(e.target.value)
                            )
                          }
                          className="w-20 rounded border bg-background px-2 py-1 text-sm"
                        />
                      </div>
                    )}

                    {param.type === 'select' && (
                      <select
                        value={param.value as string}
                        onChange={(e) =>
                          handleParameterChange(
                            experiment.id,
                            param.name,
                            e.target.value
                          )
                        }
                        className="w-full rounded border bg-background px-2 py-1 text-sm"
                      >
                        {param.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}

                    {param.type === 'boolean' && (
                      <input
                        type="checkbox"
                        checked={param.value as boolean}
                        onChange={(e) =>
                          handleParameterChange(
                            experiment.id,
                            param.name,
                            e.target.checked
                          )
                        }
                        className="h-4 w-4"
                      />
                    )}
                  </div>
                ))}

                <button
                  onClick={() => handleRunExperiment(experiment.id)}
                  disabled={experiment.status === 'running'}
                  className={cn(
                    'w-full rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90',
                    experiment.status === 'running' && 'cursor-not-allowed opacity-50'
                  )}
                >
                  {experiment.status === 'running' ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Running...
                    </span>
                  ) : (
                    'Run Experiment'
                  )}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: ExperimentConfig['status'] }) {
  const colors = {
    ready: 'bg-gray-500',
    running: 'bg-yellow-500',
    completed: 'bg-green-500',
    error: 'bg-red-500',
  };

  return (
    <span
      className={cn(
        'inline-flex h-2 w-2 rounded-full',
        colors[status]
      )}
    />
  );
}
