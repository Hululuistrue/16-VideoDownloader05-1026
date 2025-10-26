import React, { useState, useEffect } from 'react';
import { useAuth } from '../auth';

const platforms = [
  { value: 'youtube', label: 'YouTube' },
  // MVP阶段仅支持YouTube
  // { value: 'bilibili', label: 'BiliBili' },
  // { value: 'tiktok', label: 'TikTok' },
  // { value: 'x', label: 'X（Twitter）' },
];

type Format = {
  format_id: string;
  ext: string;
  resolution: string;
  format_note: string;
  filesize: number;
  tbr: number;
  vcodec: string;
  acodec: string;
  url: string;
};

interface DownloadSectionProps {
  onDownloadFile: (file: string | null) => void;
}

export default function DownloadSection({ onDownloadFile }: DownloadSectionProps) {
  const { user, token, fetchWithAuth } = useAuth();
  const [url, setUrl] = useState('');
  const [platform, setPlatform] = useState('youtube');
  const [message, setMessage] = useState('');
  const [formats, setFormats] = useState<Format[]>([]);
  const [videoTitle, setVideoTitle] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [parsing, setParsing] = useState(false);
  const [cardVisible, setCardVisible] = useState(false);
  const [downloadPath, setDownloadPath] = useState('');
  const [lastDownloadedFile, setLastDownloadedFile] = useState<string | null>(null);
  const [showDirectoryBrowser, setShowDirectoryBrowser] = useState(false);
  const [drives, setDrives] = useState<string[]>([]);
  const [currentPath, setCurrentPath] = useState('');
  const [directories, setDirectories] = useState<{name: string, path: string}[]>([]);
  const [showPermissionTips, setShowPermissionTips] = useState<{[key: string]: boolean}>({});
  const [selectedVideoFormat, setSelectedVideoFormat] = useState<Format | null>(null);
  const [selectedAudioFormat, setSelectedAudioFormat] = useState<Format | null>(null);
  const [merging, setMerging] = useState(false);

  useEffect(() => {
    async function fetchDownloadPath() {
      // 只有登录用户才获取下载路径
      if (!user) {
        setDownloadPath('downloads');
        return;
      }
      
      try {
        const res = await fetchWithAuth('http://localhost:5000/api/download-path');
        const data = await res.json();
        setDownloadPath(data.path);
      } catch {
        setDownloadPath('downloads');
      }
    }
    fetchDownloadPath();
  }, [fetchWithAuth, user]); // 添加user作为依赖项

  useEffect(() => {
    setTimeout(() => setCardVisible(true), 100);
  }, []);

  useEffect(() => {
    console.log('downloadingId 状态变化:', downloadingId);
  }, [downloadingId]);

  useEffect(() => {
    console.log('progress 状态变化:', progress);
  }, [progress]);

  // 目录浏览器相关
  useEffect(() => {
    if (showDirectoryBrowser) {
      fetchDrives();
    }
    // eslint-disable-next-line
  }, [showDirectoryBrowser]);

  const fetchDrives = async () => {
    try {
      const res = await fetchWithAuth('http://localhost:5000/api/browse-directories');
      const data = await res.json();
      setDrives(data.drives || []);
      setDirectories([]);
      setCurrentPath('');
    } catch {
      setDrives([]);
      setDirectories([]);
    }
  };

  const fetchDirectories = async (path: string) => {
    try {
      const res = await fetchWithAuth(`http://localhost:5000/api/directory-content?path=${encodeURIComponent(path)}`);
      const data = await res.json();
      setDirectories(data.directories || []);
      setCurrentPath(path);
    } catch {
      setDirectories([]);
    }
  };

  const parseRes = (res: string) => {
    if (!res) return 0;
    
    const dimensionMatch = res.match(/(\d+)x(\d+)/);
    if (dimensionMatch) {
      const height = parseInt(dimensionMatch[2]);
      return height;
    }
    
    if (res.includes('4320') || res.toLowerCase().includes('8k')) return 4320;
    if (res.includes('2160') || res.toLowerCase().includes('4k')) return 2160;
    if (res.includes('1440') || res.toLowerCase().includes('2k')) return 1440;
    const match = res.match(/(\d{3,4})p/);
    return match ? parseInt(match[1]) : 0;
  };

  const handleParse = async () => {
    if (!url.trim()) {
      setMessage('请输入视频链接');
      return;
    }
    
    setParsing(true);
    setMessage('');
    setFormats([]);
    setVideoTitle('');
    
    try {
      const res = await fetch('http://localhost:5000/api/formats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, platform })
      });
      
      if (!res.ok) throw new Error('请求失败');
      
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      setFormats(data.formats || []);
      setVideoTitle(data.title || '');
      setMessage('解析成功！');
      setTimeout(() => setMessage(''), 2000);
    } catch (error) {
      setMessage(`解析失败: ${error instanceof Error ? error.message : '未知错误'}`);
    } finally {
      setParsing(false);
    }
  };

  const handleDownload = async (format: Format) => {
    setMessage('');
    setDownloadingId(format.format_id); // 优化：点击后立即进入下载中状态
    setProgress(0); // 优化：进度条立即出现
    console.log('下载时的 downloadPath:', downloadPath); // 调试用
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch('http://localhost:5000/api/download', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          url,
          format_id: format.format_id,
          format: format, // 发送完整的format对象用于权限检查
          download_path: downloadPath
        })
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || '下载请求失败');
      }
      
      setDownloadingId(data.id); // 后端返回后再用真实id
      setProgress(0);
      pollProgress(data.id);
    } catch (error) {
      setMessage(`下载失败: ${error instanceof Error ? error.message : '未知错误'}`);
      setDownloadingId(null); // 失败时恢复
    }
  };

  const pollProgress = async (id: string) => {
    console.log('开始轮询进度，ID:', id);
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`http://localhost:5000/api/progress/${id}`);
        const data = await res.json();
        console.log('进度数据:', data);
        
        if (data.status === 'done') {
          console.log('下载完成，设置进度为100%');
          setProgress(100);
          setDownloadingId(null);
          setMessage('下载完成！');
          // 不要立即设置 setProgress(null)，让用户看到100%完成状态
          setTimeout(() => {
            console.log('2秒后清除进度条');
            setProgress(null);
            setMessage('');
          }, 2000); // 2秒后清除进度条
          setLastDownloadedFile(data.file || data.filename);
          onDownloadFile(data.file || data.filename);
          clearInterval(interval);
        } else if (data.status === 'error') {
          console.log('下载错误:', data.error);
          setMessage(`下载失败: ${data.error}`);
          setDownloadingId(null);
          setProgress(null);
          clearInterval(interval);
        } else if (data.status === 'downloading') {
          console.log('下载中，进度:', data.percent);
          setProgress(data.percent || 0);
          // 显示详细状态信息
          if (data.message) {
            setMessage(data.message);
          }
        } else {
          // 如果状态是 unknown 或其他，保持当前进度
          if (data.percent !== undefined) {
            console.log('未知状态，设置进度:', data.percent);
            setProgress(data.percent);
          }
          if (data.message) {
            setMessage(data.message);
          }
        }
      } catch (error) {
        console.error('轮询进度失败:', error);
        setMessage(`进度查询失败: ${error instanceof Error ? error.message : '未知错误'}`);
        clearInterval(interval);
      }
    }, 1000); // 每秒查询一次进度
  };

  const handlePermissionClick = (format: Format) => {
    const resolution = parseRes(format.resolution);
    let tip = '';

    if (!user) {
      if (resolution > 480) {
        tip = '请成为注册用户，游客只能下载≤480p的视频';
      }
    } else if (user.role === 'user') {
      if (resolution > 1080) {
        tip = '仅VIP可下载超清分辨率';
      }
    }

    if (tip) {
      setShowPermissionTips(prev => ({ ...prev, [format.format_id]: true }));
      setTimeout(() => {
        setShowPermissionTips(prev => ({ ...prev, [format.format_id]: false }));
      }, 3000);
    }
  };

  const canDownload = (format: Format) => {
    const resolution = parseRes(format.resolution);

    if (!user) {
      return resolution <= 480;
    }

    if (user.role === 'user') {
      return resolution <= 1080;
    }

    return true; // VIP and admin can download all
  };

  const getDownloadTip = (format: Format) => {
    const resolution = parseRes(format.resolution);

    if (!user) {
      if (resolution > 480) {
        return '请成为注册用户，游客只能下载≤480p的视频';
      }
    } else if (user.role === 'user') {
      if (resolution > 1080) {
        return '仅VIP可下载超清分辨率';
      }
    }

    return '';
  };

  const videoFormats = formats.filter(f => f.vcodec !== 'none' && f.acodec === 'none');
  const audioFormats = formats.filter(f => f.vcodec === 'none' && f.acodec !== 'none');
  const mergedFormats = formats.filter(f => f.vcodec !== 'none' && f.acodec !== 'none');

  // 合并下载功能
  const handleMergeDownload = async () => {
    if (!selectedVideoFormat || !selectedAudioFormat) {
      setMessage('请选择视频流和音频流');
      return;
    }

    setMerging(true);
    setMessage('');
    setProgress(0);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch('http://localhost:5000/api/download-merged', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          url,
          videoFormatId: selectedVideoFormat.format_id,
          audioFormatId: selectedAudioFormat.format_id,
          download_path: downloadPath
        })
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || '合并下载请求失败');
      }
      
      setProgress(0);
      pollProgress(data.id);
    } catch (error) {
      setMessage(`合并下载失败: ${error instanceof Error ? error.message : '未知错误'}`);
      setMerging(false);
    }
  };

  return (
    <section id="download" className="py-12 md:py-20 bg-slate-50">
      <div className="container mx-auto px-2 sm:px-4 flex flex-col items-center">
        <div className={`bg-white rounded-2xl shadow-2xl p-6 sm:p-10 w-full max-w-2xl mb-10 transition-all duration-700 ${cardVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'} animate-fade-in`}> 
          <h2 className="text-3xl font-extrabold text-indigo-700 mb-8 text-center tracking-tight">YouTube 视频下载</h2>
          {/* MVP提示 */}
          <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-blue-700 text-sm text-center">
            💡 MVP阶段仅支持YouTube平台，更多平台即将上线
          </div>
          {/* 输入区 */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">YouTube 视频链接</label>
            <input
              className="w-full p-3 border rounded-full focus:ring-2 focus:ring-indigo-400 bg-slate-50"
              type="text"
              placeholder="请输入 YouTube 视频链接"
              value={url}
              onChange={e => setUrl(e.target.value)}
            />
          </div>
          <button
            className="w-full bg-gradient-to-r from-indigo-500 to-emerald-500 text-white py-3 rounded-full font-bold text-lg hover:from-indigo-600 hover:to-emerald-600 mb-6 shadow-lg transition disabled:opacity-60"
            onClick={handleParse}
            disabled={parsing}
          >
            {parsing ? '解析中...' : '解析视频'}
          </button>
          {message && (
            <div className="mb-6 p-3 bg-blue-50 border border-blue-200 rounded text-blue-700 text-center font-semibold">
              {message}
            </div>
          )}
          {/* 下载路径设置 */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">下载路径</label>
            <div className="flex gap-2">
              <input
                className="flex-1 p-3 border rounded-full focus:ring-2 focus:ring-indigo-400 bg-slate-50"
                type="text"
                value={downloadPath}
                onChange={e => setDownloadPath(e.target.value)}
                placeholder="下载路径"
              />
              <button
                className="px-5 py-2 bg-gray-500 text-white rounded-full hover:bg-gray-600 font-semibold"
                onClick={() => setShowDirectoryBrowser(true)}
              >
                浏览
              </button>
            </div>
          </div>
          {/* 视频标题 */}
          {videoTitle && (
            <div className="mb-6 p-4 bg-emerald-50 rounded-xl text-center">
              <h3 className="font-bold text-lg text-emerald-700">{videoTitle}</h3>
            </div>
          )}
          {/* 下载进度 */}
          {downloadingId && progress !== null && (
            <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-xl">
              <div className="flex justify-between text-base text-green-700 mb-2 font-semibold">
                <span>下载中...</span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="w-full bg-green-200 rounded-full h-4">
                <div 
                  className="bg-green-600 h-4 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                ></div>
              </div>
            </div>
          )}
          {/* 格式列表 */}
          {formats.length > 0 && (
            <div className="space-y-8">
              {/* 合并流 */}
              {mergedFormats.length > 0 && (
                <div>
                  <h3 className="text-lg font-bold text-slate-700 mb-4">合并流 (推荐)</h3>
                  <div className="grid md:grid-cols-2 gap-4">
                    {mergedFormats.map(format => {
                      const isDownloading = downloadingId === format.format_id;
                      const canDownloadFormat = canDownload(format);
                      const downloadTip = getDownloadTip(format);
                      return (
                        <div key={format.format_id} className="p-4 border rounded-2xl bg-emerald-50 shadow hover:shadow-lg transition flex flex-col gap-2">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-base font-semibold text-emerald-700">{format.resolution} <span className="text-xs text-slate-500">{format.ext.toUpperCase()}</span></span>
                            <span className="text-xs text-gray-400">{format.filesize ? `${(format.filesize / 1024 / 1024).toFixed(1)}MB` : '未知大小'}</span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              className="bg-blue-500 text-white px-4 py-1 rounded-full text-xs font-semibold hover:bg-blue-600 transition"
                              onClick={() => window.open(format.url)}
                            >
                              预览
                            </button>
                            <button
                              className={`px-4 py-1 rounded-full text-xs font-bold transition ${canDownloadFormat ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-gray-300 text-white cursor-not-allowed'}`}
                              onClick={() => canDownloadFormat ? handleDownload(format) : handlePermissionClick(format)}
                              disabled={isDownloading || !canDownloadFormat}
                              title={downloadTip}
                            >
                              {isDownloading ? '下载中...' : '服务器下载'}
                            </button>
                          </div>
                          {showPermissionTips[format.format_id] && downloadTip && (
                            <div className="mt-2 p-2 bg-yellow-50 border border-yellow-200 rounded text-yellow-700 text-xs">
                              {downloadTip}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* 视频流 */}
              {videoFormats.length > 0 && (
                <div>
                  <h3 className="text-lg font-bold text-slate-700 mb-4">视频流 ({videoFormats.length}个)</h3>
                  <div className="grid md:grid-cols-2 gap-4">
                    {videoFormats.map(format => {
                      const isDownloading = downloadingId === format.format_id;
                      const canDownloadFormat = canDownload(format);
                      const downloadTip = getDownloadTip(format);
                      return (
                        <div key={format.format_id} className="p-4 border rounded-2xl bg-blue-50 shadow hover:shadow-lg transition flex flex-col gap-2">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-base font-semibold text-blue-700">{format.resolution} <span className="text-xs text-slate-500">{format.ext.toUpperCase()}</span></span>
                            <span className="text-xs text-gray-400">{format.filesize ? `${(format.filesize / 1024 / 1024).toFixed(1)}MB` : '未知大小'}</span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              className="bg-blue-500 text-white px-4 py-1 rounded-full text-xs font-semibold hover:bg-blue-600 transition"
                              onClick={() => window.open(format.url)}
                            >
                              预览
                            </button>
                            <button
                              className={`px-4 py-1 rounded-full text-xs font-bold transition ${canDownloadFormat ? 'bg-blue-500 text-white hover:bg-blue-600' : 'bg-gray-300 text-white cursor-not-allowed'}`}
                              onClick={() => canDownloadFormat ? handleDownload(format) : handlePermissionClick(format)}
                              disabled={isDownloading || !canDownloadFormat}
                              title={downloadTip}
                            >
                              {isDownloading ? '下载中...' : '服务器下载'}
                            </button>
                          </div>
                          {showPermissionTips[format.format_id] && downloadTip && (
                            <div className="mt-2 p-2 bg-yellow-50 border border-yellow-200 rounded text-yellow-700 text-xs">
                              {downloadTip}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* 音频流 */}
              {audioFormats.length > 0 && (
                <div>
                  <h3 className="text-lg font-bold text-slate-700 mb-4">音频流 ({audioFormats.length}个)</h3>
                  <div className="grid md:grid-cols-2 gap-4">
                    {audioFormats.map(format => {
                      const isDownloading = downloadingId === format.format_id;
                      const canDownloadFormat = canDownload(format);
                      const downloadTip = getDownloadTip(format);
                      return (
                        <div key={format.format_id} className="p-4 border rounded-2xl bg-purple-50 shadow hover:shadow-lg transition flex flex-col gap-2">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-base font-semibold text-purple-700">音频 <span className="text-xs text-slate-500">{format.ext.toUpperCase()}</span></span>
                            <span className="text-xs text-gray-400">{format.filesize ? `${(format.filesize / 1024 / 1024).toFixed(1)}MB` : '未知大小'}</span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              className="bg-blue-500 text-white px-4 py-1 rounded-full text-xs font-semibold hover:bg-blue-600 transition"
                              onClick={() => window.open(format.url)}
                            >
                              预览
                            </button>
                            <button
                              className={`px-4 py-1 rounded-full text-xs font-bold transition ${canDownloadFormat ? 'bg-purple-500 text-white hover:bg-purple-600' : 'bg-gray-300 text-white cursor-not-allowed'}`}
                              onClick={() => canDownloadFormat ? handleDownload(format) : handlePermissionClick(format)}
                              disabled={isDownloading || !canDownloadFormat}
                              title={downloadTip}
                            >
                              {isDownloading ? '下载中...' : '服务器下载'}
                            </button>
                          </div>
                          {showPermissionTips[format.format_id] && downloadTip && (
                            <div className="mt-2 p-2 bg-yellow-50 border border-yellow-200 rounded text-yellow-700 text-xs">
                              {downloadTip}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          
          {/* 合并下载功能 */}
          {videoFormats.length > 0 && audioFormats.length > 0 && (
            <div className="mt-8 p-6 bg-gradient-to-r from-purple-50 to-blue-50 rounded-2xl border-2 border-purple-200">
              <h3 className="text-lg font-bold text-purple-700 mb-4">🎬 智能合并下载</h3>
              <p className="text-sm text-gray-600 mb-4">选择最佳视频流和音频流，自动合并为高质量视频</p>
              
              <div className="grid md:grid-cols-2 gap-4 mb-4">
                {/* 视频流选择 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">选择视频流</label>
                  <select
                    className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-400 bg-white"
                    value={selectedVideoFormat?.format_id || ''}
                    onChange={(e) => {
                      const format = videoFormats.find(f => f.format_id === e.target.value);
                      setSelectedVideoFormat(format || null);
                    }}
                  >
                    <option value="">请选择视频流</option>
                    {videoFormats.map(format => (
                      <option key={format.format_id} value={format.format_id}>
                        {format.resolution} ({format.filesize ? `${(format.filesize / 1024 / 1024).toFixed(1)}MB` : '未知大小'})
                      </option>
                    ))}
                  </select>
                </div>
                
                {/* 音频流选择 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">选择音频流</label>
                  <select
                    className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-400 bg-white"
                    value={selectedAudioFormat?.format_id || ''}
                    onChange={(e) => {
                      const format = audioFormats.find(f => f.format_id === e.target.value);
                      setSelectedAudioFormat(format || null);
                    }}
                  >
                    <option value="">请选择音频流</option>
                    {audioFormats.map(format => (
                      <option key={format.format_id} value={format.format_id}>
                        音频 {format.ext.toUpperCase()} ({format.filesize ? `${(format.filesize / 1024 / 1024).toFixed(1)}MB` : '未知大小'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              
              <button
                className={`w-full py-3 rounded-lg font-bold text-white transition ${
                  selectedVideoFormat && selectedAudioFormat && !merging
                    ? 'bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600'
                    : 'bg-gray-300 cursor-not-allowed'
                }`}
                onClick={handleMergeDownload}
                disabled={!selectedVideoFormat || !selectedAudioFormat || merging}
              >
                {merging ? '合并下载中...' : '🚀 开始合并下载'}
              </button>
              
              {selectedVideoFormat && selectedAudioFormat && (
                <div className="mt-3 p-3 bg-blue-50 rounded-lg">
                  <p className="text-sm text-blue-700">
                    将合并: <strong>{selectedVideoFormat.resolution}</strong> + <strong>音频 {selectedAudioFormat.ext.toUpperCase()}</strong>
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
        {/* 目录浏览器 */}
        {showDirectoryBrowser && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-2xl p-8 w-96 max-h-96 overflow-y-auto shadow-2xl">
              <h3 className="text-lg font-bold mb-2 text-indigo-700">选择下载目录</h3>
              <div className="text-xs text-gray-500 mb-4 break-all">当前目录：{currentPath || '未选择'}</div>
              <div className="space-y-2">
                {/* 盘符选择 */}
                {drives.length > 0 && currentPath === '' && (
                  drives.map(drive => (
                    <button
                      key={drive}
                      className="w-full text-left p-3 hover:bg-gray-100 rounded-full font-semibold"
                      onClick={() => fetchDirectories(drive)}
                    >
                      📁 {drive}
                    </button>
                  ))
                )}
                {/* 目录选择 */}
                {directories.length > 0 && (
                  directories.map(dir => (
                    <button
                      key={dir.path}
                      className="w-full text-left p-3 hover:bg-gray-100 rounded-full font-semibold"
                      onClick={() => fetchDirectories(dir.path)}
                    >
                      📁 {dir.name}
                    </button>
                  ))
                )}
                {/* 没有子目录时提示 */}
                {drives.length === 0 && directories.length === 0 && (
                  <div className="text-gray-400 text-center py-8">此目录下没有子文件夹</div>
                )}
              </div>
              <div className="mt-6 flex gap-2">
                <button
                  className="flex-1 bg-gradient-to-r from-indigo-500 to-emerald-500 text-white py-2 rounded-full font-bold hover:from-indigo-600 hover:to-emerald-600"
                  onClick={() => {
                    // 规范化路径，确保为绝对路径
                    if (currentPath) {
                      setDownloadPath(currentPath);
                    } else if (drives.length > 0) {
                      setDownloadPath(drives[0]);
                    }
                    setShowDirectoryBrowser(false);
                  }}
                  disabled={!currentPath && drives.length === 0}
                >
                  选择此目录
                </button>
                <button
                  className="flex-1 bg-gray-400 text-white py-2 rounded-full font-bold hover:bg-gray-500"
                  onClick={() => setShowDirectoryBrowser(false)}
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
} 