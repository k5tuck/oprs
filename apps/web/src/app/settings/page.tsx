'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTheme } from 'next-themes';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { settings, auth } from '@/lib/api';
import {
  User,
  Key,
  Bell,
  Palette,
  Shield,
  Save,
  Loader2,
  Check,
  AlertCircle,
  LogOut,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';

interface UserSettings {
  theme: 'light' | 'dark' | 'system';
  notifications: {
    email: boolean;
    push: boolean;
    research_updates: boolean;
    system_alerts: boolean;
  };
  api_keys: {
    anthropic: string;
    openai: string;
  };
}

interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'researcher' | 'viewer';
  created_at: string;
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'api' | 'notifications' | 'appearance'>('profile');
  const [showSaved, setShowSaved] = useState(false);

  // Avoid hydration mismatch
  useEffect(() => {
    setMounted(true);
  }, []);

  const { data: profileData, isLoading: profileLoading } = useQuery({
    queryKey: ['profile'],
    queryFn: () => auth.getProfile(),
  });

  const { data: settingsData, isLoading: settingsLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => settings.get(),
  });

  const [localSettings, setLocalSettings] = useState<Partial<UserSettings>>({});
  const [profileForm, setProfileForm] = useState({
    name: '',
    email: '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const profile: UserProfile = profileData?.data ?? {
    id: '',
    email: '',
    name: '',
    role: 'viewer',
    created_at: new Date().toISOString(),
  };

  const userSettings: UserSettings = {
    ...{
      theme: 'system',
      notifications: {
        email: true,
        push: true,
        research_updates: true,
        system_alerts: true,
      },
      api_keys: {
        anthropic: '',
        openai: '',
      },
    },
    ...settingsData?.data,
    ...localSettings,
  };

  const updateSettingsMutation = useMutation({
    mutationFn: settings.update,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      setShowSaved(true);
      setTimeout(() => setShowSaved(false), 3000);
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: auth.updateProfile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      setShowSaved(true);
      setTimeout(() => setShowSaved(false), 3000);
    },
  });

  const handleSaveSettings = () => {
    updateSettingsMutation.mutate(userSettings);
  };

  const handleSaveProfile = () => {
    if (profileForm.newPassword && profileForm.newPassword !== profileForm.confirmPassword) {
      return;
    }
    updateProfileMutation.mutate({
      name: profileForm.name || profile.name,
      email: profileForm.email || profile.email,
      password: profileForm.newPassword || undefined,
    });
  };

  const handleLogout = () => {
    auth.logout();
    window.location.href = '/login';
  };

  const tabs = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'api', label: 'API Keys', icon: Key },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'appearance', label: 'Appearance', icon: Palette },
  ] as const;

  const isLoading = profileLoading || settingsLoading;
  const isSaving = updateSettingsMutation.isPending || updateProfileMutation.isPending;

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Manage your account and application preferences
          </p>
        </div>
        {showSaved && (
          <div className="flex items-center gap-2 text-green-600">
            <Check className="h-4 w-4" />
            <span className="text-sm">Settings saved</span>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-4">
        {/* Sidebar */}
        <Card className="lg:col-span-1 h-fit order-last lg:order-first">
          <CardContent className="p-4">
            <nav className="space-y-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors ${
                    activeTab === tab.id
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-secondary'
                  }`}
                >
                  <tab.icon className="h-4 w-4" />
                  {tab.label}
                </button>
              ))}
              <hr className="my-2" />
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-destructive hover:bg-destructive/10 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </nav>
          </CardContent>
        </Card>

        {/* Content */}
        <div className="lg:col-span-3 space-y-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : (
            <>
              {/* Profile Tab */}
              {activeTab === 'profile' && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <User className="h-5 w-5" />
                      Profile Settings
                    </CardTitle>
                    <CardDescription>
                      Manage your account information
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="grid gap-3 sm:gap-4 grid-cols-1 md:grid-cols-2">
                      <div>
                        <label className="text-sm font-medium">Name</label>
                        <Input
                          value={profileForm.name || profile.name}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, name: e.target.value })
                          }
                          placeholder="Your name"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Email</label>
                        <Input
                          type="email"
                          value={profileForm.email || profile.email}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, email: e.target.value })
                          }
                          placeholder="your@email.com"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-sm font-medium">Role</label>
                      <div className="mt-1 flex items-center gap-2">
                        <Shield className="h-4 w-4 text-muted-foreground" />
                        <span className="capitalize">{profile.role}</span>
                      </div>
                    </div>

                    <hr />

                    <div>
                      <h4 className="text-sm font-medium mb-4">Change Password</h4>
                      <div className="grid gap-3 sm:gap-4 grid-cols-1 md:grid-cols-3">
                        <div>
                          <label className="text-sm text-muted-foreground">
                            Current Password
                          </label>
                          <Input
                            type="password"
                            value={profileForm.currentPassword}
                            onChange={(e) =>
                              setProfileForm({
                                ...profileForm,
                                currentPassword: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className="text-sm text-muted-foreground">
                            New Password
                          </label>
                          <Input
                            type="password"
                            value={profileForm.newPassword}
                            onChange={(e) =>
                              setProfileForm({
                                ...profileForm,
                                newPassword: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className="text-sm text-muted-foreground">
                            Confirm Password
                          </label>
                          <Input
                            type="password"
                            value={profileForm.confirmPassword}
                            onChange={(e) =>
                              setProfileForm({
                                ...profileForm,
                                confirmPassword: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                      {profileForm.newPassword &&
                        profileForm.newPassword !== profileForm.confirmPassword && (
                          <p className="text-sm text-destructive mt-2">
                            Passwords do not match
                          </p>
                        )}
                    </div>

                    <Button onClick={handleSaveProfile} disabled={isSaving}>
                      {isSaving ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      Save Profile
                    </Button>
                  </CardContent>
                </Card>
              )}

              {/* API Keys Tab */}
              {activeTab === 'api' && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Key className="h-5 w-5" />
                      API Keys
                    </CardTitle>
                    <CardDescription>
                      Configure API keys for AI services
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="p-4 bg-yellow-500/10 rounded-lg flex items-start gap-3">
                      <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5" />
                      <div className="text-sm">
                        <p className="font-medium text-yellow-600">Security Notice</p>
                        <p className="text-muted-foreground">
                          API keys are encrypted and stored securely. Never share your keys
                          with others.
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="text-sm font-medium">Anthropic API Key</label>
                      <p className="text-xs text-muted-foreground mb-2">
                        Required for Claude AI agent functionality
                      </p>
                      <Input
                        type="password"
                        value={userSettings.api_keys.anthropic}
                        onChange={(e) =>
                          setLocalSettings({
                            ...localSettings,
                            api_keys: {
                              ...userSettings.api_keys,
                              anthropic: e.target.value,
                            },
                          })
                        }
                        placeholder="sk-ant-..."
                      />
                    </div>

                    <div>
                      <label className="text-sm font-medium">OpenAI API Key</label>
                      <p className="text-xs text-muted-foreground mb-2">
                        Optional: For embeddings and alternative AI models
                      </p>
                      <Input
                        type="password"
                        value={userSettings.api_keys.openai}
                        onChange={(e) =>
                          setLocalSettings({
                            ...localSettings,
                            api_keys: {
                              ...userSettings.api_keys,
                              openai: e.target.value,
                            },
                          })
                        }
                        placeholder="sk-..."
                      />
                    </div>

                    <Button onClick={handleSaveSettings} disabled={isSaving}>
                      {isSaving ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      Save API Keys
                    </Button>
                  </CardContent>
                </Card>
              )}

              {/* Notifications Tab */}
              {activeTab === 'notifications' && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Bell className="h-5 w-5" />
                      Notification Preferences
                    </CardTitle>
                    <CardDescription>
                      Control how you receive notifications
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {[
                      {
                        key: 'email',
                        label: 'Email Notifications',
                        description: 'Receive notifications via email',
                      },
                      {
                        key: 'push',
                        label: 'Push Notifications',
                        description: 'Browser push notifications',
                      },
                      {
                        key: 'research_updates',
                        label: 'Research Updates',
                        description: 'Get notified about new papers and discoveries',
                      },
                      {
                        key: 'system_alerts',
                        label: 'System Alerts',
                        description: 'Important system and security alerts',
                      },
                    ].map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between"
                      >
                        <div>
                          <p className="font-medium">{item.label}</p>
                          <p className="text-sm text-muted-foreground">
                            {item.description}
                          </p>
                        </div>
                        <button
                          onClick={() =>
                            setLocalSettings({
                              ...localSettings,
                              notifications: {
                                ...userSettings.notifications,
                                [item.key]:
                                  !userSettings.notifications[
                                    item.key as keyof typeof userSettings.notifications
                                  ],
                              },
                            })
                          }
                          className={`w-12 h-6 rounded-full transition-colors ${
                            userSettings.notifications[
                              item.key as keyof typeof userSettings.notifications
                            ]
                              ? 'bg-primary'
                              : 'bg-secondary'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                              userSettings.notifications[
                                item.key as keyof typeof userSettings.notifications
                              ]
                                ? 'translate-x-6'
                                : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    ))}

                    <Button onClick={handleSaveSettings} disabled={isSaving}>
                      {isSaving ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      Save Preferences
                    </Button>
                  </CardContent>
                </Card>
              )}

              {/* Appearance Tab */}
              {activeTab === 'appearance' && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Palette className="h-5 w-5" />
                      Appearance
                    </CardTitle>
                    <CardDescription>
                      Customize the look and feel
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div>
                      <label className="text-sm font-medium mb-3 block">Theme</label>
                      <div className="grid grid-cols-3 gap-4">
                        {[
                          { value: 'light', icon: Sun, label: 'Light' },
                          { value: 'dark', icon: Moon, label: 'Dark' },
                          { value: 'system', icon: Monitor, label: 'System' },
                        ].map((option) => (
                          <button
                            key={option.value}
                            onClick={() => setTheme(option.value)}
                            className={`p-4 rounded-lg border-2 transition-colors ${
                              (mounted ? theme : 'system') === option.value
                                ? 'border-primary bg-primary/5'
                                : 'border-transparent bg-secondary hover:border-secondary-foreground/20'
                            }`}
                          >
                            <div className="flex flex-col items-center gap-3">
                              <option.icon className="h-8 w-8" />
                              <span className="text-sm font-medium">
                                {option.label}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                      {mounted && (
                        <p className="text-sm text-muted-foreground mt-3">
                          Current theme: {resolvedTheme}
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
