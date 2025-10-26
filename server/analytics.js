const fs = require('fs');
const path = require('path');

const ANALYTICS_FILE = path.join(__dirname, 'analytics.json');

// 初始化分析数据文件
function initAnalyticsFile() {
  if (!fs.existsSync(ANALYTICS_FILE)) {
    fs.writeFileSync(ANALYTICS_FILE, JSON.stringify({
      visitors: [],       // 访客记录（用于DAU统计）
      registrations: [],  // 注册记录
      downloads: []       // 下载成功/失败记录
    }, null, 2));
  }
}

// 读取分析数据
function readAnalytics() {
  try {
    const data = fs.readFileSync(ANALYTICS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    return { visitors: [], registrations: [], downloads: [] };
  }
}

// 保存分析数据
function saveAnalytics(data) {
  fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(data, null, 2));
}

// 记录访客（用于DAU统计）
function recordVisitor(ipAddress, userAgent) {
  const analytics = readAnalytics();
  const today = new Date().toISOString().split('T')[0];

  // 检查今天这个IP是否已经记录过
  const existingVisitor = analytics.visitors.find(v =>
    v.ipAddress === ipAddress && v.date === today
  );

  if (!existingVisitor) {
    analytics.visitors.push({
      ipAddress,
      userAgent,
      date: today,
      timestamp: new Date().toISOString()
    });
    saveAnalytics(analytics);
  }
}

// 记录注册
function recordRegistration(userId, ipAddress) {
  const analytics = readAnalytics();
  analytics.registrations.push({
    userId,
    ipAddress,
    timestamp: new Date().toISOString()
  });
  saveAnalytics(analytics);
}

// 记录下载结果
function recordDownloadResult(userId, ipAddress, success, errorMessage = null) {
  const analytics = readAnalytics();
  analytics.downloads.push({
    userId: userId || null,
    ipAddress,
    success,
    errorMessage,
    timestamp: new Date().toISOString()
  });
  saveAnalytics(analytics);
}

// 获取DAU（日活跃用户数）
function getDAU(date = null) {
  const analytics = readAnalytics();
  const targetDate = date || new Date().toISOString().split('T')[0];

  const visitors = analytics.visitors.filter(v => v.date === targetDate);
  return {
    date: targetDate,
    count: visitors.length,
    visitors
  };
}

// 获取注册转化率
function getRegistrationConversion(startDate = null, endDate = null) {
  const analytics = readAnalytics();

  let visitors = analytics.visitors;
  let registrations = analytics.registrations;

  if (startDate) {
    visitors = visitors.filter(v => v.date >= startDate);
    registrations = registrations.filter(r => r.timestamp.split('T')[0] >= startDate);
  }

  if (endDate) {
    visitors = visitors.filter(v => v.date <= endDate);
    registrations = registrations.filter(r => r.timestamp.split('T')[0] <= endDate);
  }

  const uniqueVisitors = new Set(visitors.map(v => v.ipAddress)).size;
  const registrationCount = registrations.length;
  const conversionRate = uniqueVisitors > 0 ? (registrationCount / uniqueVisitors * 100).toFixed(2) : 0;

  return {
    uniqueVisitors,
    registrations: registrationCount,
    conversionRate: parseFloat(conversionRate),
    startDate,
    endDate
  };
}

// 获取下载成功率
function getDownloadSuccessRate(startDate = null, endDate = null) {
  const analytics = readAnalytics();

  let downloads = analytics.downloads;

  if (startDate) {
    downloads = downloads.filter(d => d.timestamp.split('T')[0] >= startDate);
  }

  if (endDate) {
    downloads = downloads.filter(d => d.timestamp.split('T')[0] <= endDate);
  }

  const totalDownloads = downloads.length;
  const successfulDownloads = downloads.filter(d => d.success).length;
  const successRate = totalDownloads > 0 ? (successfulDownloads / totalDownloads * 100).toFixed(2) : 0;

  return {
    totalDownloads,
    successfulDownloads,
    failedDownloads: totalDownloads - successfulDownloads,
    successRate: parseFloat(successRate),
    startDate,
    endDate
  };
}

// 获取综合统计
function getComprehensiveStats(startDate = null, endDate = null) {
  const dau = getDAU();
  const conversion = getRegistrationConversion(startDate, endDate);
  const downloadStats = getDownloadSuccessRate(startDate, endDate);

  return {
    dau,
    conversion,
    downloadStats,
    generatedAt: new Date().toISOString()
  };
}

// 初始化文件
initAnalyticsFile();

module.exports = {
  recordVisitor,
  recordRegistration,
  recordDownloadResult,
  getDAU,
  getRegistrationConversion,
  getDownloadSuccessRate,
  getComprehensiveStats
};
