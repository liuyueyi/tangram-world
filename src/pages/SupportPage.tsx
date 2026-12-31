import { LifeBuoy } from 'lucide-react'
import { Link } from '../i18n/router'
import { useLocale } from '../i18n/I18nProvider'
import { ComplianceLayout, type ComplianceSection } from '../components/ComplianceLayout'

const REPO_ISSUES = 'https://github.com/liuyueyi/tangram-world/issues'

const CONTENT = {
  zh: {
    title: '帮助与支持',
    updated: 'Android 版本 1.0.0（versionCode 1）· 最后更新：2026 年 12 月 31 日',
    intro:
      '遇到问题时，先看看下面的常见问题；若仍未解决，欢迎通过 GitHub Issues 或 Google Play 商店页面的开发者联系渠道反馈，我们会根据设备型号与系统版本协助排查。',
    sections: [
      {
        heading: '常见问题',
        body: [
          'Android 版需要联网吗？不需要。应用不申请网络权限，732 道关卡、自由创作与剪影挑战全部可离线游玩，也不含广告与内购。',
          '关卡进度保存在哪里？Android 版只保存在本机；卸载应用、清除数据或在设置中「重置进度」会删除记录。Android 12 及以上可通过系统换机迁移把数据搬到新手机；网页版进度保存在当前浏览器的 localStorage 中，换浏览器或清除站点数据不会同步。',
          '提示次数用完了怎么办？初始 3 次，上限 9 次；首次通关按星级奖励（3 星 +2，其余 +1），重复通关不奖励。',
          '如何切换语言？在「设置 → 语言」中选择 自动 / 中文 / English，默认跟随系统语言，即时生效。',
          '如何删除数据或账号？Android 版卸载或清除应用数据即可彻底删除本机记录；网页账号可发送删除请求，详见隐私政策。',
        ],
      },
      {
        heading: '反馈时请附上',
        body: [
          '设备型号与 Android 版本、应用版本（设置页或 Play 商店查看）、复现步骤、问题截图；如涉及关卡，请注明章节与关卡名称。请勿在公开 Issue 中粘贴个人敏感信息。',
        ],
      },
      {
        heading: '联系渠道',
        body: [
          <span key="issues">
            GitHub Issues：<a className="font-bold text-brand-blue underline underline-offset-4" href={REPO_ISSUES} target="_blank" rel="noopener noreferrer">{REPO_ISSUES}</a>
          </span>,
          'Google Play 商店页面中的「开发者」联系信息（用于应用审核、下架与数据相关请求）。',
        ],
      },
      {
        heading: '相关文档',
        body: [
          <span key="links" className="flex flex-wrap gap-4">
            <Link className="font-bold text-brand-blue underline underline-offset-4" to="/privacy">隐私政策</Link>
            <Link className="font-bold text-brand-blue underline underline-offset-4" to="/terms">服务条款</Link>
          </span>,
        ],
      },
    ] satisfies ComplianceSection[],
    back: '返回首页',
  },
  en: {
    title: 'Help & Support',
    updated: 'Android version 1.0.0 (versionCode 1) · Last updated: December 31, 2026',
    intro:
      'Check the FAQ below first. If you still need help, contact us through GitHub Issues or the developer contact channel on the Google Play store page, and include your device model and Android version so we can investigate.',
    sections: [
      {
        heading: 'Frequently asked questions',
        body: [
          'Does the Android app need internet? No. It requests no internet permission; all 732 levels, Free Create, and Silhouette Rush work offline, with no ads or in-app purchases.',
          'Where is my progress stored? On the Android app, only on your device. Uninstalling, clearing app data, or choosing "Reset Progress" in Settings deletes it. On Android 12+, system device-to-device migration can move it to a new phone. On the website, progress is stored in your browser localStorage and does not sync across browsers.',
          'What happens when I run out of hints? You start with 3 hints (maximum 9). First-time clears earn more based on stars (3 stars: +2, otherwise +1); repeat clears do not grant hints.',
          'How do I change the language? Open Settings → Language and pick Auto / 中文 / English. Auto follows your system language and applies immediately.',
          'How do I delete my data or account? For Android, uninstall the app or clear app data to erase all local records. For a website account, send a deletion request as described in the Privacy Policy.',
        ],
      },
      {
        heading: 'What to include in a report',
        body: [
          'Device model and Android version, app version (from Settings or the Play Store), steps to reproduce, and a screenshot. For level-specific issues, include the chapter and level name. Please do not paste sensitive personal information into public issues.',
        ],
      },
      {
        heading: 'Contact channels',
        body: [
          <span key="issues">
            GitHub Issues：<a className="font-bold text-brand-blue underline underline-offset-4" href={REPO_ISSUES} target="_blank" rel="noopener noreferrer">{REPO_ISSUES}</a>
          </span>,
          'Developer contact details listed on the Google Play store page (for app review, takedown, and data-related requests).',
        ],
      },
      {
        heading: 'Related documents',
        body: [
          <span key="links" className="flex flex-wrap gap-4">
            <Link className="font-bold text-brand-blue underline underline-offset-4" to="/en/privacy">Privacy Policy</Link>
            <Link className="font-bold text-brand-blue underline underline-offset-4" to="/en/terms">Terms of Service</Link>
          </span>,
        ],
      },
    ] satisfies ComplianceSection[],
    back: 'Back to home',
  },
} as const

export function SupportPage() {
  const locale = useLocale()
  const c = CONTENT[locale]
  return (
    <ComplianceLayout
      title={c.title}
      updated={c.updated}
      intro={c.intro}
      icon={<LifeBuoy size={22} />}
      sections={[...c.sections]}
      back={c.back}
    />
  )
}
