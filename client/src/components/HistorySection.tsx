import React, { useState, useEffect } from 'react';
import { useAuth } from '../auth';
import { useNavigate } from 'react-router-dom';

interface HistorySectionProps {
  lastDownloadedFile: string | null;
}

interface DownloadRecord {
  id: number;
  filename: string;
  downloadedAt: string;
}

function HistorySection({ lastDownloadedFile }: HistorySectionProps) {
  const { user, fetchWithAuth } = useAuth();
  const navigate = useNavigate();
  const [files, setFiles] = useState<DownloadRecord[]>([]);
  const [cardVisible, setCardVisible] = useState(false);

  useEffect(() => {
    async function fetchFiles() {
      if (!user) {
        setFiles([]);
        return;
      }
      try {
        const res = await fetchWithAuth('http://localhost:5000/api/auth/downloads');
        const data = await res.json();
        if (data.success && Array.isArray(data.downloads)) {
          setFiles(data.downloads);
        } else {
          setFiles([]);
        }
      } catch {
        setFiles([]);
      }
    }
    fetchFiles();
    setTimeout(() => setCardVisible(true), 300);
  }, [fetchWithAuth, user, lastDownloadedFile]);

  // 修复：用fetchWithAuth调用API，不再用window.open
  const openFileFolder = async (filename: string) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      await fetchWithAuth(`http://localhost:5000/api/open-folder/${encodeURIComponent(filename)}`);
    } catch {}
  };

  const openFile = async (filename: string) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      await fetchWithAuth(`http://localhost:5000/api/open-file/${encodeURIComponent(filename)}`);
    } catch {}
  };

  // 新增：用fetchWithAuth下载文件并自动保存
  const downloadFile = async (filename: string) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      const res = await fetchWithAuth(`http://localhost:5000/api/download/${encodeURIComponent(filename)}`);
      if (!res.ok) throw new Error('下载失败');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {}
  };

  return (
    <section id="history" className="py-10 md:py-20 bg-slate-50">
      <div className="container mx-auto px-2 sm:px-4 flex flex-col items-center">
        <div className={`bg-white rounded-xl shadow-lg p-4 sm:p-8 w-full max-w-2xl transition-all duration-700 ${cardVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'} animate-fade-in`}>
          <h2 className="text-xl font-bold text-indigo-700 mb-4 text-center">历史下载记录</h2>
          {!user ? (
            <div className="text-slate-500 text-center">请登录后查看下载历史</div>
          ) : !Array.isArray(files) || files.length === 0 ? (
            <div className="text-slate-500 text-center">暂无下载记录</div>
          ) : (
            <ul className="space-y-5">
              {files.map(f => (
                <li
                  key={f.id}
                  className={`group p-6 rounded-2xl border border-slate-100 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow transition-all duration-300 hover:shadow-2xl hover:-translate-y-1 hover:bg-emerald-50 ${lastDownloadedFile === f.filename ? 'bg-emerald-50 font-bold text-emerald-700 border-emerald-200' : ''}`}
                >
                  <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-3">
                    <span className="inline-flex items-center justify-center bg-emerald-100 rounded-full w-10 h-10 text-emerald-600 mr-2 shadow-sm">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16V6a2 2 0 012-2h8a2 2 0 012 2v10M4 16l4 4m0 0l4-4m-4 4V4" /></svg>
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-base break-all text-emerald-700 group-hover:text-emerald-800 mb-1">{f.filename}</div>
                      <div className="text-xs text-slate-400">{new Date(f.downloadedAt).toLocaleString()}</div>
                    </div>
                  </div>
                  <div className="flex flex-row gap-2 sm:ml-4 mt-2 sm:mt-0 justify-end">
                    <button
                      className="bg-emerald-500 text-white rounded-full px-4 py-2 text-xs font-semibold hover:bg-emerald-600 transition shadow"
                      onClick={() => openFileFolder(f.filename)}
                    >
                      打开文件夹
                    </button>
                    <button
                      className="bg-blue-500 text-white rounded-full px-4 py-2 text-xs font-semibold hover:bg-blue-600 transition shadow"
                      onClick={() => openFile(f.filename)}
                    >
                      打开文件
                    </button>
                    <button
                      className="bg-indigo-500 text-white rounded-full px-4 py-2 text-xs font-semibold hover:bg-indigo-600 transition shadow text-center"
                      onClick={() => downloadFile(f.filename)}
                    >
                      下载
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="text-xs text-slate-400 mt-2 text-center">历史记录仅展示本地服务器已下载文件。</div>
        </div>
      </div>
    </section>
  );
}

export default HistorySection; 