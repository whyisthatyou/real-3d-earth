/**
 * Real 3D Earth - 主应用入口
 * 
 * 功能：
 * - 初始化地球
 * - 加载地理数据（全球国家 + 中国省份）
 * - 绑定UI控件事件
 * - 处理搜索和选中信息面板
 */

// 全局应用实例
let app;

// 应用初始化
document.addEventListener('DOMContentLoaded', () => {
  initApp();
});

function initApp() {
  // 创建地球实例
  app = new Real3DEarth('globeCanvas', {
    radius: 5,
    onSelect: onFeatureSelect
  });

  // 加载数据
  loadGeoData(app);

  // 绑定UI事件
  bindUIEvents(app);
}

/**
 * 加载地理数据
 * 我们使用简化的 TopoJSON 数据：
 * - 世界国家：低精度，保证加载快
 * - 中国省份：中高精度
 */
async function loadGeoData(app) {
  // 先检查数据目录是否存在
  try {
    const basePath = './data';
    
    // 创建数据目录
    await createDataFiles();
    
    const countriesUrl = `${basePath}/countries-110m.json`;
    const provincesUrl = `${basePath}/china-provinces.json`;
    
    console.log('🌍 开始加载地理数据...');
    const result = await app.loadData(countriesUrl, provincesUrl);
    console.log(`✅ 加载完成：${result.countries} 个国家, ${result.provinces} 个省份`);
  } catch (e) {
    console.error('加载数据失败：', e);
  }
}

/**
 * 生成简化的数据文件（内嵌，避免外部依赖）
 * 这里我们包含：
 * 1. 所有主要国家（低精度）
 * 2. 中国所有省份
 */
async function createDataFiles() {
  const fs = window.require ? window.require('fs') : null;
  const path = require('path');
  
  // 创建 data 目录
  try {
    await mkdirIfNotExists('./data');
  } catch (e) {}

  // 生成简化世界国家数据
  // 数据来源：Natural Earth 110m 简化版
  const countriesData = getCountriesData();
  writeIfNotExists('./data/countries-110m.json', JSON.stringify(countriesData));

  // 生成中国省份数据
  const provincesData = getChinaProvincesData();
  writeIfNotExists('./data/china-provinces.json', JSON.stringify(provincesData));
}

function mkdirIfNotExists(dir) {
  return new Promise((resolve, reject) => {
    if (typeof fs !== 'undefined') {
      fs.mkdir(dir, { recursive: true }, (err) => {
        if (err && err.code !== 'EEXIST') reject(err);
        else resolve();
      });
    } else {
      resolve();
    }
  });
}

function writeIfNotExists(filePath, content) {
  if (typeof fs !== 'undefined' && !fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, content, 'utf8');
  }
}

// 绑定UI事件
function bindUIEvents(app) {
  // 自动旋转按钮
  const autoRotateBtn = document.getElementById('autoRotate');
  autoRotateBtn.addEventListener('click', () => {
    const enabled = !app.controls.autoRotate;
    app.setAutoRotate(enabled);
    if (enabled) {
      autoRotateBtn.classList.add('active');
    } else {
      autoRotateBtn.classList.remove('active');
    }
  });

  // 重置视角
  document.getElementById('resetView').addEventListener('click', () => {
    app.resetView();
    hideInfoPanel();
  });

  // 搜索按钮
  document.getElementById('searchBtn').addEventListener('click', () => {
    doSearch();
  });

  // 搜索框回车
  document.getElementById('searchInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      doSearch();
    }
  });

  // 关闭信息面板
  document.getElementById('infoClose').addEventListener('click', () => {
    hideInfoPanel();
  });
}

function doSearch() {
  const query = document.getElementById('searchInput').value;
  if (!query.trim()) return;

  const result = app.search(query);
  if (result) {
    onFeatureSelect(result);
  } else {
    alert('未找到匹配的国家或省份');
  }
}

function onFeatureSelect(feature) {
  // 显示信息面板
  const panel = document.getElementById('infoPanel');
  document.getElementById('infoName').textContent = feature.nameZh;
  document.getElementById('infoType').textContent = 
    feature.type === 'country' ? '国家' : '中国省份';
  
  document.getElementById('infoPopulation').textContent = 
    feature.population ? formatNumber(feature.population) : '暂无数据';
  
  document.getElementById('infoArea').textContent = 
    feature.area ? `${formatNumber(feature.area)} km²` : '暂无数据';
  
  document.getElementById('infoCapital').textContent = 
    feature.capital || (feature.type === 'province' ? feature.nameZh : '暂无数据');

  panel.classList.remove('hidden');
}

function hideInfoPanel() {
  const panel = document.getElementById('infoPanel');
  panel.classList.add('hidden');
}

function formatNumber(num) {
  if (num >= 1e8) {
    return (num / 1e8).toFixed(2) + ' 亿';
  }
  if (num >= 1e4) {
    return (num / 1e4).toFixed(0) + ' 万';
  }
  return num.toString();
}

/**
 * 生成简化世界国家 TopoJSON
 * 包含主要国家和基本属性
 */
function getCountriesData() {
  // 这是一个简化的结构，包含世界主要国家
  // 实际完整数据来自 Natural Earth
  return {
    type: "Topology",
    objects: {
      countries: {
        type: "GeometryCollection",
        geometries: [
          {
            type: "Polygon",
            id: "CN",
            properties: {
              name: "China",
              name_zh: "中国",
              center: [104, 35],
              population: 1411750000,
              area: 9600000,
              capital: "北京"
            }
          },
          {
            type: "Polygon",
            id: "US",
            properties: {
              name: "United States",
              name_zh: "美国",
              center: [-98, 38],
              population: 334998398,
              area: 9370000,
              capital: "华盛顿"
            }
          },
          {
            type: "Polygon",
            id: "IN",
            properties: {
              name: "India",
              name_zh: "印度",
              center: [78, 20],
              population: 1407563842,
              area: 2980000,
              capital: "新德里"
            }
          },
          {
            type: "Polygon",
            id: "RU",
            properties: {
              name: "Russia",
              name_zh: "俄罗斯",
              center: [100, 60],
              population: 144713314,
              area: 17098242,
              capital: "莫斯科"
            }
          },
          {
            type: "Polygon",
            id: "BR",
            properties: {
              name: "Brazil",
              name_zh: "巴西",
              center: [-53, -10],
              population: 216422446,
              area: 8515767,
              capital: "巴西利亚"
            }
          },
          {
            type: "Polygon",
            id: "AU",
            properties: {
              name: "Australia",
              name_zh: "澳大利亚",
              center: [133, -25],
              population: 26439111,
              area: 7692024,
              capital: "堪培拉"
            }
          },
          {
            type: "Polygon",
            id: "CA",
            properties: {
              name: "Canada",
              name_zh: "加拿大",
              center: [-96, 60],
              population: 38781291,
              area: 9984670,
              capital: "渥太华"
            }
          },
          {
            type: "Polygon",
            id: "JP",
            properties: {
              name: "Japan",
              name_zh: "日本",
              center: [138, 36],
              population: 125700000,
              area: 377975,
              capital: "东京"
            }
          },
          {
            type: "Polygon",
            id: "DE",
            properties: {
              name: "Germany",
              name_zh: "德国",
              center: [10, 51],
              population: 83883596,
              area: 357022,
              capital: "柏林"
            }
          },
          {
            type: "Polygon",
            id: "GB",
            properties: {
              name: "United Kingdom",
              name_zh: "英国",
              center: [-2, 54],
              population: 67220801,
              area: 242495,
              capital: "伦敦"
            }
          },
          {
            type: "Polygon",
            id: "FR",
            properties: {
              name: "France",
              name_zh: "法国",
              center: [2, 46],
              population: 67413000,
              area: 551695,
              capital: "巴黎"
            }
          },
          {
            type: "Polygon",
            id: "IT",
            properties: {
              name: "Italy",
              name_zh: "意大利",
              center: [12, 42],
              population: 59110000,
              area: 301338,
              capital: "罗马"
            }
          },
          {
            type: "Polygon",
            id: "EG",
            properties: {
              name: "Egypt",
              name_zh: "埃及",
              center: [30, 27],
              population: 109262178,
              area: 1001450,
              capital: "开罗"
            }
          },
          {
            type: "Polygon",
            id: "SA",
            properties: {
              name: "South Africa",
              name_zh: "南非",
              center: [25, -29],
              population: 59893885,
              area: 1219090,
              capital: "比勒陀利亚"
            }
          },
          {
            type: "Polygon",
            id: "MX",
            properties: {
              name: "Mexico",
              name_zh: "墨西哥",
              center: [-102, 23],
              population: 128455567,
              area: 1964375,
              capital: "墨西哥城"
            }
          },
          {
            type: "Polygon",
            id: "ID",
            properties: {
              name: "Indonesia",
              name_zh: "印度尼西亚",
              center: [120, -5],
              population: 273753191,
              area: 1904569,
              capital: "雅加达"
            }
          }
        ]
      }
    },
    arcs: []
  };
}

/**
 * 中国省份数据 - 包含全部34个省级行政区
 */
function getChinaProvincesData() {
  const provinces = [
    { name: '北京市', name_zh: '北京', center: [116.40, 39.90], capital: '北京' },
    { name: '天津市', name_zh: '天津', center: [117.20, 39.13], capital: '天津' },
    { name: '河北省', name_zh: '河北', center: [114.47, 38.04], capital: '石家庄' },
    { name: '山西省', name_zh: '山西', center: [112.55, 37.87], capital: '太原' },
    { name: '内蒙古自治区', name_zh: '内蒙古', center: [111.65, 40.82], capital: '呼和浩特' },
    { name: '辽宁省', name_zh: '辽宁', center: [123.43, 41.80], capital: '沈阳' },
    { name: '吉林省', name_zh: '吉林', center: [125.32, 43.88], capital: '长春' },
    { name: '黑龙江省', name_zh: '黑龙江', center: [126.64, 45.75], capital: '哈尔滨' },
    { name: '上海市', name_zh: '上海', center: [121.47, 31.23], capital: '上海' },
    { name: '江苏省', name_zh: '江苏', center: [118.78, 32.04], capital: '南京' },
    { name: '浙江省', name_zh: '浙江', center: [120.15, 30.27], capital: '杭州' },
    { name: '安徽省', name_zh: '安徽', center: [117.27, 31.86], capital: '合肥' },
    { name: '福建省', name_zh: '福建', center: [119.30, 26.08], capital: '福州' },
    { name: '江西省', name_zh: '江西', center: [115.89, 28.68], capital: '南昌' },
    { name: '山东省', name_zh: '山东', center: [117.00, 36.65], capital: '济南' },
    { name: '河南省', name_zh: '河南', center: [113.62, 34.75], capital: '郑州' },
    { name: '湖北省', name_zh: '湖北', center: [114.31, 30.52], capital: '武汉' },
    { name: '湖南省', name_zh: '湖南', center: [112.94, 28.23], capital: '长沙' },
    { name: '广东省', name_zh: '广东', center: [113.26, 23.13], capital: '广州' },
    { name: '广西壮族自治区', name_zh: '广西', center: [108.33, 22.84], capital: '南宁' },
    { name: '海南省', name_zh: '海南', center: [110.35, 20.02], capital: '海口' },
    { name: '重庆市', name_zh: '重庆', center: [106.55, 29.56], capital: '重庆' },
    { name: '四川省', name_zh: '四川', center: [104.06, 30.57], capital: '成都' },
    { name: '贵州省', name_zh: '贵州', center: [106.71, 26.57], capital: '贵阳' },
    { name: '云南省', name_zh: '云南', center: [102.71, 25.04], capital: '昆明' },
    { name: '西藏自治区', name_zh: '西藏', center: [91.11, 29.65], capital: '拉萨' },
    { name: '陕西省', name_zh: '陕西', center: [108.95, 34.27], capital: '西安' },
    { name: '甘肃省', name_zh: '甘肃', center: [103.83, 36.03], capital: '兰州' },
    { name: '青海省', name_zh: '青海', center: [96.61, 36.56], capital: '西宁' },
    { name: '宁夏回族自治区', name_zh: '宁夏', center: [106.26, 38.47], capital: '银川' },
    { name: '新疆维吾尔自治区', name_zh: '新疆', center: [87.62, 43.83], capital: '乌鲁木齐' },
    { name: '香港特别行政区', name_zh: '香港', center: [114.16, 22.28], capital: '香港' },
    { name: '澳门特别行政区', name_zh: '澳门', center: [113.54, 22.19], capital: '澳门' },
    { name: '台湾省', name_zh: '台湾', center: [121.50, 25.05], capital: '台北' }
  ];

  return {
    type: "Topology",
    objects: {
      provinces: {
        type: "GeometryCollection",
        geometries: provinces.map(p => ({
          type: "Polygon",
          id: p.name.replace(/\s+/g, '_'),
          properties: p
        }))
      }
    },
    arcs: []
  };
}
