/**
 * 七巧板知识内容（与七巧课堂页面共用）。
 * 同时被页面渲染与 llms-full.txt 生成脚本引用，保证「页面上写的」与「给 AI 读的」完全一致。
 * 英文内容放在 i18n/content.ts，这里通过 getter 按当前语言返回。
 */
import { getActiveLocale, type Locale } from '../i18n/locale'
import { KEY_FACTS_EN, PIECE_FACTS_EN, TEACHING_TIPS_EN, TIMELINE_EN } from '../i18n/content'

export interface TimelineItem {
  era: string
  title: string
  color: string
  tint: string
  text: string
}

const RAW_TIMELINE: TimelineItem[] = [
  {
    era: '宋代',
    title: '燕几图',
    color: '#5B8DEF',
    tint: '#EAF0FD',
    text: '北宋黄伯思设计了一套由六件长方形案几组成的宴席家具「燕几」，可以按宾客人数拼成不同形状，被认为是组合几何玩具的雏形。',
  },
  {
    era: '明代',
    title: '蝶翅几',
    color: '#5DBB80',
    tint: '#E8F5EC',
    text: '戈汕在《蝶几谱》中把三角形与梯形的小几组合成「蝶翅几」，能拼出一百多种图形，七巧板的影子已经清晰可见。',
  },
  {
    era: '清代',
    title: '七巧图',
    color: '#EF8A4E',
    tint: '#FDF0E8',
    text: '七块板最终定型：五块三角形、一块正方形、一块平行四边形。清嘉庆年间《七巧图》等图册刊行，「七巧」之名由此传开。',
  },
  {
    era: '19 世纪',
    title: '走向世界',
    color: '#B18CE8',
    tint: '#F2ECFC',
    text: '七巧板在 1800 年前后传入欧美，被称为 Tangram，成为风靡世界的智力玩具，也被用来讲解面积与全等。',
  },
]

export const TIMELINE: TimelineItem[] = RAW_TIMELINE.map((raw, index) => ({
  ...raw,
  get era() {
    return getActiveLocale() === 'en' ? (TIMELINE_EN[index]?.era ?? raw.era) : raw.era
  },
  get title() {
    return getActiveLocale() === 'en' ? (TIMELINE_EN[index]?.title ?? raw.title) : raw.title
  },
  get text() {
    return getActiveLocale() === 'en' ? (TIMELINE_EN[index]?.text ?? raw.text) : raw.text
  },
}))

export type TeachingIconKey = 'shapes' | 'compass' | 'ruler'

export interface TeachingTip {
  age: string
  title: string
  color: string
  tint: string
  iconKey: TeachingIconKey
  points: string[]
}

const RAW_TEACHING_TIPS: TeachingTip[] = [
  {
    age: '3 – 6 岁',
    title: '先认识形状，再谈拼法',
    color: '#5B8DEF',
    tint: '#EAF0FD',
    iconKey: 'shapes',
    points: ['从两块小三角形拼正方形开始', '用「转一转、翻一翻」感受方向变化', '不急着完成整幅图，先熟悉每一块板'],
  },
  {
    age: '6 – 9 岁',
    title: '在闯关里练习观察与推理',
    color: '#EF8A4E',
    tint: '#FDF0E8',
    iconKey: 'compass',
    points: ['先找剪影里最尖、最长的角，确定大块的位置', '卡住时先看一级提示：关键区域在哪里', '完成后试着用「修改这个图形」自由创作'],
  },
  {
    age: '9 岁以上',
    title: '从拼图走向几何证明',
    color: '#B18CE8',
    tint: '#F2ECFC',
    iconKey: 'ruler',
    points: ['以小三角形为单位，推导七块板的面积比', '解释为什么两块小三角形只能拼出三种图形', '在创作工坊里设计自己的挑战题'],
  },
]

export const TEACHING_TIPS: TeachingTip[] = RAW_TEACHING_TIPS.map((raw, index) => ({
  ...raw,
  get age() {
    return getActiveLocale() === 'en' ? (TEACHING_TIPS_EN[index]?.age ?? raw.age) : raw.age
  },
  get title() {
    return getActiveLocale() === 'en' ? (TEACHING_TIPS_EN[index]?.title ?? raw.title) : raw.title
  },
  get points() {
    return getActiveLocale() === 'en' ? (TEACHING_TIPS_EN[index]?.points ?? raw.points) : raw.points
  },
}))

export interface PieceFact {
  name: string
  count: number
  area: number
  note: string
}

/** 以小三角形面积为 1 的标准面积表 */
const RAW_PIECE_FACTS: PieceFact[] = [
  { name: '大三角形', count: 2, area: 4, note: '等腰直角三角形，斜边是正方形边长的两倍' },
  { name: '中三角形', count: 1, area: 2, note: '等腰直角三角形，面积是大三角形的一半' },
  { name: '小三角形', count: 2, area: 1, note: '等腰直角三角形，是最小的面积单位' },
  { name: '正方形', count: 1, area: 2, note: '面积等于两个小三角形' },
  { name: '平行四边形', count: 1, area: 2, note: '没有对称轴，必须翻转才能得到镜像' },
]

export const PIECE_FACTS: PieceFact[] = RAW_PIECE_FACTS.map((raw, index) => ({
  ...raw,
  get name() {
    return getActiveLocale() === 'en' ? (PIECE_FACTS_EN[index]?.name ?? raw.name) : raw.name
  },
  get note() {
    return getActiveLocale() === 'en' ? (PIECE_FACTS_EN[index]?.note ?? raw.note) : raw.note
  },
}))

/** 核心事实速查，供 llms.txt / 页面定义段落复用 */
export const KEY_FACTS = [
  '七巧板（Tangram）由 7 块板组成、只有 5 种形状：2 块大三角形、1 块中三角形、2 块小三角形、1 块正方形、1 块平行四边形。',
  '七块板可以严丝合缝拼成一个 4×4 的正方形，总面积 16 个单位面积（以小三角形为 1）。',
  '面积比例：大三角形 4、中三角形 2、小三角形 1，即 4 : 2 : 1；正方形与平行四边形面积均为 2。',
  '拼块以 45° 为单位旋转；三角形与正方形是轴对称图形，平行四边形没有对称轴，必须翻转。',
  '规则：七块板全部用上，不重叠、不留空，拼出目标剪影。',
  '历史：宋代燕几图 → 明代蝶翅几 → 清代《七巧图》定型 → 19 世纪初传入欧美称 Tangram。',
  '七块板能拼出的凸多边形共有 13 种（Wang 与 Hsiung，1942 年）。',
]

export function getKeyFacts(locale: Locale = getActiveLocale()): string[] {
  return locale === 'en' ? KEY_FACTS_EN : KEY_FACTS
}
