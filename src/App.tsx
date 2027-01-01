/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ButtonRippleSystem } from './components/ButtonRippleSystem';
import { DeveloperDashboard } from './components/DeveloperDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { ShopDashboard } from './components/ShopDashboard';

const WorkspaceRouter: React.FC = () => {
  const { authReady, session } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500">Initializing DokanOS workspace...</div>
      </div>
    );
  }

  if (!session) {
    return <LoginView />;
  }

  // Demo accounts and shop users can never access the Developer Dashboard
  if (session.portal === 'developer' && !session.isDemo) {
    return <DeveloperDashboard />;
  }

  return <ShopDashboard />;
};

export default function App() {
  return (
    <ErrorBoundary>
      <ButtonRippleSystem />
      <AppProvider>
        <WorkspaceRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
