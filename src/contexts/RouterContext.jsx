import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'

import App from '@/App'
import CreateTask from '@/views/ChoreEdit/CreateTask'
import LegacyEditRedirect from '@/views/ChoreEdit/LegacyEditRedirect'
import Error from '@/views/Error'
import AccountSettings from '@/views/Settings/AccountSettings'
import AdvancedSettings from '@/views/Settings/AdvancedSettings'
import BridgeSettings from '@/views/Settings/BridgeSettings'
import ChildUserSettings from '@/views/Settings/ChildUserSettings'
import CircleSettings from '@/views/Settings/CircleSettings'
import DeveloperSettings from '@/views/Settings/DeveloperSettings'
import Settings from '@/views/Settings/Settings'
import SettingsOverview from '@/views/Settings/SettingsOverview'
import SettingsRoutes from '@/views/Settings/SettingsRoutes'
import ThemeSettings from '@/views/Settings/ThemeSettings'

import GlobalSearchPage from '../search/GlobalSearchPage'
import { ACCOUNT_DELETION_PATH } from '../utils/AccountDeletionLink'
import { BASE_PATH } from '../utils/BasePath'
import { syncWithHomeAssistantPanel } from '../utils/HomeAssistantPanel'
import AgendaView from '../views/Agenda/AgendaView'
import AuthenticationLoading from '../views/Authorization/Authenticating'
import DeleteAccountView from '../views/Authorization/DeleteAccountView'
import ForgotPasswordView from '../views/Authorization/ForgotPasswordView'
import LoginSettings from '../views/Authorization/LoginSettings'
import LoginView from '../views/Authorization/LoginView'
import SignupView from '../views/Authorization/Signup'
import UpdatePasswordView from '../views/Authorization/UpdatePasswordView'
import ChoreView from '../views/ChoreEdit/ChoreView'
import ArchivedTasks from '../views/Chores/ArchivedTasks'
import MyChores from '../views/Chores/MyChores'
import JoinCircleView from '../views/Circles/JoinCircle'
import NotFound from '../views/components/NotFound'
import FilterView from '../views/Filters/FilterView'
import ChoreHistory from '../views/History/ChoreHistory'
import DefaultViewRoute from '../views/Home/DefaultViewRoute'
import HomeView from '../views/Home/HomeView'
import LabelDetailView from '../views/Labels/LabelDetailView'
import LabelView from '../views/Labels/LabelView'
import Landing from '../views/Landing/Landing'
import MoreView from '../views/More/MoreView'
import BridgeIntroView from '../views/Onboarding/BridgeIntroView'
import CircleInviteView from '../views/Onboarding/CircleInviteView'
import CircleSetupView from '../views/Onboarding/CircleSetupView'
import CircleWaitingView from '../views/Onboarding/CircleWaitingView'
import GetStartedView from '../views/Onboarding/GetStartedView'
import HeardAboutView from '../views/Onboarding/HeardAboutView'
import OnboardingView from '../views/Onboarding/OnboardingView'
import StarterTasksView from '../views/Onboarding/StarterTasksView'
import WorkspaceReadyView from '../views/Onboarding/WorkspaceReadyView'
import PaymentCancelledView from '../views/Payments/PaymentFailView'
import PaymentSuccessView from '../views/Payments/PaymentSuccessView'
import PrivacyPolicyView from '../views/PrivacyPolicy/PrivacyPolicyView'
import ProjectView from '../views/Projects/ProjectView'
import APITokenSettings from '../views/Settings/APITokenSettings'
import AwaySettings from '../views/Settings/AwaySettings'
import CalendarSettings from '../views/Settings/CalendarSettings'
import ConnectionSettings from '../views/Settings/ConnectionSettings'
import HomeSectionsSettings from '../views/Settings/HomeSectionsSettings'
import IntegrationsSettings from '../views/Settings/IntegrationsSettings'
import LayoutSettings from '../views/Settings/LayoutSettings'
import LocalizationSettings from '../views/Settings/LocalizationSettings'
import MCPSettings from '../views/Settings/MCPSettings'
import MFASettings from '../views/Settings/MFASettings'
import NotificationIntegrationsSettings from '../views/Settings/NotificationIntegrationsSettings'
import NotificationSetting from '../views/Settings/NotificationSetting'
import PrivacyAnalyticsSettings from '../views/Settings/PrivacyAnalyticsSettings'
import ProfileSettings from '../views/Settings/ProfileSettings'
import QuickAddSettings from '../views/Settings/QuickAddSettings'
import StorageSettings from '../views/Settings/StorageSettings'
import WebhookSettings from '../views/Settings/WebhookSettings'
import WidgetSettings from '../views/Settings/WidgetSettings'
import TemplatesView from '../views/Templates/TemplatesView'
import TermsView from '../views/Terms/TermsView'
import TestView from '../views/TestView/Test'
import ThingsHistory from '../views/Things/ThingsHistory'
import ThingsView from '../views/Things/ThingsView'
import TimerDetails from '../views/Timer/TimerDetails'
import UserActivities from '../views/User/UserActivities'
import UserPoints from '../views/User/UserPoints'
const routes = [
  {
    path: '/',
    element: <App />,
    errorElement: <Error />,
    children: [
      {
        path: '/',
        element: <DefaultViewRoute />,
      },
      {
        path: '/home',
        element: <HomeView />,
      },
      {
        path: '/today',
        element: <AgendaView key='today' days={1} />,
      },
      {
        path: '/upcoming',
        element: <AgendaView key='upcoming' days={7} />,
      },
      {
        path: '/more',
        element: <MoreView />,
      },
      {
        path: '/settings',
        element: <SettingsRoutes />,
        children: [
          {
            index: true,
            element: <SettingsOverview />,
          },
          {
            path: 'detailed',
            element: <Settings />,
          },
          {
            path: 'profile',
            element: <ProfileSettings />,
          },
          {
            path: 'away',
            element: <AwaySettings />,
          },
          {
            path: 'circle',
            element: <CircleSettings />,
          },
          {
            path: 'account',
            element: <AccountSettings />,
          },
          {
            path: 'subaccounts',
            element: <ChildUserSettings />,
          },
          {
            path: 'webhooks',
            element: <WebhookSettings />,
          },
          {
            path: 'integrations',
            element: <IntegrationsSettings />,
          },
          {
            path: 'notification-integrations',
            element: <NotificationIntegrationsSettings />,
          },
          {
            path: 'notifications',
            element: <NotificationSetting />,
          },
          {
            path: 'mfa',
            element: <MFASettings />,
          },
          {
            path: 'apitokens',
            element: <APITokenSettings />,
          },
          {
            path: 'mcp',
            element: <MCPSettings />,
          },
          {
            path: 'bridge',
            element: <BridgeSettings />,
          },
          {
            path: 'calendar',
            element: <CalendarSettings />,
          },
          {
            path: 'storage',
            element: <StorageSettings />,
          },
          {
            path: 'connection',
            element: <ConnectionSettings />,
          },
          {
            path: 'home-sections',
            element: <HomeSectionsSettings />,
          },
          {
            path: 'quick-add',
            element: <QuickAddSettings />,
          },
          {
            path: 'layout',
            element: <LayoutSettings />,
          },
          {
            path: 'theme',
            element: <ThemeSettings />,
          },
          {
            path: 'widgets',
            element: <WidgetSettings />,
          },
          {
            path: 'localization',
            element: <LocalizationSettings />,
          },
          {
            path: 'advanced',
            element: <AdvancedSettings />,
          },
          {
            path: 'privacy',
            element: <PrivacyAnalyticsSettings />,
          },
          {
            path: 'developer',
            element: <DeveloperSettings />,
          },
        ],
      },
      {
        path: '/chores',
        element: <MyChores />,
      },
      {
        path: '/search',
        element: <GlobalSearchPage />,
      },
      {
        path: '/templates',
        element: <TemplatesView />,
      },
      {
        path: '/archived',
        element: <ArchivedTasks />,
      },
      {
        path: '/chores/:choreId/edit',
        element: <LegacyEditRedirect />,
      },
      {
        path: '/chores/:choreId',
        element: <ChoreView />,
      },
      {
        path: '/chores/create',
        element: <CreateTask />,
      },
      {
        path: '/chores/:choreId/history',
        element: <ChoreHistory />,
      },
      {
        path: '/chores/:choreId/timer',
        element: <TimerDetails />,
      },
      {
        path: '/my/chores',
        element: <MyChores />,
      },
      {
        path: '/activities',
        element: <UserActivities />,
      },
      {
        path: '/points',
        element: <UserPoints />,
      },
      {
        path: '/login',
        element: <LoginView />,
      },
      {
        path: '/login/settings',
        element: <LoginSettings />,
      },
      {
        path: '/signup',
        element: <SignupView />,
      },
      {
        path: '/onboarding',
        element: <OnboardingView />,
      },
      {
        path: '/get-started',
        element: <GetStartedView />,
      },
      {
        path: '/ready',
        element: <WorkspaceReadyView />,
      },
      {
        path: '/circle-setup',
        element: <CircleSetupView />,
      },
      {
        path: '/circle-waiting',
        element: <CircleWaitingView />,
      },
      {
        path: '/circle-invite',
        element: <CircleInviteView />,
      },
      {
        path: '/bridge-intro',
        element: <BridgeIntroView />,
      },
      {
        path: '/heard-about',
        element: <HeardAboutView />,
      },
      {
        path: '/starter',
        element: <StarterTasksView />,
      },

      {
        path: '/auth/:provider',
        element: <AuthenticationLoading />,
      },
      {
        path: '/welcome',
        element: <Landing />,
      },
      {
        path: '/test',
        element: <TestView />,
      },
      {
        path: '/forgot-password',
        element: <ForgotPasswordView />,
      },
      {
        path: '/password/update',
        element: <UpdatePasswordView />,
      },
      {
        path: ACCOUNT_DELETION_PATH,
        element: <DeleteAccountView />,
      },
      {
        path: '/privacy',
        element: <PrivacyPolicyView />,
      },
      {
        path: '/terms',
        element: <TermsView />,
      },
      {
        path: 'circle/join',
        element: <JoinCircleView />,
      },
      {
        path: 'payments/success',
        element: <PaymentSuccessView />,
      },
      {
        path: 'payments/cancel',
        element: <PaymentCancelledView />,
      },
      {
        path: '/things',
        element: <ThingsView />,
      },
      {
        path: 'things/:id',
        element: <ThingsHistory />,
      },
      {
        path: 'labels/',
        element: <LabelView />,
      },
      {
        path: 'labels/:labelId',
        element: <LabelDetailView />,
      },
      {
        path: 'rewards/',
        element: <Navigate to='/points?tab=rewards' replace />,
      },
      {
        path: 'projects/',
        element: <ProjectView />,
      },
      {
        path: 'filters/',
        element: <FilterView />,
      },
      {
        path: '*',
        element: <NotFound />,
      },
    ],
  },
  // Outside App on purpose: no session, nav bar or first-launch redirect.
  // `DEV` is false in a build, which drops the preview from the bundle.
  ...(import.meta.env.DEV
    ? [
        {
          path: '/debug/onboarding',
          lazy: async () => ({
            Component: (await import('../dev/onboarding/OnboardingDebugView'))
              .default,
          }),
        },
      ]
    : []),
]

// basename lets the app run under a runtime path prefix (e.g. Home Assistant ingress).
// BASE_PATH defaults to '', so the default deployment is unchanged.
const Router = createBrowserRouter(routes, { basename: BASE_PATH || '/' })
syncWithHomeAssistantPanel(Router)

const RouterContext = ({ children }) => {
  return <RouterProvider router={Router} />
}

export default RouterContext
