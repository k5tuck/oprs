'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { motion } from 'framer-motion';
import {
  Atom,
  Zap,
  Brain,
  Database,
  BarChart3,
  BookOpen,
  Cpu,
  GitBranch,
} from 'lucide-react';

const features = [
  {
    icon: Atom,
    title: 'Casimir Effect Simulations',
    description:
      'Calculate quantum vacuum forces between surfaces with multiple geometries including parallel plates, spheres, cylinders, and custom shapes.',
    gradient: 'from-blue-500 to-cyan-500',
  },
  {
    icon: Zap,
    title: 'FDTD Electromagnetic Analysis',
    description:
      'Full 3D finite-difference time-domain simulations with configurable boundary conditions, sources, and material properties.',
    gradient: 'from-yellow-500 to-orange-500',
  },
  {
    icon: Brain,
    title: 'AI Research Agents',
    description:
      'Multi-agent AI system powered by Claude to analyze papers, detect contradictions, and synthesize research insights.',
    gradient: 'from-violet-500 to-purple-500',
  },
  {
    icon: Database,
    title: 'Knowledge Graph',
    description:
      'Neo4j-powered knowledge graph to map relationships between concepts, papers, and experimental results.',
    gradient: 'from-green-500 to-emerald-500',
  },
  {
    icon: BarChart3,
    title: 'Interactive Visualizations',
    description:
      'Real-time charts and 3D visualizations for simulation results, field distributions, and research metrics.',
    gradient: 'from-pink-500 to-rose-500',
  },
  {
    icon: BookOpen,
    title: 'Equation Library',
    description:
      'Comprehensive equation database with LaTeX rendering, variable definitions, and domain categorization.',
    gradient: 'from-indigo-500 to-blue-500',
  },
  {
    icon: Cpu,
    title: 'High-Performance Rust Engine',
    description:
      'Physics calculations powered by optimized Rust libraries for maximum accuracy and performance.',
    gradient: 'from-red-500 to-orange-500',
  },
  {
    icon: GitBranch,
    title: 'Research Collaboration',
    description:
      'Project-based organization with team collaboration, version history, and research tracking.',
    gradient: 'from-teal-500 to-cyan-500',
  },
];

export function Features() {
  return (
    <section id="features" className="py-24 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-background via-muted/30 to-background" />
      <div className="container mx-auto px-4 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4">
            <span className="bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">
              Powerful Features
            </span>
          </h2>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            Everything you need to conduct cutting-edge physics research in one
            integrated platform.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1 }}
            >
              <Card className="h-full hover:shadow-lg transition-all duration-300 hover:-translate-y-1 bg-card/50 backdrop-blur border-border/50">
                <CardHeader>
                  <div
                    className={`w-12 h-12 rounded-lg bg-gradient-to-br ${feature.gradient} flex items-center justify-center mb-4`}
                  >
                    <feature.icon className="w-6 h-6 text-white" />
                  </div>
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-muted-foreground">
                    {feature.description}
                  </CardDescription>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
