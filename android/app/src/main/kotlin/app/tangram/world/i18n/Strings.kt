package app.tangram.world.i18n

import androidx.compose.runtime.compositionLocalOf
import java.util.Locale

/**
 * 应用语言：自动（跟随系统，非中文系统用英文）、简体中文、English。
 * AUTO 只用于设置项，真正渲染前由 [resolve] 解析成 ZH 或 EN。
 */
enum class AppLang(val code: String) {
    AUTO("auto"),
    ZH("zh"),
    EN("en");

    fun resolve(systemLanguage: String? = Locale.getDefault().language): AppLang = when (this) {
        ZH -> ZH
        EN -> EN
        AUTO -> if (systemLanguage?.startsWith("zh", ignoreCase = true) == true) ZH else EN
    }

    companion object {
        fun of(code: String?): AppLang = entries.firstOrNull { it.code == code } ?: AUTO
    }
}

/**
 * 界面文案：调用处就近写中英两份（t("中文", "English")），
 * 切换语言时由 LocalStrings 触发整棵树重组。
 */
class Strings(val lang: AppLang) {
    val en: Boolean get() = lang == AppLang.EN

    fun t(zh: String, en: String): String = if (this.en) en else zh

    /** 带占位符的文案：tf("{0} 关", "{0} levels", 732) */
    fun tf(zh: String, en: String, vararg args: Any): String {
        var out = if (this.en) en else zh
        args.forEachIndexed { i, a -> out = out.replace("{$i}", a.toString()) }
        return out
    }
}

val LocalStrings = compositionLocalOf { Strings(AppLang.ZH) }
