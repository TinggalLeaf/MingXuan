import { Link } from "react-router-dom";
import Title from "@/components/Title";
import { features } from "@/lib/config";
import Stagger from "@/components/motion/Stagger";
import { ClassicalPageHeader, toCnSeq } from "@/components/classical/Ornament";

const MODULES = [
  { name: "六爻", glyph: "䷀", href: "/zhanbu/liuyao", on: features.liuyao, desc: "纳甲筮法 · 三钱起卦 · 用神生克" },
  { name: "梅花易数", glyph: "䷴", href: "/zhanbu/meihua", on: features.meihua, desc: "时间起卦 · 体用生克 · 互变参断" },
  { name: "奇门遁甲", glyph: "☰", href: "/zhanbu/qimen", on: features.qimen, desc: "九宫四盘 · 值符值使 · 格局应期" },
  { name: "大六壬", glyph: "☵", href: "/zhanbu/liuren", on: features.liuren, desc: "月将贵人 · 四课三传 · 十二天将" },
  { name: "太乙神数", glyph: "☯", href: "/zhanbu/taiyi", on: features.taiyi, desc: "太乙年计 · 十六神盘 · 主客定算" },
  { name: "皇极经世", glyph: "䷁", href: "/zhanbu/huangji", on: features.huangji, desc: "元会运世 · 值年卦气 · 世运推演" },
  { name: "五运六气", glyph: "☴", href: "/zhanbu/wuyun", on: features.wuyun, desc: "中运司天 · 主客六气 · 岁气相临" },
  { name: "塔罗牌", glyph: "✦", href: "/zhanbu/tarot", on: features.tarot, desc: "韦特体系 · 多种牌阵 · 正逆位解读" },
  { name: "三山国王灵签", glyph: "☶", href: "/zhanbu/lingqian", on: features.lingqian, desc: "九十二签 · 祖庙传承 · 签诗断语" },
];

export const metadata = { title: "占卜" };

export default function ZhanbuPage() {
  const list = MODULES.filter((m) => m.on);
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <Title title="占卜" />
      <ClassicalPageHeader
        title="占卜问课"
        kicker="诚心正意 · 感而遂通"
        sealText="灵应"
        subtitle="一事一占，心诚则灵。蓍龟未陈，先定所问；选择占法，起课问卦。"
        tags={[`凡${toCnSeq(String(list.length)).replace(/^其/, "")}家术数`, "一事一占", "存疑则诚"]}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stagger step={90}>
          {list.map((m, i) => (
            <Link
              key={m.href}
              to={m.href}
              className="card-xuan group relative flex h-full flex-col rounded-sm p-6 pl-8 outline outline-1 outline-offset-[-5px] outline-gold-500/15 transition-all hover:-translate-y-1 hover:outline-gold-500/40"
            >
              <span aria-hidden className="writing-vertical absolute bottom-4 left-2.5 text-[10px] text-gold-500/40">
                明玄术数
              </span>
              <div className="flex items-start justify-between">
                <span className="font-song text-xs tracking-widest text-cinnabar-400">{toCnSeq(String(i + 1))}</span>
                <span className="text-2xl leading-none text-gold-400/80 transition-colors group-hover:text-gold-300">
                  {m.glyph}
                </span>
              </div>
              <h2 className="mt-3 font-song text-xl font-bold tracking-wider text-paper-50 group-hover:text-gold-300">
                {m.name}
              </h2>
              <p className="mt-2 font-song text-xs leading-relaxed text-paper-400">{m.desc}</p>
            </Link>
          ))}
        </Stagger>
      </div>
    </div>
  );
}
