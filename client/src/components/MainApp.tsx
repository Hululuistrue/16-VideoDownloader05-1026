import React, { useState } from 'react';
import HeaderWithAuth from './HeaderWithAuth';
import DownloadSection from './DownloadSection';
import HistorySection from './HistorySection';

function MainApp() {
  const [lastDownloadedFile, setLastDownloadedFile] = useState<string | null>(null);

  const handleDownloadFile = (file: string | null) => {
    setLastDownloadedFile(file);
  };

  return (
    <div className="antialiased bg-slate-50 min-h-screen">
      <HeaderWithAuth />
      <main>
        <DownloadSection onDownloadFile={handleDownloadFile} />
        <HistorySection lastDownloadedFile={lastDownloadedFile} />
      </main>
    </div>
  );
}

export default MainApp; 