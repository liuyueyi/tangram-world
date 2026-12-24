import { apiRequest, getGuestId } from './backend'
import { t } from '../i18n'

export interface LeaderboardItem {
  rank: number
  playerName: string
  avatarColor: string
  isGuest: boolean
  isUser: boolean
  isMe: boolean
  timeMs: number
  moves: number
}

export interface LeaderboardMe {
  timeRank: number
  movesRank: number
  bestTimeMs: number
  bestMoves: number
  bestMovesTimeMs: number
}

export interface LeaderboardData {
  levelId: string
  total: number
  time: LeaderboardItem[]
  moves: LeaderboardItem[]
  me: LeaderboardMe | null
}

export type LeaderboardSubmitResponse = LeaderboardData & { ok: boolean }

export function fetchLeaderboard(levelId: string, limit = 50): Promise<LeaderboardData> {
  return apiRequest<LeaderboardData>(
    `/leaderboard?levelId=${encodeURIComponent(levelId)}&limit=${limit}&guestId=${encodeURIComponent(getGuestId())}`,
  )
}

export function submitLeaderboardScore(input: {
  levelId: string
  timeMs: number
  moves: number
  pieces: { id: string; x: number; y: number; rotation: number; flipped: boolean }[]
  nickname?: string
}): Promise<LeaderboardSubmitResponse> {
  return apiRequest<LeaderboardSubmitResponse>('/leaderboard/submit', {
    method: 'POST',
    body: {
      levelId: input.levelId,
      timeMs: input.timeMs,
      moves: input.moves,
      pieces: input.pieces,
      nickname: input.nickname,
      guestId: getGuestId(),
    },
  })
}

export function formatLeaderboardTime(ms: number): string {
  const seconds = ms / 1000
  if (seconds < 60) {
    return `${seconds.toFixed(2)}${t(' 秒')}`
  }
  const m = Math.floor(seconds / 60)
  const rest = (seconds - m * 60).toFixed(1).padStart(4, '0')
  return t('{p0}分{p1}秒', { p0: m, p1: rest })
}
