import {
  Image,
  Layers,
  LayoutTemplate,
  Megaphone,
  Microscope,
  Package,
  Ruler,
  Share2,
  Sparkles,
  Square,
  User
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type SceneDefinition = {
  id: string;
  name: string;
  description: string;
  tagline: string;
  ratio: string;
  icon: LucideIcon;
  promptHint: string;
  outputFocus: string;
  badge?: string;
  supportsReferenceImage: boolean;
  presetSnippets: string[];
  defaultPrompt: string;
  heroArtwork: string;
  heroImageUrl: string;
  defaultParams: {
    size: string;
    quality: string;
    n: number;
  };
  allowReferenceOnly?: boolean;
  requiresReferenceImageToGenerate?: boolean;
  referenceImageHint?: string;
  promptPlaceholder?: string;
  systemPrompt?: string;
  negativePrompt?: string;
};

const showcaseBaseUrl = "https://file.cherrychat.org/tutujin-uploads/showcase";

function buildHeroImageUrl(sceneId: string) {
  return `${showcaseBaseUrl}/${sceneId}/0/after.png`;
}

function buildHeroArtwork(primary: string, secondary: string, base: string) {
  return [
    `radial-gradient(circle at 18% 18%, ${primary}, transparent 30%)`,
    `radial-gradient(circle at 78% 18%, ${secondary}, transparent 24%)`,
    `linear-gradient(135deg, ${base} 0%, rgb(var(--color-ink-bg)) 100%)`
  ].join(", ");
}

const productMainPresets = [
  "极简白底 · 标准电商 Hasselblad H6D-100c · 100mm f/8 · 顶部柔光箱 + 双侧反光板 · 产品悬浮投影 15% · 适用：3C 数码 / 美妆 / 食品 · 后期 Adobe RGB 高保真色彩",
  "高奢黑金 · 品牌大片 Phase One XF · 80mm f/4 · 黑色丝绒背景 · 主光 45 度硬光雕刻轮廓 · 金色反光板暖边 · 适用：高端腕表 / 珠宝 / 香水 · 后期柯达 Portra 800 暖色调",
  "冷峻科技 · 性能旗舰 Sony A1 + GM 90mm f/2.8 · 冷蓝色 5800K 主光 · 顶部环形 LED · 哑黑亚克力底面镜面反射 · 适用：智能硬件 / 显卡 / 工业设备 · 后期 Frostbite 蓝调 LUT",
  "柔光梦幻 · 母婴美妆 Canon R5 + RF 100mm f/2.8 Macro · 大型柔光罩四面包裹 · 主光降至 4800K 暖白 · 粉色反光卡补色 · 适用：母婴 / 护肤 / 婴童食品 · 后期富士 Astia 柔肤色调",
  "极致写实 · 微距旗舰 Nikon Z9 + Z MC 105mm f/2.8 VR S · 焦点堆栈 8 张合成 · 同轴双 LED 环形微距灯 · 适用：钟表机芯 / 珠宝镶嵌 / 半导体 · 后期 16-bit RAW 零损失锐化",
  "自然氛围 · 北欧极简 Fujifilm GFX 100S + GF 110mm f/2 · 自然窗光 5300K 单侧入射 · 白色泡沫板对侧补光 · 浅灰水泥背景 · 适用：家居器物 / 茶具 / 文创 · 后期 Fuji Eterna 低饱和电影色"
];

const modelTryonPresets = [
  "纽约高奢 · 黑白时装大片 Leica SL2-S + APO-Summicron 75mm f/2 · 黑色 Savage 无缝背景纸 · 单灯硬侧光雕刻面部 · 模特直立长腿姿势 · 适用：高定礼服 / 风衣 / 西装 · 后期柯达 Tri-X 黑白胶片颗粒",
  "东京原宿 · 街头潮流胶片 Contax T3 + 35mm f/2.8 · 涉谷十字路口实景 · 自然散射光 + 霓虹反光 · 模特动态行走半模糊 · 适用：潮牌卫衣 / 街头夹克 / 运动鞋 · 后期 Cinestill 800T 钨丝灯胶片色",
  "巴黎左岸 · 法式优雅 Mamiya 7II + 80mm f/4 · 蒙马特咖啡馆窗边自然光 · 5300K 柔和侧光 · 模特坐姿翻书一瞬 · 适用：女装连衣裙 / 丝巾 / 真丝衬衫 · 后期富士 Pro 400H 浅蓝绿色调",
  "棚拍纯灰 · 极简电商标准 Phase One XF + 110mm f/2.8 Blue Ring · 18% 灰卡纸背景 · 三点平光均匀照明 · 模特直立中性 pose 双手自然下垂 · 适用：T 恤 / 卫衣 / 内衣 · 后期 sRGB 标准电商通用",
  "加州海岸 · 阳光生活方式 Sony A7C II + Sigma 35mm f/1.4 DG DN Art · 马里布黄昏自然光 · 海风轻吹发丝 · 模特赤足海滩漫步 · 适用：泳装 / 度假装 / 凉鞋 · 后期 Kodak Gold 200 暖金色",
  "北欧极简 · 莫兰迪静默感 Fujifilm GFX50S II + GF 63mm f/2.8 · 米白纯色背景 · 顶部大柔光罩漫射 4900K · 模特闭眼侧脸静态 · 适用：极简女装 / 羊毛针织 / 棉麻 · 后期莫兰迪低饱和灰粉灰绿"
];

const sceneComposePresets = [
  "北欧极简 · MUJI 风 Fuji X-T5 + XF 23mm f/1.4 R LM WR · 原木桌面 + 白墙 + Monstera 龟背竹 · 北侧窗光 5400K 漫射 · 适用：家居器物 / 茶具 / 文创 / 香薰 · 后期 Fuji Classic Chrome 低饱和灰",
  "日式侘寂 · 禅意静谧 Leica Q3 · 28mm f/2.8 · 障子门光透过 · 灰岩石板 + 苔藓 + 单枝樱花 · 4800K 柔和阴天光 · 适用：陶瓷 / 茶器 / 香道用具 / 文房 · 后期柯达 Ektar 100 浅暖中性",
  "纽约工业 · LOFT 都市 Sony A7 IV + Sigma 35mm f/1.4 DG DN Art · 灰色水泥墙 + 黑铁架 + 复古爱迪生灯 · 顶部 LED 5600K + 侧窗自然光 · 适用：男士配饰 / 工具 / 摩托配件 / 男士护理 · 后期 Lightroom Urban Punch 高对比 LUT",
  "加州阳光 · 慵懒生活 Canon R6 II + RF 50mm f/1.2L · 米色亚麻沙发 + 编织毯 + 干花 · 黄昏窗光 4500K 暖橘 · 适用：家纺 / 居家服 / 香薰蜡烛 / 咖啡器具 · 后期 Kodak Portra 400 经典暖色",
  "北京胡同 · 中式当代 Nikon Z6 III + Z 35mm f/1.8 S · 老木门 + 红砖灰瓦 + 八仙桌 · 5200K 冬日斜阳 · 适用：茶叶 / 中式茶具 / 文房四宝 / 国货护肤 · 后期富士 Provia 100F 还原色彩",
  "东京小户型 · 日杂生活 Olympus PEN E-P7 + 17mm f/1.8 · 浅色木地板 + 棉麻窗帘 + 圆角小家电 · 散射柔光 5000K · 适用：小家电 / 厨房用品 / 婴童 / 收纳 · 后期日系小清新淡黄基调"
];

const detailLongPresets = [
  "增强：红色主色调，金色辅助点缀，节日大促风",
  "增强：黑白极简风，超大字号卖点 + 细线分割",
  "增强：清新蓝绿配色，圆角卡片模块化布局",
  "增强：高奢黑金渐变，烫金标题 + 磨砂质感卡片",
  "增强：科技深空蓝，发光描边 + 网格背景",
  "增强：暖橙温馨风，圆形产品卡片 + 手绘装饰"
];

const festivalPromoPresets = [
  "增强：春节红金主调，红灯笼 + 金色福字 + 烟花粒子",
  "增强：圣诞红绿配色，雪花飘落 + 圣诞树 + 金铃铛",
  "增强：双 11 黑红金风，金色 11.11 大字 + 暗黑质感",
  "增强：情人节粉色浪漫风，玫瑰花瓣 + 心形元素",
  "增强：万圣节南瓜橙黑配色，蝙蝠 + 鬼魅光影",
  "增强：中秋金黄月圆，桂花 + 月亮 + 古风云纹"
];

const marketingPosterPresets = [
  "增强：红金配色双 11 经典风，金色光晕粒子飘落",
  "增强：黑金高奢风，大字标题烫金质感，背景黑色磨砂",
  "增强：渐变紫粉赛博朋克风，霓虹光发光文字",
  "增强：清新蓝白夏季促销风，水波纹元素",
  "增强：圣诞红绿配色，雪花粒子 + 金色边框",
  "增强：极简黑白对比构图，刀切几何分割"
];

const socialMediaPresets = [
  "小红书爆款 · 治愈日杂 iPhone 15 Pro Max + Halide Process Zero · 浅米色背景 + 干花 + 阳光斑驳 · VSCO A6 浅黄基调 · 适用：美妆 / 居家 / 食品 / 母婴 · 9:16 竖屏构图",
  "抖音爆款 · 高饱和明亮 Sony ZV-E10 + 16mm f/2.8 · 高对比阳光场景 + 鲜艳道具 · Lightroom Vivid 高饱和 LUT · 适用：服装 / 美食 / 旅游 / 美妆 · 9:16 竖屏首图友好",
  "Instagram 高奢 · 莫兰迪静物 Fuji X100VI · 35mm f/2 · 灰粉灰绿哑光配色 + 大理石背景 · Cinematic Mood 低饱和 LUT · 适用：高端美妆 / 香水 / 配饰 · 1:1 方屏构图",
  "日系胶片 · 富士还原 Fujifilm X-T5 + XF 35mm f/1.4 R · 富士 Astia 胶片模拟 + 漏光氛围 · 室内自然窗光 · 适用：日系美妆 / 文创 / 茶饮 / 服装 · 9:16 竖屏",
  "柯达暖色 · 复古胶片感 Sony A7 IV + Sigma 50mm f/1.4 DG DN Art + Cinestill 800T LUT · 暖橙色调 + 轻微颗粒 · 黄昏光线 · 适用：咖啡器具 / 复古单品 / 户外 · 9:16 竖屏",
  "手机随手拍 · 真实生活感 iPhone 15 Pro · 主摄自然光 · 轻微抖动模糊 · 无后期接近原片 · 适用：日用百货 / 食品 / 个护 · \"用户分享\"既视感 9:16"
];

export const scenes: SceneDefinition[] = [
  {
    id: "freeform",
    name: "自由生图",
    description: "不套模板。你写什么，模型出什么。用来探路、试参数、做原创。",
    tagline: "不设模板，直接自由创作",
    ratio: "1024 x 1024",
    icon: Sparkles,
    promptHint: "直接描述主体、风格、光线、镜头感和构图目标，系统不会额外替你套模板。",
    outputFocus: "创意草图、风格探索、开放式创作",
    badge: "新",
    supportsReferenceImage: true,
    presetSnippets: [],
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(232 160 99 / 0.26)", "rgb(201 169 110 / 0.18)", "rgb(26 22 20)"),
    heroImageUrl: buildHeroImageUrl("freeform"),
    defaultParams: {
      size: "1024x1024",
      quality: "medium",
      n: 1
    },
    referenceImageHint: "可上传 1-5 张参考图，第一张建议作为主体，其余可补充风格、材质或构图方向。",
    promptPlaceholder: "描述你想要的画面。⌘ + Enter 直接生成。"
  },
  {
    id: "product-main",
    name: "产品主图",
    description: "贴一张产品照，出标准白底主图。亚马逊、天猫、独立站直接用。",
    tagline: "符合平台规范的白底主图",
    ratio: "1024 x 1024",
    icon: Package,
    promptHint: "优先上传清晰主体图，再补充材质、角度或配色参考。用户输入只写差异化要求即可。",
    outputFocus: "Amazon / Temu / SHEIN / Shopify / 1688 白底主图",
    badge: "热门",
    supportsReferenceImage: true,
    presetSnippets: productMainPresets,
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(201 169 110 / 0.22)", "rgb(255 255 255 / 0.08)", "rgb(23 23 26)"),
    heroImageUrl: buildHeroImageUrl("product-main"),
    defaultParams: {
      size: "1024x1024",
      quality: "medium",
      n: 2
    },
    allowReferenceOnly: true,
    requiresReferenceImageToGenerate: true,
    referenceImageHint:
      "上传 1-4 张参考图：第一张作为主体（必填，建议 2048px+ 清晰正面产品图），后续可补充材质 / 角度 / 配色参考",
    promptPlaceholder: "描述你想要的画面。⌘ + Enter 直接生成。",
    systemPrompt:
      "商业级电商产品主图，使用 Phase One IQ4 150MP 中画幅或同等数字后背机身，Schneider 80mm f/2.8 LS 微距镜头，光圈 f/11 获得全景深，快门 1/125s ISO 50 棚拍最低噪。三点棚灯布光：主灯 Profoto B10 Plus + 90cm 八角柔光箱位于产品 45 度高位（5500K），补光位于产品对侧 60 度低位 (-1.5EV)，背景顶光 + 银底反光板回弹勾边。背景纯白 RGB 255,255,255 零噪点零渐变，产品占画面 70-80% 黄金比例，自然投影 18-22% 不透明度。后期 Capture One 色彩通透度 +12，材质细节 8K 锐利可见，符合亚马逊 / Temu / SHEIN / Shopify / 1688 主图规范。",
    negativePrompt:
      "主体变形，重复商标，水印，模糊低分辨率，多余手指或畸形手部，比例失调，杂乱背景，多余道具，过度饱和滤镜，严重偏色，明显 AI 痕迹，重复元素，畸变文字，颗粒噪点，背景偏黄偏灰"
  },
  {
    id: "model-tryon",
    name: "模特换装",
    description: "为衣物 / 配饰生成模特上身效果图",
    tagline: "服饰与配件的自然上身效果",
    ratio: "1024 x 1536",
    icon: User,
    promptHint: "上传服装 product 图片（必填，建议平铺图或挂拍图），可附模特参考图与场景参考图。",
    outputFocus: "服饰上身图、穿搭图、配件展示",
    supportsReferenceImage: true,
    presetSnippets: modelTryonPresets,
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(232 160 99 / 0.22)", "rgb(201 169 110 / 0.14)", "rgb(30 26 28)"),
    heroImageUrl: buildHeroImageUrl("model-tryon"),
    defaultParams: {
      size: "1024x1024",
      quality: "medium",
      n: 2
    },
    referenceImageHint: "上传服装 product 图片（必填，建议平铺图或挂拍图），可附模特参考图与场景参考图",
    promptPlaceholder: "描述你想要的画面。⌘ + Enter 直接生成。"
  },
  {
    id: "marketing-poster",
    name: "营销海报",
    description: "生成节日 / 促销 / 活动 banner，醒目色块和文字",
    tagline: "节庆活动与广告投放主视觉",
    ratio: "1536 x 1024",
    icon: Megaphone,
    promptHint: "直接写活动主题、促销信息密度、品牌调性和留白要求。",
    outputFocus: "活动 banner、促销海报、广告投放图",
    badge: "新",
    supportsReferenceImage: false,
    presetSnippets: marketingPosterPresets,
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(201 169 110 / 0.24)", "rgb(232 160 99 / 0.20)", "rgb(28 23 19)"),
    heroImageUrl: buildHeroImageUrl("marketing-poster"),
    defaultParams: {
      size: "1536x1024",
      quality: "medium",
      n: 1
    }
  },
  {
    id: "scene-compose",
    name: "场景合成",
    description: "把产品融入真实生活场景，提升氛围感",
    tagline: "产品融入真实生活方式场景",
    ratio: "1024 x 1024",
    icon: Image,
    promptHint: "上传产品图（必填）+ 期望场景参考图（可选，最多 3 张）。",
    outputFocus: "生活方式图、氛围场景图",
    supportsReferenceImage: true,
    presetSnippets: sceneComposePresets,
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(201 169 110 / 0.20)", "rgb(115 113 122 / 0.20)", "rgb(20 24 26)"),
    heroImageUrl: buildHeroImageUrl("scene-compose"),
    defaultParams: {
      size: "1024x1024",
      quality: "medium",
      n: 2
    },
    referenceImageHint: "上传产品图（必填）+ 期望场景参考图（可选，最多 3 张）"
  },
  {
    id: "detail-long",
    name: "详情页长图",
    description: "生成竖版多模块电商详情页",
    tagline: "电商详情页的模块化长图",
    ratio: "1024 x 1536",
    icon: LayoutTemplate,
    promptHint: "描述模块节奏、卖点顺序、局部特写和图文比例即可。",
    outputFocus: "详情页长图、卖点分段页",
    supportsReferenceImage: true,
    presetSnippets: detailLongPresets,
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(201 169 110 / 0.20)", "rgb(255 255 255 / 0.08)", "rgb(21 24 28)"),
    heroImageUrl: buildHeroImageUrl("detail-long"),
    defaultParams: {
      size: "1024x1536",
      quality: "medium",
      n: 1
    }
  },
  {
    id: "pure-white",
    name: "商品白底图",
    description: "纯白背景商品摄影，符合主流平台规范",
    tagline: "纯白背景的标准商品摄影",
    ratio: "1024 x 1024",
    icon: Square,
    promptHint: "适合需要纯白背景、低干扰、主体完整的商品规范图。",
    outputFocus: "纯白背景商品图、平台规范图",
    supportsReferenceImage: true,
    presetSnippets: ["纯白背景", "平台规范", "柔和投影", "主体居中"],
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(255 255 255 / 0.10)", "rgb(201 169 110 / 0.18)", "rgb(21 21 24)"),
    heroImageUrl: buildHeroImageUrl("pure-white"),
    defaultParams: {
      size: "1024x1024",
      quality: "medium",
      n: 2
    }
  },
  {
    id: "festival-promo",
    name: "节日促销图",
    description: "春节 / 双 11 / 圣诞等节日氛围海报",
    tagline: "节庆氛围强化的促销主视觉",
    ratio: "1024 x 1024",
    icon: Sparkles,
    promptHint: "写清节日主题、色彩倾向、品牌约束和价格区/标题区留白。",
    outputFocus: "节庆海报、活动促销图",
    supportsReferenceImage: false,
    presetSnippets: festivalPromoPresets,
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(232 160 99 / 0.22)", "rgb(239 68 68 / 0.16)", "rgb(36 20 20)"),
    heroImageUrl: buildHeroImageUrl("festival-promo"),
    defaultParams: {
      size: "1024x1024",
      quality: "medium",
      n: 2
    }
  },
  {
    id: "social-media",
    name: "社交媒体图",
    description: "Instagram / 小红书 / 抖音风格的生活方式图",
    tagline: "面向内容平台传播的抓眼方图",
    ratio: "1024 x 1024",
    icon: Share2,
    promptHint: "强调平台语境、标题留白、抓眼封面感和传播属性。",
    outputFocus: "社媒封面、小红书内容图、短视频封面",
    supportsReferenceImage: true,
    presetSnippets: socialMediaPresets,
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(201 169 110 / 0.22)", "rgb(232 160 99 / 0.18)", "rgb(23 22 31)"),
    heroImageUrl: buildHeroImageUrl("social-media"),
    defaultParams: {
      size: "1024x1024",
      quality: "medium",
      n: 2
    }
  },
  {
    id: "dimension-label",
    name: "尺寸标注",
    description: "商品图自动叠加长宽高引导线（亚马逊主图刚需）",
    tagline: "尺寸引导线与长宽高标注",
    ratio: "1024 x 1024",
    icon: Ruler,
    promptHint: "适合规格说明、引导线标注和电商尺寸解释图。",
    outputFocus: "尺寸说明图、规格图、参数图",
    supportsReferenceImage: true,
    presetSnippets: ["规格说明", "箭头标注", "不遮挡主体", "参数清晰"],
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(201 169 110 / 0.18)", "rgb(255 255 255 / 0.06)", "rgb(18 22 26)"),
    heroImageUrl: buildHeroImageUrl("dimension-label"),
    defaultParams: {
      size: "1024x1024",
      quality: "medium",
      n: 1
    }
  },
  {
    id: "multi-angle",
    name: "多角度图",
    description: "单图生成多视角拼图，纯白背景",
    tagline: "一张图展示多个角度",
    ratio: "1024 x 1024",
    icon: Layers,
    promptHint: "适合把正面、侧面、背面或局部细节合成到一张拼版里。",
    outputFocus: "多视角拼图、结构说明图",
    supportsReferenceImage: true,
    presetSnippets: ["多视角拼版", "正侧背展示", "透视稳定", "版面整洁"],
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(201 169 110 / 0.20)", "rgb(161 161 170 / 0.12)", "rgb(19 20 26)"),
    heroImageUrl: buildHeroImageUrl("multi-angle"),
    defaultParams: {
      size: "1024x1024",
      quality: "medium",
      n: 1
    }
  },
  {
    id: "selling-point",
    name: "核心卖点",
    description: "引导线 + 卖点文案，亚马逊详情页 infographic 风格",
    tagline: "信息图化的核心卖点表达",
    ratio: "1024 x 1024",
    icon: Megaphone,
    promptHint: "适合做功能分解、局部放大、卖点箭头和图文说明。",
    outputFocus: "卖点信息图、亚马逊 infographics",
    badge: "热门",
    supportsReferenceImage: true,
    presetSnippets: ["卖点标题", "引导线", "信息图", "差异化对比"],
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(201 169 110 / 0.20)", "rgb(232 160 99 / 0.14)", "rgb(26 24 19)"),
    heroImageUrl: buildHeroImageUrl("selling-point"),
    defaultParams: {
      size: "1024x1024",
      quality: "medium",
      n: 1
    }
  },
  {
    id: "detail-material",
    name: "细节材质",
    description: "材质特写 + 引导线标注（如 SUS 316 / YKK Zipper）",
    tagline: "材质纹理与工艺细节强化",
    ratio: "1024 x 1024",
    icon: Microscope,
    promptHint: "适合微距特写、材质纹理、缝线、表面工艺等细节强化画面。",
    outputFocus: "细节特写、材质页、工艺说明",
    supportsReferenceImage: true,
    presetSnippets: ["微距质感", "材质纹理", "工艺细节", "局部放大"],
    defaultPrompt: "",
    heroArtwork: buildHeroArtwork("rgb(232 160 99 / 0.16)", "rgb(201 169 110 / 0.18)", "rgb(24 20 18)"),
    heroImageUrl: buildHeroImageUrl("detail-material"),
    defaultParams: {
      size: "1024x1024",
      quality: "medium",
      n: 1
    }
  }
];

export const sceneMap = new Map(scenes.map((scene) => [scene.id, scene]));

export function getSceneById(sceneId?: string | null) {
  if (!sceneId) {
    return null;
  }

  return sceneMap.get(sceneId) ?? null;
}
