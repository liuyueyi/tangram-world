import { Modal } from '../Modal'
import { AuthPanel } from './AuthPanel'
import { useAuthStore } from '../../store/useAuthStore'
import { useNavigate } from '../../i18n/router'
import { t } from '../../i18n'

export function oauthErrorText(code: string | null): string | null {
  if (!code) return null
  if (code === 'provider_not_configured') return t('该第三方登录方式尚未配置，请使用邮箱验证码登录。')
  if (code === 'invalid_state') return t('登录状态校验失败，请重新点击登录按钮。')
  return t('第三方账号登录失败，请重试或使用邮箱验证码登录。')
}

export function AuthModal() {
  const { modalOpen, closeLoginModal, modalNext, modalError } = useAuthStore()
  const navigate = useNavigate()

  return (
    <Modal open={modalOpen} onClose={closeLoginModal} className="max-w-[420px]">
      <AuthPanel
        compact
        initialError={oauthErrorText(modalError)}
        onSuccess={() => {
          closeLoginModal()
          if (modalNext && modalNext !== window.location.pathname) {
            navigate(modalNext)
          }
        }}
      />
    </Modal>
  )
}
