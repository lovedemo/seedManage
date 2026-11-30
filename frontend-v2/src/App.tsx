import React, { useState, useEffect } from 'react';
import { Search, History, FolderHeart, Rss } from 'lucide-react';
import api from './api';
import type { Adapter } from './types';
import SearchSection from './sections/SearchSection';
import HistorySection from './sections/HistorySection';
import CollectionsSection from './sections/CollectionsSection';
import RssSection from './sections/RssSection';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type TabId = 'home' | 'history' | 'collections' | 'rss';

const TABS: { id: TabId; label: string; icon: React.ElementType; activeColor: string }[] = [
  { id: 'home', label: '首页', icon: Search, activeColor: 'text-blue-600' },
  { id: 'history', label: '历史', icon: History, activeColor: 'text-blue-600' },
  { id: 'collections', label: '收藏集', icon: FolderHeart, activeColor: 'text-blue-600' },
  { id: 'rss', label: 'RSS', icon: Rss, activeColor: 'text-orange-600' },
];

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [adapters, setAdapters] = useState<Adapter[]>([]);
  const [selectedAdapterId, setSelectedAdapterId] = useState<string>(localStorage.getItem('magnetPreferredAdapter') || '');
  const [isLoadingAdapters, setIsLoadingAdapters] = useState(false);

  useEffect(() => {
    const fetchAdapters = async () => {
      setIsLoadingAdapters(true);
      try {
        const response = await api.get('/api/adapters');
        const data = response.data;
        setAdapters(data.adapters || []);
        
        let defaultId = data.defaultAdapter || (data.adapters?.[0]?.id ?? '');
        if (!selectedAdapterId || !data.adapters?.find((a: Adapter) => a.id === selectedAdapterId)) {
          setSelectedAdapterId(defaultId);
        }
      } catch (error) {
        console.error('Failed to fetch adapters', error);
      } finally {
        setIsLoadingAdapters(false);
      }
    };
    fetchAdapters();
  }, []);

  useEffect(() => {
    if (selectedAdapterId) {
      localStorage.setItem('magnetPreferredAdapter', selectedAdapterId);
    }
  }, [selectedAdapterId]);

  const currentAdapter = adapters.find(a => a.id === selectedAdapterId);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/20 text-slate-800 font-sans transition-colors duration-500">
      <header className="sticky top-0 z-10 glass border-b border-white/20 px-4 py-2">
        <div className="max-w-7xl mx-auto flex flex-row items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent truncate">
              本地磁力搜索预览
            </h1>
            <p className="hidden sm:block text-[11px] text-slate-500 font-medium">快速获取磁力预览卡片</p>
          </div>
          
          <nav className="flex bg-slate-200/50 p-0.5 rounded-xl border border-white/50 shrink-0">
            {TABS.map(({ id, label, icon: Icon, activeColor }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all",
                  activeTab === id ? `bg-white ${activeColor} shadow-sm border border-white/50` : "text-slate-500 hover:text-slate-800"
                )}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-3 md:p-5 min-h-[calc(100vh-110px)]">
        {activeTab === 'home' && (
          <SearchSection
            adapters={adapters}
            selectedAdapterId={selectedAdapterId}
            setSelectedAdapterId={setSelectedAdapterId}
            isLoadingAdapters={isLoadingAdapters}
          />
        )}
        {activeTab === 'history' && <HistorySection />}
        {activeTab === 'collections' && <CollectionsSection selectedAdapterId={selectedAdapterId} />}
        {activeTab === 'rss' && <RssSection />}
      </main>

      <footer className="border-t border-white/20 bg-white/30 backdrop-blur-md py-3 px-6 text-center md:text-left">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-2 text-xs text-slate-500 font-medium">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
            <span>前端已连接至后端</span>
            <span className="mx-1">•</span>
            <span>当前适配器: <strong className="text-slate-700">{currentAdapter?.name || '加载中...'}</strong></span>
          </div>
          <div className="flex items-center gap-3">
             <span>{currentAdapter?.endpoint === 'local-data' ? '本地数据' : currentAdapter?.endpoint || ''}</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
