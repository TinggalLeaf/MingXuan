import { useState } from "react";
import { Clock } from "lucide-react";
import { toCnNum } from "@/components/classical/Ornament";

interface QuestionInputProps {
  question: string;
  setQuestion: (v: string) => void;
  customDate: string;
  setCustomDate: (v: string) => void;
  placeholder?: string;
}

export default function QuestionInput({
  question,
  setQuestion,
  customDate,
  setCustomDate,
  placeholder = "一事一占，请简要写明所问之事（例：近期求职能否顺利？）",
}: QuestionInputProps) {
  const [showCustom, setShowCustom] = useState(false);

  return (
    <section className="card-xuan relative rounded-sm p-4 pl-5 outline outline-1 outline-offset-[-5px] outline-gold-500/15 sm:p-6">
      <div className="flex items-center gap-2 text-sm font-bold tracking-widest text-gold-200">
        <span aria-hidden className="inline-block h-2 w-2 rotate-45 bg-cinnabar-500" />
        <span>问心 · 一事一占</span>
        <span className="ml-2 font-song text-xs font-normal tracking-normal text-paper-400">心诚则灵，默念所问而后落笔</span>
      </div>
      <textarea
        className="input-xuan mt-3 min-h-[96px] w-full resize-y rounded-sm font-song text-sm leading-relaxed"
        placeholder={placeholder}
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        maxLength={200}
      />
      <div className="mt-1.5 flex items-center justify-between font-song text-xs text-paper-400">
        <span>宜专注一事，字数宜简不宜繁</span>
        <span className="tabular-nums">{question.length} / 二百</span>
      </div>

      <div className="mt-4 border-t border-gold-500/10 pt-3">
        <button
          type="button"
          onClick={() => setShowCustom((s) => !s)}
          className="flex items-center gap-1.5 font-song text-xs text-paper-300 transition-colors hover:text-gold-300"
        >
          <Clock className="h-3.5 w-3.5 text-gold-400" />
          {showCustom ? "收起起卦时辰设置" : "自定起卦时辰（默认此刻）"}
        </button>
        {showCustom && (
          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="datetime-local"
              className="input-xuan flex-1 rounded-sm text-sm"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
            />
            {customDate && (
              <button
                type="button"
                className="btn-ghost rounded-sm text-xs"
                onClick={() => setCustomDate("")}
              >
                复原此刻
              </button>
            )}
          </div>
        )}
      </div>
      {question.length > 0 ? (
        <span className="sr-only">已书{toCnNum(question.length)}字</span>
      ) : null}
    </section>
  );
}
