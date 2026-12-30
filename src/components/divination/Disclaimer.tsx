import { CloudDivider } from "@/components/classical/Ornament";

interface DisclaimerProps {
  text?: string;
}

export default function Disclaimer({ text }: DisclaimerProps) {
  return (
    <div className="mt-8 flex flex-col items-center gap-3">
      <CloudDivider className="w-full max-w-xs" />
      <p className="text-center font-song text-xs tracking-widest text-paper-400">
        {text ?? "术数推演仅供传统文化研究与娱乐参考 · 重大决策请理性判断"}
      </p>
    </div>
  );
}
