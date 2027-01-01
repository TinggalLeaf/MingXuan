import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import * as echarts from "echarts";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EChartProps } from "./EChart";
import type { KLineEngineResult } from "@/lib/kline/types";
import KlineChart from "./KlineChart";

const captured = vi.hoisted(() => ({ props: null as EChartProps | null }));

vi.mock("./EChart", () => ({
  default: (props: EChartProps) => {
    captured.props = props;
    return null;
  },
}));

function makeData(offset = 0): KLineEngineResult {
  const points = Array.from({ length: 100 }, (_, i) => ({
    age: i + 1,
    year: 2000 + i + offset,
    ganZhi: "甲子",
    tenGod: "比肩" as const,
    tenGodZhi: "比肩" as const,
    daYun: "甲子",
    daYunStartAge: 1,
    wuxing: "水" as const,
    relations: [],
    open: 50,
    close: 51,
    high: 54,
    low: 48,
    score: 50,
    dimensionScores: { career: 50, wealth: 50, marriage: 50, health: 50, family: 50 },
    reason: "",
  }));
  return {
    points,
    daYun: [
      { startAge: 1, endAge: 10, ganZhi: "甲子", tenGod: "比肩", baseline: 70 },
      { startAge: 11, endAge: 20, ganZhi: "乙丑", tenGod: "劫财", baseline: 50 },
    ],
    summary: {
      averageScore: 50,
      peak: { age: 1, year: 2000, score: 50, ganZhi: "甲子" },
      valley: { age: 1, year: 2000, score: 50, ganZhi: "甲子" },
    },
    chart: {} as KLineEngineResult["chart"],
  };
}

describe("KlineChart", () => {
  let root: Root | null = null;
  let host: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root!.unmount());
    host?.remove();
    root = null;
    host = null;
  });

  it("markArea/markPoint 使用 category 值，选中蜡烛不重设 dataZoom，换盘才重置", () => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    const data = makeData();

    act(() => root!.render(<KlineChart data={data} colorMode="cn" selectedAge={1} />));
    const option = captured.props!.option;
    const dates = data.points.map((p) => `${p.age}岁·${p.year}`);
    const xAxis = option.xAxis as { data: string[] };
    expect(xAxis.data).toEqual(dates);

    const series = (option.series as Array<Record<string, unknown>>)[0];
    const markArea = series.markArea as { data: Array<Array<Record<string, unknown>>> };
    expect(markArea.data.length).toBe(2);
    for (const [start, end] of markArea.data) {
      expect(dates).toContain(start.xAxis as string);
      expect(dates).toContain(end.xAxis as string);
    }
    expect(markArea.data[0][0].xAxis).toBe("1岁·2000");
    expect(markArea.data[0][1].xAxis).toBe("10岁·2009");

    const markPoint = series.markPoint as { data: Array<{ coord: [string, number] }> };
    expect(markPoint.data[0].coord[0]).toBe("1岁·2000");
    expect(markPoint.data[99].coord[0]).toBe("100岁·2099");

    const chart = echarts.init(null, undefined, { renderer: "svg", ssr: true, width: 800, height: 400 });
    try {
      chart.setOption(option);
      chart.dispatchAction({ type: "dataZoom", start: 20, end: 60 });

      act(() => root!.render(<KlineChart data={data} colorMode="cn" selectedAge={2} />));
      chart.setOption(captured.props!.option, { notMerge: false });
      const zoomRange = () => (chart.getOption() as { dataZoom: Array<{ start: number; end: number }> }).dataZoom.map((d) => [d.start, d.end]);
      expect(zoomRange()).toEqual([[20, 60], [20, 60]]);

      const nextData = makeData(1);
      act(() => root!.render(<KlineChart data={nextData} colorMode="cn" selectedAge={undefined} />));
      chart.setOption(captured.props!.option, { notMerge: false });
      expect(zoomRange()).toEqual([[0, 100], [0, 100]]);
    } finally {
      chart.dispose();
    }
  });
});
