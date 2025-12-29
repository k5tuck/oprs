'use client';

import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  equations,
  type Equation,
  type CreateEquationData,
  type EquationDomain,
  type EquationVariable,
  type EquationConstant,
} from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  Plus,
  Search,
  Trash2,
  Edit,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  Copy,
  BookOpen,
  Beaker,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';

// LaTeX Symbol Categories
const SYMBOL_CATEGORIES = {
  'Greek Letters': {
    lowercase: [
      { symbol: '\\alpha', display: 'α' },
      { symbol: '\\beta', display: 'β' },
      { symbol: '\\gamma', display: 'γ' },
      { symbol: '\\delta', display: 'δ' },
      { symbol: '\\epsilon', display: 'ε' },
      { symbol: '\\zeta', display: 'ζ' },
      { symbol: '\\eta', display: 'η' },
      { symbol: '\\theta', display: 'θ' },
      { symbol: '\\iota', display: 'ι' },
      { symbol: '\\kappa', display: 'κ' },
      { symbol: '\\lambda', display: 'λ' },
      { symbol: '\\mu', display: 'μ' },
      { symbol: '\\nu', display: 'ν' },
      { symbol: '\\xi', display: 'ξ' },
      { symbol: '\\pi', display: 'π' },
      { symbol: '\\rho', display: 'ρ' },
      { symbol: '\\sigma', display: 'σ' },
      { symbol: '\\tau', display: 'τ' },
      { symbol: '\\upsilon', display: 'υ' },
      { symbol: '\\phi', display: 'φ' },
      { symbol: '\\chi', display: 'χ' },
      { symbol: '\\psi', display: 'ψ' },
      { symbol: '\\omega', display: 'ω' },
    ],
    uppercase: [
      { symbol: '\\Gamma', display: 'Γ' },
      { symbol: '\\Delta', display: 'Δ' },
      { symbol: '\\Theta', display: 'Θ' },
      { symbol: '\\Lambda', display: 'Λ' },
      { symbol: '\\Xi', display: 'Ξ' },
      { symbol: '\\Pi', display: 'Π' },
      { symbol: '\\Sigma', display: 'Σ' },
      { symbol: '\\Upsilon', display: 'Υ' },
      { symbol: '\\Phi', display: 'Φ' },
      { symbol: '\\Psi', display: 'Ψ' },
      { symbol: '\\Omega', display: 'Ω' },
    ],
  },
  'Operators': [
    { symbol: '+', display: '+' },
    { symbol: '-', display: '−' },
    { symbol: '\\times', display: '×' },
    { symbol: '\\div', display: '÷' },
    { symbol: '\\cdot', display: '·' },
    { symbol: '\\pm', display: '±' },
    { symbol: '\\mp', display: '∓' },
    { symbol: '=', display: '=' },
    { symbol: '\\neq', display: '≠' },
    { symbol: '\\approx', display: '≈' },
    { symbol: '\\equiv', display: '≡' },
    { symbol: '\\propto', display: '∝' },
    { symbol: '<', display: '<' },
    { symbol: '>', display: '>' },
    { symbol: '\\leq', display: '≤' },
    { symbol: '\\geq', display: '≥' },
    { symbol: '\\ll', display: '≪' },
    { symbol: '\\gg', display: '≫' },
  ],
  'Calculus': [
    { symbol: '\\frac{}{} ', display: 'a/b', description: 'Fraction' },
    { symbol: '\\partial', display: '∂' },
    { symbol: '\\nabla', display: '∇' },
    { symbol: '\\int', display: '∫' },
    { symbol: '\\oint', display: '∮' },
    { symbol: '\\iint', display: '∬' },
    { symbol: '\\iiint', display: '∭' },
    { symbol: '\\sum', display: 'Σ' },
    { symbol: '\\prod', display: '∏' },
    { symbol: '\\lim', display: 'lim' },
    { symbol: '\\infty', display: '∞' },
    { symbol: '\\mathrm{d}', display: 'd', description: 'Differential' },
  ],
  'Powers & Roots': [
    { symbol: '^{}', display: 'x^n', description: 'Superscript' },
    { symbol: '_{}', display: 'x_n', description: 'Subscript' },
    { symbol: '\\sqrt{}', display: '√', description: 'Square root' },
    { symbol: '\\sqrt[n]{}', display: 'ⁿ√', description: 'Nth root' },
    { symbol: '^{2}', display: '²' },
    { symbol: '^{3}', display: '³' },
    { symbol: '^{-1}', display: '⁻¹' },
    { symbol: '^{-2}', display: '⁻²' },
  ],
  'Vectors & Matrices': [
    { symbol: '\\vec{}', display: 'a⃗', description: 'Vector arrow' },
    { symbol: '\\mathbf{}', display: 'a', description: 'Bold vector' },
    { symbol: '\\hat{}', display: 'â', description: 'Unit vector' },
    { symbol: '\\dot{}', display: 'ȧ', description: 'Time derivative' },
    { symbol: '\\ddot{}', display: 'ä', description: '2nd derivative' },
    { symbol: '\\bar{}', display: 'ā', description: 'Bar/average' },
    { symbol: '\\begin{pmatrix}  \\end{pmatrix}', display: '(⋮)', description: 'Matrix' },
    { symbol: '\\begin{bmatrix}  \\end{bmatrix}', display: '[⋮]', description: 'Bracket matrix' },
  ],
  'Quantum Mechanics': [
    { symbol: '\\hbar', display: 'ℏ' },
    { symbol: '\\langle', display: '⟨' },
    { symbol: '\\rangle', display: '⟩' },
    { symbol: '|\\psi\\rangle', display: '|ψ⟩', description: 'Ket' },
    { symbol: '\\langle\\phi|', display: '⟨φ|', description: 'Bra' },
    { symbol: '\\langle\\phi|\\psi\\rangle', display: '⟨φ|ψ⟩', description: 'Inner product' },
    { symbol: '\\hat{H}', display: 'Ĥ', description: 'Hamiltonian' },
    { symbol: '\\hat{p}', display: 'p̂', description: 'Momentum operator' },
    { symbol: '\\hat{x}', display: 'x̂', description: 'Position operator' },
    { symbol: '\\dagger', display: '†', description: 'Hermitian conjugate' },
    { symbol: '\\otimes', display: '⊗', description: 'Tensor product' },
  ],
  'Physics Constants': [
    { symbol: 'c', display: 'c', description: 'Speed of light' },
    { symbol: 'G', display: 'G', description: 'Gravitational constant' },
    { symbol: 'k_B', display: 'kB', description: 'Boltzmann constant' },
    { symbol: 'e', display: 'e', description: 'Elementary charge' },
    { symbol: 'm_e', display: 'me', description: 'Electron mass' },
    { symbol: 'm_p', display: 'mp', description: 'Proton mass' },
    { symbol: '\\epsilon_0', display: 'ε₀', description: 'Vacuum permittivity' },
    { symbol: '\\mu_0', display: 'μ₀', description: 'Vacuum permeability' },
    { symbol: 'N_A', display: 'NA', description: 'Avogadro number' },
  ],
  'Brackets': [
    { symbol: '(', display: '(' },
    { symbol: ')', display: ')' },
    { symbol: '[', display: '[' },
    { symbol: ']', display: ']' },
    { symbol: '\\{', display: '{' },
    { symbol: '\\}', display: '}' },
    { symbol: '\\left( \\right)', display: '( )', description: 'Auto-size parens' },
    { symbol: '\\left[ \\right]', display: '[ ]', description: 'Auto-size brackets' },
    { symbol: '\\left\\{ \\right\\}', display: '{ }', description: 'Auto-size braces' },
  ],
  'Other Symbols': [
    { symbol: '\\forall', display: '∀' },
    { symbol: '\\exists', display: '∃' },
    { symbol: '\\in', display: '∈' },
    { symbol: '\\notin', display: '∉' },
    { symbol: '\\subset', display: '⊂' },
    { symbol: '\\supset', display: '⊃' },
    { symbol: '\\cup', display: '∪' },
    { symbol: '\\cap', display: '∩' },
    { symbol: '\\emptyset', display: '∅' },
    { symbol: '\\rightarrow', display: '→' },
    { symbol: '\\leftarrow', display: '←' },
    { symbol: '\\Rightarrow', display: '⇒' },
    { symbol: '\\Leftrightarrow', display: '⇔' },
    { symbol: '\\ldots', display: '…' },
    { symbol: '\\cdots', display: '⋯' },
  ],
};

const DOMAINS: { value: EquationDomain; label: string }[] = [
  { value: 'quantum_mechanics', label: 'Quantum Mechanics' },
  { value: 'electromagnetism', label: 'Electromagnetism' },
  { value: 'thermodynamics', label: 'Thermodynamics' },
  { value: 'relativity', label: 'Relativity' },
  { value: 'classical_mechanics', label: 'Classical Mechanics' },
  { value: 'optics', label: 'Optics' },
  { value: 'mathematics', label: 'Mathematics' },
  { value: 'other', label: 'Other' },
];

export default function EquationsPage() {
  const queryClient = useQueryClient();
  const latexInputRef = useRef<HTMLTextAreaElement>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDomain, setSelectedDomain] = useState<EquationDomain | ''>('');
  const [showCreate, setShowCreate] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedSymbolCategory, setExpandedSymbolCategory] = useState<string | null>('Greek Letters');

  // Form state
  const [formData, setFormData] = useState<CreateEquationData>({
    name: '',
    latex: '',
    description: '',
    domain: 'quantum_mechanics',
    variables: [],
    constants: [],
    assumptions: [],
    applications: [],
    tags: [],
  });

  // Variable/constant form state
  const [newVariable, setNewVariable] = useState<EquationVariable>({ symbol: '', name: '' });
  const [newConstant, setNewConstant] = useState<EquationConstant>({ symbol: '', name: '', value: 0 });

  const { data: equationsData, isLoading } = useQuery({
    queryKey: ['equations', searchQuery, selectedDomain],
    queryFn: () =>
      equations.list({
        search: searchQuery || undefined,
        domain: selectedDomain || undefined,
      }),
  });

  const { data: commonEquationsData } = useQuery({
    queryKey: ['commonEquations'],
    queryFn: () => equations.getCommonPhysics(),
  });

  const createMutation = useMutation({
    mutationFn: equations.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['equations'] });
      setShowCreate(false);
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: equations.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['equations'] });
    },
  });

  const resetForm = () => {
    setFormData({
      name: '',
      latex: '',
      description: '',
      domain: 'quantum_mechanics',
      variables: [],
      constants: [],
      assumptions: [],
      applications: [],
      tags: [],
    });
    setNewVariable({ symbol: '', name: '' });
    setNewConstant({ symbol: '', name: '', value: 0 });
  };

  const insertSymbol = (symbol: string) => {
    if (latexInputRef.current) {
      const start = latexInputRef.current.selectionStart;
      const end = latexInputRef.current.selectionEnd;
      const text = formData.latex;
      const newText = text.substring(0, start) + symbol + text.substring(end);
      setFormData({ ...formData, latex: newText });

      // Focus back and set cursor position
      setTimeout(() => {
        if (latexInputRef.current) {
          latexInputRef.current.focus();
          const newPos = start + symbol.length;
          latexInputRef.current.setSelectionRange(newPos, newPos);
        }
      }, 0);
    } else {
      setFormData({ ...formData, latex: formData.latex + symbol });
    }
  };

  const addVariable = () => {
    if (newVariable.symbol && newVariable.name) {
      setFormData({
        ...formData,
        variables: [...(formData.variables ?? []), newVariable],
      });
      setNewVariable({ symbol: '', name: '' });
    }
  };

  const removeVariable = (index: number) => {
    setFormData({
      ...formData,
      variables: formData.variables?.filter((_, i) => i !== index),
    });
  };

  const addConstant = () => {
    if (newConstant.symbol && newConstant.name) {
      setFormData({
        ...formData,
        constants: [...(formData.constants ?? []), newConstant],
      });
      setNewConstant({ symbol: '', name: '', value: 0 });
    }
  };

  const removeConstant = (index: number) => {
    setFormData({
      ...formData,
      constants: formData.constants?.filter((_, i) => i !== index),
    });
  };

  const handleSubmit = () => {
    if (formData.name && formData.latex && formData.description && formData.domain) {
      createMutation.mutate(formData);
    }
  };

  const loadCommonEquation = (eq: { name: string; latex: string; description: string; domain: string; variables: EquationVariable[]; constants: EquationConstant[] }) => {
    setFormData({
      ...formData,
      name: eq.name,
      latex: eq.latex,
      description: eq.description,
      domain: eq.domain as EquationDomain,
      variables: eq.variables,
      constants: eq.constants,
    });
    setShowCreate(true);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Equations</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Manage mathematical and physics equations for research
          </p>
        </div>
        <Button size="sm" className="self-start sm:self-center" onClick={() => setShowCreate(!showCreate)}>
          {showCreate ? <X className="mr-2 h-4 w-4" /> : <Plus className="mr-2 h-4 w-4" />}
          {showCreate ? 'Cancel' : 'New Equation'}
        </Button>
      </div>

      {/* Search and Filter */}
      <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search equations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <select
          value={selectedDomain}
          onChange={(e) => setSelectedDomain(e.target.value as EquationDomain | '')}
          className="h-10 rounded-md border px-3 bg-background min-w-[180px]"
        >
          <option value="">All Domains</option>
          {DOMAINS.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      {/* Create/Edit Form */}
      {showCreate && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Beaker className="h-5 w-5" />
              Create New Equation
            </CardTitle>
            <CardDescription>Add a mathematical or physics equation to the library</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Basic Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="text-sm font-medium">Name</label>
                <Input
                  placeholder="e.g., Casimir Force"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Domain</label>
                <select
                  value={formData.domain}
                  onChange={(e) => setFormData({ ...formData, domain: e.target.value as EquationDomain })}
                  className="w-full h-10 rounded-md border px-3 bg-background"
                >
                  {DOMAINS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* LaTeX Input with Symbol Buttons */}
            <div>
              <label className="text-sm font-medium">LaTeX Formula</label>
              <textarea
                ref={latexInputRef}
                placeholder="e.g., F/A = -\frac{\pi^2 \hbar c}{240 d^4}"
                value={formData.latex}
                onChange={(e) => setFormData({ ...formData, latex: e.target.value })}
                className="w-full h-24 rounded-md border px-3 py-2 bg-background font-mono text-sm"
              />
              <div className="mt-2 text-xs text-muted-foreground">
                Preview: <span className="font-mono">{formData.latex || '(enter LaTeX above)'}</span>
              </div>
            </div>

            {/* Symbol Buttons */}
            <div className="border rounded-lg p-4 space-y-3">
              <h4 className="font-medium text-sm">Insert Symbol</h4>
              <div className="space-y-2">
                {Object.entries(SYMBOL_CATEGORIES).map(([category, symbols]) => (
                  <div key={category} className="border rounded">
                    <button
                      onClick={() => setExpandedSymbolCategory(expandedSymbolCategory === category ? null : category)}
                      className="w-full flex items-center justify-between p-2 text-sm font-medium hover:bg-muted"
                    >
                      {category}
                      {expandedSymbolCategory === category ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                    {expandedSymbolCategory === category && (
                      <div className="p-2 border-t">
                        {'lowercase' in symbols ? (
                          // Greek letters with subsections
                          <div className="space-y-2">
                            <div>
                              <div className="text-xs text-muted-foreground mb-1">Lowercase</div>
                              <div className="flex flex-wrap gap-1">
                                {(symbols as { lowercase: Array<{ symbol: string; display: string }>; uppercase: Array<{ symbol: string; display: string }> }).lowercase.map((s) => (
                                  <Button
                                    key={s.symbol}
                                    variant="outline"
                                    size="sm"
                                    onClick={() => insertSymbol(s.symbol)}
                                    className="h-8 w-8 p-0 font-mono"
                                    title={s.symbol}
                                  >
                                    {s.display}
                                  </Button>
                                ))}
                              </div>
                            </div>
                            <div>
                              <div className="text-xs text-muted-foreground mb-1">Uppercase</div>
                              <div className="flex flex-wrap gap-1">
                                {(symbols as { lowercase: Array<{ symbol: string; display: string }>; uppercase: Array<{ symbol: string; display: string }> }).uppercase.map((s) => (
                                  <Button
                                    key={s.symbol}
                                    variant="outline"
                                    size="sm"
                                    onClick={() => insertSymbol(s.symbol)}
                                    className="h-8 w-8 p-0 font-mono"
                                    title={s.symbol}
                                  >
                                    {s.display}
                                  </Button>
                                ))}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {(symbols as Array<{ symbol: string; display: string; description?: string }>).map((s) => (
                              <Button
                                key={s.symbol}
                                variant="outline"
                                size="sm"
                                onClick={() => insertSymbol(s.symbol)}
                                className="h-8 px-2 font-mono text-xs"
                                title={s.description ? `${s.description}: ${s.symbol}` : s.symbol}
                              >
                                {s.display}
                              </Button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="text-sm font-medium">Description</label>
              <textarea
                placeholder="Describe the equation and its significance..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full h-20 rounded-md border px-3 py-2 bg-background"
              />
            </div>

            {/* Variables */}
            <div>
              <label className="text-sm font-medium">Variables</label>
              <div className="space-y-2">
                {formData.variables?.map((v, i) => (
                  <div key={i} className="flex items-center gap-2 text-sm">
                    <span className="font-mono">{v.symbol}</span>
                    <span className="text-muted-foreground">-</span>
                    <span>{v.name}</span>
                    {v.unit && <span className="text-muted-foreground">({v.unit})</span>}
                    <Button variant="ghost" size="sm" onClick={() => removeVariable(i)}>
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <Input
                    placeholder="Symbol"
                    value={newVariable.symbol}
                    onChange={(e) => setNewVariable({ ...newVariable, symbol: e.target.value })}
                    className="w-20"
                  />
                  <Input
                    placeholder="Name"
                    value={newVariable.name}
                    onChange={(e) => setNewVariable({ ...newVariable, name: e.target.value })}
                  />
                  <Input
                    placeholder="Unit"
                    value={newVariable.unit ?? ''}
                    onChange={(e) => setNewVariable({ ...newVariable, unit: e.target.value })}
                    className="w-24"
                  />
                  <Button variant="outline" size="sm" onClick={addVariable}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Constants */}
            <div>
              <label className="text-sm font-medium">Constants</label>
              <div className="space-y-2">
                {formData.constants?.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 text-sm">
                    <span className="font-mono">{c.symbol}</span>
                    <span className="text-muted-foreground">-</span>
                    <span>{c.name}</span>
                    <span className="font-mono text-muted-foreground">= {c.value}</span>
                    {c.unit && <span className="text-muted-foreground">{c.unit}</span>}
                    <Button variant="ghost" size="sm" onClick={() => removeConstant(i)}>
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <Input
                    placeholder="Symbol"
                    value={newConstant.symbol}
                    onChange={(e) => setNewConstant({ ...newConstant, symbol: e.target.value })}
                    className="w-20"
                  />
                  <Input
                    placeholder="Name"
                    value={newConstant.name}
                    onChange={(e) => setNewConstant({ ...newConstant, name: e.target.value })}
                  />
                  <Input
                    type="number"
                    placeholder="Value"
                    value={newConstant.value}
                    onChange={(e) => setNewConstant({ ...newConstant, value: parseFloat(e.target.value) })}
                    className="w-32"
                  />
                  <Input
                    placeholder="Unit"
                    value={newConstant.unit ?? ''}
                    onChange={(e) => setNewConstant({ ...newConstant, unit: e.target.value })}
                    className="w-24"
                  />
                  <Button variant="outline" size="sm" onClick={addConstant}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Tags */}
            <div>
              <label className="text-sm font-medium">Tags (comma-separated)</label>
              <Input
                placeholder="vacuum, casimir, quantum"
                value={formData.tags?.join(', ') ?? ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean),
                  })
                }
              />
            </div>

            {/* Source */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="text-sm font-medium">Source Reference</label>
                <Input
                  placeholder="Casimir, H. B. G. (1948)"
                  value={formData.source ?? ''}
                  onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Source URL</label>
                <Input
                  placeholder="https://doi.org/..."
                  value={formData.sourceUrl ?? ''}
                  onChange={(e) => setFormData({ ...formData, sourceUrl: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button onClick={handleSubmit} disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating...' : 'Create Equation'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Common Physics Equations */}
      {!showCreate && commonEquationsData?.data && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5" />
              Common Physics Equations
            </CardTitle>
            <CardDescription>Quick-add frequently used equations</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {commonEquationsData.data.map((eq, i) => (
                <div
                  key={i}
                  className="p-3 border rounded-lg hover:bg-muted/50 cursor-pointer transition-colors"
                  onClick={() => loadCommonEquation(eq)}
                >
                  <div className="font-medium text-sm">{eq.name}</div>
                  <div className="font-mono text-xs text-muted-foreground truncate mt-1">
                    {eq.latex}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1 capitalize">
                    {eq.domain.replace('_', ' ')}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Equations List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            Equation Library
          </CardTitle>
          <CardDescription>
            {isLoading ? 'Loading...' : `${equationsData?.data?.length ?? 0} equations`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!equationsData?.data || equationsData.data.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No equations found. Create one above or use a common equation.
            </div>
          ) : (
            <div className="space-y-3">
              {equationsData.data.map((eq) => (
                <div
                  key={eq.id}
                  className="border rounded-lg overflow-hidden"
                >
                  <div
                    className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/50"
                    onClick={() => setExpandedId(expandedId === eq.id ? null : eq.id)}
                  >
                    <div className="flex items-center gap-3">
                      {eq.isVerified && (
                        <CheckCircle2 className="h-4 w-4 text-green-500" />
                      )}
                      <div>
                        <div className="font-medium">{eq.name}</div>
                        <div className="font-mono text-sm text-muted-foreground truncate max-w-md">
                          {eq.latex}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs px-2 py-1 bg-muted rounded capitalize">
                        {eq.domain.replace('_', ' ')}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Used {eq.usageCount}x
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          copyToClipboard(eq.latex);
                        }}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteMutation.mutate(eq.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      {expandedId === eq.id ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </div>
                  </div>
                  {expandedId === eq.id && (
                    <div className="border-t p-4 bg-muted/20 space-y-4">
                      <div>
                        <div className="text-sm font-medium">Description</div>
                        <p className="text-sm text-muted-foreground">{eq.description}</p>
                      </div>
                      {eq.variables.length > 0 && (
                        <div>
                          <div className="text-sm font-medium">Variables</div>
                          <div className="flex flex-wrap gap-2 mt-1">
                            {eq.variables.map((v, i) => (
                              <span key={i} className="text-xs px-2 py-1 bg-background rounded border">
                                <span className="font-mono">{v.symbol}</span>
                                {' - '}
                                {v.name}
                                {v.unit && <span className="text-muted-foreground"> ({v.unit})</span>}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {eq.constants.length > 0 && (
                        <div>
                          <div className="text-sm font-medium">Constants</div>
                          <div className="flex flex-wrap gap-2 mt-1">
                            {eq.constants.map((c, i) => (
                              <span key={i} className="text-xs px-2 py-1 bg-background rounded border">
                                <span className="font-mono">{c.symbol}</span>
                                {' = '}
                                <span className="font-mono">{c.value}</span>
                                {c.unit && <span className="text-muted-foreground"> {c.unit}</span>}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {eq.tags.length > 0 && (
                        <div>
                          <div className="text-sm font-medium">Tags</div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {eq.tags.map((tag, i) => (
                              <span key={i} className="text-xs px-2 py-1 bg-primary/10 rounded">
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {eq.source && (
                        <div>
                          <div className="text-sm font-medium">Source</div>
                          <p className="text-sm text-muted-foreground">
                            {eq.source}
                            {eq.sourceUrl && (
                              <a
                                href={eq.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ml-2 text-primary hover:underline"
                              >
                                View Source
                              </a>
                            )}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
