import React, { useState, useEffect } from 'react';
import { ArrowLeft, RefreshCw, Loader2, AlertCircle, Copy, ExternalLink, Calendar, Magnet } from 'lucide-react';
import api from '../api';
import type { RssItem, RssFeedWithItems } from '../types';

interface RssFeedDisplayProps {
  feedId: string;
  feedName: string;
  feedUrl: string;
  onBack: () => void;
  onRefresh: (id: string) => Promise<RssFeedWithItems | null>;
  isFetching: boolean;
}

const RssFeedDisplay: React.FC<RssFeedDisplayProps> = ({
  feedId,
  feedName,
  feedUrl,
  onBack,
  onRefresh,
  isFetching
}) => {
  const [items, setItems] = useState<RssItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const fetchItems = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get(`/api/rss/${feedId}`);
      setItems(response.data.items || []);
    } catch (error: any) {
      console.error('Failed to fetch RSS items', error);
      setError(error.response?.data?.error || error.message || '获取 RSS 内容失败');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefresh = async () => {
    const result = await onRefresh(feedId);
    if (result) {
      setItems(result.items);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [feedId]);

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('zh-CN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dateStr;
    }
  };

  const stripHtml = (html: string) => {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
  };

  // 获取磁力链接：优先使用后端提取的 magnets，fallback 到前端提取
  const extractMagnets = (item: RssItem): string[] => {
    if (item.magnets && item.magnets.length > 0) {
      return item.magnets;
    }

    const magnets: string[] = [];
    const magnetRegex = /magnet:\?xt=urn:[a-zA-Z0-9]+:[a-zA-Z0-9]{32,40}[^<\s"']*/g;

    if (item.description) {
      const matches = item.description.match(magnetRegex);
      if (matches) magnets.push(...matches);
    }

    if (item.link && item.link.startsWith('magnet:')) {
      magnets.push(item.link);
    }

    if (item.enclosure?.url && item.enclosure.url.startsWith('magnet:')) {
      magnets.push(item.enclosure.url);
    }

    return [...new Set(magnets)];
  };

  const handleCopy = async (magnet: string, index: number) => {
    try {
      await navigator.clipboard.writeText(magnet);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const handleOpen = (magnet: string) => {
    window.open(magnet, '_blank');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 text-slate-500 hover:text-slate-700 hover:bg-white rounded-xl transition-all"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h2 className="text-xl font-bold text-slate-800">{feedName}</h2>
            <p className="text-xs text-slate-500 font-medium truncate max-w-md" title={feedUrl}>
              {feedUrl}
            </p>
          </div>
        </div>
        <button
          onClick={handleRefresh}
          disabled={isFetching}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 rounded-xl text-sm font-semibold text-white transition-all shadow-md shadow-blue-500/10 active:scale-95"
        >
          {isFetching ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <RefreshCw size={18} />
          )}
          刷新
        </button>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-600 p-4 rounded-xl flex items-center gap-3 animate-in fade-in duration-300">
          <AlertCircle size={20} />
          <p className="font-medium text-sm">{error}</p>
        </div>
      )}

      {isLoading && items.length === 0 ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-blue-500" size={40} />
        </div>
      ) : items.length > 0 ? (
        <div className="space-y-4">
          {items.map((item, index) => {
            const magnets = extractMagnets(item);
            const globalIndex = index;

            return (
              <div
                key={item.guid || index}
                className="glass p-5 rounded-2xl border border-white/80 hover:border-orange-200 transition-all shadow-sm hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      {magnets.length > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-100 text-purple-700 text-xs font-medium rounded-lg">
                          <Magnet size={12} />
                          {magnets.length} 个磁力
                        </span>
                      )}
                      {item.pubDate && (
                        <span className="flex items-center gap-1 text-xs text-slate-400">
                          <Calendar size={12} />
                          {formatDate(item.pubDate)}
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-slate-800 text-lg mb-2">
                      {item.title}
                    </h3>
                    {item.description && magnets.length === 0 && (
                      <p className="text-sm text-slate-600 line-clamp-3 mb-3">
                        {stripHtml(item.description)}
                      </p>
                    )}

                    {/* 磁力链接按钮 */}
                    {magnets.length > 0 && (
                      <div className="space-y-2 mt-3">
                        {magnets.map((magnet, mIdx) => (
                          <div
                            key={mIdx}
                            className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg border border-slate-100"
                          >
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-slate-500 font-mono truncate" title={magnet}>
                                {magnet.length > 60 ? magnet.slice(0, 60) + '...' : magnet}
                              </p>
                            </div>
                            <button
                              onClick={() => handleCopy(magnet, globalIndex * 100 + mIdx)}
                              className={`shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                copiedIndex === globalIndex * 100 + mIdx
                                  ? 'bg-green-100 text-green-700'
                                  : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              <Copy size={14} />
                              {copiedIndex === globalIndex * 100 + mIdx ? '已复制' : '复制'}
                            </button>
                            <button
                              onClick={() => handleOpen(magnet)}
                              className="shrink-0 flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-all shadow-sm"
                            >
                              <ExternalLink size={14} />
                              打开
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* 无磁力链接时显示原始链接 */}
                    {magnets.length === 0 && item.link && (
                      <div className="flex items-center gap-3 mt-3">
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-lg text-sm font-medium transition-all"
                        >
                          <ExternalLink size={14} />
                          查看源链接
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-20 glass rounded-2xl">
          <p className="text-slate-500 font-medium">暂无内容，点击刷新获取。</p>
        </div>
      )}
    </div>
  );
};

export default RssFeedDisplay;
