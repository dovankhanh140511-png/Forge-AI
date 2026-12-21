import React from 'react';
import { ExternalLink, Quote } from 'lucide-react';
import { Citation } from '../types/forge';
import { sanitizeSafeHttpUrl } from '../lib/ecosystem';

interface CitationsBlockProps {
  citations?: Citation[];
  title?: string;
  compact?: boolean;
}

export const CitationsBlock: React.FC<CitationsBlockProps> = ({
  citations,
  title = 'Nguồn trích dẫn gốc',
  compact = false,
}) => {
  if (!citations || citations.length === 0) return null;

  return (
    <div
      className={`rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-[#0C0F14]/80 ${
        compact ? 'p-3.5 space-y-2' : 'p-5 space-y-3'
      }`}
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
        <Quote className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#7DA0FF] shrink-0" />
        <span>
          {title} ({citations.length})
        </span>
      </div>

      <ol className={`space-y-2 ${compact ? 'text-xs' : 'text-[13px]'}`}>
        {citations.map((cit, idx) => {
          const safeUrl = sanitizeSafeHttpUrl(cit.url);
          return (
            <li
              key={`${cit.title}-${cit.locationRef ?? ''}-${idx}`}
              className="flex items-start gap-2.5 text-slate-600 dark:text-slate-300 leading-relaxed"
            >
              <span className="font-mono text-[11px] text-[#2563EB] dark:text-[#7DA0FF] shrink-0 mt-0.5 tabular-nums">
                [{idx + 1}]
              </span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-[#0F172A] dark:text-[#F1F5F9] font-medium break-words">
                  {safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:text-[#2563EB] dark:hover:text-[#7DA0FF] underline-offset-2 hover:underline"
                    >
                      <span>{cit.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ) : (
                    <span>{cit.title}</span>
                  )}
                </div>
                {(cit.locationRef || safeUrl) && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 break-all">
                    {cit.locationRef && <span className="font-mono">{cit.locationRef}</span>}
                    {cit.locationRef && safeUrl && <span> · </span>}
                    {safeUrl && <span>{safeUrl}</span>}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
