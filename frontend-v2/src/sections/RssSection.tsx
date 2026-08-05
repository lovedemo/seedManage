import React, { useState, useEffect } from 'react';
import { Rss, Plus, Trash2, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import api from '../api';
import type { RssFeed, RssFeedWithItems } from '../types';
import RssFeedDisplay from './RssFeedDisplay';
import AddRssModal from '../components/AddRssModal';

const RssSection: React.FC = () => {
  const [feeds, setFeeds] = useState<RssFeed[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedFeedId, setSelectedFeedId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isFetching, setIsFetching] = useState(false);

  const fetchFeeds = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get('/api/rss');
      setFeeds(response.data.feeds || []);
    } catch (error: any) {
      console.error('Failed to fetch RSS feeds', error);
      setError(error.response?.data?.error || error.message || '获取 RSS 订阅失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchFeeds();
  }, []);

  const deleteFeed = async (id: string) => {
    if (!window.confirm('确定要删除这个 RSS 订阅吗？')) return;
    setError(null);
    try {
      await api.delete(`/api/rss/${id}`);
      setFeeds(feeds.filter(f => f.id !== id));
      if (selectedFeedId === id) setSelectedFeedId(null);
    } catch (error: any) {
      console.error('Failed to delete RSS feed', error);
      setError(error.response?.data?.error || error.message || '删除 RSS 订阅失败');
    }
  };

  const createFeed = async (name: string, url: string) => {
    setError(null);
    try {
      const response = await api.post('/api/rss', { name, url });
      const newFeed = response.data.feed || response.data;
      if (newFeed.id) {
        setFeeds([...feeds, newFeed]);
      } else if (Array.isArray(response.data)) {
        setFeeds(response.data);
      }
      setIsAddModalOpen(false);
    } catch (error: any) {
      console.error('Failed to create RSS feed', error);
      setError(error.response?.data?.error || error.message || '创建 RSS 订阅失败');
    }
  };

  const fetchFeedItems = async (id: string) => {
    setIsFetching(true);
    setError(null);
    try {
      const response = await api.post(`/api/rss/${id}/fetch`);
      const feedWithItems: RssFeedWithItems = {
        feed: feeds.find(f => f.id === id)!,
        items: response.data.items || []
      };
      // Update the feed's lastFetched time
      setFeeds(feeds.map(f => f.id === id ? { ...f, lastFetched: new Date().toISOString() } : f));
      setSelectedFeedId(id);
      return feedWithItems;
    } catch (error: any) {
      console.error('Failed to fetch RSS feed items', error);
      setError(error.response?.data?.error || error.message || '获取 RSS 内容失败');
      return null;
    } finally {
      setIsFetching(false);
    }
  };

  if (selectedFeedId) {
    return (
      <RssFeedDisplay
        feedId={selectedFeedId}
        feedName={feeds.find(f => f.id === selectedFeedId)?.name || '未知订阅'}
        feedUrl={feeds.find(f => f.id === selectedFeedId)?.url || ''}
        onBack={() => setSelectedFeedId(null)}
        onRefresh={fetchFeedItems}
        isFetching={isFetching}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-orange-100 rounded-xl">
            <Rss className="text-orange-500" size={24} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-800">RSS 订阅</h2>
            <p className="text-xs text-slate-500 font-medium">管理和查看 RSS 订阅源内容。</p>
          </div>
        </div>
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-xl text-sm font-semibold text-white transition-all shadow-md shadow-blue-500/10 active:scale-95"
        >
          <Plus size={18} />
          新建订阅
        </button>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-600 p-4 rounded-xl flex items-center gap-3 animate-in fade-in duration-300">
          <AlertCircle size={20} />
          <p className="font-medium text-sm">{error}</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading && feeds.length === 0 ? (
          <div className="col-span-full flex justify-center py-20">
            <Loader2 className="animate-spin text-blue-500" size={40} />
          </div>
        ) : feeds.length > 0 ? (
          feeds.map((feed) => (
            <div
              key={feed.id}
              className="glass p-5 rounded-2xl border border-white/80 hover:border-orange-200 transition-all group relative cursor-pointer shadow-sm hover:shadow-md"
              onClick={() => {
                setSelectedFeedId(feed.id);
              }}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="p-3 bg-slate-100 rounded-xl group-hover:bg-orange-50 group-hover:text-orange-600 transition-colors">
                  <Rss size={28} />
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      fetchFeedItems(feed.id);
                    }}
                    className="p-2 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                    title="刷新内容"
                  >
                    <RefreshCw size={18} />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteFeed(feed.id);
                    }}
                    className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                    title="删除订阅"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
              <h3 className="font-bold text-slate-800 text-lg mb-1 truncate">{feed.name}</h3>
              <p className="text-xs text-slate-500 mb-2 truncate" title={feed.url}>{feed.url}</p>
              <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                {feed.lastFetched ? (
                  <>
                    <span>更新于 {new Date(feed.lastFetched).toLocaleDateString()}</span>
                  </>
                ) : (
                  <span>尚未获取内容</span>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="col-span-full text-center py-20 glass rounded-2xl">
            <p className="text-slate-500 font-medium">暂无 RSS 订阅，点击右上角新建。</p>
          </div>
        )}
      </div>

      <AddRssModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={createFeed}
      />
    </div>
  );
};

export default RssSection;
