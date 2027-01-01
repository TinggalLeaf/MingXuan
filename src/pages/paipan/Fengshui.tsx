
import { useMemo, useState } from "react";
import BirthForm from "@/components/birth/BirthForm";
import { triggerCultureFx } from "@/lib/culture-fx";
import { ClassicalPageHeader } from "@/components/classical/Ornament";
import { bazhai, direction, residentialFengshui, xuankong } from "mingyu-core";
import type { BirthProfile } from "mingyu-core";
import type { ResidentialFengshuiResult } from "mingyu-core/residential-fengshui";
import BaZhaiCard from "@/components/fengshui/BaZhaiCard";
import XuanKongGrid from "@/components/fengshui/XuanKongGrid";
import AdviceCard from "@/components/fengshui/AdviceCard";
import OrientationPicker from "@/components/fengshui/OrientationPicker";
import AiInterpret from "@/components/ai/AiInterpret";
import Select from "@/components/classical/Select";

/** 从 BirthProfile 抽出 (year, month, day)；有真太阳时则需 hour */
function extractBirthDate(p: BirthProfile): {
  year: number;
  month: number;
  day: number;
} {
  return { year: p.year, month: p.month, day: p.day };
}

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 60 }, (_, i) => CURRENT_YEAR - 30 + i);

export default function FengshuiClient() {
  const [profile, setProfile] = useState<BirthProfile | null>(null);
  const [sitMountain, setSitMountain] = useState("");
  const [facingMountain, setFacingMountain] = useState("");
  const [houseYear, setHouseYear] = useState<number>(CURRENT_YEAR);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ResidentialFengshuiResult | null>(null);
  const [error, setError] = useState("");

  function handleBirth(p: BirthProfile) {
    setProfile(p);
    setError("");
  }

  function handleAnalyze() {
    setError("");
    if (!profile) {
      setError("请先填写宅主出生信息");
      return;
    }
    if (!sitMountain || !facingMountain) {
      setError("请填写坐山与朝向");
      return;
    }
    if (!Number.isFinite(houseYear) || houseYear < 1864 || houseYear > CURRENT_YEAR + 5) {
      setError(`建造/起运年份需在 1864–${CURRENT_YEAR + 5} 之间`);
      return;
    }

    setSubmitting(true);
    try {
      // 用 setTimeout 让 React 先渲染 loading 状态
      const birth = extractBirthDate(profile);
      const r = residentialFengshui.generateResidentialFengshui({
        year: houseYear,
        birthYear: birth.year,
        birthMonth: birth.month,
        birthDay: birth.day,
        gender: profile.gender === "unspecified" ? undefined : profile.gender,
        sitMountain,
        facingMountain,
      });
      setResult(r);
      triggerCultureFx("bagua", {
        text: "罗盘定向",
        subtitle: `${sitMountain}山${facingMountain}向 · ${houseYear}元运`,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(`排盘失败：${msg}`);
    } finally {
      setSubmitting(false);
    }
  }

  const xkPreview = useMemo(() => {
    if (!sitMountain || !facingMountain) return null;
    try {
      return xuankong.generateXuanKong({
        year: houseYear,
        sitMountain,
        facingMountain,
      });
    } catch {
      return null;
    }
  }, [sitMountain, facingMountain, houseYear]);

  const bazhaiPreview = useMemo(() => {
    if (!profile || !sitMountain) return null;
    const birth = extractBirthDate(profile);
    try {
      return bazhai.analyzeBaZhai({
        birthYear: birth.year,
        birthMonth: birth.month,
        birthDay: birth.day,
        gender: profile.gender === "unspecified" ? undefined : profile.gender,
        sitMountain,
      });
    } catch {
      return null;
    }
  }, [profile, sitMountain]);

  const bzView = result?.bazhai ?? bazhaiPreview;
  const xkView = result?.xuankong ?? xkPreview;
  const starName = (num: number) => direction.NINE_STARS[num - 1]?.name ?? `${num}`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <ClassicalPageHeader
        title="住宅风水"
        kicker="青乌堪舆 · 阴阳宅理"
        sealText="宅"
        subtitle="宅主命卦 · 八宅方位 · 玄空飞星 · 综合建议"
        tags={["八宅命卦", "玄空飞星", "罗盘定向"]}
      />

      <section className="grid items-start gap-6 lg:grid-cols-5">
        <div className="anim-fade-up lg:col-span-3">
          <BirthForm title="宅主出生信息" submitLabel="保存宅主" onSubmit={handleBirth} />
        </div>

        <div className="anim-fade-up space-y-4 lg:col-span-2" style={{ animationDelay: "90ms" }}>
          <div className="panel-console space-y-4 p-5 sm:p-6">
            <h3 className="flex items-center gap-1.5 font-song font-bold text-gold-200 text-base">
              <span className="mr-1.5 font-kai text-xs font-normal tracking-widest text-cinnabar-400">其一</span>房屋资料
            </h3>
            <OrientationPicker
              sitMountain={sitMountain}
              facingMountain={facingMountain}
              onSitChange={setSitMountain}
              onFacingChange={setFacingMountain}
            />
            <label className="block">
              <span className="font-song text-xs tracking-wider mb-1 block">元运年份 · 建造 / 起运之年</span>
              <Select
                className="input-xuan w-full"
                value={houseYear}
                onChange={(e) => setHouseYear(Number(e.target.value))}
              >
                {YEAR_OPTIONS.map((y) => (
                  <option key={y} value={y}>
                    {y} 年
                  </option>
                ))}
              </Select>
            </label>

            {error && (
              <p className="rounded-lg border border-cinnabar-500/40 bg-cinnabar-500/10 px-3 py-2 text-sm text-cinnabar-400">
                <span className="font-song text-xs tracking-wider mr-2 text-cinnabar-400">讹</span>
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleAnalyze}
              className="btn-gold w-full"
              disabled={submitting}
            >
              {submitting ? "罗盘定向中…" : "定向排宅"}
            </button>
          </div>

          <div className="panel-console space-y-3 p-5 sm:p-6">
            <h3 className="flex items-center gap-1.5 font-song font-bold text-gold-200 text-base">
              <span className="mr-1.5 font-kai text-xs font-normal tracking-widest text-cinnabar-400">其二</span>排宅次第
            </h3>
            {bzView || xkView ? (
              <>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <div>
                    <dt className="font-song tracking-wider text-paper-400">命卦</dt>
                    <dd className="mt-1 text-sm font-bold text-paper-50">
                      {bzView?.mingGua ? `${bzView.mingGua}命 · ${bzView.mingGroup}` : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-song tracking-wider text-paper-400">宅卦</dt>
                    <dd className="mt-1 text-sm font-bold text-paper-50">
                      {bzView?.houseGua ? `${bzView.houseGua}宅 · ${bzView.houseGroup ?? "—"}` : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-song tracking-wider text-paper-400">元运</dt>
                    <dd className="mt-1 text-sm font-bold text-paper-50">
                      {xkView ? `${xkView.period.yun}运 · ${xkView.period.yuan}` : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-song tracking-wider text-paper-400">当旺之星</dt>
                    <dd className="mt-1 text-sm font-bold text-gold-300">
                      {xkView ? starName(xkView.period.yunStar) : "—"}
                    </dd>
                  </div>
                </dl>
                <p className="rounded-lg border border-gold-500/15 bg-ink-900/50 px-3 py-2 text-xs leading-relaxed text-paper-400">
                  {result
                    ? "宅盘已生成，八宅、玄空、综合建议与 AI 解读见下方。"
                    : "资料已备，点击上方「定向排宅」查看完整宅盘。"}
                </p>
              </>
            ) : (
              <ol className="space-y-2.5 text-xs leading-relaxed text-paper-400">
                {[
                  ["一", "填写宅主出生信息，定命卦与八宅吉方"],
                  ["二", "选择坐山、朝向与建造 / 起运年份，起飞星与宅卦"],
                  ["三", "点击「定向排宅」，合参八宅、玄空与现实建议"],
                ].map(([n, text]) => (
                  <li key={n} className="flex gap-2.5">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-gold-500/30 bg-gold-500/10 font-kai text-[10px] text-gold-300">
                      {n}
                    </span>
                    <span>{text}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </section>

      {(bzView || xkView) && (
        <section className="anim-fade-up mt-8 space-y-6" style={{ animationDelay: "140ms" }}>
          <BaZhaiCard bazhai={bzView} />
          <XuanKongGrid xk={xkView} />
          {result && <AdviceCard result={result} />}
          {result && <AiInterpret topic="住宅风水" data={result} />}
        </section>
      )}

      <p className="font-song text-xs tracking-wider mt-10 text-center text-paper-500">
        结果仅供传统文化研究与娱乐参考。
      </p>
    </div>
  );
}
