import type { ReactNode } from "react";
import { ClassicalPageHeader, CloudDivider } from "@/components/classical/Ornament";

export interface OracleHeaderProps {
  title: string;
  subtitle: string;
  source?: string;
  tags?: string[];
  moduleName?: string;
  kicker?: string;
  sealText?: string;
  children?: ReactNode;
}

const MODULE_KICKER: Record<string, string> = {
  HUANGJI: "皇极经世 · 元会运世",
  TAIYI: "太乙神数 · 三式之首",
  WUYUN: "五运六气 · 运气合参",
  "WUYUN-LIUQI": "五运六气 · 运气合参",
  TAROT: "韦特塔罗 · 星月启示",
  "ORACLE-STICKS": "三山国王 · 灵签灵应",
};

export default function OracleHeader({
  title,
  subtitle,
  source,
  tags,
  moduleName,
  kicker,
  sealText,
  children,
}: OracleHeaderProps) {
  const resolvedKicker =
    kicker ??
    (moduleName
      ? MODULE_KICKER[moduleName] ?? (/^[\x00-\x7F]+$/.test(moduleName) ? "明玄术数 · 诚心推演" : moduleName)
      : "明玄术数 · 诚心推演");
  return (
    <ClassicalPageHeader
      title={title}
      subtitle={subtitle}
      kicker={resolvedKicker}
      source={source}
      tags={tags}
      sealText={sealText}
    >
      {children}
    </ClassicalPageHeader>
  );
}

/** 页底声明：所有术数模块共享。 */
export function OracleDisclaimer() {
  return (
    <div className="mx-auto max-w-5xl px-4 pb-12 pt-8 sm:px-6">
      <CloudDivider className="mx-auto max-w-xs" />
      <p className="mt-3 text-center font-song text-xs tracking-widest text-paper-400">
        术数推演仅供传统文化研究与娱乐参考
      </p>
    </div>
  );
}
