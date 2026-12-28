package app.tangram.world.sound

import android.content.Context
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Handler
import android.os.Looper

/** 轻量音效：用系统 ToneGenerator 生成短提示音，无需音频资源与权限。 */
class SoundFx(context: Context) {
    private val handler = Handler(Looper.getMainLooper())
    private var tone: ToneGenerator? = null
    var enabled: Boolean = true

    private fun ensure(): ToneGenerator? {
        if (tone == null) {
            tone = try {
                ToneGenerator(AudioManager.STREAM_MUSIC, 50)
            } catch (_: Exception) {
                null
            }
        }
        return tone
    }

    private fun play(type: Int, durationMs: Int, delayMs: Long = 0) {
        if (!enabled) return
        val action = Runnable {
            try {
                ensure()?.startTone(type, durationMs)
            } catch (_: Exception) {
                // 某些设备音频通道被占用时忽略
            }
        }
        if (delayMs > 0) handler.postDelayed(action, delayMs) else action.run()
    }

    fun select() = play(ToneGenerator.TONE_PROP_BEEP, 22)
    fun snap() = play(ToneGenerator.TONE_PROP_ACK, 34)
    fun rotate() = play(ToneGenerator.TONE_PROP_BEEP2, 22)
    fun hint() = play(ToneGenerator.TONE_PROP_PROMPT, 55)

    fun success() {
        play(ToneGenerator.TONE_DTMF_3, 90, 0)
        play(ToneGenerator.TONE_DTMF_5, 90, 110)
        play(ToneGenerator.TONE_DTMF_8, 170, 220)
    }

    fun release() {
        handler.removeCallbacksAndMessages(null)
        try {
            tone?.release()
        } catch (_: Exception) {
            // ignore
        }
        tone = null
    }
}
