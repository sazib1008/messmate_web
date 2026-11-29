import React, { useState, useEffect } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
} from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthScreen } from './pages/auth/AuthScreen';
import { ProfileSetupScreen } from './pages/onboarding/ProfileSetupScreen';
import { WelcomeScreen } from './pages/onboarding/WelcomeScreen';
import { CreateMealFlow } from './pages/onboarding/CreateMealFlow';
import { JoinMealFlow } from './pages/onboarding/JoinMealFlow';
import { JoinPendingScreen } from './pages/onboarding/JoinPendingScreen';
import { StudentLayout } from './components/layout/StudentLayout';
import type { StudentTab } from './components/layout/StudentLayout';
import { ManagerLayout } from './components/layout/ManagerLayout';
import type { ManagerTab } from './components/layout/ManagerLayout';

import { StudentHomeScreen } from './pages/student/StudentHomeScreen';
import { StudentCalendarScreen } from './pages/student/StudentCalendarScreen';
import { StudentAccountScreen } from './pages/student/StudentAccountScreen';
import { StudentMenuScreen } from './pages/student/StudentMenuScreen';

import { ManagerDashboardScreen } from './pages/manager/ManagerDashboardScreen';
import { ManagerExpenseScreen } from './pages/manager/ManagerExpenseScreen';
import { ManagerDepositScreen } from './pages/manager/ManagerDepositScreen';
import { ManagerMemberScreen } from './pages/manager/ManagerMemberScreen';
import { ManagerMenuPlannerScreen } from './pages/manager/ManagerMenuPlannerScreen';
import { ManagerSettingsScreen } from './pages/manager/ManagerSettingsScreen';
import { ManagerJoinRequestsScreen } from './pages/manager/ManagerJoinRequestsScreen';
import { ChefScreen } from './pages/chef/ChefScreen';
import { ComponentShowcase } from './pages/dev/ComponentShowcase';
import { Utensils } from 'lucide-react';

const STUDENT_TABS: StudentTab[] = ['home', 'calendar', 'account', 'menu'];
const MANAGER_TABS: ManagerTab[] = [
  'dashboard',
  'expenses',
  'deposits',
  'members',
  'join-requests',
  'menu-planner',
  'settings',
];

const AppContent: React.FC = () => {
  const { user, activeMembership, pendingJoinRequest, isLoading, logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [openDepositModalOnAccount, setOpenDepositModalOnAccount] = useState(false);

  const role = activeMembership?.role;
  const isManager = role === 'PRIMARY_MANAGER' || role === 'MANAGER' || role === 'OWNER';
  const isChef = role === 'CHEF';

  const defaultPortalPath = isChef
    ? '/chef'
    : isManager
    ? '/manager/dashboard'
    : '/student/home';

  useEffect(() => {
    if (!location.pathname.startsWith('/student/account')) {
      setOpenDepositModalOnAccount(false);
    }
  }, [location.pathname]);

  // ─── Loading Splash ───
  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 font-body">
        <div className="w-14 h-14 rounded-2xl bg-terracotta flex items-center justify-center text-white shadow-level2 animate-pulse mb-4">
          <Utensils className="w-7 h-7" />
        </div>
        <h2 className="font-display font-extrabold text-xl text-slate-deep">MessMate</h2>
        <p className="text-sm text-slate-muted mt-1">Loading your dining workspace…</p>
      </div>
    );
  }

  // ─── Gate 1: Not logged in ───
  if (!user) {
    return (
      <div className="page-fade-in">
        <Routes>
          <Route
            path="/login"
            element={<AuthScreen onOpenShowcase={() => navigate('/showcase')} />}
          />
          <Route
            path="/showcase"
            element={<ComponentShowcase onBack={() => navigate('/login')} />}
          />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </div>
    );
  }

  // ─── Gate 2: Profile not complete ───
  const isProfileComplete = Boolean(
    user?.isProfileComplete ||
      (user as any)?.profileComplete ||
      (user?.roomNumber && user.roomNumber.trim().length > 0)
  );

  if (!isProfileComplete) {
    return (
      <div className="page-fade-in">
        <Routes>
          <Route
            path="/setup-profile"
            element={<ProfileSetupScreen onComplete={refreshUser} />}
          />
          <Route path="*" element={<Navigate to="/setup-profile" replace />} />
        </Routes>
      </div>
    );
  }

  // ─── Gate 3: Active meal membership → Role-based URL Portals ───
  if (activeMembership) {
    const pathSegments = location.pathname.split('/').filter(Boolean);
    const currentStudentTab: StudentTab =
      pathSegments[0] === 'student' && STUDENT_TABS.includes(pathSegments[1] as StudentTab)
        ? (pathSegments[1] as StudentTab)
        : 'home';
    const currentManagerTab: ManagerTab =
      pathSegments[0] === 'manager' && MANAGER_TABS.includes(pathSegments[1] as ManagerTab)
        ? (pathSegments[1] as ManagerTab)
        : 'dashboard';

    const handleStudentTabChange = (tab: StudentTab) => {
      if (tab !== 'account') setOpenDepositModalOnAccount(false);
      navigate(`/student/${tab}`);
    };

    const handleManagerTabChange = (tab: ManagerTab) => {
      navigate(`/manager/${tab}`);
    };

    return (
      <div className="page-fade-in">
        <Routes>
          <Route
            path="/showcase"
            element={<ComponentShowcase onBack={() => navigate(-1)} />}
          />

          {/* Chef Portal */}
          {(isChef || isManager) && (
            <Route
              path="/chef"
              element={
                <ChefScreen
                  onSwitchToManagerView={isManager ? () => navigate('/manager/dashboard') : undefined}
                  onSwitchToStudentView={isManager ? () => navigate('/student/home') : undefined}
                  onOpenShowcase={() => navigate('/showcase')}
                />
              }
            />
          )}

          {/* Manager Portal */}
          {isManager && (
            <Route
              path="/manager/:tab"
              element={
                <ManagerLayout
                  currentTab={currentManagerTab}
                  onTabChange={handleManagerTabChange}
                  onSwitchToStudentView={() => navigate('/student/home')}
                  onSwitchToChefView={() => navigate('/chef')}
                  onOpenShowcase={() => navigate('/showcase')}
                >
                  {currentManagerTab === 'dashboard' && (
                    <ManagerDashboardScreen
                      onNavigateTab={handleManagerTabChange}
                      onSwitchToChefView={() => navigate('/chef')}
                    />
                  )}
                  {currentManagerTab === 'expenses' && <ManagerExpenseScreen />}
                  {currentManagerTab === 'deposits' && <ManagerDepositScreen />}
                  {currentManagerTab === 'members' && <ManagerMemberScreen />}
                  {currentManagerTab === 'join-requests' && <ManagerJoinRequestsScreen />}
                  {currentManagerTab === 'menu-planner' && <ManagerMenuPlannerScreen />}
                  {currentManagerTab === 'settings' && <ManagerSettingsScreen />}
                </ManagerLayout>
              }
            />
          )}
          {isManager && (
            <Route path="/manager" element={<Navigate to="/manager/dashboard" replace />} />
          )}

          {/* Student / Member Portal */}
          <Route
            path="/student/:tab"
            element={
              <StudentLayout
                currentTab={currentStudentTab}
                onTabChange={handleStudentTabChange}
                onOpenShowcase={() => navigate('/showcase')}
                onSwitchToManagerView={isManager ? () => navigate('/manager/dashboard') : undefined}
              >
                {currentStudentTab === 'home' && (
                  <StudentHomeScreen
                    onNavigateToCalendar={() => navigate('/student/calendar')}
                    onNavigateToAccount={() => {
                      setOpenDepositModalOnAccount(false);
                      navigate('/student/account');
                    }}
                    onOpenDepositModal={() => {
                      setOpenDepositModalOnAccount(true);
                      navigate('/student/account');
                    }}
                  />
                )}
                {currentStudentTab === 'calendar' && <StudentCalendarScreen />}
                {currentStudentTab === 'account' && (
                  <StudentAccountScreen initialOpenDepositModal={openDepositModalOnAccount} />
                )}
                {currentStudentTab === 'menu' && (
                  <StudentMenuScreen onNavigateToCalendar={() => navigate('/student/calendar')} />
                )}
              </StudentLayout>
            }
          />
          <Route path="/student" element={<Navigate to="/student/home" replace />} />

          {/* Default & fallback */}
          <Route path="*" element={<Navigate to={defaultPortalPath} replace />} />
        </Routes>
      </div>
    );
  }

  // ─── Gate 4: Pending join request ───
  if (pendingJoinRequest) {
    return (
      <div className="page-fade-in">
        <Routes>
          <Route
            path="/join-pending"
            element={
              <JoinPendingScreen
                onTryAnotherMeal={() => navigate('/welcome')}
                onLogout={logout}
              />
            }
          />
          <Route path="*" element={<Navigate to="/join-pending" replace />} />
        </Routes>
      </div>
    );
  }

  // ─── Gate 5: No meal yet → Onboarding Flows ───
  return (
    <div className="page-fade-in">
      <Routes>
        <Route
          path="/welcome"
          element={
            <WelcomeScreen
              onCreateMeal={() => navigate('/create-mess')}
              onJoinMeal={() => navigate('/join-mess')}
              onLogout={logout}
            />
          }
        />
        <Route
          path="/create-mess"
          element={
            <CreateMealFlow
              onBack={() => navigate('/welcome')}
              onCreated={() => navigate('/manager/dashboard')}
            />
          }
        />
        <Route
          path="/join-mess"
          element={
            <JoinMealFlow
              onBack={() => navigate('/welcome')}
              onRequestSubmitted={() => navigate('/join-pending')}
            />
          }
        />
        <Route
          path="/join-pending"
          element={
            <JoinPendingScreen
              onTryAnotherMeal={() => navigate('/welcome')}
              onLogout={logout}
            />
          }
        />
        <Route path="*" element={<Navigate to="/welcome" replace />} />
      </Routes>
    </div>
  );
};

// ─── Root App ───────────────────────────────────────────────────────────────
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  );
}
