import { Ban, Loader2, Mail } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { ApprovalCelebration } from './components/ApprovalCelebration';
import { CreatePost } from './components/CreatePost';
import { DailyRewardHost } from './components/DailyRewardModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InstallPrompt } from './components/InstallPrompt';
import { MobileShell } from './components/MobileShell';
import { NotificationGateModal } from './components/NotificationGateModal';
import { OfflineBanner } from './components/OfflineBanner';
import { WelcomeTour } from './components/WelcomeTour';
import { WhatsNewModal } from './components/WhatsNewModal';
import {
  subscribeCelebrations,
  useAssignments,
  type CelebrationPayload,
} from './hooks/useAssignments';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { useConversations } from './hooks/useConversations';
import { useMediaStatus } from './hooks/useMediaStatus';
import { useMusicStatus } from './hooks/useMusicStatus';
import { useNotifications } from './hooks/useNotifications';
import { usePresenceHeartbeat } from './hooks/usePresence';
import { usePushNotifications } from './hooks/usePushNotifications';
import { ThemeProvider } from './hooks/useTheme';
import { ToastProvider, useToast } from './hooks/useToast';
import { SUPPORT_EMAIL } from './lib/config';
import { Challenges } from './pages/Challenges';
import { ChatRoom } from './pages/ChatRoom';
import { Chats } from './pages/Chats';
import { ClassesPage } from './pages/Classes';
import { ClassPage } from './pages/ClassPage';
import { Explore } from './pages/Explore';
import { FollowRequests } from './pages/FollowRequests';
import { GemHistory } from './pages/GemHistory';
import { Hashtag } from './pages/Hashtag';
import { Home } from './pages/Home';
import { LoginPage } from './pages/LoginPage';
import { Notifications } from './pages/Notifications';
import { People } from './pages/People';
import { PostDetail } from './pages/PostDetail';
import { Profile } from './pages/Profile';
import { Reels } from './pages/Reels';
import { Settings } from './pages/Settings';
import { Shop } from './pages/Shop';
import { SignUpPage } from './pages/SignUpPage';
import { WelcomePage } from './pages/WelcomePage';

const AdminPanel = lazy(() =>
  import('./pages/admin/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const Dating = lazy(() => import('./pages/Dating').then((m) => ({ default: m.Dating })));
const StoryArchive = lazy(() =>
  import('./pages/StoryArchive').then((m) => ({ default: m.StoryArchive }))
);
const TermsPage = lazy(() =>
  import('./pages/legal/Terms').then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/legal/Privacy').then((m) => ({ default: m.PrivacyPage }))
);
const GuidelinesPage = lazy(() =>
  import('./pages/legal/Guidelines').then((m) => ({ default: m.GuidelinesPage }))
);
const DatingRulesPage = lazy(() =>
  import('./pages/legal/DatingRules').then((m) => ({ default: m.DatingRulesPage }))
);
const SafetyTipsPage = lazy(() =>
  import('./pages/legal/SafetyTips').then((m) => ({ default: m.SafetyTipsPage }))
);
const SupportPage = lazy(() =>
  import('./pages/legal/Support').then((m) => ({ default: m.SupportPage }))
);
const MusicTermsPage = lazy(() =>
  import('./pages/legal/MusicTerms').then((m) => ({ default: m.MusicTermsPage }))
);
const CaptionThis = lazy(() =>
  import('./pages/games/CaptionThis').then((m) => ({ default: m.CaptionThis }))
);
const EmojiGuess = lazy(() =>
  import('./pages/games/EmojiGuess').then((m) => ({ default: m.EmojiGuess }))
);
const GuessArena = lazy(() =>
  import('./pages/games/GuessArena').then((m) => ({ default: m.GuessArena }))
);
const GuessFootballer = lazy(() =>
  import('./pages/games/GuessFootballer').then((m) => ({ default: m.GuessFootballer }))
);
const NeverHaveIEver = lazy(() =>
  import('./pages/games/NeverHaveIEver').then((m) => ({ default: m.NeverHaveIEver }))
);
const ShengQuiz = lazy(() =>
  import('./pages/games/ShengQuiz').then((m) => ({ default: m.ShengQuiz }))
);
const TapBattle = lazy(() =>
  import('./pages/games/TapBattle').then((m) => ({ default: m.TapBattle }))
);
const TriviaMaster = lazy(() =>
  import('./pages/games/TriviaMaster').then((m) => ({ default: m.TriviaMaster }))
);
const TruthOrDare = lazy(() =>
  import('./pages/games/TruthOrDare').then((m) => ({ default: m.TruthOrDare }))
);
const SuperTournament = lazy(() =>
  import('./pages/games/SuperTournament').then((m) => ({ default: m.SuperTournament }))
);
const WouldYouRather = lazy(() =>
  import('./pages/games/WouldYouRather').then((m) => ({ default: m.WouldYouRather }))
);

function FullScreenLoader() {
  return (
    <MobileShell>
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#EC4899]" aria-label="Loading session" />
      </div>
    </MobileShell>
  );
}

function BannedAccountScreen({ onBack }: { onBack: () => void }) {
  return (
    <MobileShell>
      <main className="flex flex-1 flex-col items-center justify-center px-6 text-center space-y-5">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-rose-500/15 text-rose-500">
          <Ban size={32} />
        </div>
        <div className="space-y-2 max-w-xs">
          <h1 className="font-display text-xl font-extrabold text-[#111118] dark:text-white">
            Your account has been suspended 🚫
          </h1>
          <p className="text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
            If you think this is a mistake, contact support:{' '}
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="font-semibold text-[#EC4899] underline"
            >
              {SUPPORT_EMAIL}
            </a>
          </p>
        </div>
        <div className="w-full max-w-xs space-y-2.5 pt-2">
          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Suspended Account Appeal')}`}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-brand-gradient px-5 text-sm font-bold text-white shadow-brand-glow"
          >
            <Mail size={16} />
            <span>Contact support</span>
          </a>
          <button
            type="button"
            onClick={onBack}
            className="flex min-h-[44px] w-full items-center justify-center rounded-full border border-black/10 dark:border-white/15 px-5 text-xs font-semibold text-[#525266] dark:text-[#B4B4C7] cursor-pointer"
          >
            Back to welcome
          </button>
        </div>
      </main>
    </MobileShell>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function RedirectIfAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const [searchParams] = useSearchParams();
  if (loading) return <FullScreenLoader />;
  if (user) {
    const rawNext = searchParams.get('next') ?? '';
    const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/home';
    return <Navigate to={safeNext} replace />;
  }
  return <>{children}</>;
}

function SmartFallbackRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  return <Navigate to={user ? '/home' : '/'} replace />;
}

function BadgeSync() {
  useConversations();
  useNotifications();
  useAssignments({ enableCelebrationWatcher: true });
  usePushNotifications();
  return null;
}

function AppRoutes() {
  const navigate = useNavigate();
  const { user, bannedSuspended, clearBannedSuspended } = useAuth();
  const { showToast } = useToast();
  usePresenceHeartbeat(Boolean(user));
  useMusicStatus();
  useMediaStatus();
  const [celebrationQueue, setCelebrationQueue] = useState<CelebrationPayload[]>([]);

  useEffect(() => {
    return subscribeCelebrations((payload) => {
      setCelebrationQueue((prev) =>
        prev.some((p) => p.assignmentId === payload.assignmentId) ? prev : [...prev, payload]
      );
    });
  }, []);

  useEffect(() => {
    const onSwUpdate = (e: Event) => {
      const worker = (e as CustomEvent<{ worker?: ServiceWorker }>).detail?.worker;
      showToast('New version available, tap to refresh', 'info', {
        durationMs: 14000,
        onAction: () => {
          if (worker) {
            window.dispatchEvent(new CustomEvent('tc:sw-accept-update'));
            worker.postMessage({ type: 'SKIP_WAITING' });
          } else {
            window.location.reload();
          }
        },
      });
    };
    window.addEventListener('tc:sw-update', onSwUpdate);
    return () => window.removeEventListener('tc:sw-update', onSwUpdate);
  }, [showToast]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'tc:open-route' && typeof event.data.url === 'string') {
        const cleaned = event.data.url.replace(/^\/?#/, '');
        const target = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
        navigate(target);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [navigate]);

  if (bannedSuspended) {
    return <BannedAccountScreen onBack={clearBannedSuspended} />;
  }

  const activeCelebration = celebrationQueue[0] ?? null;

  return (
    <>
      <OfflineBanner />
      <InstallPrompt />
      {user && <BadgeSync />}
      {user && <NotificationGateModal />}
      {user && <DailyRewardHost />}
      {user && <WelcomeTour />}
      {user && <WhatsNewModal />}
      <AnimatePresence>
        {activeCelebration && (
          <ApprovalCelebration
            key={activeCelebration.assignmentId}
            payload={activeCelebration}
            onClose={() => setCelebrationQueue((prev) => prev.slice(1))}
          />
        )}
      </AnimatePresence>
      <Suspense fallback={<FullScreenLoader />}>
        <Routes>
          <Route
            path="/"
            element={
              <RedirectIfAuth>
                <WelcomePage />
              </RedirectIfAuth>
            }
          />
          <Route
            path="/login"
            element={
              <RedirectIfAuth>
                <LoginPage />
              </RedirectIfAuth>
            }
          />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/guidelines" element={<GuidelinesPage />} />
          <Route path="/dating-rules" element={<DatingRulesPage />} />
          <Route path="/safety-tips" element={<SafetyTipsPage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/music-terms" element={<MusicTermsPage />} />

          <Route
            path="/home"
            element={
              <RequireAuth>
                <Home />
              </RequireAuth>
            }
          />
          <Route
            path="/notifications"
            element={
              <RequireAuth>
                <Notifications />
              </RequireAuth>
            }
          />
          <Route
            path="/follow-requests"
            element={
              <RequireAuth>
                <FollowRequests />
              </RequireAuth>
            }
          />
          <Route
            path="/explore"
            element={
              <RequireAuth>
                <Explore />
              </RequireAuth>
            }
          />
          <Route
            path="/search"
            element={
              <RequireAuth>
                <Explore />
              </RequireAuth>
            }
          />
          <Route
            path="/hashtag/:tag"
            element={
              <RequireAuth>
                <Hashtag />
              </RequireAuth>
            }
          />
          <Route
            path="/post/:postId"
            element={
              <RequireAuth>
                <PostDetail />
              </RequireAuth>
            }
          />
          <Route
            path="/add"
            element={
              <RequireAuth>
                <CreatePost />
              </RequireAuth>
            }
          />
          <Route
            path="/profile"
            element={
              <RequireAuth>
                <Profile />
              </RequireAuth>
            }
          />
          <Route
            path="/profile/:userId"
            element={
              <RequireAuth>
                <Profile />
              </RequireAuth>
            }
          />
          <Route
            path="/settings"
            element={
              <RequireAuth>
                <Settings />
              </RequireAuth>
            }
          />
          <Route
            path="/story-archive"
            element={
              <RequireAuth>
                <StoryArchive />
              </RequireAuth>
            }
          />
          <Route
            path="/challenges"
            element={
              <RequireAuth>
                <Challenges />
              </RequireAuth>
            }
          />
          <Route
            path="/games"
            element={
              <RequireAuth>
                <Navigate to="/challenges?tab=games" replace />
              </RequireAuth>
            }
          />
          <Route
            path="/leaderboard"
            element={
              <RequireAuth>
                <Navigate to="/challenges?tab=leaderboard" replace />
              </RequireAuth>
            }
          />
          <Route
            path="/reels"
            element={
              <RequireAuth>
                <Reels />
              </RequireAuth>
            }
          />
          <Route
            path="/people"
            element={
              <RequireAuth>
                <People />
              </RequireAuth>
            }
          />
          <Route
            path="/shop"
            element={
              <RequireAuth>
                <Shop />
              </RequireAuth>
            }
          />
          <Route
            path="/gem-history"
            element={
              <RequireAuth>
                <GemHistory />
              </RequireAuth>
            }
          />
          <Route
            path="/games/truth-or-dare"
            element={
              <RequireAuth>
                <TruthOrDare />
              </RequireAuth>
            }
          />
          <Route
            path="/games/would-you-rather"
            element={
              <RequireAuth>
                <WouldYouRather />
              </RequireAuth>
            }
          />
          <Route
            path="/games/emoji-guess"
            element={
              <RequireAuth>
                <EmojiGuess />
              </RequireAuth>
            }
          />
          <Route
            path="/games/sheng-quiz"
            element={
              <RequireAuth>
                <ShengQuiz />
              </RequireAuth>
            }
          />
          <Route
            path="/games/tap-battle"
            element={
              <RequireAuth>
                <TapBattle />
              </RequireAuth>
            }
          />
          <Route
            path="/games/guess-footballer"
            element={
              <RequireAuth>
                <GuessFootballer />
              </RequireAuth>
            }
          />
          <Route
            path="/games/guess-arena"
            element={
              <RequireAuth>
                <GuessArena />
              </RequireAuth>
            }
          />
          <Route
            path="/games/super-tournament"
            element={
              <RequireAuth>
                <SuperTournament />
              </RequireAuth>
            }
          />
          <Route
            path="/games/caption-this"
            element={
              <RequireAuth>
                <CaptionThis />
              </RequireAuth>
            }
          />
          <Route
            path="/games/never-have-i-ever"
            element={
              <RequireAuth>
                <NeverHaveIEver />
              </RequireAuth>
            }
          />
          <Route
            path="/games/trivia-master"
            element={
              <RequireAuth>
                <TriviaMaster />
              </RequireAuth>
            }
          />
          <Route
            path="/chats"
            element={
              <RequireAuth>
                <Chats />
              </RequireAuth>
            }
          />
          <Route
            path="/chats/:conversationId"
            element={
              <RequireAuth>
                <ChatRoom />
              </RequireAuth>
            }
          />
          <Route
            path="/classes"
            element={
              <RequireAuth>
                <ClassesPage />
              </RequireAuth>
            }
          />
          <Route
            path="/classes/:classId"
            element={
              <RequireAuth>
                <ClassPage />
              </RequireAuth>
            }
          />
          <Route
            path="/dating"
            element={
              <RequireAuth>
                <Dating />
              </RequireAuth>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireAuth>
                <AdminPanel />
              </RequireAuth>
            }
          />

          <Route path="*" element={<SmartFallbackRoute />} />
        </Routes>
      </Suspense>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
