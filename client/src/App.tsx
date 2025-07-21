import React, { useState, useEffect } from 'react';

const platforms = [
  { value: 'youtube', label: 'YouTube' },
  { value: 'bilibili', label: 'BiliBili' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'x', label: 'X（Twitter）' },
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

function App() {
  const [url, setUrl] = useState('');
  const [platform, setPlatform] = useState('youtube');
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState<string[]>([]);
  const [formats, setFormats] = useState<Format[]>([]);
  // const [selectedFormat, setSelectedFormat] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  const handleParse = async () => {
    setMessage('正在解析视频...');
    setFormats([]);
    // setSelectedFormat('');
    setVideoTitle('');
    try {
      const res = await fetch('http://localhost:5000/api/formats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (res.ok) {
        setFormats(data.formats);
        setVideoTitle(data.title);
        setMessage('解析成功，请选择分辨率后下载');
      } else {
        setMessage(data.error || '解析失败');
      }
    } catch (e) {
      setMessage('请求失败，请检查后端服务是否启动');
    }
  };

  const handleDownload = async (formatId: string) => {
    if (!url || !formatId) {
      setMessage('请选择分辨率');
      return;
    }
    setDownloading(true);
    setMessage('正在下载...');
    try {
      const res = await fetch('http://localhost:5000/api/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, format_id: formatId }),
      });
      const data = await res.json();
      if (res.ok && data.id) {
        setMessage('下载中...');
        pollProgress(data.id);
      } else {
        setMessage(data.error || '下载失败');
        setDownloading(false);
      }
    } catch (e) {
      setMessage('请求失败，请检查后端服务是否启动');
      setDownloading(false);
    }
  };

  const pollProgress = (id: string) => {
    setProgress(0);
    const interval = setInterval(async () => {
      const res = await fetch(`http://localhost:5000/api/progress/${id}`);
      const data = await res.json();
      if (data.status === 'done') {
        clearInterval(interval);
        setProgress(null);
        setDownloading(false);
        if (data.file) {
          setMessage('下载成功！');
          fetchFiles();
        } else {
          setMessage(data.error || '下载失败，未生成文件，可能该分辨率/音频流不可用，请尝试其他分辨率。');
        }
      } else if (data.status === 'error') {
        clearInterval(interval);
        setProgress(null);
        setDownloading(false);
        setMessage(data.error || '下载失败，可能该分辨率/音频流不可用，请尝试其他分辨率。');
      } else {
        setProgress(data.percent);
      }
    }, 500);
  };

  const fetchFiles = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/files');
      const data = await res.json();
      setFiles(data);
    } catch {
      setFiles([]);
    }
  };

  useEffect(() => { fetchFiles(); }, []);

  const videoStreams = formats.filter(f => f.vcodec !== 'none' && f.acodec === 'none');
  const audioStreams = formats.filter(f => f.vcodec === 'none' && f.acodec !== 'none');
  // 选 tbr 最大的音频流作为 bestaudio
  const bestAudio = audioStreams.reduce(
    (prev, curr) => (curr && prev ? (curr.tbr > prev.tbr ? curr : prev) : curr || prev),
    audioStreams[0]
  );

  const mergedStreams = videoStreams
    .filter(v => bestAudio) // 只有有音频流时才生成合并流
    .map(v => ({
      video: v,
      audio: bestAudio,
      format_id: bestAudio ? `${v.format_id}+${bestAudio.format_id}` : v.format_id,
    }));

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-200 to-purple-200 flex flex-col items-center justify-center px-2">
      <div className="bg-white bg-opacity-80 p-6 rounded-lg shadow-lg w-full max-w-4xl">
        <h1 className="text-2xl font-bold mb-4 text-center">多平台视频下载</h1>
        <p className="text-sm text-gray-600 mb-4 text-center">
          仅部分分辨率/平台支持浏览器直链下载，若不可用请点击右侧蓝色按钮用服务器下载（推荐）。
        </p>
        <select
          className="w-full mb-2 p-2 border rounded"
          value={platform}
          onChange={e => setPlatform(e.target.value)}
        >
          {platforms.map(p => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
        <input
          className="w-full mb-2 p-2 border rounded"
          type="text"
          placeholder="请输入视频链接"
          value={url}
          onChange={e => setUrl(e.target.value)}
        />
        <button
          className="w-full bg-green-500 text-white p-2 rounded hover:bg-green-600 mb-2"
          onClick={handleParse}
          disabled={!url}
        >
          解析视频分辨率
        </button>
        {videoTitle && <div className="mb-2 font-semibold text-center">{videoTitle}</div>}
        {progress !== null && (
          <div className="w-full bg-gray-200 rounded h-4 my-2">
            <div
              className="bg-blue-500 h-4 rounded"
              style={{ width: `${progress}%` }}
            ></div>
            <div className="text-center text-xs">{progress.toFixed(1)}%</div>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-4 w-full">
  {/* 视频流 */}
  <div>
    <h2 className="font-bold mb-2 text-center bg-blue-100 py-1 rounded">视频流</h2>
    <ul>
      {videoStreams.map(v => {
        const canDirectDownload =
          v.url &&
          ['mp4', 'flv', 'webm'].includes(v.ext) &&
          !v.url.endsWith('.m3u8') &&
          !v.url.endsWith('.m4s');
        return (
          <li key={v.format_id} className="mb-4 p-3 rounded shadow bg-white flex flex-col items-center">
            <div className="mb-1 text-sm text-gray-700">{v.resolution} {v.ext} {v.tbr}kbps</div>
            <div>
              {canDirectDownload ? (
                <a href={v.url} download className="text-green-600 font-bold mr-2 hover:underline" title="浏览器下载">浏览器下载</a>
              ) : (
                <span className="text-red-600 font-bold mr-2" title="不可直链">不可直链</span>
              )}
              <button
                onClick={() => handleDownload(v.format_id)}
                className="text-blue-600 font-bold hover:underline"
                title="服务器下载"
              >
                服务器下载
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  </div>
  {/* 音频流 */}
  <div>
    <h2 className="font-bold mb-2 text-center bg-green-100 py-1 rounded">音频流</h2>
    <ul>
      {audioStreams.map(a => (
        <li key={a.format_id} className="mb-4 p-3 rounded shadow bg-white flex flex-col items-center">
          <div className="mb-1 text-sm text-gray-700">{a.ext} {a.tbr}kbps</div>
          <div>
            {a.url ? (
              <a href={a.url} download className="text-green-600 font-bold mr-2 hover:underline" title="浏览器下载">浏览器下载</a>
            ) : (
              <span className="text-red-600 font-bold mr-2" title="不可直链">不可直链</span>
            )}
            <button
              onClick={() => handleDownload(a.format_id)}
              className="text-blue-600 font-bold hover:underline"
              title="服务器下载"
            >
              服务器下载
            </button>
          </div>
        </li>
      ))}
    </ul>
  </div>
  {/* 合并流 */}
  <div>
    <h2 className="font-bold mb-2 text-center bg-purple-100 py-1 rounded">合并流（视频+音频）</h2>
    <ul>
      {mergedStreams.map(m => (
        <li key={m.format_id} className="mb-4 p-3 rounded shadow bg-white flex flex-col items-center">
          <div className="mb-1 text-sm text-gray-700">
            {m.video.resolution} {m.video.ext}+{m.audio?.ext} {m.video.tbr}kbps
          </div>
          <div>
            <span className="text-gray-400 font-bold mr-2" title="合并流不可直链">不可直链</span>
            {m.audio && (
              <button
                onClick={() => handleDownload(m.format_id)}
                className="text-blue-600 font-bold hover:underline"
                title="服务器下载"
              >
                服务器下载
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  </div>
</div>
        {/* <button
          className={`w-full bg-blue-500 text-white p-2 rounded hover:bg-blue-600 ${downloading ? 'opacity-50 cursor-not-allowed' : ''}`}
          onClick={handleDownload}
          disabled={downloading || !selectedFormat}
        >
          {downloading ? '下载中...' : '下载'}
        </button> */}
        <div className="mt-4 text-center text-sm text-gray-700">{message}</div>
        {/* <div className="mt-6">
          <h2 className="font-semibold mb-2">已下载视频：</h2>
          <ul>
            {files.map(f => (
              <li key={f}>
                <a
                  className="text-blue-600 underline"
                  href={`http://localhost:5000/api/download/${encodeURIComponent(f)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {f}
                </a>
              </li>
            ))}
          </ul>
        </div> */}
      </div>
    </div>
  );
}

export default App;
