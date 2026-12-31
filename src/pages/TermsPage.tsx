import { ScrollText } from 'lucide-react'
import { Link } from '../i18n/router'
import { useLocale } from '../i18n/I18nProvider'
import { ComplianceLayout, type ComplianceSection } from '../components/ComplianceLayout'

const CONTENT = {
  zh: {
    title: '服务条款',
    updated: '生效日期：2026 年 12 月 31 日',
    intro:
      '欢迎使用七巧世界（Tangram World，含网站与 Google Play Android 应用）。使用本服务即表示你已阅读并同意以下条款。若不同意，请停止使用本服务。',
    sections: [
      {
        heading: '一、服务说明',
        body: [
          '七巧世界提供七巧板闯关、每日挑战、自由创作、作品分享、七巧课堂与排行榜等免费功能。Android 应用可完全离线使用；网页版的部分社区与排行功能需联网，登录为可选。',
          '我们保留调整、优化或下线部分功能的权利；如发生重大变更，会在网站或应用内公告。',
        ],
      },
      {
        heading: '二、账号与使用规范',
        body: [
          '你可使用邮箱验证码、Google 或 GitHub 登录以参与排行榜与社区。请妥善保管账号凭据，并对账号下的活动负责。',
          '不得利用本服务从事：作弊或伪造关卡成绩、刷榜、批量灌水、发布违法/暴力/色情/侵权内容、干扰服务运行或逆向拆解应用等行为。违规内容可能被移除，账号可能被限制使用。',
        ],
      },
      {
        heading: '三、创作内容与知识产权',
        body: [
          '你在自由创作中生成的七巧板剪影与标题归你所有。当你选择公开发布或分享挑战链接时，即授予我们在本平台展示、传播与供他人挑战该作品的许可；你可在「我的剪影 / 个人中心」随时删除自己的作品。',
          '七巧世界的应用代码、界面设计、关卡库、文案与图形资产受法律保护，未经许可不得复制、分发、商业使用或用于训练数据集。七巧板作为一种传统益智器具本身不受独占限制。',
        ],
      },
      {
        heading: '四、免责声明',
        body: [
          '本服务按「现状」提供，不附带任何明示或默示担保。我们尽力保证关卡可解、数据准确与应用稳定，但不承诺服务永不中断或完全无错误。',
          '在适用法律允许的范围内，我们不对因使用或无法使用本服务产生的间接损失承担责任。本地进度可能因卸载应用、清除数据或设备损坏而丢失，请留意备份（Android 12+ 支持本机换机迁移）。',
        ],
      },
      {
        heading: '五、条款更新与联系',
        body: [
          '条款更新后将在页面顶部更新生效日期；继续使用即视为接受新条款。',
          '有关本条款的疑问，请通过 GitHub Issues（https://github.com/liuyueyi/tangram-world/issues）或 Google Play 商店页面的开发者联系渠道提出。',
        ],
      },
    ] satisfies ComplianceSection[],
    back: '返回首页',
    privacy: '隐私政策',
    support: '帮助与支持',
  },
  en: {
    title: 'Terms of Service',
    updated: 'Effective date: December 31, 2026',
    intro:
      'Welcome to Tangram World (七巧世界), available as a website and an Android app on Google Play. By using the service you agree to these terms. If you do not agree, please stop using the service.',
    sections: [
      {
        heading: '1. About the service',
        body: [
          'Tangram World provides free tangram puzzles, daily challenges, a creation studio, work sharing, educational content, and leaderboards. The Android app works fully offline; some community and leaderboard features on the website require an internet connection, and signing in is optional.',
          'We may adjust, improve, or discontinue features. Significant changes will be announced on the website or in the app.',
        ],
      },
      {
        heading: '2. Accounts and acceptable use',
        body: [
          'You may sign in with an email verification code, Google, or GitHub to participate in leaderboards and the community. You are responsible for safeguarding your credentials and for activity under your account.',
          'You must not cheat or forge level results, manipulate rankings, spam, post illegal, violent, sexual, or infringing content, disrupt the service, or reverse engineer the app. We may remove violating content or restrict accounts.',
        ],
      },
      {
        heading: '3. Your creations and intellectual property',
        body: [
          'The tangram silhouettes and titles you create belong to you. When you choose to publish or share a challenge link, you grant us permission to display and distribute that work on the platform and let others solve it. You can delete your works at any time in "My Silhouettes" / your profile.',
          'The Tangram World code, design, level library, copy, and graphic assets are protected by law and may not be copied, redistributed, used commercially, or used for dataset training without permission. The tangram puzzle as a traditional geometric toy is not subject to exclusive ownership.',
        ],
      },
      {
        heading: '4. Disclaimer',
        body: [
          'The service is provided "as is", without warranties of any kind. We strive for solvable puzzles, accurate information, and a stable app, but cannot guarantee uninterrupted or error-free operation.',
          'To the extent permitted by applicable law, we are not liable for indirect damages arising from use or inability to use the service. Local progress may be lost if you uninstall the app, clear app data, or lose your device (Android 12+ supports local device-to-device migration).',
        ],
      },
      {
        heading: '5. Updates and contact',
        body: [
          'We may update these terms and will revise the effective date at the top of this page. Continued use constitutes acceptance of the updated terms.',
          'Questions about these terms can be sent via GitHub Issues (https://github.com/liuyueyi/tangram-world/issues) or the developer contact channel on the Google Play store page.',
        ],
      },
    ] satisfies ComplianceSection[],
    back: 'Back to home',
    privacy: 'Privacy Policy',
    support: 'Help & Support',
  },
} as const

export function TermsPage() {
  const locale = useLocale()
  const c = CONTENT[locale]
  return (
    <ComplianceLayout
      title={c.title}
      updated={c.updated}
      intro={c.intro}
      icon={<ScrollText size={22} />}
      sections={[...c.sections]}
      back={c.back}
      actions={
        <>
          <Link to={locale === 'en' ? '/en/privacy' : '/privacy'} className="btn btn-outline">
            {c.privacy}
          </Link>
          <Link to={locale === 'en' ? '/en/support' : '/support'} className="btn btn-outline">
            {c.support}
          </Link>
        </>
      }
    />
  )
}
