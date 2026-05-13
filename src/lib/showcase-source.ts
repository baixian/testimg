export type SourceShowcasePair = {
  before: string;
  after: string;
  isPlaceholder: boolean;
  label: string;
  prompt?: string;
  beforeImages?: string[];
};

export type SourceShowcaseScene = {
  sceneId: string;
  before: string;
  after: string;
  isPlaceholder: boolean;
  label: string;
  prompt?: string;
  beforeImages?: string[];
  pairs: SourceShowcasePair[];
};

const sourceShowcaseVersion = "v0.15.0";
const sourceShowcaseOrigin = "https://studio.tutujin.com";

function withVersion(url: string) {
  const resolvedUrl = url.startsWith("/") ? `${sourceShowcaseOrigin}${url}` : url;

  return resolvedUrl.includes("?")
    ? `${resolvedUrl}&v=${sourceShowcaseVersion}`
    : `${resolvedUrl}?v=${sourceShowcaseVersion}`;
}

function normalizePair(pair: Omit<SourceShowcasePair, "before" | "after"> & { before: string; after: string }) {
  return {
    ...pair,
    before: withVersion(pair.before),
    after: withVersion(pair.after),
    ...(pair.beforeImages ? { beforeImages: pair.beforeImages.map(withVersion) } : {})
  } satisfies SourceShowcasePair;
}

function buildSourceScene(
  sceneId: string,
  pairs: Array<{
    label: string;
    prompt: string;
  }>,
) {
  return buildSceneFromPairs(
    sceneId,
    pairs.map((pair, index) => ({
      before: `/showcase/${sceneId}/${index}/before.webp`,
      after: `/showcase/${sceneId}/${index}/after.webp`,
      isPlaceholder: false,
      label: pair.label,
      prompt: pair.prompt
    })),
  );
}

function buildSceneFromPairs(
  sceneId: string,
  rawPairs: Array<Omit<SourceShowcasePair, "before" | "after"> & { before: string; after: string }>,
) {
  const pairs = rawPairs.map(normalizePair);
  const lead = pairs[0];

  return {
    sceneId,
    before: lead?.before ?? "",
    after: lead?.after ?? "",
    isPlaceholder: false,
    label: lead?.label ?? "",
    ...(lead?.prompt ? { prompt: lead.prompt } : {}),
    ...(lead?.beforeImages ? { beforeImages: lead.beforeImages } : {}),
    pairs
  } satisfies SourceShowcaseScene;
}

const rawSourceShowcaseBySceneId = {
  "product-main": buildSourceScene("product-main", [
    { label: "饮料瓶白底主图", prompt: "Keep the JOERLE grapefruit beverage glass bottle (pink label, white bear cartoon" },
    { label: "美妆护肤白底主图", prompt: "Keep the high-end foundation glass bottle (gold metal cap, transparent body, min" },
    { label: "数码电子白底主图", prompt: "Keep the white wireless earbuds charging case (with green LED indicator) in the " },
    { label: "服装平铺主图", prompt: "Keep the folded basic light-beige cotton crew-neck T-shirt in the reference imag" },
    { label: "鞋包白底主图", prompt: "Keep the white low-top sneaker, single shoe side view in the reference image abs" },
    { label: "食品零食白底主图", prompt: "Keep the round tin cookie jar (cream-colored with golden \"Cookies\" wordmark and " }
  ]),
  "model-tryon": buildSourceScene("model-tryon", [
    { label: "亚洲女模 T 恤", prompt: "Keep the light-beige cotton crew-neck T-shirt in the reference image absolutely " },
    { label: "法式连衣裙穿搭", prompt: "Keep the light-blue floral French-style midi dress with tied waist in the refere" },
    { label: "风衣外套街拍", prompt: "Keep the khaki double-breasted mid-length trench coat with belt in the reference" },
    { label: "卫衣街头风", prompt: "Keep the charcoal grey fleece-lined hoodie with drawstrings in the reference ima" },
    { label: "白衬衫商务", prompt: "Keep the white cotton long-sleeve button-up shirt with classic collar in the ref" },
    { label: "运动套装跑步", prompt: "Keep the black athletic tracksuit (long-sleeve jacket and matching pants) in the" }
  ]),
  "scene-compose": buildSourceScene("scene-compose", [
    { label: "杯具+早餐桌", prompt: "Keep the white ceramic mug with handle facing right in the reference image absol" },
    { label: "香水+梳妆台", prompt: "Keep the crystal glass perfume bottle (transparent square body, gold sprayer, bl" },
    { label: "耳机+办公桌", prompt: "Keep the black over-ear wireless noise-cancelling headphones in the reference im" },
    { label: "鞋+玄关", prompt: "Keep the white low-top sneaker in the reference image absolutely unchanged — sam" },
    { label: "包+客厅沙发", prompt: "Keep the beige genuine leather women's handbag (gold hardware, flap clasp) in th" },
    { label: "食品+野餐毯", prompt: "Keep the round tin cookie jar (cream-colored with golden \"Cookies\" wordmark) in " }
  ]),
  "pure-white": buildSourceScene("pure-white", [
    { label: "运动鞋纯白底", prompt: "Keep the white low-top sneakers (pair, side-by-side) in the reference image abso" },
    { label: "香水瓶纯白底", prompt: "Keep the crystal glass perfume bottle (transparent square body, gold sprayer) in" },
    { label: "笔记本纯白底", prompt: "Keep the silver ultra-thin laptop (closed lid, centered logo) in the reference i" },
    { label: "智能手表纯白底", prompt: "Keep the round dark-grey metal-cased smartwatch with black silicone strap in the" },
    { label: "化妆品瓶纯白底", prompt: "Keep the precise glass-bottle serum (gold logo, transparent liquid) in the refer" },
    { label: "蓝牙音箱纯白底", prompt: "Keep the cylindrical dark-grey fabric-covered Bluetooth speaker (top metal grill" }
  ]),
  "dimension-label": buildSourceScene("dimension-label", [
    { label: "行李箱三维标注", prompt: "Keep the dark-grey hard-shell 24-inch suitcase (4 wheels, extended handle) in th" },
    { label: "背包尺寸标注", prompt: "Keep the charcoal nylon backpack (front zipper pocket, black webbing straps) in " },
    { label: "桌子尺寸标注", prompt: "Keep the walnut-finish rectangular study desk (4 straight legs) in the reference" },
    { label: "落地灯尺寸标注", prompt: "Keep the black metal floor lamp (slim cylindrical pole, round fabric shade, trip" },
    { label: "收纳盒尺寸标注", prompt: "Keep the white plastic lidded storage box (square, semi-transparent, 30L capacit" },
    { label: "椅子尺寸标注", prompt: "Keep the natural-wood Nordic-style dining chair (round cushion, 4 solid wood leg" }
  ]),
  "multi-angle": buildSourceScene("multi-angle", [
    { label: "运动鞋 6 视角", prompt: "Keep the white low-top sneaker in the reference image absolutely unchanged — sam" },
    { label: "手提包 6 视角", prompt: "Keep the beige genuine leather women's handbag (gold hardware, flap clasp) in th" },
    { label: "耳机盒 6 视角", prompt: "Keep the white wireless earbuds charging case in the reference image absolutely " },
    { label: "杯子 6 视角", prompt: "Keep the white ceramic mug in the reference image absolutely unchanged — same sh" },
    { label: "香水瓶 6 视角", prompt: "Keep the crystal glass square perfume bottle (gold sprayer) in the reference ima" },
    { label: "智能手表 6 视角", prompt: "Keep the round dark-grey metal-cased smartwatch with black silicone strap in the" }
  ]),
  "selling-point": buildSourceScene("selling-point", [
    { label: "笔记本卖点", prompt: "Keep the space-grey ultra-thin laptop (open lid showing default desktop wallpape" },
    { label: "充电宝卖点", prompt: "Keep the white rectangular 20000mAh power bank (USB-C port, LED battery indicato" },
    { label: "美容仪卖点", prompt: "Keep the white oval-shaped multi-function beauty device (metal head, top LED scr" },
    { label: "智能音箱卖点", prompt: "Keep the cylindrical dark-grey fabric-covered smart speaker (top touch ring, bot" },
    { label: "蓝牙耳机卖点", prompt: "Keep the white in-ear wireless Bluetooth earbuds (case closed + two earbud tips)" },
    { label: "食品包装卖点", prompt: "Keep the cream-yellow matte-finish nut snack package (front transparent display " }
  ]),
  "detail-material": buildSourceScene("detail-material", [
    { label: "手表机芯材质", prompt: "Keep the circular polished steel mechanical watch movement (gears, ruby jewels, " },
    { label: "鞋面缝线材质", prompt: "Keep the white low-top sneaker toe-box close-up (visible upper stitching and ton" },
    { label: "皮包扣具材质", prompt: "Keep the beige genuine leather handbag gold metal clasp close-up (twist lock, ch" },
    { label: "陶瓷杯口釉面", prompt: "Keep the white ceramic mug rim and handle close-up in the reference image absolu" },
    { label: "针织面料肌理", prompt: "Keep the beige fine-knit wool fabric texture in the reference image absolutely u" },
    { label: "化妆品瓶身浮雕", prompt: "Keep the high-end glass cosmetic bottle label and embossed logo close-up (screw " }
  ]),
  "detail-long": buildSceneFromPairs("detail-long", [
    {
      before: "/showcase/detail-long/0/before.webp",
      after: "/showcase/detail-long/0/after.webp",
      isPlaceholder: true,
      label: "6 模块标准长图",
      prompt: "电商详情页竖版长图，从上至下依次是：产品大图、卖点图标三栏、规格表、使用场景图、对比图、信任背书 logo，米白底，扁平设计风格，竖版长图"
    },
    {
      before: "/showcase/detail-long/1/before.webp",
      after: "/showcase/detail-long/1/after.webp",
      isPlaceholder: true,
      label: "高端美妆详情",
      prompt: "高端美妆产品详情页竖版长图，深紫渐变背景，金色装饰线条，从上至下：产品图、成分icons、使用步骤、效果对比、客户证言，奢华电商详情页风格"
    },
    {
      before: "/showcase/detail-long/2/before.webp",
      after: "/showcase/detail-long/2/after.webp",
      isPlaceholder: true,
      label: "科技数码详情",
      prompt: "科技数码产品详情页竖版长图，深蓝科技背景，从上至下：3D 渲染产品图、参数表、芯片细节、使用场景、配件图，未来感电商详情页风格"
    },
    {
      before: "/showcase/detail-long/3/before.webp",
      after: "/showcase/detail-long/3/after.webp",
      isPlaceholder: true,
      label: "食品健康详情",
      prompt: "健康食品详情页竖版长图，米白绿色调，从上至下：产品包装图、原料图标、营养成分表、食用场景、认证 logo，清新电商详情页"
    },
    {
      before: "/showcase/detail-long/4/before.webp",
      after: "/showcase/detail-long/4/after.webp",
      isPlaceholder: true,
      label: "服饰穿搭详情",
      prompt: "服饰类详情页竖版长图，柔和米色背景，从上至下：模特上身图、面料特写、尺寸表、颜色选择、洗涤说明，时尚电商详情页风格"
    },
    {
      before: "/showcase/detail-long/5/before.webp",
      after: "/showcase/detail-long/5/after.webp",
      isPlaceholder: true,
      label: "家居生活详情",
      prompt: "家居用品详情页竖版长图，浅木色背景，从上至下：产品场景图、使用步骤、规格图标、材质细节、品牌故事，温馨电商详情页风格"
    }
  ]),
  "festival-promo": buildSceneFromPairs("festival-promo", [
    {
      before: "/showcase/festival-promo/0/before.webp",
      after: "/showcase/festival-promo/0/after.webp",
      isPlaceholder: true,
      label: "春节促销氛围图",
      prompt: "产品在大红金色春节氛围中，背景有福字、灯笼、剪纸装饰，金色光芒从右上方洒下，喜庆中式节日促销摄影风格"
    },
    {
      before: "/showcase/festival-promo/1/before.webp",
      after: "/showcase/festival-promo/1/after.webp",
      isPlaceholder: true,
      label: "圣诞节促销氛围",
      prompt: "产品在红绿圣诞氛围中，背景有圣诞树、雪花装饰、礼物盒堆叠，暖光勾边，欧美圣诞促销摄影风格"
    },
    {
      before: "/showcase/festival-promo/2/before.webp",
      after: "/showcase/festival-promo/2/after.webp",
      isPlaceholder: true,
      label: "情人节促销氛围",
      prompt: "产品在粉红浪漫情人节氛围中，背景有玫瑰花瓣、红色丝带、心形装饰，柔粉光晕，浪漫节日促销摄影风格"
    },
    {
      before: "/showcase/festival-promo/3/before.webp",
      after: "/showcase/festival-promo/3/after.webp",
      isPlaceholder: true,
      label: "中秋节促销氛围",
      prompt: "产品在月饼桂花中秋氛围中，背景有满月、桂花、灯笼装饰，金黄暖光，传统中秋节日促销摄影风格"
    },
    {
      before: "/showcase/festival-promo/4/before.webp",
      after: "/showcase/festival-promo/4/after.webp",
      isPlaceholder: true,
      label: "万圣节促销氛围",
      prompt: "产品在橙黑万圣节氛围中，背景有南瓜灯、蝙蝠剪影、蜘蛛网装饰，神秘紫橙光，欧美万圣节促销摄影风格"
    },
    {
      before: "/showcase/festival-promo/5/before.webp",
      after: "/showcase/festival-promo/5/after.webp",
      isPlaceholder: true,
      label: "双11 大促氛围",
      prompt: "产品在红色狂欢双11氛围中，背景有「11.11」立体字、金币、礼炮装饰，热烈红光，电商超级大促摄影风格"
    }
  ]),
  "marketing-poster": buildSceneFromPairs("marketing-poster", [
    {
      before: "/showcase/marketing-poster/0/before.webp",
      after: "/showcase/marketing-poster/0/after.webp",
      isPlaceholder: true,
      label: "618 大促海报",
      prompt: "红橙色调的 618 大促电商海报，左侧大字「618 全场五折」，右侧产品图配璀璨光芒，顶部金色丝带，底部促销时间，电商横幅 banner 风格"
    },
    {
      before: "/showcase/marketing-poster/1/before.webp",
      after: "/showcase/marketing-poster/1/after.webp",
      isPlaceholder: true,
      label: "春节年货节",
      prompt: "大红金色调的春节年货节海报，中间大字「年货节钜惠」，左右对称中式祥云灯笼，顶部产品图，喜庆中式电商横幅风格"
    },
    {
      before: "/showcase/marketing-poster/2/before.webp",
      after: "/showcase/marketing-poster/2/after.webp",
      isPlaceholder: true,
      label: "会员日海报",
      prompt: "紫金色调的会员日专属海报，顶部「会员尊享日」金色立体字，中间产品图与会员卡结合，底部权益列表，高端电商 banner 风格"
    },
    {
      before: "/showcase/marketing-poster/3/before.webp",
      after: "/showcase/marketing-poster/3/after.webp",
      isPlaceholder: true,
      label: "新品发布海报",
      prompt: "深蓝渐变背景新品发布海报，中央产品大图占据画面，顶部「全新发布」白色细体字，底部产品名和上市日期，科技感电商横幅"
    },
    {
      before: "/showcase/marketing-poster/4/before.webp",
      after: "/showcase/marketing-poster/4/after.webp",
      isPlaceholder: true,
      label: "夏季清凉海报",
      prompt: "蓝白薄荷绿渐变夏季促销海报，左侧水珠氛围，右侧产品图，中间「夏日清凉季」清爽字体，电商夏季活动横幅风格"
    },
    {
      before: "/showcase/marketing-poster/5/before.webp",
      after: "/showcase/marketing-poster/5/after.webp",
      isPlaceholder: true,
      label: "黑五大促海报",
      prompt: "纯黑配荧光黄黑五海报，中间「BLACK FRIDAY」立体大字，下方产品矩阵和折扣百分比，霓虹光效，欧美电商促销 banner 风格"
    }
  ]),
  "social-media": buildSceneFromPairs("social-media", [
    {
      before: "/showcase/social-media/0/before.webp",
      after: "/showcase/social-media/0/after.webp",
      isPlaceholder: true,
      label: "小红书 ins 风",
      prompt: "产品在浅米色简约背景上，左下角自然散落小花和木质托盘，柔和暖光，俯视构图，小红书 ins 风格生活方式摄影"
    },
    {
      before: "/showcase/social-media/1/before.webp",
      after: "/showcase/social-media/1/after.webp",
      isPlaceholder: true,
      label: "抖音吸睛构图",
      prompt: "产品在霓虹紫粉双色光的潮流背景中，斜角对称构图，强对比反光，抖音年轻人潮流风格摄影"
    },
    {
      before: "/showcase/social-media/2/before.webp",
      after: "/showcase/social-media/2/after.webp",
      isPlaceholder: true,
      label: "Instagram 极简",
      prompt: "产品在纯净白色背景上，几何阴影斜切，极简北欧风格构图，Instagram 高级极简风摄影"
    },
    {
      before: "/showcase/social-media/3/before.webp",
      after: "/showcase/social-media/3/after.webp",
      isPlaceholder: true,
      label: "微博官方风",
      prompt: "产品居中摆放在简洁渐变背景上，左上角品牌 logo 留白，下方产品名称简洁文案位，微博品牌官方账号视觉风格"
    },
    {
      before: "/showcase/social-media/4/before.webp",
      after: "/showcase/social-media/4/after.webp",
      isPlaceholder: true,
      label: "YouTube 缩略图",
      prompt: "产品大图占据右侧，左侧醒目大字「Top Pick」红色字体，背景饱和度高，YouTube 视频缩略图风格构图"
    },
    {
      before: "/showcase/social-media/5/before.webp",
      after: "/showcase/social-media/5/after.webp",
      isPlaceholder: true,
      label: "Pinterest 灵感图",
      prompt: "产品在森林浅绿色调氛围中，被绿叶环绕，柔和自然光，竖版构图，Pinterest 生活灵感风格摄影"
    }
  ])
} satisfies Record<string, SourceShowcaseScene>;

export const sourceShowcaseBySceneId: Record<string, SourceShowcaseScene> = rawSourceShowcaseBySceneId;

export const showcaseCaseGridSceneIds = new Set([
  "detail-long",
  "festival-promo",
  "marketing-poster",
  "social-media"
]);
