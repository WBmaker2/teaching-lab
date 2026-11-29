import { createBrowserRouter } from 'react-router-dom';
import { Landing } from '../pages/Landing';
import { Login } from '../pages/Login';
import { Join } from '../pages/Join';
import { Privacy } from '../pages/Privacy';
import { Preview } from '../pages/Preview';
import { StudentHome } from '../pages/student/StudentHome';
import { LessonIntro } from '../pages/student/LessonIntro';
import { Session } from '../pages/student/Session';
import { Quiz } from '../pages/student/Quiz';
import { Report } from '../pages/student/Report';
import { TeacherDashboard } from '../pages/teacher/TeacherDashboard';
import { TeacherSettings } from '../pages/teacher/TeacherSettings';
import { ScenarioList } from '../pages/teacher/ScenarioList';
import { ScenarioBuilder } from '../pages/teacher/ScenarioBuilder';
import { Projector } from '../pages/teacher/Projector';
import { SessionReport } from '../pages/teacher/SessionReport';
import { FactoryHome } from '../pages/teacher/FactoryHome';
import { FactoryEditor } from '../pages/teacher/FactoryEditor';
import { Admin } from '../pages/teacher/Admin';
import { NotFound } from '../pages/NotFound';
import { RequireStudent, RequireTeacher } from '../components/routing/Guards';

export const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/login', element: <Login /> },
  { path: '/join', element: <Join /> },
  { path: '/privacy', element: <Privacy /> },
  { path: '/preview', element: <Preview /> },
  {
    path: '/student',
    element: (
      <RequireStudent>
        <StudentHome />
      </RequireStudent>
    ),
  },
  {
    path: '/student/lesson/:scenarioId',
    element: (
      <RequireStudent>
        <LessonIntro />
      </RequireStudent>
    ),
  },
  {
    path: '/student/session/:sessionId',
    element: (
      <RequireStudent>
        <Session />
      </RequireStudent>
    ),
  },
  {
    path: '/student/session/:sessionId/quiz',
    element: (
      <RequireStudent>
        <Quiz />
      </RequireStudent>
    ),
  },
  {
    path: '/student/session/:sessionId/report',
    element: (
      <RequireStudent>
        <Report />
      </RequireStudent>
    ),
  },
  {
    path: '/teacher',
    element: (
      <RequireTeacher>
        <TeacherDashboard />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/settings',
    element: (
      <RequireTeacher>
        <TeacherSettings />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/scenarios',
    element: (
      <RequireTeacher>
        <ScenarioList />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/scenarios/:scenarioId',
    element: (
      <RequireTeacher>
        <ScenarioBuilder />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/projector/:scenarioId',
    element: (
      <RequireTeacher>
        <Projector />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/sessions/:sessionId',
    element: (
      <RequireTeacher>
        <SessionReport />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/factory',
    element: (
      <RequireTeacher>
        <FactoryHome />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/factory/:bankId',
    element: (
      <RequireTeacher>
        <FactoryEditor />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/admin',
    element: (
      <RequireTeacher>
        <Admin />
      </RequireTeacher>
    ),
  },
  { path: '*', element: <NotFound /> },
]);
