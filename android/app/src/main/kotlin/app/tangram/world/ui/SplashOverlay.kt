package app.tangram.world.ui

import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.Space
import android.widget.TextView
import androidx.compose.ui.graphics.toArgb
import androidx.core.view.ViewCompat
import androidx.compose.ui.graphics.Color as ComposeColor
import androidx.core.view.WindowInsetsCompat
import app.tangram.world.R
import app.tangram.world.i18n.AppLang
import app.tangram.world.i18n.Strings
import app.tangram.world.ui.theme.Tw

/**
 * 原生启动页（纯 Android View，不经过 Compose）：
 * Activity 首帧就把它画出来（几百毫秒内可见），七巧板标志居中——与主题 splash_window
 * 预览窗口里的标志位置重合，底部轮播七巧小知识，直到题库解析完成、Compose 主界面首帧
 * 上屏后再由 MainActivity 淡出移除。Compose 的首次初始化被藏在这层可见的启动页后面。
 */
class SplashOverlay(context: android.content.Context) : FrameLayout(context) {

    private val s = Strings(
        AppLang.of(
            context
                .getSharedPreferences("tangram_progress", android.content.Context.MODE_PRIVATE)
                .getString("lang", AppLang.AUTO.code)
        ).resolve()
    )
    private val density = resources.displayMetrics.density
    private val handler = Handler(Looper.getMainLooper())
    private var tipIndex = 0

    private val logo: ImageView
    private val brand: LinearLayout
    private val tipTitle: TextView
    private val tipBody: TextView
    private val tipCount: TextView
    private val bottomBlock: LinearLayout

    private val ticker = object : Runnable {
        override fun run() {
            tipIndex = (tipIndex + 1) % KnowledgeTips.list.size
            bindTip()
            handler.postDelayed(this, TIP_INTERVAL_MS)
        }
    }

    init {
        setBackgroundColor(Tw.Paper.toArgb())

        logo = ImageView(context).apply {
            setImageResource(R.drawable.splash_logo)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = LinearLayout.LayoutParams(dp(116), dp(116))
        }

        brand = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            addView(logo)
            addView(space(22))
            // 纵向 LinearLayout 默认给子 View 的宽度是 MATCH_PARENT，品牌文字必须显式 WRAP_CONTENT，
            // 否则在 WRAP_CONTENT 的父容器里会被压窄裁切
            addView(
                label(s.t("七巧世界", "Tangram World"), 28f, Tw.Ink, Typeface.BOLD, if (s.en) 0.02f else 0.04f),
                LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT),
            )
            addView(space(4))
            addView(
                label(
                    s.t("拼出无限可能", "Endless shapes, endless play"),
                    12f,
                    Tw.Muted,
                    Typeface.BOLD,
                    if (s.en) 0.04f else 0.12f,
                ),
                LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT),
            )
        }
        addView(brand, LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER))

        tipCount = label("", 11f, Tw.Muted, Typeface.BOLD)
        tipTitle = label("", 16f, Tw.Ink, Typeface.BOLD)
        tipBody = label("", 13f, Tw.InkSoft, Typeface.NORMAL).apply {
            setLineSpacing(dp(4).toFloat(), 1f)
        }

        val card = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(24).toFloat()
                setColor(Color.WHITE)
                setStroke(dp(1), Tw.Line.toArgb())
            }
            setPadding(dp(18), dp(16), dp(18), dp(16))

            val header = LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            header.addView(label(s.t("七巧小知识", "Tangram Fact"), 12f, Tw.Blue, Typeface.BOLD, 0.08f))
            header.addView(Space(context).apply { layoutParams = LinearLayout.LayoutParams(0, 1, 1f) })
            header.addView(tipCount)
            addView(header)

            addView(tipTitle, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { topMargin = dp(12) })
            addView(tipBody, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(6) })
        }

        val loading = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(
                ProgressBar(context, null, android.R.attr.progressBarStyleSmall).apply {
                    indeterminateTintList = ColorStateList.valueOf(Tw.Blue.toArgb())
                    layoutParams = LinearLayout.LayoutParams(dp(16), dp(16))
                }
            )
            addView(space(8))
            addView(label(s.t("正在准备七巧板…", "Preparing your tangram…"), 12f, Tw.Muted, Typeface.BOLD))
        }

        bottomBlock = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            addView(card, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            addView(loading, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { topMargin = dp(18) })
        }
        addView(
            bottomBlock,
            LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply {
                leftMargin = dp(24)
                rightMargin = dp(24)
                bottomMargin = dp(26)
            }
        )

        ViewCompat.setOnApplyWindowInsetsListener(this) { _, insets ->
            val bottom = insets.getInsets(WindowInsetsCompat.Type.systemBars()).bottom
            (bottomBlock.layoutParams as MarginLayoutParams).bottomMargin = dp(26) + bottom
            insets
        }

        bindTip()
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        handler.removeCallbacks(ticker)
        handler.postDelayed(ticker, TIP_INTERVAL_MS)
    }

    override fun onDetachedFromWindow() {
        handler.removeCallbacks(ticker)
        super.onDetachedFromWindow()
    }

    override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
        super.onLayout(changed, left, top, right, bottom)
        // 让标志中心正好落在屏幕中心，与预览窗口（splash_window 居中 logo）衔接时位置不跳
        brand.translationY = (brand.height - logo.height) / 2f
    }

    private fun bindTip() {
        val tip = KnowledgeTips.list[tipIndex]
        tipTitle.text = s.t(tip.titleZh, tip.titleEn)
        tipBody.text = s.t(tip.bodyZh, tip.bodyEn)
        tipCount.text = "${tipIndex + 1}/${KnowledgeTips.list.size}"
    }

    private fun dp(v: Int): Int = (v * density + 0.5f).toInt()

    private fun space(heightDp: Int): Space = Space(context).apply {
        layoutParams = LinearLayout.LayoutParams(1, dp(heightDp))
    }

    private fun label(
        text: CharSequence,
        sizeSp: Float,
        color: ComposeColor,
        weight: Int,
        letterSpacing: Float = 0f,
    ): TextView = TextView(context).apply {
        this.text = text
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
        setTextColor(color.toArgb())
        typeface = Typeface.create(Typeface.DEFAULT, weight)
        if (letterSpacing != 0f) this.letterSpacing = letterSpacing
    }

    companion object {
        private const val TIP_INTERVAL_MS = 4200L
    }
}
