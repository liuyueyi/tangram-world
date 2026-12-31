import { useEffect } from 'react'
import { Analytics } from '@vercel/analytics/react'
import { Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { ArrowLeft, Compass, Home } from 'lucide-react'
import { Navbar } from './components/Navbar'
import { Footer } from './components/Footer'
import { SeoManager } from './components/SeoManager'
import { AuthBootstrap } from './components/auth/AuthBootstrap'
import { RingMotif } from './components/RingMotif'
import { I18nProvider } from './i18n/I18nProvider'
import { Link } from './i18n/router'
import { stripLocalePrefix } from './i18n/locale'
import { t } from './i18n'
import { HomePage } from './pages/HomePage'
import { PlayPage } from './pages/PlayPage'
import { GamePage } from './pages/GamePage'
import { DailyPage } from './pages/DailyPage'
import { CreatePage } from './pages/CreatePage'
import { GalleryPage } from './pages/GalleryPage'
import { CommunityPage } from './pages/CommunityPage'
import { WorkDetailPage } from './pages/WorkDetailPage'
import { ChallengePage } from './pages/ChallengePage'
import { LearnPage } from './pages/LearnPage'
import { ProfilePage } from './pages/ProfilePage'
import { LoginPage } from './pages/LoginPage'
import { LeaderboardPage } from './pages/LeaderboardPage'
import { LevelEditorPage } from './pages/LevelEditorPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { TermsPage } from './pages/TermsPage'
import { SupportPage } from './pages/SupportPage'
import { loadRemoteOverrides } from './data/levelOverrides'

/** 游戏进行中的沉浸式页面：不显示页脚，让注意力留在拼图上 */
const IMMERSIVE_PATTERN = /^\/(play\/[^/]+|daily|challenge)\/?$/

function ScrollManager() {
  const { pathname, hash, key } = useLocation()

  useEffect(() => {
    if (hash) return
    // 关闭平滑滚动，切换页面时直接回到顶部
    const root = document.documentElement
    const previous = root.style.scrollBehavior
    root.style.scrollBehavior = 'auto'
    window.scrollTo(0, 0)
    root.style.scrollBehavior = previous
  }, [pathname, hash, key])

  return null
}

/** 启动时拉取服务端发布的关卡覆盖（编辑页保存后所有访客立即看到新剪影） */
function RemoteOverridesLoader() {
  useEffect(() => {
    void loadRemoteOverrides()
  }, [])
  return null
}

function NotFoundPage() {
  return (
    <div className="container-page relative flex min-h-[64vh] flex-col items-center justify-center overflow-hidden py-20 text-center">
      <div className="pointer-events-none absolute left-1/2 top-10 h-72 w-72 -translate-x-1/2 opacity-30">
        <RingMotif className="h-full w-full animate-spin-slow" thickness={20} gap={7} />
      </div>
      <div className="relative">
        <div className="text-[88px] font-extrabold leading-none tracking-[-0.06em] text-ink sm:text-[120px]">404</div>
        <h1 className="mt-4 text-2xl font-extrabold tracking-[-0.02em] text-ink sm:text-3xl">{t('这块板，拼不进这张图。')}</h1>
        <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-ink-soft">
          {t('你访问的页面不存在，或者已经被移走了。不如回到首页，或者直接去挑一关七巧板试试。')}
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/" className="btn btn-primary">
            <Home size={16} /> {t('回到首页')}
          </Link>
          <Link to="/play" className="btn btn-outline">
            <Compass size={16} /> {t('去玩七巧板')}
          </Link>
          <Link to="/gallery" className="btn btn-outline">
            <ArrowLeft size={16} /> {t('逛作品图鉴')}
          </Link>
        </div>
      </div>
    </div>
  )
}

function AppShell() {
  const location = useLocation()
  const immersive = IMMERSIVE_PATTERN.test(stripLocalePrefix(location.pathname))

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <ScrollManager />
      <SeoManager />
      <Analytics />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {t('跳到主要内容')}
      </a>
      <Navbar />
      <AuthBootstrap />
      <RemoteOverridesLoader />
      <main id="main-content" className="flex-1">
        <Outlet />
      </main>
      {!immersive && <Footer />}
    </div>
  )
}

function routeChildren() {
  return [
    <Route key="home" index element={<HomePage />} />,
    <Route key="play" path="play" element={<PlayPage />} />,
    <Route key="game" path="play/:levelId" element={<GamePage />} />,
    <Route key="daily" path="daily" element={<DailyPage />} />,
    <Route key="create" path="create" element={<CreatePage />} />,
    <Route key="gallery" path="gallery" element={<GalleryPage />} />,
    <Route key="explore" path="explore" element={<CommunityPage />} />,
    <Route key="work" path="gallery/:workId" element={<WorkDetailPage />} />,
    <Route key="challenge" path="challenge" element={<ChallengePage />} />,
    <Route key="learn" path="learn" element={<LearnPage />} />,
    <Route key="profile" path="profile" element={<ProfilePage />} />,
    <Route key="login" path="login" element={<LoginPage />} />,
    <Route key="leaderboard" path="leaderboard" element={<LeaderboardPage />} />,
    <Route key="editor" path="editor" element={<LevelEditorPage />} />,
    <Route key="privacy" path="privacy" element={<PrivacyPage />} />,
    <Route key="terms" path="terms" element={<TermsPage />} />,
    <Route key="support" path="support" element={<SupportPage />} />,
    <Route key="notfound" path="*" element={<NotFoundPage />} />,
  ]
}

export default function App() {
  return (
    <I18nProvider>
      <Routes>
        <Route path="/" element={<AppShell />}>
          {routeChildren()}
        </Route>
        <Route path="/en" element={<AppShell />}>
          {routeChildren()}
        </Route>
      </Routes>
    </I18nProvider>
  )
}
