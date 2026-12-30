
export interface LocationFieldsProps {
  value: { longitude: string; latitude: string };
  onChange: (v: { longitude: string; latitude: string }) => void;
}

/**
 * 星盘与七政四余排盘所需的出生地经纬度补充输入。纬度可默认北京。
 */
export default function LocationFields({ value, onChange }: LocationFieldsProps) {
  return (
    <div className="panel-console space-y-3 p-4 sm:p-5">
      <div className="font-song text-xs tracking-wider text-center">出生地经纬度</div>
      <h3 className="flex items-center gap-1.5 font-song font-bold text-gold-200 justify-center text-center text-base">
        <span className="mr-1 font-kai text-xs font-normal text-cinnabar-400">经纬</span>出生地经纬度
      </h3>
      <p className="text-center text-[11px] text-paper-500">
        星盘 / 七政四余需要精确坐标。不确定时默认北京（39.90°N, 116.40°E）。
      </p>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="font-song text-xs tracking-wider mb-1 block">经度（°E）</span>
          <input
            className="input-xuan w-full"
            value={value.longitude}
            onChange={(e) => onChange({ ...value, longitude: e.target.value })}
            placeholder="116.40"
          />
        </label>
        <label className="block">
          <span className="font-song text-xs tracking-wider mb-1 block">纬度（°N）</span>
          <input
            className="input-xuan w-full"
            value={value.latitude}
            onChange={(e) => onChange({ ...value, latitude: e.target.value })}
            placeholder="39.90"
          />
        </label>
      </div>
    </div>
  );
}