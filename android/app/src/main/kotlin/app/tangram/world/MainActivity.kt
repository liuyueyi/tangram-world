package app.tangram.world

import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewTreeObserver
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.ui.platform.ComposeView
import app.tangram.world.data.LevelBook
import app.tangram.world.data.LevelRepository
import app.tangram.world.data.ProgressStore
import app.tangram.world.data.WorkStore
import app.tangram.world.sound.SoundFx
import app.tangram.world.ui.SplashOverlay
import app.tangram.world.ui.theme.TangramTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** 启动页最少展示时长：即使题库解析很快，也让玩家看清 Splash 与七巧小知识，而不是一闪而过。 */
private const val MIN_SPLASH_MS = 1600L

/**
 * 启动流程（按可见顺序）：
 *  1. 系统预览窗口：主题 windowBackground = splash_window（纸感底色 + 居中七巧板标志），
 *     Android 12+ 走系统 SplashScreen（values-v31 主题），点击图标后立刻出现，没有白屏；
 *  2. 原生启动页 SplashOverlay：onCreate 里同步 addView，首帧即显示，含品牌标志与轮播知识卡片；
 *  3. 后台线程解析 levels.json，同时初始化音效与作品存储；
 *  4. 数据就绪且启动页已展示满 MIN_SPLASH_MS 后，添加 ComposeView 渲染主界面，
 *     等 Compose 首帧真正上屏再把原生启动页淡出移除。
 */
class MainActivity : ComponentActivity() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val handler = Handler(Looper.getMainLooper())
    private var sound: SoundFx? = null
    private var splashHidden = false
    private var hidePending = false

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)

        val appContext = applicationContext
        val root = FrameLayout(this)
        val splash = SplashOverlay(this)
        root.addView(splash, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        setContentView(root)

        val progress = ProgressStore(appContext)
        scope.launch {
            val started = SystemClock.uptimeMillis()
            val book = withContext(Dispatchers.IO) { LevelRepository.load(appContext) }
            val fx = SoundFx(appContext)
            val workStore = WorkStore(appContext)
            sound = fx
            // 数据一就绪就立刻开始组装 Compose 主界面（与启动页的最短展示时间重叠，不额外等待）
            if (!isFinishing && !isDestroyed) {
                showApp(root, splash, book, progress, fx, workStore, started + MIN_SPLASH_MS)
            }
        }
    }

    private fun showApp(
        root: FrameLayout,
        splash: SplashOverlay,
        book: LevelBook,
        progress: ProgressStore,
        fx: SoundFx,
        workStore: WorkStore,
        minShowUntil: Long,
    ) {
        val content = ComposeView(this)
        root.addView(content, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        content.setContent {
            TangramTheme {
                TangramApp(book = book, progress = progress, sound = fx, workStore = workStore)
            }
        }

        // Compose 首帧真正画出来（post 到当前帧绘制结束后）且启动页已展示满 MIN_SPLASH_MS 再淡出
        content.viewTreeObserver.addOnDrawListener(object : ViewTreeObserver.OnDrawListener {
            override fun onDraw() {
                content.post { scheduleHide(root, splash, content, this, minShowUntil) }
            }
        })
        // 兜底：极端情况下首帧回调未触发，也保证启动页不会一直停留
        handler.postDelayed({ hideSplash(root, splash, content, null) }, 8000L)
    }

    private fun scheduleHide(
        root: FrameLayout,
        splash: SplashOverlay,
        content: ComposeView,
        listener: ViewTreeObserver.OnDrawListener,
        minShowUntil: Long,
    ) {
        if (hidePending || splashHidden) return
        hidePending = true
        val remain = (minShowUntil - SystemClock.uptimeMillis()).coerceAtLeast(0L)
        if (remain > 0) {
            handler.postDelayed({ hideSplash(root, splash, content, listener) }, remain)
        } else {
            hideSplash(root, splash, content, listener)
        }
    }

    private fun hideSplash(
        root: FrameLayout,
        splash: SplashOverlay,
        content: ComposeView,
        listener: ViewTreeObserver.OnDrawListener?,
    ) {
        if (splashHidden || isFinishing || isDestroyed) return
        splashHidden = true
        handler.removeCallbacksAndMessages(null)
        if (listener != null && content.viewTreeObserver.isAlive) {
            content.viewTreeObserver.removeOnDrawListener(listener)
        }
        splash.animate()
            .alpha(0f)
            .setDuration(260L)
            .withEndAction { root.removeView(splash) }
            .start()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        scope.cancel()
        sound?.release()
        sound = null
        super.onDestroy()
    }
}
