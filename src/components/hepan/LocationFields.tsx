export interface HepanLocationValue {
  longitude: string;
  latitude: string;
}

export interface HepanLocationFieldsProps {
  value: HepanLocationValue;
  onChange: (v: HepanLocationValue) => void;
  /** 显示在标题旁的提示文字 */
  hint?: string;
}

/**
 * 合盘模块本地经纬度输入（星盘合盘使用）。
 * 与 components/astrolabe/LocationFields 行为一致，但放在合盘组件内复用。
 */
export default function HepanLocationFields({ value, onChange, hint }: HepanLocationFieldsProps) {
  return (
    <div className="card-xuan space-y-3 rounded-sm p-4 outline outline-1 outline-offset-[-5px] outline-gold-500/15 sm:p-5">
      <div className="font-song text-xs tracking-wider mb-1 text-center">星盘合参 · 地理坐标</div>
      <h3 className="flex items-center gap-1.5 font-song font-bold text-gold-200 justify-center text-base">
        <span className="mr-1 font-kai text-xs font-normal text-cinnabar-400">地</span>出生地经纬度
      </h3>
      <p className="text-center text-[11px] text-paper-500">
        {hint ?? "星盘合盘需要精确坐标；不确定时默认北京（39.90°N, 116.40°E）。"}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="font-song text-xs tracking-wider mb-1 block">经度（东经 °E）</span>
          <input
            className="input-xuan w-full tabular-nums"
            value={value.longitude}
            onChange={(e) => onChange({ ...value, longitude: e.target.value })}
            placeholder="116.40"
          />
        </label>
        <label className="block">
          <span className="font-song text-xs tracking-wider mb-1 block">纬度（北纬 °N）</span>
          <input
            className="input-xuan w-full tabular-nums"
            value={value.latitude}
            onChange={(e) => onChange({ ...value, latitude: e.target.value })}
            placeholder="39.90"
          />
        </label>
      </div>
    </div>
  );
}