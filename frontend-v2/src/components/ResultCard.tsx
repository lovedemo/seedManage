import React, { useState } from 'react';
import { Copy, ExternalLink, Database, Calendar, HardDrive, Hash, Users, Check } from 'lucide-react';
import type { SearchResult, SearchMeta } from '../types';

interface ResultCardProps {
  result: SearchResult;
  meta: SearchMeta;
}

const ResultCard: React.FC<ResultCardProps> = ({ result, meta }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!result.magnet) return;
    try {
      await navigator.clipboard.writeText(result.magnet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const handleOpen = () => {
    if (result.magnet) {
      window.open(result.magnet, '_blank');
    }
  };

  const adapterLabel = meta.fallbackUsed
    ? `${meta.fallbackAdapterName || meta.fallbackAdapter || '备用适配器'}（回退）`
    : meta.adapterName || meta.adapter || '未知适配器';

  const badgeText = result.category || (meta.mode === 'magnet' ? '磁力链接' : adapterLabel);

  return (
    <article className="glass bg-white/70 hover:bg-white/95 transition-all duration-200 rounded-xl overflow-hidden border border-white/80 flex flex-col h-full group shadow-sm hover:shadow-md hover:-translate-y-0.5">
      <div className="px-3 pt-2.5 pb-1.5 flex-grow space-y-1.5">
        <div className="flex justify-between items-start gap-2">
          <h3
            title={result.title || '未命名资源'}
            className="text-[13px] font-bold text-slate-800 line-clamp-2 leading-snug group-hover:text-blue-600 transition-colors"
          >
            {result.title || '未命名资源'}
          </h3>
          <span className="shrink-0 max-w-[40%] truncate bg-blue-50 text-blue-600 text-[10px] tracking-wide font-bold px-1.5 py-0.5 rounded border border-blue-100">
            {badgeText}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 font-medium">
          {(result.sizeLabel || result.size) && (
            <span className="inline-flex items-center gap-1">
              <HardDrive size={11} className="text-slate-400" />
              {result.sizeLabel || `${result.size} B`}
            </span>
          )}
          {(result.seeders !== undefined || result.leechers !== undefined) && (
            <span className="inline-flex items-center gap-1">
              <Users size={11} className="text-slate-400" />
              {result.seeders ?? '?'}/{result.leechers ?? '?'}
            </span>
          )}
          {result.uploaded && (
            <span className="inline-flex items-center gap-1">
              <Calendar size={11} className="text-slate-400" />
              {new Date(result.uploaded).toLocaleString()}
            </span>
          )}
          {result.source && (
            <span className="inline-flex items-center gap-1 min-w-0">
              <Database size={11} className="text-slate-400 shrink-0" />
              <span className="truncate max-w-[12rem]" title={result.source}>{result.source}</span>
            </span>
          )}
        </div>

        {result.infoHash && (
          <div
            className="flex items-center gap-1 text-[10px] text-slate-400 font-mono"
            title={result.infoHash}
          >
            <Hash size={10} className="shrink-0" />
            <span className="truncate">{result.infoHash}</span>
          </div>
        )}
      </div>

      <footer className="px-2.5 py-2 bg-white/40 border-t border-slate-100 grid grid-cols-2 gap-2 mt-auto">
        <button
          onClick={handleCopy}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
            copied
              ? 'bg-green-50 text-green-600 border border-green-100'
              : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-sm'
          }`}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? '已复制' : '复制磁链'}
        </button>
        <button
          onClick={handleOpen}
          className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all"
        >
          <ExternalLink size={13} />
          打开资源
        </button>
      </footer>
    </article>
  );
};

export default ResultCard;
