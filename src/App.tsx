import React, { useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { AuthProvider, useAuth } from '@/src/contexts/AuthContext';
import { LandingPage } from '@/src/components/LandingPage';
import { AuthDialog } from '@/src/components/AuthDialog';
import { WorkspaceShell } from '@/src/components/workspace/WorkspaceShell';

function AppContent() {
  const { user, loading } = useAuth();
  const [viewMode, setViewMode] = useState<'landing' | 'workspace'>(() =>
    window.location.hash === '#workspace' ? 'workspace' : 'landing'
  );
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [authDefaultTab, setAuthDefaultTab] = useState<'signin' | 'signup'>('signup');

  const isVerifiedUser = Boolean(user && user.emailVerified);

  const navigateTo = (mode: 'landing' | 'workspace') => {
    setViewMode(mode);
    if (mode === 'workspace') {
      window.location.hash = '#workspace';
    } else if (window.location.hash === '#workspace') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#workspace') {
        if (isVerifiedUser) {
          setViewMode('workspace');
        } else {
          setAuthDefaultTab('signin');
          setAuthDialogOpen(true);
        }
      } else {
        setViewMode('landing');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [isVerifiedUser]);

  const handleStartFree = (tab: 'signin' | 'signup' = 'signup') => {
    if (isVerifiedUser) {
      navigateTo('workspace');
      return;
    }
    setAuthDefaultTab(tab);
    setAuthDialogOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          <span>Loading DocuMind AI...</span>
        </div>
      </div>
    );
  }

  if (viewMode === 'workspace' && isVerifiedUser) {
    return <WorkspaceShell onGoHome={() => navigateTo('landing')} />;
  }

  return (
    <>
      <LandingPage
        isAuthenticated={isVerifiedUser}
        onStartFree={handleStartFree}
        onEnterWorkspace={() => navigateTo('workspace')}
      />
      <AuthDialog
        open={
          authDialogOpen ||
          Boolean(user && !user.emailVerified) ||
          (viewMode === 'workspace' && !isVerifiedUser)
        }
        onOpenChange={(open) => {
          setAuthDialogOpen(open);
          if (!open && viewMode === 'workspace' && !isVerifiedUser) {
            navigateTo('landing');
          }
        }}
        defaultTab={authDefaultTab}
        onAuthenticated={() => navigateTo('workspace')}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppContent />
        <Toaster position="bottom-right" richColors />
      </AuthProvider>
    </ErrorBoundary>
  );
}
