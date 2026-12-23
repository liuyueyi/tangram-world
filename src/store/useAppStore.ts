import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { DailyRecord, LevelProgress, WorkRecord } from '../engine/types'
import { starsForHints } from '../utils/format'

export interface Settings {
  sound: boolean
  showTimer: boolean
  showGrid: boolean
  freePlay: boolean
  nickname: string
}

interface AppState {
  progress: Record<string, LevelProgress>
  works: WorkRecord[]
  favorites: string[]
  dailyRecords: Record<string, DailyRecord>
  settings: Settings
  completeLevel: (levelId: string, data: { time: number; moves: number; hints: number }) => void
  saveWork: (work: WorkRecord) => void
  deleteWork: (id: string) => void
  toggleFavorite: (id: string) => void
  recordDaily: (record: DailyRecord) => void
  incrementWorkPlay: (id: string) => void
  updateSettings: (patch: Partial<Settings>) => void
  resetProgress: () => void
}

const defaultSettings: Settings = {
  sound: true,
  showTimer: true,
  showGrid: true,
  freePlay: false,
  nickname: '小小拼图家',
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      progress: {},
      works: [],
      favorites: [],
      dailyRecords: {},
      settings: defaultSettings,

      completeLevel: (levelId, data) =>
        set((state) => {
          const prev = state.progress[levelId]
          const stars = starsForHints(data.hints)
          const next: LevelProgress = prev?.completed
            ? {
                completed: true,
                stars: Math.max(prev.stars, stars) as 1 | 2 | 3,
                bestTime: prev.bestTime > 0 ? Math.min(prev.bestTime, data.time) : data.time,
                bestMoves: prev.bestMoves > 0 ? Math.min(prev.bestMoves, data.moves) : data.moves,
                hintsUsed: Math.min(prev.hintsUsed, data.hints),
                completedAt: prev.completedAt,
              }
            : {
                completed: true,
                stars,
                bestTime: data.time,
                bestMoves: data.moves,
                hintsUsed: data.hints,
                completedAt: Date.now(),
              }
          return { progress: { ...state.progress, [levelId]: next } }
        }),

      saveWork: (work) =>
        set((state) => {
          const idx = state.works.findIndex((w) => w.id === work.id)
          if (idx === -1) return { works: [work, ...state.works] }
          const prev = state.works[idx]
          const next = [...state.works]
          next[idx] = {
            ...prev,
            ...work,
            likes: prev.likes,
            plays: prev.plays,
            createdAt: prev.createdAt,
            updatedAt: Date.now(),
          }
          return { works: next }
        }),

      deleteWork: (id) =>
        set((state) => ({
          works: state.works.filter((w) => w.id !== id),
          favorites: state.favorites.filter((f) => f !== id),
        })),

      toggleFavorite: (id) =>
        set((state) => ({
          favorites: state.favorites.includes(id)
            ? state.favorites.filter((f) => f !== id)
            : [id, ...state.favorites],
        })),

      recordDaily: (record) =>
        set((state) => {
          const prev = state.dailyRecords[record.date]
          const merged: DailyRecord = prev?.completed
            ? {
                ...record,
                time: Math.min(prev.time, record.time),
                stars: Math.max(prev.stars, record.stars) as 0 | 1 | 2 | 3,
                completedAt: prev.completedAt,
                completed: true,
              }
            : record
          return { dailyRecords: { ...state.dailyRecords, [record.date]: merged } }
        }),

      incrementWorkPlay: (id) =>
        set((state) => ({
          works: state.works.map((w) => (w.id === id ? { ...w, plays: w.plays + 1 } : w)),
        })),

      updateSettings: (patch) =>
        set((state) => ({ settings: { ...state.settings, ...patch } })),

      resetProgress: () => set({ progress: {}, dailyRecords: {} }),
    }),
    {
      name: 'tangram-world-v1',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        progress: state.progress,
        works: state.works,
        favorites: state.favorites,
        dailyRecords: state.dailyRecords,
        settings: state.settings,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>
        return {
          ...current,
          ...p,
          settings: { ...defaultSettings, ...(p.settings ?? {}) },
        }
      },
    },
  ),
)
