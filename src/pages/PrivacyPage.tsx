import { ShieldCheck } from 'lucide-react'
import { Link } from '../i18n/router'
import { useLocale } from '../i18n/I18nProvider'
import { ComplianceLayout, type ComplianceSection } from '../components/ComplianceLayout'

const CONTENT = {
  zh: {
    title: '隐私政策',
    updated: '更新日期：2026 年 12 月 31 日',
    intro:
      '七巧世界（Tangram World）是一款离线优先的七巧板益智与创作应用。我们尊重你的隐私：Android 应用不联网、不收集或上传任何个人数据；网页版核心玩法亦无需注册。本政策同时适用于我们的网站与 Google Play 上的 Android 应用，并对应 Google Play「数据安全」表单的申报内容。',
    sections: [
      {
        heading: '一、Android 应用（Google Play 版）',
        body: [
          'Android 应用不申请 INTERNET 网络权限，不包含广告 SDK、统计 SDK、崩溃上报、账号登录、推送或应用内购买，也不会向我们的服务器发送任何信息。',
          '所有游戏进度（已通关关卡、星级、最佳用时与步数、剩余提示次数）、自创剪影、语言与音效/震动偏好，均只保存在设备本地的 SharedPreferences 与本地文件中。卸载应用、清除应用数据，或在「设置 → 重置进度」中确认后，记录会被永久删除。',
          '为符合「数据不离开设备」的承诺，应用关闭了云端自动备份（Auto Backup）；在 Android 12 及以上，仅允许通过系统「本机换机迁移」把数据复制到你的另一台设备，该过程由系统在你的可信设备间完成，不经过我们的服务器。',
        ],
      },
      {
        heading: '二、Android 权限与第三方 SDK 清单',
        body: [
          '权限：不申请任何危险权限或运行时权限（不含位置、通讯录、相机、麦克风、存储读写、电话或短信）。安装后看到的 app.tangram.world.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION 由 AndroidX Core 自动生成，仅用于系统内部广播安全隔离，不向用户弹窗授权，也不涉及任何数据收集。',
          '第三方 SDK：Android 版仅使用 Google 官方 AndroidX / Jetpack Compose 基础库与系统 ToneGenerator 音效，没有任何广告、分析、归因、崩溃收集、社交登录或支付 SDK。',
        ],
      },
      {
        heading: '三、网页版（tangram-world.app）',
        body: [
          '无需注册即可游玩全部闯关、每日挑战、自由创作与七巧课堂；进度、作品与设置保存在浏览器的 localStorage 中，你可在浏览器设置里随时清除。',
          '网页版使用 Vercel Analytics 统计匿名页面访问量（不含可识别个人身份的信息），用于了解哪些关卡更受欢迎。',
          '若你自愿使用排行榜或社区功能，可选择登录（邮箱验证码、Google 或 GitHub）：我们仅处理登录所需的邮箱地址/第三方账号标识与你填写的昵称，用于完成身份验证和在排行榜展示。你可在个人中心删除自己的社区作品；如需删除账号及相关数据，可通过下方联系方式提出请求，我们将在合理期限内处理。',
        ],
      },
      {
        heading: '四、我们不做的事',
        body: [
          '不向第三方出售、出租或共享个人数据；不投放定向广告；不基于你的游戏行为构建画像；不要求与玩法无关的权限。',
        ],
      },
      {
        heading: '五、儿童隐私',
        body: [
          '本应用面向全年龄用户，不面向 13 岁以下儿童定向投放广告，也不知情收集儿童的个人身份信息。家长可放心让孩子离线游玩 Android 版。',
        ],
      },
      {
        heading: '六、政策更新与联系',
        body: [
          '若未来新增会涉及个人数据处理的功能，我们会先更新本政策并在应用中显著提示。',
          '对本政策有任何疑问、建议或数据删除请求，请通过 GitHub Issues（https://github.com/liuyueyi/tangram-world/issues）或 Google Play 商店页面提供的开发者联系渠道联系我们。',
        ],
      },
    ] satisfies ComplianceSection[],
    back: '返回首页',
    terms: '服务条款',
    support: '帮助与支持',
  },
  en: {
    title: 'Privacy Policy',
    updated: 'Last updated: December 31, 2026',
    intro:
      'Tangram World (七巧世界) is an offline-first tangram puzzle and creation app. We respect your privacy: the Android app has no network access and does not collect or upload any personal data, and the core web experience requires no account. This policy covers both our website and the Android app on Google Play, and corresponds to our Google Play Data Safety declaration.',
    sections: [
      {
        heading: '1. Android app (Google Play)',
        body: [
          'The Android app requests no INTERNET permission and contains no advertising SDK, analytics SDK, crash reporting, account sign-in, push notifications, or in-app purchases. It never sends any information to our servers.',
          'All progress (completed levels, stars, best time and moves, hints left), your custom silhouettes, and language/sound/haptic preferences are stored only on your device in SharedPreferences and local files. Uninstalling the app, clearing app data, or confirming "Reset Progress" in Settings permanently removes them.',
          'To honour our "data never leaves your device" commitment, cloud auto-backup is disabled. On Android 12 and above, only system device-to-device migration is allowed to copy data to another device you own; this happens between your trusted devices and never passes through our servers.',
        ],
      },
      {
        heading: '2. Android permissions and third-party SDKs',
        body: [
          'Permissions: no dangerous or runtime permissions are requested (no location, contacts, camera, microphone, storage, phone, or SMS). The app.tangram.world.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION entry you may see is generated automatically by AndroidX Core for internal broadcast isolation; it is never shown as a runtime permission prompt and collects no data.',
          'Third-party SDKs: the Android app uses only official Google AndroidX / Jetpack Compose base libraries and the system ToneGenerator for sound. There are no ad, analytics, attribution, crash-reporting, social-login, or payment SDKs.',
        ],
      },
      {
        heading: '3. Website (tangram-world.app)',
        body: [
          'You can play all levels, daily challenges, the creation studio, and the Tangram Classroom without signing up. Progress, works, and settings live in your browser localStorage and can be cleared at any time in browser settings.',
          'The website uses Vercel Analytics for anonymous page-view counts (no personally identifiable information) to understand which puzzles are most popular.',
          'If you voluntarily use the leaderboard or community features, you may sign in with email verification code, Google, or GitHub. We only process the email address or third-party account identifier and the nickname you choose, for authentication and leaderboard display. You can delete your community works in your profile, or contact us below to request account and data deletion; we will respond within a reasonable time.',
        ],
      },
      {
        heading: '4. What we do not do',
        body: [
          'We do not sell, rent, or share personal data with third parties; we do not serve targeted ads; we do not build profiles from your puzzle activity; and we do not request unrelated permissions.',
        ],
      },
      {
        heading: '5. Children’s privacy',
        body: [
          'Tangram World is for all ages. We do not serve ads directed at children under 13 and do not knowingly collect personally identifiable information from children. Parents can safely let children play the offline Android app.',
        ],
      },
      {
        heading: '6. Updates and contact',
        body: [
          'If we ever add a feature that involves personal data processing, we will update this policy first and notify you prominently in the app.',
          'For questions, feedback, or data deletion requests, contact the developer via GitHub Issues (https://github.com/liuyueyi/tangram-world/issues) or the developer contact channel listed on the Google Play store page.',
        ],
      },
    ] satisfies ComplianceSection[],
    back: 'Back to home',
    terms: 'Terms of Service',
    support: 'Help & Support',
  },
} as const

export function PrivacyPage() {
  const locale = useLocale()
  const c = CONTENT[locale]
  return (
    <ComplianceLayout
      title={c.title}
      updated={c.updated}
      intro={c.intro}
      icon={<ShieldCheck size={22} />}
      sections={[...c.sections]}
      back={c.back}
      actions={
        <>
          <Link to={locale === 'en' ? '/en/terms' : '/terms'} className="btn btn-outline">
            {c.terms}
          </Link>
          <Link to={locale === 'en' ? '/en/support' : '/support'} className="btn btn-outline">
            {c.support}
          </Link>
        </>
      }
    />
  )
}
