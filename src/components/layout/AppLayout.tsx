import React, { useState, useEffect } from 'react';
import {
  IconSchool as GraduationCap,
  IconLayoutDashboard as LayoutDashboard,
  IconUsers as Users,
  IconUserCheck as UserCheck,
  IconBook as BookOpen,
  IconFolders as FolderTree,
  IconAdjustments as Sliders,
  IconChartBar as BarChart3,
  IconFileSpreadsheet as FileSpreadsheet,
  IconHistory as History,
  IconSettings as Settings,
  IconUser as User,
  IconBell as Bell,
  IconChevronDown as ChevronDown,
  IconMenu2 as Menu,
  IconX as X,
  IconShield as Shield,
  IconCircleCheck as CheckCircle2,
  IconChecks as CheckCheck,
  IconAlertCircle as AlertCircle,
  IconAward as Award,
  IconCalendarCheck as CalendarCheck,
  IconLogout as LogOut,
  IconInfoCircle as Info,
} from '@tabler/icons-react';
import { useApp } from '../../context/AppContext';
import { getInstitutionBranding } from '../../lib/institution';
import { UserAvatar } from '../ui/UserAvatar';
import { UserRole } from '../../types/academic';
import { isSupabaseConfigured } from '../../lib/supabase/client';

interface AppLayoutProps {
  children: React.ReactNode;
  onLogout?: () => void;
  onExitToLanding?: () => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ size?: number; stroke?: number | string; className?: string }>;
  badge?: number;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children, onLogout, onExitToLanding }) => {
  const {
    currentRole,
    selectedCollegeId,
    currentPage,
    setCurrentPage,
    colleges,
    alerts,
    announcements,
    announcementsLoading,
    announcementsError,
    fetchAnnouncements,
    notifications,
    notificationsLoading,
    notificationsError,
    unreadNotificationsCount,
    fetchNotifications,
    academicConfig,
    markNotificationRead,
    markAllNotificationsRead,
    auditLogs,
    toasts,
    dismissToast,
    showToast,
    studentJoinRequests,
    currentUser,
    isSupabaseConfigured,
    isLoadingData,
    refreshData
  } = useApp();

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [notificationTab, setNotificationTab] = useState<'alerts' | 'notices' | 'audit'>('alerts');
  const [navHistory, setNavHistory] = useState<string[]>(['dashboard']);

  useEffect(() => {
    setNavHistory((prev) => {
      if (prev[prev.length - 1] === currentPage) return prev;
      return [...prev, currentPage];
    });
  }, [currentPage]);

  const handleBack = () => {
    setIsMobileSidebarOpen(false);
    if (onExitToLanding) {
      onExitToLanding();
    }
    try {
      window.history.pushState(null, '', '/');
    } catch {
      // ignore
    }
  };

  const activeCollege =
    colleges.find((c) => c.id === selectedCollegeId) ||
    colleges.find((c) => currentUser?.profile?.college && c.name.toLowerCase() === currentUser.profile.college.toLowerCase()) ||
    colleges[0] ||
    null;

  const branding = getInstitutionBranding(academicConfig, currentUser?.profile?.college);
  const activeCollegeCode =
    branding.shortCode ||
    (!isSupabaseConfigured ? activeCollege?.code : '') ||
    'ERP';
  const pendingRequestsCount = studentJoinRequests?.filter((r) => r.status === 'pending').length || 0;

  const visibleAlerts = (isSupabaseConfigured && currentRole === 'student')
    ? alerts.filter((a) => a.studentId === currentUser?.id)
    : alerts;

  const adminNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'user-management', label: 'Users', icon: Users },
    { id: 'teacher-management', label: 'Teachers', icon: UserCheck },
    { id: 'student-management', label: 'Students', icon: GraduationCap },
    { id: 'classes-overview', label: 'Classes', icon: FolderTree },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const classTeacherNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'my-classroom', label: 'My Classroom', icon: FolderTree },
    { id: 'student-management', label: 'Students', icon: Users, badge: pendingRequestsCount },
    { id: 'academic-management', label: 'Teaching', icon: Award },
    { id: 'teacher-management', label: 'Faculty & Subjects', icon: UserCheck },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const teacherNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'my-classes-subjects', label: 'My Classes', icon: FolderTree },
    { id: 'student-directory', label: 'Students', icon: Users },
    { id: 'academic-management', label: 'Teaching', icon: Award },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const studentNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'my-academics', label: 'Academics', icon: CalendarCheck },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const currentNavItems =
    currentRole === 'admin'
      ? adminNavItems
      : currentRole === 'class_teacher'
      ? classTeacherNavItems
      : currentRole === 'teacher'
      ? teacherNavItems
      : studentNavItems;

  const getRoleDetails = (role: UserRole) => {
    switch (role) {
      case 'admin':
        return {
          title: 'Admin (Platform Owner)',
          badgeText: 'Admin',
          badgeColor: 'bg-slate-100 text-slate-700 border-slate-300',
          userName: 'Prof. Rehan (Admin)',
          sub: `System Administrator • ${branding.shortCode || branding.institutionName}`
        };
      case 'class_teacher':
        return {
          title: 'Class Teacher',
          badgeText: 'Class Teacher',
          badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
          userName: 'Dr. K. Srinivas',
          sub: `Class Coordinator • ${branding.shortCode || branding.institutionName}`
        };
      case 'teacher':
        return {
          title: 'Subject Teacher',
          badgeText: 'Teacher',
          badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
          userName: 'Prof. Ananya Sharma',
          sub: `Subject Faculty • ${branding.shortCode || branding.institutionName}`
        };
      case 'student':
        return {
          title: 'Student',
          badgeText: 'Student',
          badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
          userName: 'Rahul Sharma',
          sub: `Student • ${branding.shortCode || branding.institutionName}`
        };
    }
  };

  const roleInfo = getRoleDetails(currentRole);
  const effectiveUserName = currentUser?.profile?.display_name || (currentUser ? (currentUser.email?.split('@')[0] || 'User') : roleInfo.userName);
  const effectiveUserSub = currentUser?.profile?.department
    ? `${currentUser.profile.department} • ${roleInfo.badgeText}`
    : (currentUser ? `Account: ${currentUser.email || roleInfo.badgeText}` : roleInfo.sub);

  return (
    <div className="min-h-screen w-full max-w-full bg-slate-50 flex text-slate-900 font-sans antialiased">
      {/* 1. Left Sidebar (Role-Specific Desktop Sidebar & Mobile Drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 h-screen bg-white border-r border-slate-200/90 flex flex-col transition-transform duration-150 ease-out md:sticky md:top-0 md:translate-x-0 md:w-60 md:h-screen md:flex md:flex-col md:shrink-0 lg:sticky lg:top-0 lg:h-screen lg:flex lg:flex-col lg:shrink-0 shadow-xl md:shadow-none shrink-0 ${
          isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Sidebar Header: Academio Logo (Clickable, returns to role Dashboard) + Mobile Close */}
        <div className="p-3 border-b border-slate-200/80 bg-white flex items-center justify-between gap-2 h-13 shrink-0">
          <button
            type="button"
            onClick={() => {
              setCurrentPage('dashboard');
              setIsMobileSidebarOpen(false);
            }}
            aria-label="Academio - Return to Dashboard"
            className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer p-1 rounded-lg hover:bg-slate-50 transition-colors"
          >
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.institutionName}
                className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-blue-600 group-hover:bg-blue-700 text-white flex items-center justify-center font-bold shadow-xs shrink-0 transition-colors">
                <GraduationCap size={18} />
              </div>
            )}
            <div className="min-w-0">
              <span className="text-sm font-bold tracking-tight text-slate-900 group-hover:text-blue-600 transition-colors leading-none block truncate">
                {branding.sidebarTitle}
              </span>
              <span className="text-[10px] text-slate-400 font-medium leading-tight block mt-0.5 truncate">
                {branding.sidebarSubtitle}
              </span>
            </div>
          </button>
          <button
            onClick={() => setIsMobileSidebarOpen(false)}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md md:hidden shrink-0"
            aria-label="Close menu"
            title="Close drawer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Current Persona Card (Click to open Settings & Profile) */}
        <button
          type="button"
          onClick={() => {
            setCurrentPage('settings');
            setIsMobileSidebarOpen(false);
          }}
          className="p-2.5 mx-2.5 mt-2.5 shrink-0 bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 rounded-lg text-left transition-colors cursor-pointer group"
          title="Open Settings & Profile"
        >
          <div className="flex items-center justify-between mb-1">
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${roleInfo.badgeColor}`}>
              {roleInfo.badgeText}
            </span>
            <span className="text-[10px] font-medium text-slate-400 group-hover:text-blue-600 transition-colors">
              Settings &rarr;
            </span>
          </div>
          <p className="text-xs font-bold text-slate-900 truncate">{effectiveUserName}</p>
          <p className="text-[10.5px] text-slate-500 font-medium truncate">{effectiveUserSub}</p>
        </button>

        {/* Sidebar Navigation Links */}
        <div className="flex-1 overflow-y-auto no-scrollbar px-2.5 py-2.5 space-y-0.5">
          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {currentRole.replace('_', ' ')} Navigation
          </div>
          {currentNavItems.map((item) => {
            const isActive =
              currentPage === item.id ||
              (item.id === 'settings' && ['settings', 'settings-profile', 'profile'].includes(currentPage)) ||
              (currentRole === 'admin' && (
                (item.id === 'teacher-management' && ['teacher-management', 'teachers'].includes(currentPage)) ||
                (item.id === 'student-management' && ['student-management', 'students'].includes(currentPage)) ||
                (item.id === 'user-management' && ['user-management', 'users'].includes(currentPage))
              )) ||
              (currentRole === 'teacher' && (
                (item.id === 'academic-management' && ['academic-management', 'attendance', 'ia-marks', 'assignments', 'assignment-marks'].includes(currentPage))
              )) ||
              (currentRole === 'class_teacher' && (
                (item.id === 'student-management' && ['student-management', 'student-requests'].includes(currentPage)) ||
                (item.id === 'academic-management' && ['academic-management', 'attendance', 'ia-marks', 'assignments'].includes(currentPage))
              )) ||
              (currentRole === 'student' && (
                (item.id === 'my-academics' && ['my-academics', 'attendance', 'ia-marks', 'assignments'].includes(currentPage))
              ));
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id === 'logout') {
                    if (onLogout) {
                      onLogout();
                    } else {
                      showToast(`Logged out from ${roleInfo.title}`, 'info');
                    }
                    return;
                  }
                  setCurrentPage(item.id);
                  setIsMobileSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-xs font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Icon size={20} stroke={1.75} className={isActive ? 'text-blue-400 shrink-0' : 'text-slate-400 shrink-0'} />
                  <span className="truncate">{item.label}</span>
                </div>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded font-semibold ${
                      isActive ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Sidebar Footer */}
        <div className="mt-auto shrink-0 p-2.5 border-t border-slate-100 bg-slate-50/70">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="font-medium truncate">{branding.academicTermLabel}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  if (isSupabaseConfigured) {
                    await refreshData();
                    showToast('Workspace synced with cloud', 'success');
                  } else {
                    showToast('Local workspace refreshed', 'info');
                  }
                }}
                disabled={isLoadingData}
                className="text-blue-600 font-semibold hover:underline disabled:opacity-50 cursor-pointer"
              >
                {isLoadingData ? 'Syncing...' : 'Sync'}
              </button>
              <button
                type="button"
                onClick={() => setIsLogoutConfirmOpen(true)}
                title="Log Out"
                aria-label="Log Out"
                className="p-1 rounded-md text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              >
                <LogOut size={13} />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Backdrop */}
      {isMobileSidebarOpen && (
        <div
          onClick={() => setIsMobileSidebarOpen(false)}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      {/* 2. Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0 max-w-full">
        {/* Streamlined Workspace Header (Breadcrumbs, Notifications & Settings Profile) */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-3.5 sm:px-6 h-13 shrink-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-1.5 -ml-1 rounded-md text-slate-700 hover:bg-slate-100 md:hidden shrink-0 flex items-center justify-center transition-colors"
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>

            {/* Breadcrumb & Section Title */}
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-slate-400 truncate">
                <span>{activeCollegeCode}</span>
                <span>/</span>
                <span className="capitalize">{currentRole.replace('_', ' ')}</span>
                <span>/</span>
                <span className="text-slate-700 capitalize font-semibold">{currentPage.replace('-', ' ')}</span>
              </div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight capitalize truncate">
                {currentPage.replace('-', ' ')}
              </h1>
            </div>
          </div>

          {/* Header Right Actions: Notifications & Settings Profile */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Connection Status Badge */}
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white shadow-2xs text-xs font-medium">
              <span className={`w-2 h-2 rounded-full ${isSupabaseConfigured ? 'bg-emerald-500' : 'bg-amber-400'}`} />
              <span className="text-slate-600">
                {isSupabaseConfigured ? 'Live System' : 'Demo Mode'}
              </span>
              {isSupabaseConfigured && (
                <button
                  onClick={() => refreshData()}
                  disabled={isLoadingData}
                  className="ml-1 text-slate-400 hover:text-blue-600 transition-colors disabled:opacity-50 cursor-pointer"
                  title="Refresh cloud data"
                  aria-label="Refresh cloud data"
                >
                  <span className={isLoadingData ? 'animate-spin inline-block' : ''}>↻</span>
                </button>
              )}
            </div>

            {/* Notification Bell with Dropdown */}
            <div className="relative">
              <button
                onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                className="relative p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors shadow-2xs"
                title="Notifications & Alerts"
                aria-label="Notifications"
              >
                <Bell size={15} />
                {(isSupabaseConfigured ? unreadNotificationsCount > 0 : visibleAlerts.length > 0) && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full ring-2 ring-white" />
                )}
              </button>

              {isNotificationsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsNotificationsOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 bg-white text-gray-900 border border-gray-200 rounded-2xl shadow-xl z-50 p-3 sm:p-4 animate-in fade-in zoom-in-95 duration-100">
                    <div className="flex items-center justify-between pb-2 border-b border-gray-100 mb-2">
                      <div>
                        <h4 className="text-xs font-black text-gray-900">Notifications & Audit Center</h4>
                        <p className="text-[10px] text-gray-400">Alerts, broadcasts, and system event logs</p>
                      </div>
                      <div className="flex items-center gap-1">
                        {notificationTab === 'alerts' ? (
                          <span className="text-[10px] font-bold bg-rose-50 text-rose-600 border border-rose-200 px-2 py-0.5 rounded-full">
                            {isSupabaseConfigured
                              ? notifications.filter((n) => n.severity === 'critical').length
                              : visibleAlerts.filter((a) => a.severity === 'critical').length} Critical
                          </span>
                        ) : notificationTab === 'notices' ? (
                          <span className="text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">
                            {announcements.length} Notices
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-full">
                            {auditLogs.length} Events
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Section Switcher Tabs */}
                    <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl mb-3">
                      <button
                        onClick={() => setNotificationTab('alerts')}
                        className={`flex-1 py-1 rounded-lg text-xs font-medium transition-colors text-center ${
                          notificationTab === 'alerts'
                            ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        Alerts ({isSupabaseConfigured ? notifications.length : visibleAlerts.length})
                      </button>
                      <button
                        onClick={() => setNotificationTab('notices')}
                        className={`flex-1 py-1 rounded-lg text-xs font-medium transition-colors text-center ${
                          notificationTab === 'notices'
                            ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        Notices ({announcements.length})
                      </button>
                      {currentRole === 'admin' && (
                        <button
                          onClick={() => setNotificationTab('audit')}
                          className={`flex-1 py-1 rounded-lg text-xs font-medium transition-colors text-center flex items-center justify-center gap-1 ${
                            notificationTab === 'audit'
                              ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                              : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          <History size={12} className={notificationTab === 'audit' ? 'text-blue-600' : ''} />
                          Audit ({auditLogs.length})
                        </button>
                      )}
                    </div>

                    {/* Tab 1: Alerts */}
                    {notificationTab === 'alerts' && (
                      <div className="py-1 space-y-2 max-h-72 overflow-y-auto">
                        {isSupabaseConfigured && (
                          <div className="flex items-center justify-between px-1 pb-1 text-[11px] text-slate-500 border-b border-gray-100">
                            <span>{unreadNotificationsCount} unread</span>
                            {unreadNotificationsCount > 0 && (
                              <button
                                onClick={() => markAllNotificationsRead()}
                                className="text-[10px] font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCheck size={12} />
                                Mark all read
                              </button>
                            )}
                          </div>
                        )}

                        {isSupabaseConfigured && notificationsLoading && notifications.length === 0 && (
                          <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                            <span className="w-2.5 h-2.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                            <span>Loading alerts from cloud...</span>
                          </div>
                        )}

                        {isSupabaseConfigured && notificationsError && (
                          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100 text-[11px] text-rose-700 flex items-center justify-between">
                            <span>Notice: {notificationsError}</span>
                            <button
                              onClick={() => fetchNotifications()}
                              className="font-bold underline text-[10px]"
                            >
                              Retry
                            </button>
                          </div>
                        )}

                        {isSupabaseConfigured ? (
                          notifications.length === 0 && !notificationsLoading ? (
                            <div className="p-4 text-center text-xs text-gray-400">
                              No active academic alerts or notifications.
                            </div>
                          ) : (
                            notifications.slice(0, 6).map((notif) => (
                              <div
                                key={notif.id}
                                onClick={() => !notif.isRead && markNotificationRead(notif.id)}
                                className={`p-2.5 rounded-xl border text-xs text-left transition-colors cursor-pointer ${
                                  notif.isRead
                                    ? 'bg-gray-50/70 border-gray-100 text-slate-600'
                                    : 'bg-rose-50/40 border-rose-200/80 text-gray-900 shadow-2xs'
                                }`}
                              >
                                <div className="flex items-center justify-between mb-1 gap-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {!notif.isRead && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                                    )}
                                    <span className={`truncate ${notif.isRead ? 'font-medium text-slate-700' : 'font-bold text-slate-900'}`}>
                                      {notif.title}
                                    </span>
                                  </div>
                                  <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded-full border shrink-0 ${
                                    notif.severity === 'critical'
                                      ? 'bg-rose-100 text-rose-700 border-rose-200'
                                      : notif.severity === 'high'
                                      ? 'bg-amber-100 text-amber-700 border-amber-200'
                                      : notif.severity === 'normal'
                                      ? 'bg-blue-100 text-blue-700 border-blue-200'
                                      : 'bg-slate-100 text-slate-700 border-slate-200'
                                  }`}>
                                    {notif.severity}
                                  </span>
                                </div>
                                <p className="text-[11px] text-gray-500 line-clamp-2">{notif.message}</p>
                                <div className="flex items-center justify-between text-[10px] text-gray-400 mt-1 pt-1 border-t border-gray-100/60">
                                  <span>{notif.subjectName || notif.classroomName || 'System Advisory'}</span>
                                  <span>{notif.createdAt ? new Date(notif.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : ''}</span>
                                </div>
                              </div>
                            ))
                          )
                        ) : (
                          visibleAlerts.length === 0 ? (
                            <div className="p-4 text-center text-xs text-gray-400">
                              No active academic alerts or advisories.
                            </div>
                          ) : (
                            visibleAlerts.slice(0, 5).map((alert) => (
                              <div key={alert.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 text-xs text-left">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="font-bold text-gray-900 truncate">{alert.title}</span>
                                  <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider">
                                    {alert.severity}
                                  </span>
                                </div>
                                <p className="text-[11px] text-gray-500 line-clamp-2">{alert.reason}</p>
                                <p className="text-[10px] text-gray-400 mt-1">{alert.studentName} ({alert.studentUsn})</p>
                              </div>
                            ))
                          )
                        )}
                      </div>
                    )}

                    {/* Tab 2: Announcements & Notices */}
                    {notificationTab === 'notices' && (
                      <div className="py-1 space-y-2 max-h-72 overflow-y-auto">
                        {announcementsLoading && announcements.length === 0 && (
                          <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                            <span className="w-2.5 h-2.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                            <span>Loading notices from cloud...</span>
                          </div>
                        )}
                        {announcementsError && (
                          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100 text-[11px] text-rose-700 flex items-center justify-between">
                            <span>Notice: {announcementsError}</span>
                            <button
                              onClick={() => fetchAnnouncements()}
                              className="font-bold underline text-[10px]"
                            >
                              Retry
                            </button>
                          </div>
                        )}
                        {!announcementsLoading && announcements.length === 0 ? (
                          <div className="p-4 text-center text-xs text-gray-400">
                            No active announcements or circulars.
                          </div>
                        ) : (
                          announcements.slice(0, 4).map((ann) => (
                            <div key={ann.id} className="p-2.5 rounded-xl bg-blue-50/60 border border-blue-100 text-xs text-left space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <p className="font-bold text-blue-900 truncate">{ann.title}</p>
                                <span className={`text-[9px] font-bold uppercase px-1.5 py-0.2 rounded-full border ${
                                  ann.priority === 'urgent'
                                    ? 'bg-rose-100 text-rose-700 border-rose-200'
                                    : ann.priority === 'high'
                                    ? 'bg-amber-100 text-amber-700 border-amber-200'
                                    : 'bg-blue-100 text-blue-700 border-blue-200'
                                }`}>
                                  {ann.priority}
                                </span>
                              </div>
                              <p className="text-[11px] text-blue-800/80 line-clamp-2">{ann.content}</p>
                              <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-blue-100/60">
                                <span>{ann.authorName}</span>
                                <span>{ann.date || ann.createdAt?.split('T')[0]}</span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {/* Tab 3: Audit Logs */}
                    {notificationTab === 'audit' && (
                      <div className="py-1 space-y-2 max-h-72 overflow-y-auto">
                        {auditLogs.slice(0, 5).map((log) => (
                          <div key={log.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 text-xs text-left hover:border-gray-300 transition-colors">
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-bold text-gray-900 truncate">{log.action}</span>
                              <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full uppercase ${
                                log.status === 'warning'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}>
                                {log.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-600 line-clamp-2">{log.details}</p>
                            <div className="flex items-center justify-between text-[10px] text-gray-400 mt-1.5 pt-1 border-t border-gray-200/50">
                              <span className="font-medium text-gray-500">{log.performedBy} ({log.performerRole})</span>
                              <span>{log.timestamp}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 border-t border-gray-100 flex justify-between items-center text-[11px]">
                      {notificationTab === 'alerts' ? (
                        <button
                          onClick={() => {
                            setCurrentPage(
                              currentRole === 'student' ? 'my-academics' : 'dashboard'
                            );
                            setIsNotificationsOpen(false);
                          }}
                          className="text-blue-600 font-bold hover:underline"
                        >
                          View All Alerts
                        </button>
                      ) : notificationTab === 'notices' ? (
                        <button
                          onClick={() => {
                            setCurrentPage('announcements');
                            setIsNotificationsOpen(false);
                          }}
                          className="text-blue-600 font-bold hover:underline"
                        >
                          Open Announcements Board
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setCurrentPage('audit-logs');
                            setIsNotificationsOpen(false);
                          }}
                          className="text-purple-700 font-bold hover:underline flex items-center gap-1"
                        >
                          <History size={12} /> Open Full Audit Logs
                        </button>
                      )}
                      <div className="flex items-center gap-2">
                        {notificationTab !== 'notices' && (
                          <button
                            onClick={() => {
                              setCurrentPage('announcements');
                              setIsNotificationsOpen(false);
                            }}
                            className="text-blue-600 font-semibold hover:underline"
                          >
                            All Notices
                          </button>
                        )}
                        <button
                          onClick={() => setIsNotificationsOpen(false)}
                          className="text-gray-500 hover:text-black font-semibold"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Profile & Account shortcut -> Navigates to Settings */}
            <button
              onClick={() => setCurrentPage('settings')}
              className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors shadow-2xs group cursor-pointer"
              title="Go to Settings & Profile"
              aria-label="Settings and user profile"
            >
              <UserAvatar name={effectiveUserName} size="xs" variant="blue" />
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold text-slate-900 leading-tight truncate max-w-[110px] group-hover:text-blue-600 transition-colors">
                  {effectiveUserName.split(' ')[0]}
                </p>
                <p className="text-[10px] text-slate-400 leading-none capitalize">{currentRole.replace('_', ' ')}</p>
              </div>
            </button>
          </div>
        </header>

        {/* Main Page Workspace */}
        <main className="flex-1 overflow-x-hidden max-w-full p-3.5 sm:p-5 md:p-6 lg:p-7 max-w-7xl mx-auto w-full min-w-0">
          {children}
        </main>
      </div>

      {/* Sidebar Logout Confirmation Dialog */}
      {isLogoutConfirmOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-xl border border-gray-100 animate-in fade-in">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 mb-4">
              <LogOut size={22} />
            </div>
            <h3 className="text-base font-bold text-gray-900 mb-1">Confirm Logout</h3>
            <p className="text-xs text-gray-500 mb-5 leading-relaxed">
              Are you sure you want to log out of your Academio session? You will need your credentials to sign back in.
            </p>
            <div className="flex items-center justify-end gap-3 text-xs">
              <button
                type="button"
                onClick={() => setIsLogoutConfirmOpen(false)}
                className="px-4 py-2 border border-gray-200 text-gray-700 font-bold rounded-xl hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsLogoutConfirmOpen(false);
                  setIsMobileSidebarOpen(false);
                  if (onLogout) {
                    onLogout();
                  } else {
                    showToast('Logged out of Academio Class Teacher session', 'info');
                  }
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl flex items-center gap-2 shadow-xs transition-colors"
              >
                <LogOut size={13} />
                <span>Yes, Log Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Container */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((toast) => {
          const typeColors = {
            success: 'bg-gray-950 text-white border-gray-800',
            info: 'bg-blue-900 text-white border-blue-700',
            warning: 'bg-amber-900 text-white border-amber-700',
            error: 'bg-rose-950 text-white border-rose-800'
          };
          const icons = {
            success: <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />,
            info: <Info size={16} className="text-blue-300 shrink-0" />,
            warning: <AlertCircle size={16} className="text-amber-300 shrink-0" />,
            error: <AlertCircle size={16} className="text-rose-400 shrink-0" />
          };
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto p-3.5 rounded-xl border shadow-xl flex items-center justify-between gap-3 text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 ${typeColors[toast.type]}`}
            >
              <div className="flex items-center gap-2">
                {icons[toast.type]}
                <span>{toast.message}</span>
              </div>
              <button
                onClick={() => dismissToast(toast.id)}
                className="text-gray-400 hover:text-white p-0.5"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
