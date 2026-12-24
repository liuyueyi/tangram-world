import { apiRequest, getGuestId } from './backend'

export interface CommunityWork {
  id: string
  title: string
  author: string
  category: string
  description?: string
  difficulty: number
  /** 紧凑作品编码，可直接用于 /challenge?work= */
  payload: string
  plays: number
  isGuest: boolean
  avatarColor: string
  isMine: boolean
  createdAt: number
}

export interface CommunityStats {
  total: number
  today: number
  plays: number
}

export interface CommunityWorksResponse {
  total: number
  items: CommunityWork[]
  stats: CommunityStats
}

export interface CommunityPublishResponse {
  ok: boolean
  duplicate: boolean
  work: CommunityWork
}

export function fetchCommunityWorks(params: {
  category?: string
  sort?: 'latest' | 'hot'
  query?: string
  mine?: boolean
  limit?: number
  offset?: number
}): Promise<CommunityWorksResponse> {
  const sp = new URLSearchParams()
  if (params.category) sp.set('category', params.category)
  if (params.sort) sp.set('sort', params.sort)
  if (params.query) sp.set('q', params.query)
  if (params.mine) sp.set('mine', '1')
  sp.set('limit', String(params.limit ?? 24))
  sp.set('offset', String(params.offset ?? 0))
  sp.set('guestId', getGuestId())
  return apiRequest<CommunityWorksResponse>(`/works?${sp.toString()}`)
}

export function publishCommunityWork(input: { payload: string; nickname?: string }): Promise<CommunityPublishResponse> {
  return apiRequest<CommunityPublishResponse>('/works', {
    method: 'POST',
    body: { payload: input.payload, nickname: input.nickname, guestId: getGuestId() },
  })
}

export function trackCommunityPlay(workId: string): Promise<{ ok: boolean; plays: number }> {
  return apiRequest<{ ok: boolean; plays: number }>(`/works/${encodeURIComponent(workId)}/play`, {
    method: 'POST',
    body: { guestId: getGuestId() },
  })
}

export function deleteCommunityWork(workId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/works/${encodeURIComponent(workId)}?guestId=${encodeURIComponent(getGuestId())}`, {
    method: 'DELETE',
  })
}
