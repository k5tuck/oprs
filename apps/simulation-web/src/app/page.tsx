'use client';

import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { VTKViewer, HeatMap2D, GeodesicViz } from '@/components/visualization';
import { ExperimentPanel } from '@/components/experiments/ExperimentPanel';
import { ExternalLink, BookOpen, Brain, Lightbulb } from 'lucide-react';

export default function HomePage() {
  const [activeExperiment, setActiveExperiment] = useState<string | null>(null);

  return (
    <div className="container px-4 sm:px-6 py-4 sm:py-6">
      {/* Header with OPRS Link */}
      <div className="flex flex-col gap-4 mb-6 sm:mb-8 simulation-header">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">OPRS Simulation Lab</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-2 page-description">
            Physics simulations with OpenFOAM and ParaView visualization.
            Run experiments, analyze results, and explore vacuum energy propulsion concepts.
          </p>
        </div>
        <a
          href="https://app.binelek.io"
          target="_blank"
          rel="noopener noreferrer"
          className="self-start landscape-hide"
        >
          <Button variant="outline" size="default" className="gap-2">
            <Brain className="h-4 w-4" />
            <span className="hidden xs:inline">Open</span> OPRS Dashboard
            <ExternalLink className="h-4 w-4" />
          </Button>
        </a>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-3 landscape-grid-horizontal">
        {/* Left Panel - Experiment Controls */}
        <div className="lg:col-span-1">
          <ExperimentPanel onExperimentSelect={setActiveExperiment} />
        </div>

        {/* Right Panel - Visualization */}
        <div className="lg:col-span-2">
          <Tabs defaultValue="3d" className="w-full">
            <TabsList className="grid w-full grid-cols-3 text-xs sm:text-sm">
              <TabsTrigger value="3d">3D Vacuum Field</TabsTrigger>
              <TabsTrigger value="2d">2D Cross-Section</TabsTrigger>
              <TabsTrigger value="geodesic">Geodesics</TabsTrigger>
            </TabsList>

            <TabsContent value="3d" className="mt-4">
              <div className="rounded-lg border bg-card p-4 viz-panel">
                <h3 className="mb-4 font-semibold landscape-hide">3D Vacuum Energy Visualization</h3>
                <div className="h-[500px] w-full rounded-md border bg-black vtk-viewer-landscape simulation-viz-container">
                  <VTKViewer experimentId={activeExperiment} />
                </div>
                <p className="mt-2 text-sm text-muted-foreground landscape-hide">
                  Blue regions indicate suppressed vacuum (negative energy relative to ambient).
                  Red regions indicate enhanced vacuum (positive energy).
                </p>
              </div>
            </TabsContent>

            <TabsContent value="2d" className="mt-4">
              <div className="rounded-lg border bg-card p-4 viz-panel">
                <h3 className="mb-4 font-semibold landscape-hide">2D Cross-Section Heat Map</h3>
                <div className="h-[500px] w-full vtk-viewer-landscape simulation-viz-container">
                  <HeatMap2D experimentId={activeExperiment} />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="geodesic" className="mt-4">
              <div className="rounded-lg border bg-card p-4 viz-panel">
                <h3 className="mb-4 font-semibold landscape-hide">Geodesic Trajectories</h3>
                <div className="h-[500px] w-full rounded-md border vtk-viewer-landscape simulation-viz-container">
                  <GeodesicViz experimentId={activeExperiment} />
                </div>
                <p className="mt-2 text-sm text-muted-foreground landscape-hide">
                  Particle trajectories through curved spacetime induced by vacuum energy gradients.
                </p>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {/* Key Concepts Section */}
      <div className="mt-8 sm:mt-12 grid gap-4 sm:gap-6 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border bg-card p-6">
          <h3 className="font-semibold text-vacuum-suppressed">Casimir Effect</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Vacuum energy suppression between conducting plates.
            Energy density: &#961; = -(&#960;&sup2;&#8463;c)/(720a&#8308;)
          </p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <h3 className="font-semibold text-vacuum-enhanced">Dynamic Casimir</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Photon production from oscillating boundaries.
            Converts vacuum fluctuations to real photons.
          </p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <h3 className="font-semibold">Vacuum-Gravity Link</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Mass as vacuum deficit implies gravity emerges from
            vacuum energy gradients.
          </p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <h3 className="font-semibold">Warp Metrics</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Alcubierre-White configurations for spacetime manipulation
            using controlled vacuum states.
          </p>
        </div>
      </div>
    </div>
  );
}
