import React, { useState } from 'react';
import { X, Rss } from 'lucide-react';

interface AddRssModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (name: string, url: string) => void;
}

const AddRssModal: React.FC<AddRssModalProps> = ({ isOpen, onClose, onSubmit }) => {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim() && url.trim()) {
      onSubmit(name.trim(), url.trim());
      setName('');
      setUrl('');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative glass bg-white/95 backdrop-blur-xl rounded-2xl p-6 w-full max-w-md mx-4 border border-white/50 shadow-2xl animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-orange-100 rounded-xl">
              <Rss className="text-orange-500" size={20} />
            </div>
            <h2 className="text-lg font-bold text-slate-800">新建 RSS 订阅</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-all"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="rss-name" className="block text-sm font-medium text-slate-700 mb-1">
              订阅名称
            </label>
            <input
              id="rss-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：Nyaa 最新种子"
              className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-orange-400 focus:ring-2 focus:ring-orange-200 outline-none transition-all text-sm"
              required
            />
          </div>

          <div>
            <label htmlFor="rss-url" className="block text-sm font-medium text-slate-700 mb-1">
              RSS 链接
            </label>
            <input
              id="rss-url"
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/feed.xml 或 rsshub://2048/16"
              className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-orange-400 focus:ring-2 focus:ring-orange-200 outline-none transition-all text-sm"
              required
            />
            <p className="mt-1 text-xs text-slate-400">
              支持 <code className="bg-slate-100 px-1 rounded">rsshub://</code> 协议，如 <code className="bg-slate-100 px-1 rounded">rsshub://2048/16</code>
            </p>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium text-sm transition-all"
            >
              取消
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-medium text-sm transition-all shadow-md shadow-orange-500/10"
            >
              创建
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddRssModal;
