'use client';

import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Atom, Zap, Box, Circle, Hexagon, Triangle } from 'lucide-react';

const geometries = [
  { icon: Box, name: 'Parallel Plates', desc: 'Classic Casimir configuration' },
  { icon: Circle, name: 'Sphere-Plate', desc: 'Proximity force approximation' },
  { icon: Hexagon, name: 'Cylindrical', desc: 'Mode summation technique' },
  { icon: Triangle, name: 'Wedge', desc: 'Angular geometry effects' },
];

const materials = [
  { name: 'Perfect Conductor', temp: 'Ideal', range: '1pm - 1mm' },
  { name: 'Gold (Drude)', temp: '0K - 300K+', range: '10nm - 10μm' },
  { name: 'Aluminum', temp: '0K - 300K+', range: '10nm - 10μm' },
  { name: 'Custom Dielectric', temp: 'Any', range: 'Any' },
];

export function Simulations() {
  return (
    <section id="simulations" className="py-24 relative">
      <div className="container mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4">
            <span className="bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
              Physics Simulations
            </span>
          </h2>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            From quantum vacuum fluctuations to electromagnetic field dynamics.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Casimir Simulation Card */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
          >
            <Card className="h-full bg-gradient-to-br from-blue-950/50 to-violet-950/50 border-blue-500/20">
              <CardHeader>
                <div className="flex items-center gap-4 mb-2">
                  <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center">
                    <Atom className="w-7 h-7 text-white" />
                  </div>
                  <div>
                    <CardTitle className="text-2xl">Casimir Effect</CardTitle>
                    <p className="text-muted-foreground">Quantum vacuum forces</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h4 className="font-semibold mb-3 text-blue-400">
                    Supported Geometries
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    {geometries.map(({ icon: Icon, name, desc }) => (
                      <div
                        key={name}
                        className="flex items-start gap-3 p-3 rounded-lg bg-background/30 border border-border/50"
                      >
                        <Icon className="w-5 h-5 text-blue-400 mt-0.5" />
                        <div>
                          <p className="font-medium text-sm">{name}</p>
                          <p className="text-xs text-muted-foreground">{desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold mb-3 text-blue-400">
                    Material Models
                  </h4>
                  <div className="space-y-2">
                    {materials.map((mat) => (
                      <div
                        key={mat.name}
                        className="flex justify-between items-center p-2 rounded bg-background/20"
                      >
                        <span className="text-sm">{mat.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {mat.range}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* FDTD Simulation Card */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
          >
            <Card className="h-full bg-gradient-to-br from-orange-950/50 to-yellow-950/50 border-orange-500/20">
              <CardHeader>
                <div className="flex items-center gap-4 mb-2">
                  <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-orange-600 to-yellow-600 flex items-center justify-center">
                    <Zap className="w-7 h-7 text-white" />
                  </div>
                  <div>
                    <CardTitle className="text-2xl">FDTD Analysis</CardTitle>
                    <p className="text-muted-foreground">
                      Electromagnetic field simulation
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h4 className="font-semibold mb-3 text-orange-400">
                    Capabilities
                  </h4>
                  <ul className="space-y-2">
                    {[
                      '1D, 2D, and 3D simulations',
                      'Yee algorithm Maxwell solver',
                      'PEC, PMC, ABC, Periodic boundaries',
                      'Gaussian pulse & plane wave sources',
                      'Configurable grid resolution (1-100nm)',
                      'Real-time field visualization',
                    ].map((cap) => (
                      <li
                        key={cap}
                        className="flex items-center gap-2 text-sm text-muted-foreground"
                      >
                        <div className="w-1.5 h-1.5 rounded-full bg-orange-400" />
                        {cap}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="font-semibold mb-3 text-orange-400">
                    Output Analysis
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      'E-field magnitude',
                      'EM energy density',
                      'Field time history',
                      'Frequency response',
                    ].map((output) => (
                      <div
                        key={output}
                        className="p-2 rounded bg-background/20 text-sm text-center"
                      >
                        {output}
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
