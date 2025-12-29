'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { auth } from '@/lib/api';
import { Loader2, AlertCircle, FlaskConical } from 'lucide-react';

export default function LoginPage() {
  const [form, setForm] = useState({
    email: '',
    password: '',
  });
  const [error, setError] = useState('');

  // Map error codes to user-friendly messages
  const getErrorMessage = (code: string, message: string): string => {
    switch (code) {
      case 'INVALID_CREDENTIALS':
        return 'Invalid email or password. Please check and try again.';
      case 'MISSING_FIELDS':
        return 'Please enter both email and password.';
      case 'USER_NOT_FOUND':
        return 'No account found with this email. Please sign up first.';
      case 'ACCOUNT_LOCKED':
        return 'Your account has been locked. Please contact support.';
      case 'LOGIN_FAILED':
        return 'Unable to sign in. Please try again later.';
      default:
        return message || 'An unexpected error occurred. Please try again.';
    }
  };

  const loginMutation = useMutation({
    mutationFn: auth.login,
    onSuccess: (response) => {
      if (response.data?.token) {
        localStorage.setItem('auth_token', response.data.token);
        // Force full page reload to ensure auth state is properly initialized
        window.location.href = '/';
      } else if (response.error) {
        setError(getErrorMessage(response.error.code, response.error.message));
      }
    },
    onError: (err: Error) => {
      setError(err.message || 'Unable to connect. Please check your internet connection.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!form.email || !form.password) {
      setError('Please fill in all fields');
      return;
    }

    loginMutation.mutate({ email: form.email, password: form.password });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-navy-900 via-navy-800 to-navy-900 p-4">
      <Card className="w-full max-w-md border-gold-800/30 bg-navy-800/50 backdrop-blur">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-gold-500 to-gold-700 flex items-center justify-center shadow-lg shadow-gold-500/20">
              <FlaskConical className="h-8 w-8 text-navy-900" />
            </div>
          </div>
          <CardTitle className="text-2xl text-gold-500">OPRS Simulation Lab</CardTitle>
          <CardDescription className="text-gold-100/60">
            Sign in to access physics simulations and visualization tools
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-destructive/10 text-destructive rounded-lg flex items-center gap-2 border border-destructive/20">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span className="text-sm">{error}</span>
              </div>
            )}

            <div>
              <label className="text-sm font-medium text-gold-100/80">Email</label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                autoComplete="email"
                className="mt-1 bg-navy-900/50 border-gold-800/30 focus:border-gold-500"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-gold-100/80">Password</label>
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Enter your password"
                autoComplete="current-password"
                className="mt-1 bg-navy-900/50 border-gold-800/30 focus:border-gold-500"
              />
            </div>

            <Button
              type="submit"
              className="w-full bg-gradient-to-r from-gold-600 to-gold-700 hover:from-gold-500 hover:to-gold-600 text-navy-900 font-semibold"
              disabled={loginMutation.isPending}
            >
              {loginMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                'Sign In'
              )}
            </Button>
          </form>

          <div className="mt-6 text-center text-sm">
            <span className="text-gold-100/50">Don't have an account? </span>
            <Link href="/signup" className="text-gold-500 hover:text-gold-400 hover:underline">
              Sign up
            </Link>
          </div>

          <div className="mt-4 text-center">
            <Link
              href="/forgot-password"
              className="text-sm text-gold-100/50 hover:text-gold-500"
            >
              Forgot your password?
            </Link>
          </div>

          <div className="mt-8 pt-6 border-t border-gold-800/20">
            <p className="text-xs text-center text-gold-100/40">
              Access physics simulations, vacuum energy experiments, and scientific visualization tools.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
