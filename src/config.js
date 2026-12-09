// Game tuning constants, fatness tiers, skins, upgrades, items, zones, and missions

export const LANE_WIDTH = 2.7;
export const LANES = [-LANE_WIDTH, 0, LANE_WIDTH];
export const TRACK_WIDTH = 9.8;

export const PHYSICS = {
  baseSpeed: 21.5,
  maxBaseSpeed: 40,
  speedRampPerSec: 0.25,
  gravity: -58,
  baseJumpVelocity: 19.8,
  springJumpVelocity: 28.2,
  fastDropVelocity: -42,
  rollDuration: 0.64,
  laneSwitchSpeed: 21,
  vanRoofHeight: 2.35,
  jetpackHeight: 6.4,
  feverDuration: 7.0,
  headstartDuration: 4.2,
};

// Fatness goes from 0 (3.5 kg) to 100 (12.0 kg)
export const FATNESS_TIERS = [
  {
    id: 'nimble',
    name: '敏捷瘦橘',
    subtitle: '身輕如燕',
    min: 0,
    max: 19,
    speedMult: 1.08,
    jumpMult: 1.06,
    chonkSmash: false,
    badgeColor: '#22c55e',
    scaleX: 0.92,
    scaleY: 0.96,
    scaleZ: 1.0,
    bellyBulge: 0.0,
  },
  {
    id: 'cozy',
    name: '微胖暖橘',
    subtitle: '手感剛好',
    min: 20,
    max: 44,
    speedMult: 0.98,
    jumpMult: 0.99,
    chonkSmash: false,
    badgeColor: '#eab308',
    scaleX: 1.12,
    scaleY: 1.05,
    scaleZ: 1.06,
    bellyBulge: 0.35,
  },
  {
    id: 'chonky',
    name: '圓滾滾胖橘',
    subtitle: '跑起來會晃',
    min: 45,
    max: 69,
    speedMult: 0.85,
    jumpMult: 0.91,
    chonkSmash: false,
    badgeColor: '#f97316',
    scaleX: 1.38,
    scaleY: 1.18,
    scaleZ: 1.14,
    bellyBulge: 0.72,
  },
  {
    id: 'grandma',
    name: '阿嬤養的橘',
    subtitle: '翻滾可撞飛路障！',
    min: 70,
    max: 94,
    speedMult: 0.72,
    jumpMult: 0.82,
    chonkSmash: true,
    badgeColor: '#ef4444',
    scaleX: 1.66,
    scaleY: 1.34,
    scaleZ: 1.24,
    bellyBulge: 1.12,
  },
  {
    id: 'megachonk',
    name: '大橘為重',
    subtitle: '極慢警告！肉球保齡球！',
    min: 95,
    max: 100,
    speedMult: 0.58,
    jumpMult: 0.74,
    chonkSmash: true,
    badgeColor: '#b91c1c',
    scaleX: 1.92,
    scaleY: 1.48,
    scaleZ: 1.34,
    bellyBulge: 1.45,
  },
];

export function getFatnessTier(fatness) {
  const f = Math.max(0, Math.min(100, fatness));
  for (let i = FATNESS_TIERS.length - 1; i >= 0; i--) {
    if (f >= FATNESS_TIERS[i].min) return FATNESS_TIERS[i];
  }
  return FATNESS_TIERS[0];
}

export function fatnessToKg(fatness) {
  return (3.5 + (Math.max(0, Math.min(100, fatness)) / 100) * 8.5).toFixed(1);
}

// Dynamic world zones cycling every 380 meters
export const ZONES = [
  {
    id: 'alley',
    name: '暖陽商店街',
    skyTop: 0x7dd3fc,
    skyBottom: 0xfef3c7,
    fogColor: 0xfdecc8,
    sunColor: 0xfff5d6,
    sunIntensity: 1.35,
    hemiSky: 0xdbeafe,
    hemiGround: 0xd97706,
    roadColor: 0x52525b,
    sidewalkColor: 0xe7d3b7,
    buildingPalette: [0xfde68a, 0xfed7aa, 0xfecaca, 0xe0e7ff, 0xd1fae5, 0xfef9c3],
    lanternGlow: false,
  },
  {
    id: 'sunset',
    name: '黃昏貓咪坡道',
    skyTop: 0x7c3aed,
    skyBottom: 0xfb923c,
    fogColor: 0xfdba74,
    sunColor: 0xff9e64,
    sunIntensity: 1.25,
    hemiSky: 0xfecdd3,
    hemiGround: 0x7c2d12,
    roadColor: 0x44403c,
    sidewalkColor: 0xd6b59c,
    buildingPalette: [0xfdba74, 0xfca5a5, 0xfcd34d, 0xddd6fe, 0xfbcfe8, 0xfed7aa],
    lanternGlow: true,
  },
  {
    id: 'night',
    name: '霓虹夜市巷弄',
    skyTop: 0x0f172a,
    skyBottom: 0x312e81,
    fogColor: 0x1e1b4b,
    sunColor: 0x93c5fd,
    sunIntensity: 0.85,
    hemiSky: 0x6366f1,
    hemiGround: 0x1e293b,
    roadColor: 0x27272a,
    sidewalkColor: 0x52525b,
    buildingPalette: [0x334155, 0x3f3f46, 0x475569, 0x3b3355, 0x2e3a4e, 0x4b3f54],
    lanternGlow: true,
  },
  {
    id: 'sakura',
    name: '櫻花晨光公園',
    skyTop: 0x93c5fd,
    skyBottom: 0xfce7f3,
    fogColor: 0xfbcfe8,
    sunColor: 0xfff1f2,
    sunIntensity: 1.3,
    hemiSky: 0xfce7f3,
    hemiGround: 0x86efac,
    roadColor: 0x57534e,
    sidewalkColor: 0xf5d0fe,
    buildingPalette: [0xfce7f3, 0xfff1f2, 0xfef3c7, 0xecfccb, 0xe0f2fe, 0xfde2e4],
    lanternGlow: false,
  },
];

export const SKINS = [
  {
    id: 'classic',
    name: '經典大橘',
    desc: '十隻橘貓九隻胖，還有一隻特別胖。',
    price: 0,
    furColor: 0xf59e0b,
    stripeColor: 0xc2410c,
    bellyColor: 0xfef3c7,
    accessory: 'none',
    icon: '🍊',
  },
  {
    id: 'sushi',
    name: '壽司師傅橘',
    desc: '綁上熱血頭帶，專搶生魚片與罐頭！',
    price: 120,
    furColor: 0xf97316,
    stripeColor: 0x9a3412,
    bellyColor: 0xfffbeb,
    accessory: 'headband',
    icon: '🍣',
  },
  {
    id: 'cool',
    name: '墨鏡大佬橘',
    desc: '戴上酷炫墨鏡，連洗澡哥都敬他三分。',
    price: 250,
    furColor: 0xf59e0b,
    stripeColor: 0xb45309,
    bellyColor: 0xfef3c7,
    accessory: 'sunglasses',
    icon: '😎',
  },
  {
    id: 'wizard',
    name: '魔法師橘',
    desc: '星光尖頂帽加持，召喚滿天小魚乾。',
    price: 400,
    furColor: 0xfb923c,
    stripeColor: 0x9a3412,
    bellyColor: 0xfff7ed,
    accessory: 'wizard',
    icon: '🧙',
  },
  {
    id: 'king',
    name: '橘貓國王',
    desc: '黃金皇冠與紅披風，巷口真正的霸主。',
    price: 650,
    furColor: 0xfbbf24,
    stripeColor: 0xb45309,
    bellyColor: 0xfffbeb,
    accessory: 'crown',
    icon: '👑',
  },
  {
    id: 'astro',
    name: '太空橘貓',
    desc: '奶油白橘配透明太空頭盔，飛向罐頭星系！',
    price: 900,
    furColor: 0xfdba74,
    stripeColor: 0xd97706,
    bellyColor: 0xffffff,
    accessory: 'astro',
    icon: '🚀',
  },
];

export const UPGRADES = [
  {
    id: 'magnet',
    name: '魚乾磁鐵時間',
    icon: '🧲',
    desc: '延長自動吸取三條跑道小魚乾的持續秒數',
    baseDuration: 8,
    perLevel: 2.2,
    maxLevel: 5,
    baseCost: 80,
    costStep: 90,
  },
  {
    id: 'catnip',
    name: '貓薄荷暴走時間',
    icon: '🌿',
    desc: '延長暴走雙倍分與無敵衝刺秒數',
    baseDuration: 6,
    perLevel: 1.5,
    maxLevel: 5,
    baseCost: 100,
    costStep: 110,
  },
  {
    id: 'spring',
    name: '彈簧貓抓板時間',
    icon: '🐾',
    desc: '延長超級跳躍（可直接跳上貨車頂）的秒數',
    baseDuration: 8,
    perLevel: 2.0,
    maxLevel: 5,
    baseCost: 90,
    costStep: 95,
  },
  {
    id: 'jetpack',
    name: '氣球飛行時間',
    icon: '🎈',
    desc: '延長高空安全飛行與空中魚乾雨秒數',
    baseDuration: 6.5,
    perLevel: 1.6,
    maxLevel: 5,
    baseCost: 130,
    costStep: 130,
  },
  {
    id: 'metabolism',
    name: '基礎燃脂體質',
    icon: '🔥',
    desc: '跑步時自動消耗體重變快，吃罐頭負擔更低',
    baseDuration: 1.4, // fatness burned per sec
    perLevel: 0.45,
    maxLevel: 5,
    baseCost: 110,
    costStep: 120,
  },
];

export const ITEM_GUIDE = [
  {
    icon: '🐟',
    name: '黃金小魚乾',
    tag: '貨幣 / 加分',
    tagType: 'good',
    desc: '收集累積連擊分數，並可在橘貓雜貨店升級道具、解鎖造型與購買備用紙箱護盾。',
  },
  {
    icon: '🥫',
    name: '豪華鮪魚罐頭',
    tag: '高分 + 變胖減速！',
    tagType: 'risk',
    desc: '超高分 (+180×倍率) 並獲得飽足加分，但體重暴增 +22%！越吃越圓滾滾、跑速與跳躍力下降，身後洗澡哥會逼近！',
  },
  {
    icon: '🍖',
    name: '特大號肉泥條',
    tag: '中分 + 微變胖',
    tagType: 'risk',
    desc: '美味點心 (+90×倍率)，體重增加 +12%。想衝高分還是保持苗條，考驗你的貪吃克制力！',
  },
  {
    icon: '🌿',
    name: '神奇貓薄荷',
    tag: '大幅燃脂 + 暴走無敵',
    tagType: 'power',
    desc: '瞬間燃燒 -35% 體重！進入暴走無敵衝刺與分數 2 倍模式，直接把路障撞飛！',
  },
  {
    icon: '🎀',
    name: '羽毛逗貓棒',
    tag: '快速減肥 + 衝刺',
    tagType: 'power',
    desc: '瞬間燃燒 -24% 體重、恢復輕盈速度並將身後的洗澡哥遠遠甩開！',
  },
  {
    icon: '🧲',
    name: '魚乾磁鐵',
    tag: '全道吸取',
    tagType: 'power',
    desc: '自動吸取三條跑道的小魚乾（貼心不吸發胖罐頭，安心衝刺）。',
  },
  {
    icon: '📦',
    name: '紙箱護盾',
    tag: '抵擋一次撞擊',
    tagType: 'power',
    desc: '可愛紙箱裝甲護體，撞車時震飛障礙保命！也可在商店購買「備用紙箱」，跑酷中按 E / 雙擊空白鍵主動開啟。',
  },
  {
    icon: '🐾',
    name: '彈簧貓抓板',
    tag: '超級高跳',
    tagType: 'power',
    desc: '大幅提升彈跳高度，不用斜坡也能直接跳上宅急便貨車車頂奔跑！',
  },
  {
    icon: '🎈',
    name: '氣球飛船背包',
    tag: '高空飛行 + 燃脂',
    tagType: 'power',
    desc: '飛上高空避開所有地面障礙，吃滿空中黃金魚乾航道，同時持續消耗熱量瘦身！',
  },
  {
    icon: '🎁',
    name: '神秘紙箱盲盒',
    tag: '隨機大獎！',
    tagType: 'power',
    desc: '稀有的閃亮盲盒！撿到立刻隨機開出：+50 魚乾、備用紙箱 +1、免費貓薄荷暴走、氣球起飛或瞬間暴瘦！',
  },
  {
    icon: '🚀',
    name: '開局噴射衝刺',
    tag: '商店消耗品 [Q]',
    tagType: 'good',
    desc: '於開跑前 5 秒內按 Q 或點擊按鈕啟動！直接高速無敵衝刺 200+ 公尺並收割空中魚乾。',
  },
];

export const MISSION_POOL = [
  { id: 'fish_60', type: 'run_fish', target: 60, text: '單場收集 60 個小魚乾', reward: 50 },
  { id: 'cans_4', type: 'run_cans', target: 4, text: '單場吃掉 4 個豪華貓罐頭', reward: 65 },
  { id: 'dist_350', type: 'run_dist', target: 350, text: '單場奔跑突破 350 公尺', reward: 60 },
  { id: 'nearmiss_3', type: 'run_nearmiss', target: 3, text: '單場達成 3 次驚險擦身閃避', reward: 75 },
  { id: 'smash_2', type: 'run_smash', target: 2, text: '胖橘翻滾或暴走撞飛 2 個障礙', reward: 75 },
  { id: 'fever_1', type: 'run_fever', target: 1, text: '單場集滿並發動 1 次橘貓狂熱 (FEVER)', reward: 85 },
  { id: 'diet_3', type: 'run_diet', target: 3, text: '單場收集 3 個減肥道具（薄荷/逗貓棒）', reward: 70 },
  { id: 'roof_3', type: 'run_roof', target: 3, text: '單場跑上 3 次貨車車頂', reward: 80 },
  { id: 'mystery_1', type: 'run_mystery', target: 1, text: '單場開啟 1 個神秘紙箱盲盒', reward: 90 },
  { id: 'fish_140', type: 'run_fish', target: 140, text: '單場收集 140 個小魚乾', reward: 110 },
  { id: 'dist_750', type: 'run_dist', target: 750, text: '單場奔跑突破 750 公尺', reward: 120 },
  { id: 'cans_8', type: 'run_cans', target: 8, text: '單場狂吃 8 個罐頭（大橘挑戰）', reward: 130 },
  { id: 'grandma_1', type: 'run_grandma', target: 1, text: '單場達成「阿嬤養的橘」體態並存活 5 秒', reward: 100 },
  { id: 'dist_1200', type: 'run_dist', target: 1200, text: '單場奔跑突破 1200 公尺', reward: 180 },
  { id: 'total_fish_500', type: 'total_fish', target: 500, text: '累積收集 500 個小魚乾', reward: 150 },
];

export function getRunRank(stats) {
  const s = stats.score || 0;
  let grade = 'C';
  let color = '#94a3b8';
  if (s >= 18000) { grade = 'S+'; color = '#f59e0b'; }
  else if (s >= 9000) { grade = 'S'; color = '#f97316'; }
  else if (s >= 4200) { grade = 'A'; color = '#22c55e'; }
  else if (s >= 1600) { grade = 'B'; color = '#38bdf8'; }

  let title = '巷口散步小橘';
  if (stats.smashes >= 5) title = '拆遷大隊肉球王';
  else if (stats.nearMisses >= 5) title = '刀尖舔魚閃避大師';
  else if (stats.maxWeightKg >= 11.2) title = '傳說級阿嬤養的大橘';
  else if (stats.cans >= 7) title = '豪華鮪魚罐頭鑑賞家';
  else if (stats.fevers >= 2) title = '永動貓咪暴走傳說';
  else if (stats.roofVisits >= 4) title = '飛簷走壁車頂俠';
  else if (stats.distance >= 800) title = '洗澡哥永遠追不上的風';
  else if (stats.fish >= 80) title = '黃金小魚乾富翁';
  return { grade, color, title };
}
