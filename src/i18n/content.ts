/**
 * 全站内容的多语言数据（英文）。
 * 中文原文保留在各自的 generated / seo / presets 文件中，这里通过 getter 按当前语言返回，
 * 组件与 SEO 生成器无需关心语言切换细节。
 */
import { LEVELS as RAW_LEVELS } from '../data/levels.generated'
import type { Chapter, PieceType } from '../engine/types'
import { getActiveLocale, type Locale } from './locale'
import { t } from './translate'

function lang(locale?: Locale): Locale {
  return locale ?? getActiveLocale()
}

/* ------------------------------------------------------------------ */
/* 站点信息                                                            */
/* ------------------------------------------------------------------ */

export interface SiteText {
  name: string
  fullName: string
  tagline: string
  description: string
  keywords: string[]
}

export const SITE_TEXT: Record<Locale, SiteText> = {
  zh: {
    name: '七巧世界',
    fullName: '七巧世界 Tangram World',
    tagline: '七块板，拼出无限可能',
    description: `七巧世界 Tangram World 是一个全年龄七巧板在线互动益智与创作平台：${RAW_LEVELS.length} 道经过几何校验的七巧板关卡、自由创作工坊、作品图鉴与七巧课堂。浏览器打开即玩，无需注册，进度保存在本地。`,
    keywords: ['七巧板', '七巧板在线玩', '七巧板拼图', '七巧板关卡', '七巧板图形', 'Tangram', '七巧板创作', '儿童几何启蒙', '七巧课堂'],
  },
  en: {
    name: 'Tangram World',
    fullName: 'Tangram World',
    tagline: 'Seven pieces, endless possibilities',
    description: `Tangram World is a free, all-ages online tangram puzzle and creation platform: ${RAW_LEVELS.length} geometry-verified tangram levels, a free creation studio, a gallery of works and a Tangram Classroom. Open it in your browser and play — no sign-up needed, progress saved locally.`,
    keywords: [
      'tangram',
      'tangram online',
      'tangram puzzle',
      'tangram levels',
      'tangram shapes',
      'tangram game',
      'seven piece puzzle',
      'geometry puzzle for kids',
      'tangram classroom',
    ],
  },
}

export function siteText(locale?: Locale): SiteText {
  return SITE_TEXT[lang(locale)]
}

/* ------------------------------------------------------------------ */
/* 作品 / 关卡分类                                                     */
/* ------------------------------------------------------------------ */

const CATEGORY_EN: Record<string, string> = {
  动物王国: 'Animal Kingdom',
  人物百态: 'People',
  交通世界: 'Transport',
  建筑天地: 'Architecture',
  自然万象: 'Nature',
  创意图形: 'Creative Shapes',
  几何: 'Geometry',
  动物: 'Animals',
  人物: 'People',
  交通: 'Transport',
  建筑: 'Architecture',
  字母器皿: 'Letters & Tableware',
  创意: 'Creative',
}

export function categoryLabel(category: string, locale?: Locale): string {
  return lang(locale) === 'en' ? (CATEGORY_EN[category] ?? category) : category
}

const AUTHOR_EN: Record<string, string> = {
  七巧世界: 'Tangram World',
  七巧世界编辑部: 'Tangram World Editors',
  一位七巧玩家: 'A Tangram Player',
  小小拼图家: 'Little Puzzler',
}

export function authorLabel(author: string, locale?: Locale): string {
  return lang(locale) === 'en' ? (AUTHOR_EN[author] ?? author) : author
}

/** 展示用昵称：空值或默认昵称按当前语言显示 */
export function displayNickname(nickname: string | undefined | null): string {
  const raw = (nickname ?? '').trim()
  if (!raw || raw === '小小拼图家') return t('小小拼图家')
  return raw
}

/* ------------------------------------------------------------------ */
/* 章节                                                                */
/* ------------------------------------------------------------------ */

interface ChapterText {
  title: string
  subtitle: string
  theme: string
  description: string
}

const CHAPTER_EN: Record<string, ChapterText> = {
  geometry: {
    title: 'Geometry Basics',
    subtitle: 'Basic shapes and classic geometric silhouettes',
    theme: 'Geometry',
    description:
      'Starter chapter: from squares and triangles to arches, arrows and squares with holes — discover area, symmetry and how the seven pieces fit together.',
  },
  animals: {
    title: 'Animal Kingdom',
    subtitle: 'Fish, ducks, cats, dogs and classic animal silhouettes',
    theme: 'Animals',
    description: 'Easy chapter: every level is an animal silhouette checked piece by piece.',
  },
  people: {
    title: 'People in Motion',
    subtitle: 'People, dancers and classic figure silhouettes',
    theme: 'People',
    description: 'Easy to medium: capture human poses with geometry and feel the rhythm of a silhouette.',
  },
  transport: {
    title: 'Transport',
    subtitle: 'Boats, sailboats and classic vessel silhouettes',
    theme: 'Transport',
    description: 'Medium chapter: balancing hulls and sails.',
  },
  architecture: {
    title: 'Architecture',
    subtitle: 'Cottages, spires and classic building silhouettes',
    theme: 'Architecture',
    description: 'Medium chapter: from roof to foundation, understand balance and proportion.',
  },
  symbols: {
    title: 'Letters & Tableware',
    subtitle: 'Classic tangram alphabet and glassware silhouettes',
    theme: 'Letters & Tableware',
    description:
      'Medium chapter: classic tangram letters A–Z plus goblets, wine glasses, bowls and cups — explore straight lines, diagonals and symmetry.',
  },
  creative: {
    title: 'Creative Challenge',
    subtitle: 'Abstract compositions: shapes that mean whatever you see',
    theme: 'Creative',
    description:
      'Abstract outlines and negative space: these silhouettes are free-form compositions of the seven pieces with no fixed subject — what they look like is up to you.',
  },
}

export function localizeChapter(chapter: Chapter, field: keyof ChapterText, locale?: Locale): string {
  if (lang(locale) !== 'en') return chapter[field]
  return CHAPTER_EN[chapter.id]?.[field] ?? chapter[field]
}

/* ------------------------------------------------------------------ */
/* 关卡标题 / 描述 / 提示                                              */
/* ------------------------------------------------------------------ */

const TITLE_EN: Record<string, string> = {
  丁字塔楼: 'T-Shaped Tower',
  人: 'Person',
  六边形: 'Hexagon',
  单帆船: 'Single-Sail Boat',
  双帆船: 'Double-Sail Boat',
  反向斜塔: 'Reverse Leaning Tower',
  右坡小屋: 'Right-Gable Cottage',
  右斜顶长屋: 'Right-Sloped Long House',
  向右游的鱼: 'Fish Swimming Right',
  向左的小鸟: 'Little Bird Facing Left',
  向左的小鸭: 'Little Duck Facing Left',
  向左的舞者: 'Dancer Facing Left',
  回望的小鸟: 'Bird Looking Back',
  回游的鱼: 'Fish Turning Back',
  坐猫: 'Sitting Cat',
  坡顶小屋: 'Gable Cottage',
  大三角: 'Large Triangle',
  宽檐塔楼: 'Wide-Eaved Tower',
  小船: 'Little Boat',
  小鱼: 'Little Fish',
  小鸟: 'Little Bird',
  小鸭: 'Little Duck',
  尖塔: 'Spire',
  左坡小屋: 'Left-Gable Cottage',
  平行四边形: 'Parallelogram',
  折坡长廊: 'Zigzag-Roof Corridor',
  折角塔: 'Bent Tower',
  抽象构成: 'Abstract Composition',
  摆尾的鱼: 'Fish Wagging Its Tail',
  斜坡长廊: 'Sloping Corridor',
  斜塔: 'Leaning Tower',
  斜顶长屋: 'Sloped-Roof Long House',
  正方形: 'Square',
  游鱼: 'Swimming Fish',
  经典人形: 'Classic Figure',
  经典几何: 'Classic Geometry',
  经典动物剪影: 'Classic Animal Silhouette',
  经典小船: 'Classic Boat',
  经典建筑: 'Classic Building',
  经典狗形: 'Classic Dog',
  经典猫形: 'Classic Cat',
  经典鱼形: 'Classic Fish',
  餐具: 'Tableware',
  翻飞的小鸟: 'Soaring Bird',
  舞者: 'Dancer',
  面向左的人: 'Person Facing Left',
}

const CN_DIGITS: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
}

function parseChineseNumber(text: string): number | null {
  if (!text) return null
  if (text === '十') return 10
  const tenIndex = text.indexOf('十')
  if (tenIndex === -1) {
    if (text.length === 1 && CN_DIGITS[text] !== undefined) return CN_DIGITS[text]
    return null
  }
  const tensPart = text.slice(0, tenIndex)
  const onesPart = text.slice(tenIndex + 1)
  const tens = tensPart === '' ? 1 : CN_DIGITS[tensPart]
  const ones = onesPart === '' ? 0 : CN_DIGITS[onesPart]
  if (tens === undefined || ones === undefined) return null
  return tens * 10 + ones
}

/** 把中文关卡标题翻译为英文（模板化处理 700+ 关卡） */
export function localizeLevelTitle(title: string, locale?: Locale): string {
  if (lang(locale) !== 'en') return title

  // 小鸟（一）… 小鸟（三十五）
  const birdMatch = /^小鸟（(.+)）$/.exec(title)
  if (birdMatch) {
    const n = parseChineseNumber(birdMatch[1])
    if (n !== null) return `Little Bird ${n}`
  }

  // 字母 A / 字母 i
  const letterMatch = /^字母\s*([A-Zi])$/.exec(title)
  if (letterMatch) return `Letter ${letterMatch[1].toUpperCase()}`

  // 抽象构成 01
  const abstractMatch = /^抽象构成\s*(\d+)$/.exec(title)
  if (abstractMatch) return `Abstract Composition ${abstractMatch[1]}`

  // 经典几何 01 / 经典动物剪影 12 / 经典鱼形 03 …
  const numberedMatch = /^(.+?)\s+(\d+)$/.exec(title)
  if (numberedMatch) {
    const base = TITLE_EN[numberedMatch[1]]
    if (base) return `${base} ${numberedMatch[2]}`
  }

  return TITLE_EN[title] ?? title
}

const LEVEL_DESC_EN: Record<string, string> = {
  '七巧板最经典的原形：七块板严丝合缝，拼回一个 4×4 的正方形。': 'The original tangram: all seven pieces fit together with no gaps to rebuild a 4×4 square.',
  '底边 8、高 4 的等腰直角三角形——沿底边中点到顶点切一刀，正好把它分成两半。':
    'An isosceles right triangle with base 8 and height 4 — cut from the midpoint of the base to the apex and it splits neatly in half.',
  '上下两条边水平、左右两条边倾斜 45°，一个标准的平行四边形。':
    'Top and bottom edges are horizontal, left and right edges slant at 45° — a textbook parallelogram.',
  '六条边两两对称的凸六边形：上下平直，左右各有一个尖角。':
    'A convex hexagon with symmetric pairs of sides: flat top and bottom, one pointed corner on each side.',
  '经典七巧板几何剪影：由水平、垂直与 45° 斜线围成，观察对称、直角与缺口。':
    'A classic tangram geometric silhouette built from horizontal, vertical and 45° lines. Look for symmetry, right angles and notches.',
  '菱形的身体、尖尖的嘴、右侧分叉的尾鳍，还有上下两片小鳍——一条向左游的小鱼。':
    'A diamond-shaped body, a pointed mouth, a forked tail fin on the right and two small fins above and below — a little fish swimming left.',
  '长长的脖子从身体右侧竖起，顶端是菱形的头和朝右上方的扁嘴，尾羽在左上方翘起。':
    'A long neck rises from the right side of the body, topped by a diamond-shaped head and a flat bill pointing up and right; tail feathers tilt up on the left.',
  '身体斜斜向上，菱形的头昂在右上方，尖嘴朝右，尾羽在左侧，脚下踩着一小块斜面。':
    'The body angles upward, a diamond-shaped head lifts to the upper right with its beak pointing right, tail feathers sit on the left, and a small slanted ledge supports its feet.',
  '菱形鱼身、右侧分叉尾鳍，还有一片背鳍——一条向右游的小鱼。':
    'A diamond-shaped body, a forked tail fin on the right and a dorsal fin — a little fish swimming right.',
  '宽厚的鱼身与高高挑起的尾鳍，像一条正在摆尾的鱼。': 'A broad, sturdy body and a high, sweeping tail fin make it look like a fish mid-swish.',
  '鸟头、尖嘴与尾羽清楚可辨，身体由七块板自然衔接。':
    "A bird's head, pointed beak and tail feathers are easy to spot, with the body flowing naturally from the seven pieces.",
  '扁嘴朝左，尾巴在右——水面上的小鸭换了个方向。': 'Flat bill to the left, tail to the right — the little duck on the water has turned around.',
  '菱形小脑袋、尖尖的嘴和分明的尾羽，是一只可爱的小鸟。':
    'A small diamond-shaped head, a pointed beak and distinct tail feathers make an adorable little bird.',
  '菱形的身体、尖尖的嘴朝右，尾鳍在左，背鳍与腹鳍上下分明——一条向右游的小鱼。':
    'A diamond-shaped body, a pointed mouth facing right, tail fin on the left, and clearly separated dorsal and belly fins — a little fish swimming right.',
  '调转方向的经典鱼：尖嘴朝右、尾鳍收在左侧，换了个姿势重新游动。':
    'The classic fish turned around: pointed mouth to the right, tail fin tucked on the left, swimming on in a new pose.',
  '身体斜斜向上，菱形的头昂在左上方，尖嘴朝左，尾羽在右侧。':
    'The body angles upward, a diamond-shaped head lifts to the upper left with its beak pointing left, and tail feathers sit on the right.',
  '俯冲而来的一只小鸟，头与尖嘴朝下，尾羽高高翘起。': 'A little bird diving down, head and beak pointed toward the ground, tail feathers lifted high.',
  '回过头来张望的小鸟，与「向左的小鸟」姿态相反。': 'A little bird glancing back, mirroring the pose of “{ref}”.',
  '头顶竖着两只尖尖的耳朵，端端正正坐着的猫，尾巴斜斜收在身侧。':
    'Two pointed ears stand up on its head; a neatly seated cat with its tail tucked diagonally at its side.',
  '七巧板经典动物剪影，轮廓与七块板一一对应。': 'A classic tangram animal silhouette whose outline maps piece by piece to the seven shapes.',
  '经典七巧板鱼形剪影：鱼身、鱼鳍与尾鳍都由七块板拼出。': 'A classic tangram fish silhouette: body, fins and tail are all formed by the seven pieces.',
  '经典七巧板猫形剪影：尖耳朵、躯干与尾巴清楚可辨。': 'A classic tangram cat silhouette with clearly readable pointed ears, body and tail.',
  '经典七巧板狗形剪影：头、身体、腿与尾巴都能找到。': 'A classic tangram dog silhouette where head, body, legs and tail are all easy to find.',
  '菱形脑袋、向两侧张开的小手臂、三角形的上身，下摆像裙子一样张开，底部是分开的两只脚。':
    'A diamond-shaped head, little arms spread to both sides, a triangular torso flaring like a skirt, and two separate feet at the bottom.',
  '双臂向上高举贴在头的两侧，腰身收紧、下摆张开——一个正在起舞的人。':
    'Both arms raised high beside the head, waist drawn in and hem flared — a figure caught mid-dance.',
  '菱形脑袋、向两侧张开的小手臂、张开的三角形下摆——面向左侧站立的人。':
    'A diamond-shaped head, little arms spread to both sides and a flared triangular hem — a person standing facing left.',
  '双臂高举、腰身收紧、下摆张开，正在向左起舞的舞者。': 'Arms raised high, waist narrow and hem flared — a dancer moving to the left.',
  '经典七巧板人形剪影：头、躯干与四肢都由七块板拼出，姿态各异。':
    'A classic tangram human silhouette: head, torso and limbs all formed by the seven pieces, each in a different pose.',
  '宽宽的梯形船身，船头斜斜收起，甲板上竖着一根桅杆，挂着一面小小的三角帆。':
    'A wide trapezoid hull with a slanted bow, a mast standing on deck and a small triangular sail.',
  '梯形船身上竖着两面小三角帆，一左一右，像迎着风张开双臂。':
    'Two small triangular sails rise from the trapezoid hull, one left and one right, like arms opening to the wind.',
  '宽阔的梯形船身上支起一面大大的三角帆，稳稳地浮在水面。': 'A large triangular sail rises above the broad trapezoid hull, floating steadily on the water.',
  '经典七巧板小船剪影：船身、船帆与船舱都由七块板拼出。': 'A classic tangram boat silhouette: hull, sail and cabin all made from the seven pieces.',
  '低矮的长方形屋身，右侧立着一个三角形的坡屋顶。': 'A low rectangular body with a triangular pitched roof standing on the right.',
  '细长的塔身笔直向上，顶端挑出一个尖尖的屋顶。': 'A slender tower rising straight up, topped by a pointed roof.',
  '屋檐下的三角屋顶偏在左边，和坡顶小屋正好相反。': 'The triangular roof sits on the left under the eaves — the mirror image of the gable cottage.',
  '细长塔身的顶端向左侧折出，与「斜塔」的方向相反。': 'The top of the slender tower bends to the left, opposite to “{ref}”.',
  '低矮的长廊左端微微抬起，一段短坡从廊檐上探出来。': 'A low corridor lifts slightly at its left end, with a short slope jutting out from the eaves.',
  '三角形屋顶偏在屋身右侧，和「左坡小屋」正好相反。': 'The triangular roof sits on the right side of the body, the opposite of “{ref}”.',
  '高高的塔身上挑出一片横向的顶檐，远远看去像一个大大的「丁」字。': 'A high tower carries a wide horizontal eave, reading from afar like a giant letter T.',
  '塔身向上延伸后折向右边，斜斜的顶檐让整座塔像拐了一个弯。':
    'The tower rises and then turns to the right, its slanted eave making the whole structure look like it took a corner.',
  '宽阔的屋身上盖着一片向左倾斜的屋顶，坡面顺势滑下来。':
    'A broad body is covered by a roof sloping down to the left, the slope sliding smoothly toward the ground.',
  '屋顶向右上方倾斜，与「斜顶长屋」互为镜像。': 'The roof slopes up to the right, the mirror image of “{ref}”.',
  '低矮的长廊身上，一段短坡从左侧升起，像一条展开的廊檐。': 'On a low corridor, a short slope rises from the left like an unfurled eave.',
  '短塔顶上挑出一片很宽的斜屋檐，左右两端都伸出塔身之外。': 'A short tower is topped by a very wide slanted eave extending past the body on both sides.',
  '细长的塔身顶端斜斜折出，像一座受风倾斜的塔。': 'The top of the slender tower bends at an angle, like a spire leaning in the wind.',
  '经典七巧板建筑剪影：屋顶、塔尖与屋身都由七块板拼出。': 'A classic tangram building silhouette: roof, spire and body all made from the seven pieces.',
  '经典七巧板英文字母剪影：沿直线与 45° 斜边找到笔画的两端，先放下最大的三角形。':
    'A classic tangram letter silhouette: trace the straight and 45° edges to find the ends of each stroke, and place a large triangle first.',
  '英文字母的七巧板造型：注意字母中的直角与缺口，从最宽的横笔或竖笔开始拼。':
    'A tangram take on an English letter: watch for right angles and notches, and start with the widest horizontal or vertical stroke.',
  '这个字母由七块板围出笔画与留白，先定好最长的一条直边，再补齐转折处。':
    'Seven pieces shape both the strokes and the negative space of this letter. Anchor the longest straight edge first, then fill in the turns.',
  '字母剪影里的斜边大多来自三角形的斜边，先把两块大三角形安顿好，其余就顺了。':
    'Most diagonals in this letter come from triangle hypotenuses. Settle the two large triangles first and the rest falls into place.',
  '经典七巧板器皿剪影：杯口、杯身与底座往往沿竖直中线对称，先找那条对称轴。':
    'A classic tangram tableware silhouette: rims, bodies and stems are often symmetric about a vertical axis — find that axis first.',
  '高脚杯与碗盏的七巧板造型：先确定杯口或碗口的水平直边，再向下拼出杯座。':
    'A tangram goblet or bowl: fix the horizontal rim first, then build the body and stem downward.',
  '这件器皿由七块板拼出，注意上宽下窄的梯形与尖角，大三角形通常藏在杯身里。':
    'Seven pieces form this vessel. Watch the tapering trapezoid and pointed corners — a large triangle usually hides in the body.',
  '七巧板经典餐具剪影：观察收腰与外扩的转折，从中间最窄处向两端展开。':
    'A classic tangram tableware silhouette: study where the waist narrows and flares, then work outward from the narrowest point.',
  '七块板随机拼接、经过校验的抽象图形，考验的是耐心与整体观察。卡住时，先找中间那块正方形的位置。':
    'A verified abstract figure assembled from the seven pieces at random — a test of patience and overall observation. When stuck, start with the square in the middle.',
  '没有标准答案的形状，只有七块板与一个轮廓。试试从面积最大的两块三角形入手，先把斜边对准。':
    'A shape with no standard answer, just seven pieces and an outline. Try starting with the two largest triangles and align their hypotenuses first.',
  '抽象构成：不对应任何具体事物的剪影。观察它最突出的尖角，从那里开始尝试，剩下的位置往往迎刃而解。':
    'Abstract composition: a silhouette that represents nothing in particular. Spot its most prominent point, start there, and the rest usually falls into place.',
  '这是七块板自由拼合出的抽象轮廓，没有具体所指——像什么，由你说了算。先找最长的直边，再决定第一块板落在哪里。':
    'A free-form abstract outline with no fixed meaning — what it resembles is up to you. Find the longest straight edge first, then decide where the first piece goes.',
  '这个抽象轮廓中间留着一个空洞——空洞的边缘往往就是某块板的直边，先想清楚哪块板围出了它。':
    "This abstract outline has a hole in the middle — the hole's edge is usually a straight side of one piece; figure out which piece frames it first.",
  '注意剪影里的镂空：七块板围成一圈，先搭出空洞的边框，再补外围的缺口。':
    'Watch the cut-out in the silhouette: the seven pieces form a loop, so build the frame around the hole first, then fill the outer notches.',
  '轮廓被拉得很长：先沿最长的直边拼出主干，再把凸出的尖角一块块补上。':
    'The outline is stretched long: build the main spine along the longest straight edge first, then add the protruding points piece by piece.',
  '细长的抽象构成，重心偏向一端。从最长的那条边开始，把七块板依次排开。':
    'A slender abstract composition with its weight toward one end. Start from the longest edge and lay the seven pieces out in sequence.',
  '这个轮廓尖角很多、凹凸交错：数一数最外侧有几个尖，每个尖通常对应一块三角形的顶角。':
    "This outline is full of sharp points and alternating notches: count the outermost tips — each one usually comes from a triangle's corner.",
  '锯齿状的抽象构成，别急着放板——先找出哪几段斜边属于同一块大三角形。':
    'A jagged abstract composition — hold off on placing pieces and first work out which slanted edges belong to the same large triangle.',
  '比较紧凑的抽象轮廓，先把两块大三角形的位置定下来，其余五块就只剩填空。':
    'A fairly compact abstract outline: place the two large triangles first and the remaining five pieces are just filling in gaps.',
  '紧凑的抽象构成：外轮廓转折不多，先看整体像哪种基本形，再考虑内部怎么切分。':
    'A compact abstract composition with few turns in its outline: first see which basic shape it resembles, then decide how to split the interior.',
}

export function localizeLevelDescription(description: string, locale?: Locale): string {
  if (lang(locale) !== 'en') return description
  const template = LEVEL_DESC_EN[description]
  if (!template) return description
  if (!template.includes('{ref}')) return template
  const refMatch = /「([^」]+)」/.exec(description)
  const ref = refMatch ? localizeLevelTitle(refMatch[1], 'en') : ''
  return template.replace('{ref}', ref)
}

const PIECE_NAME_EN: Record<string, string> = {
  大三角形: 'a large triangle',
  中三角形: 'a medium triangle',
  小三角形: 'a small triangle',
  正方形: 'a square',
  平行四边形: 'a parallelogram',
}

export function localizeLevelHint(hint: string, locale?: Locale): string {
  if (lang(locale) !== 'en') return hint
  const match = /^先看「(.+)」最上方的轮廓，那里通常藏着(.+?)；/.exec(hint)
  if (!match) return hint
  const title = localizeLevelTitle(match[1], 'en')
  const piece = PIECE_NAME_EN[match[2]] ?? 'a key piece'
  return `Start with the top outline of “${title}” — ${piece} usually sits there. Align it with the edges of the silhouette and the rest will fall into place.`
}

/* ------------------------------------------------------------------ */
/* 官方作品                                                            */
/* ------------------------------------------------------------------ */

interface WorkText {
  title: string
  description: string
}

const OFFICIAL_WORK_EN: Record<string, WorkText> = {
  'official-geo-01': {
    title: 'The First Square',
    description: 'Seven pieces fitted together seamlessly into a square — the tangram in its original form.',
  },
  'official-ani-01': {
    title: 'Little Fish Swimming Left',
    description: 'A diamond body, a pointed mouth and a forked tail — a little fish swimming to the left.',
  },
  'official-ani-02': {
    title: 'Little Duck on the Water',
    description: 'A long neck, a diamond-shaped head and upturned tail feathers, like a little duck gliding across the water.',
  },
  'official-tra-01': {
    title: 'A Little Boat',
    description: 'A wide trapezoid hull with a mast on deck and a small triangular sail.',
  },
  'official-arc-01': {
    title: 'Gable Cottage',
    description: 'A low body with a triangular pitched roof on the right.',
  },
  'official-peo-01': {
    title: 'Person with Open Arms',
    description: 'A diamond-shaped head, little arms spread wide and a hem that flares like a skirt.',
  },
  'official-arc-02': {
    title: 'Spire',
    description: 'A slender tower rising straight up, crowned with a pointed roof.',
  },
  'official-ani-03': {
    title: 'Bird on a Branch',
    description: 'The body tilts upward, a diamond-shaped head lifts to the upper right and a pointed beak faces right.',
  },
  'official-peo-02': {
    title: 'Dancing Figure',
    description: 'Both arms raised beside the head, waist drawn in and hem flared.',
  },
  'official-geo-02': {
    title: 'Half a Square',
    description: 'An isosceles right triangle with base 8 and height 4 — exactly half a square.',
  },
  'official-geo-03': {
    title: 'Slanted Parallelogram',
    description: 'Top and bottom edges horizontal, left and right edges slanting at 45°.',
  },
  'official-geo-04': {
    title: 'Symmetric Hexagon',
    description: 'A convex hexagon with flat top and bottom and a pointed corner on each side.',
  },
  'official-ani-04': {
    title: 'Swimming Fish',
    description: 'A diamond-shaped body and a forked tail fin on the right — a little fish swimming right.',
  },
  'official-arc-03': {
    title: 'Left-Gable Cottage',
    description: 'A cottage with its triangular roof on the left — the mirror image of the gable cottage.',
  },
  'official-geo-05': {
    title: 'Classic Geometry',
    description: 'A classic tangram geometry silhouette built only from horizontal, vertical and 45° lines.',
  },
  'official-arc-10': {
    title: 'Long House with Right-Sloping Roof',
    description: 'A long house whose roof rises to the right, mirroring the sloped-roof long house.',
  },
  'official-ani-48': {
    title: 'Classic Cat',
    description: 'A cat pose matched from the classic tangram cat silhouette, with clear pointed ears and tail.',
  },
  'official-ani-73': {
    title: 'Classic Dog',
    description: 'A dog pose matched from the classic tangram dog silhouette — head, body, legs and tail are all there.',
  },
  'official-ani-102': {
    title: 'Classic Fish',
    description: 'A fish matched from the classic tangram fish silhouette, with body, fins and tail all formed by the seven pieces.',
  },
  'official-peo-05': {
    title: 'Classic Figure',
    description: 'A pose matched from the classic tangram human silhouette, with head, torso and limbs formed by the seven pieces.',
  },
  'official-tra-04': {
    title: 'Classic Boat',
    description: 'A boat matched from the classic tangram boat silhouette, with hull, sail and cabin formed by the seven pieces.',
  },
  'official-arc-14': {
    title: 'Classic Building',
    description: 'A building matched from the classic tangram architecture silhouette, with roof, spire and body formed by the seven pieces.',
  },
  'official-cre-01': {
    title: 'Abstract Composition 01',
    description: 'A free-form abstract outline made from the seven pieces, with no fixed subject — what it looks like is up to you.',
  },
  'official-cre-02': {
    title: 'Abstract Composition 02',
    description: 'A shape with no standard answer — just seven pieces and one outline.',
  },
  'official-cre-03': {
    title: 'Abstract Composition 03',
    description: 'A verified abstract figure assembled at random from the seven pieces — a test of patience and overall observation.',
  },
  'official-cre-04': {
    title: 'Abstract Composition 04',
    description: 'Find the longest straight edge first, then decide where the first piece goes.',
  },
}

export function localizeOfficialWork(id: string, field: keyof WorkText, fallback: string, locale?: Locale): string {
  if (lang(locale) !== 'en') return fallback
  return OFFICIAL_WORK_EN[id]?.[field] ?? fallback
}

/* ------------------------------------------------------------------ */
/* 拼块说明                                                            */
/* ------------------------------------------------------------------ */

interface PieceText {
  name: string
  shortName: string
  formula: string
}

export const PIECE_TEXT: Record<Locale, Record<PieceType, PieceText>> = {
  zh: {
    large_triangle: { name: '大三角形', shortName: '大三角', formula: '两条直角边 2√2，斜边 4' },
    medium_triangle: { name: '中三角形', shortName: '中三角', formula: '两条直角边 2，斜边 2√2' },
    small_triangle: { name: '小三角形', shortName: '小三角', formula: '两条直角边 √2，斜边 2' },
    square: { name: '正方形', shortName: '正方形', formula: '边长 √2' },
    parallelogram: { name: '平行四边形', shortName: '平行四边形', formula: '边长 2 与 √2，高 1' },
  },
  en: {
    large_triangle: { name: 'Large triangle', shortName: 'Large triangle', formula: 'Legs 2√2, hypotenuse 4' },
    medium_triangle: { name: 'Medium triangle', shortName: 'Medium triangle', formula: 'Legs 2, hypotenuse 2√2' },
    small_triangle: { name: 'Small triangle', shortName: 'Small triangle', formula: 'Legs √2, hypotenuse 2' },
    square: { name: 'Square', shortName: 'Square', formula: 'Side √2' },
    parallelogram: { name: 'Parallelogram', shortName: 'Parallelogram', formula: 'Sides 2 and √2, height 1' },
  },
}

export function pieceText(type: PieceType, field: keyof PieceText, locale?: Locale): string {
  return PIECE_TEXT[lang(locale)][type][field]
}

/* ------------------------------------------------------------------ */
/* 常见问题                                                            */
/* ------------------------------------------------------------------ */

export const FAQ_EN: { q: string; a: string }[] = [
  {
    q: 'What is a tangram?',
    a: 'A tangram is a traditional Chinese dissection puzzle made of seven flat pieces: two large triangles, one medium triangle, two small triangles, one square and one parallelogram. The seven pieces can be fitted together perfectly into a square — or rearranged into thousands of different figures.',
  },
  {
    q: 'What are the seven tangram pieces and their areas?',
    a: 'A standard tangram has 7 pieces in 5 shapes. If the smallest triangle has area 1, each large triangle has area 4, the medium triangle, square and parallelogram each have area 2, and the small triangles each have area 1 — a total of 16, exactly the area of the 4×4 square. The three triangle sizes are in the ratio 4 : 2 : 1.',
  },
  {
    q: 'Who invented the tangram, and how old is it?',
    a: 'No single person invented the tangram; it evolved from Chinese banquet furniture. In the Song dynasty, Huang Bosi designed a set of rectangular tables called Yanji Tu; in the Ming dynasty, Ge Shan developed the butterfly-wing tables (Diechi Ji); by the Qing dynasty the seven-piece form was fixed and puzzle books such as Qiqiao Tu appeared. It reached Europe and America in the early 19th century, where it became known as the tangram.',
  },
  {
    q: 'How many shapes can a tangram make?',
    a: 'If the seven pieces must form a convex polygon, there are exactly 13 possibilities (proved by Fu Traing Wang and Chuan-Chih Hsiung in 1942). If concave and arbitrary outlines are allowed, there are tens of thousands of figures with no fixed upper limit — which is why tangrams keep producing new puzzles.',
  },
  {
    q: 'What are the rules of tangram?',
    a: 'There is one rule: use all seven pieces, with no overlaps and no gaps, to form the target silhouette. Pieces may be translated, rotated in 45° steps, and flipped over. Every level in Tangram World is built from a real seven-piece layout and verified geometrically, so a solution always exists.',
  },
  {
    q: 'Why does the parallelogram need to be flipped?',
    a: 'The parallelogram has no axis of symmetry, so its mirror image cannot be reached by rotation alone — it must be flipped. Triangles and the square are symmetric, so flipping them produces a result you could also get by rotating.',
  },
  {
    q: 'What are the benefits of tangram for children, and what ages is it for?',
    a: 'Tangrams build spatial reasoning, shape composition and decomposition, ideas of congruence and area, observation and patience. Ages 3–6 can start by naming shapes and joining two small triangles into a square; ages 6–9 can practise observation and reasoning through levels; ages 9+ can derive the area ratios and design their own puzzles.',
  },
  {
    q: 'Do I need to sign up or download anything? Where is my progress stored?',
    a: 'No sign-up and no download — just open it in a browser. Your progress, stars, daily challenge records and creations are stored in your browser’s local storage and are never uploaded to a server. Clearing browser data will also clear your local progress.',
  },
]

/* ------------------------------------------------------------------ */
/* 七巧课堂知识内容                                                    */
/* ------------------------------------------------------------------ */

export interface TimelineText {
  era: string
  title: string
  text: string
}

export const TIMELINE_EN: TimelineText[] = [
  {
    era: 'Song Dynasty',
    title: 'The Yanji Tables',
    text: 'In the Northern Song dynasty, Huang Bosi designed a set of banquet furniture called Yanji (“swallow tables”) made of six rectangular tables that could be arranged in different shapes for different numbers of guests — regarded as an early ancestor of combinatorial geometry toys.',
  },
  {
    era: 'Ming Dynasty',
    title: 'Butterfly-Wing Tables',
    text: 'In the Dieji Pu (Treatise on Butterfly Tables), Ge Shan combined small triangular and trapezoidal tables into “butterfly-wing tables” that could form more than a hundred figures — the tangram’s silhouette is already visible in them.',
  },
  {
    era: 'Qing Dynasty',
    title: 'The Seven-Piece Puzzle',
    text: 'The seven pieces took their final form: five triangles, one square and one parallelogram. Puzzle books such as Qiqiao Tu were published in the Jiaqing era, and the name “qiqiao” (seven skills) spread from there.',
  },
  {
    era: '19th Century',
    title: 'Around the World',
    text: 'Around 1800 the puzzle reached Europe and America as the “tangram”, becoming a worldwide craze and a favourite way to illustrate area and congruence.',
  },
]

export interface TeachingTipText {
  age: string
  title: string
  points: string[]
}

export const TEACHING_TIPS_EN: TeachingTipText[] = [
  {
    age: 'Ages 3–6',
    title: 'Know the shapes first, then how they fit',
    points: [
      'Start by joining two small triangles into a square',
      'Use “rotate and flip” to feel how orientation changes',
      'Don’t rush to finish a whole figure — get to know each piece first',
    ],
  },
  {
    age: 'Ages 6–9',
    title: 'Practise observation and reasoning through levels',
    points: [
      'Find the sharpest, longest corner first to place the large pieces',
      'When stuck, read hint level 1: where is the key region?',
      'After finishing, try “Remix this figure” to create freely',
    ],
  },
  {
    age: 'Ages 9+',
    title: 'From puzzles to geometric proof',
    points: [
      'Derive the area ratios of the seven pieces using the small triangle as one unit',
      'Explain why two small triangles can form exactly three different shapes',
      'Design your own challenge puzzle in the creation studio',
    ],
  },
]

export interface PieceFactText {
  name: string
  note: string
}

export const PIECE_FACTS_EN: PieceFactText[] = [
  { name: 'Large triangle', note: 'Isosceles right triangle; its hypotenuse is twice the side length of the square' },
  { name: 'Medium triangle', note: 'Isosceles right triangle; half the area of a large triangle' },
  { name: 'Small triangle', note: 'Isosceles right triangle; the smallest unit of area' },
  { name: 'Square', note: 'Area equals two small triangles' },
  { name: 'Parallelogram', note: 'No axis of symmetry; must be flipped to get its mirror image' },
]

export const KEY_FACTS_EN: string[] = [
  'A tangram has 7 pieces in only 5 shapes: 2 large triangles, 1 medium triangle, 2 small triangles, 1 square and 1 parallelogram.',
  'The seven pieces fit perfectly into a 4×4 square with a total area of 16 units (taking the small triangle as 1).',
  'Area ratio: large triangle 4, medium triangle 2, small triangle 1 — that is 4 : 2 : 1; the square and parallelogram each have area 2.',
  'Pieces rotate in 45° steps; triangles and the square are symmetric, while the parallelogram has no axis of symmetry and must be flipped.',
  'Rule: use all seven pieces, with no overlaps and no gaps, to form the target silhouette.',
  'History: Song-dynasty Yanji tables → Ming butterfly-wing tables → Qing Qiqiao Tu → tangram in Europe and America in the early 19th century.',
  'There are exactly 13 convex polygons that can be formed from the seven pieces (Wang and Hsiung, 1942).',
]

/* ------------------------------------------------------------------ */
/* 成就                                                                */
/* ------------------------------------------------------------------ */

interface AchievementText {
  title: string
  description: string
  unit: string
}

const ACHIEVEMENT_EN: Record<string, AchievementText> = {
  first: { title: 'First Fit', description: 'Complete your first puzzle', unit: 'solved' },
  explorer: { title: 'Geometry Explorer', description: 'Complete 20 puzzles', unit: 'solved' },
  animal: { title: 'Animal Expert', description: 'Complete all 20 levels of Animal Kingdom', unit: 'levels' },
  creator: { title: 'Creative Master', description: 'Publish 10 works', unit: 'works' },
  daily: { title: 'Challenge Regular', description: 'Complete 7 daily challenges', unit: 'times' },
  collector: { title: 'Tangram Collector', description: 'Collect 50 figures', unit: 'figures' },
}

export function achievementText(id: string, field: keyof AchievementText, fallback: string, locale?: Locale): string {
  if (lang(locale) !== 'en') return fallback
  return ACHIEVEMENT_EN[id]?.[field] ?? fallback
}
