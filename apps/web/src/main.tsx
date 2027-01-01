import { StrictMode, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Navigate, Outlet, createBrowserRouter, createMemoryRouter, useLocation, useRouteError } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { KalaError } from '@kala/types';
import { ActProvider, isSingleFile, signInProblem, useSession } from './lib/api';
import { Shell } from './components/Shell';
import { ButtonLink, Empty, Page } from './components/ui';
import { Landing, SignIn } from './pages/Landing';
import { Onboarding } from './pages/Onboarding';
import { Home } from './pages/Home';
import { Discover } from './pages/Discover';
import { EnterChallenge, Interpret, Upload } from './pages/Upload';
import { TheatrePage, Theatres } from './pages/Theatres';
import { ChallengePage, Challenges } from './pages/Challenges';
import { WorkPage } from './pages/WorkPage';
import { CollectionPage, Collections } from './pages/Collections';
import { ProfilePage } from './pages/ProfilePage';
import { Connections, Notifications } from './pages/Activity';
import { Messages } from './pages/Messages';
import { ShowcasePage } from './pages/Showcase';
import { Watch } from './pages/Watch';
import { Settings } from './pages/Settings';
import { Moderation } from './pages/Moderation';
import { Numbers } from './pages/Numbers';
import { Legal } from './pages/Legal';
import { DecisionsPage, Suspended } from './pages/Standing';
import { allowCounting, startCounting, reportError } from './lib/usage';
import './index.css';

function Members() {
  const { data: me, isPending } = useSession(), { pathname } = useLocation();
  if (isPending) return null;
  if (!me) return <Navigate to="/signin" replace state={{ from: pathname }} />;
  if (me.suspended) return <Suspended />;
  return me.onboarded ? <Outlet /> : <Navigate to="/welcome" replace state={{ from: pathname }} />;
}
function Start() {
  const { data: me, isPending } = useSession();
  if (isPending) return null;
  if (!me && signInProblem) return <SignIn />;
  if (me?.suspended) return <Suspended />;
  return !me ? <Landing /> : me.onboarded ? <Home /> : <Navigate to="/welcome" replace />;
}
/** The memory router used by the single-file demo has no scroll restoration of its own. */
function Root({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  useEffect(() => { if (isSingleFile) scrollTo(0, 0); }, [pathname]);
  return children;
}
const Lost = () => <Page narrow><Empty title="We can’t find that page"><ButtonLink to="/" look="quiet" className="mt-3">Go home</ButtonLink></Empty></Page>;
/** Someone who came for a work or a theatre, signed in and isn't a member yet joins first, then comes back to it. */
function JoinFirst({ children }: { children: ReactNode }) {
  const { data: me } = useSession(), { pathname } = useLocation();
  useEffect(() => { allowCounting(!!me?.countUse); }, [me?.countUse]);
  return me && !me.onboarded && !/^\/(welcome|signin|legal)/.test(pathname) ? <Navigate to="/welcome" replace state={{ from: pathname }} /> : children;
}
const Broken = () => { const e = useRouteError(); useEffect(() => { reportError(e); }, [e]); return <Page narrow><Empty title="Something went wrong">Reload the page to try again. Your work is saved.</Empty></Page>; };

const routes = [{
  element: <Root><JoinFirst><Shell embedded={isSingleFile} /></JoinFirst></Root>, errorElement: <Broken />,
  children: [
    { path: '/', element: <Start /> },
    { path: '/signin', element: <SignIn /> },
    { path: '/welcome', element: <Onboarding /> },
    { path: '/w/:id', element: <WorkPage /> },
    { path: '/c/:id', element: <CollectionPage /> },
    { path: '/challenges', element: <Challenges /> },
    { path: '/challenges/:id', element: <ChallengePage /> },
    { path: '/theatres', element: <Theatres /> },
    { path: '/theatres/:id', element: <TheatrePage /> },
    { path: '/theatres/:id/join/:code', element: <TheatrePage /> },
    { path: '/showcases/:id', element: <ShowcasePage /> },
    { path: '/watch', element: <Watch /> },
    { path: '/u/:username', element: <ProfilePage /> },
    { path: '/legal/:page', element: <Legal /> },
    { element: <Members />, children: [
      { path: '/discover', element: <Discover /> },
      { path: '/upload', element: <Upload /> },
      { path: '/upload/theatre/:id', element: <Upload /> },
      { path: '/upload/challenge/:id', element: <EnterChallenge /> },
      { path: '/upload/interpret/:id', element: <Interpret /> },
      { path: '/collections', element: <Collections /> },
      { path: '/connections', element: <Connections /> },
      { path: '/messages', element: <Messages /> },
      { path: '/messages/:username', element: <Messages /> },
      { path: '/notifications', element: <Notifications /> },
      { path: '/settings', element: <Settings /> },
      { path: '/decisions', element: <DecisionsPage /> },
      { path: '/admin', element: <Moderation /> },
      { path: '/admin/numbers', element: <Numbers /> },
    ] },
    { path: '*', element: <Lost /> },
  ],
}];

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: (n, e) => !(e instanceof KalaError) && n < 2 } } });
const router = isSingleFile ? createMemoryRouter(routes) : createBrowserRouter(routes);

startCounting();
createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={client}><ActProvider><RouterProvider router={router} /></ActProvider></QueryClientProvider></StrictMode>,
);
