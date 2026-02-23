import { useState, useEffect, useRef, ChangeEvent, KeyboardEvent } from 'react';
import { Search, Upload, RotateCcw, Info, CheckCircle, AlertCircle, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ERPData {
  LOCATION: string;
  ERP_NO: string;
  NAME?: string;
  ERP_SPEC?: string;
  LABEL_SPEC?: string;
  Maker?: string;
  moq?: number;
  [key: string]: any;
}

type DataStatus = 'default' | 'uploaded';

interface Filter {
  id: string;
  column: string;
  value: string;
}

export default function App() {
  const [data, setData] = useState<ERPData[]>([]);
  const [filteredData, setFilteredData] = useState<ERPData[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchColumn, setSearchColumn] = useState<string>('all');
  const [filters, setFilters] = useState<Filter[]>([]);
  const [status, setStatus] = useState<DataStatus>('default');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [selectedRow, setSelectedRow] = useState<ERPData | null>(null);
  const [keepData, setKeepData] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load initial settings
  useEffect(() => {
    const savedKeepData = localStorage.getItem('erp_keep_data') === 'true';
    setKeepData(savedKeepData);
    
    if (savedKeepData) {
      const savedData = localStorage.getItem('erp_uploaded_data');
      if (savedData) {
        try {
          const parsed = JSON.parse(savedData);
          setData(parsed);
          setFilteredData(parsed);
          setStatus('uploaded');
          return;
        } catch (e) {
          console.error('Failed to load saved data', e);
        }
      }
    }
    loadDefaultData();
  }, []);

  // Handle "Keep Uploaded Data" toggle
  useEffect(() => {
    localStorage.setItem('erp_keep_data', String(keepData));
    if (!keepData) {
      localStorage.removeItem('erp_uploaded_data');
    } else if (status === 'uploaded') {
      localStorage.setItem('erp_uploaded_data', JSON.stringify(data));
    }
  }, [keepData, data, status]);

  const loadDefaultData = async () => {
    try {
      const response = await fetch('/data/default.json');
      if (!response.ok) throw new Error('Failed to fetch default data');
      const json = await response.json();
      setData(json);
      setFilteredData(json);
      setStatus('default');
      showBanner('success', '기본 데이터 사용중');
    } catch (error) {
      showBanner('error', '기본 데이터를 불러오는데 실패했습니다.');
    }
  };

  const showBanner = (type: 'success' | 'error', message: string) => {
    setBanner({ type, message });
    setTimeout(() => setBanner(null), 3000);
  };

  // Debounced Search & Multi-Filter Logic
  useEffect(() => {
    const timer = setTimeout(() => {
      const q = searchTerm.trim().toLowerCase();
      
      let result = [...data];

      // Apply active filters (AND logic)
      if (filters.length > 0) {
        result = result.filter(row => {
          return filters.every(filter => {
            if (filter.column === 'all') {
              return (
                (row.LOCATION ?? '').toLowerCase().includes(filter.value.toLowerCase()) ||
                (row.ERP_NO ?? '').toLowerCase().includes(filter.value.toLowerCase()) ||
                (row.NAME ?? '').toLowerCase().includes(filter.value.toLowerCase()) ||
                (row.ERP_SPEC ?? '').toLowerCase().includes(filter.value.toLowerCase()) ||
                (row.LABEL_SPEC ?? '').toLowerCase().includes(filter.value.toLowerCase()) ||
                (row.Maker ?? '').toLowerCase().includes(filter.value.toLowerCase())
              );
            } else {
              const val = row[filter.column];
              return (val ? String(val) : '').toLowerCase().includes(filter.value.toLowerCase());
            }
          });
        });
      }

      // Apply current search term (as an additional filter if present)
      if (q) {
        result = result.filter((row) => {
          if (searchColumn !== 'all') {
            const value = row[searchColumn];
            return (value ? String(value) : '').toLowerCase().includes(q);
          }

          return (
            (row.LOCATION ?? '').toLowerCase().includes(q) ||
            (row.ERP_NO ?? '').toLowerCase().includes(q) ||
            (row.NAME ?? '').toLowerCase().includes(q) ||
            (row.ERP_SPEC ?? '').toLowerCase().includes(q) ||
            (row.LABEL_SPEC ?? '').toLowerCase().includes(q) ||
            (row.Maker ?? '').toLowerCase().includes(q)
          );
        });
      }

      setFilteredData(result);
    }, 200);

    return () => clearTimeout(timer);
  }, [searchTerm, searchColumn, filters, data]);

  const addFilter = () => {
    const val = searchTerm.trim();
    if (!val) return;
    
    const newFilter: Filter = {
      id: Math.random().toString(36).substr(2, 9),
      column: searchColumn,
      value: val
    };
    
    setFilters([...filters, newFilter]);
    setSearchTerm('');
  };

  const removeFilter = (id: string) => {
    setFilters(filters.filter(f => f.id !== id));
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      addFilter();
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        
        // Validation
        if (!Array.isArray(json)) {
          throw new Error('JSON 형식이 배열이 아닙니다.');
        }

        const validatedData = json.map((item: any, index: number) => {
          if (!item.LOCATION || !item.ERP_NO) {
            throw new Error(`행 ${index + 1}: LOCATION과 ERP_NO는 필수입니다.`);
          }
          return {
            LOCATION: String(item.LOCATION),
            ERP_NO: String(item.ERP_NO),
            NAME: item.NAME ? String(item.NAME) : '',
            ERP_SPEC: item.ERP_SPEC ? String(item.ERP_SPEC) : '',
            LABEL_SPEC: item.LABEL_SPEC ? String(item.LABEL_SPEC) : '',
            Maker: item.Maker ? String(item.Maker) : '',
            moq: typeof item.moq === 'number' ? item.moq : 0,
            ...item // Keep other fields for detail view
          };
        });

        setData(validatedData);
        setFilteredData(validatedData);
        setStatus('uploaded');
        if (keepData) {
          localStorage.setItem('erp_uploaded_data', JSON.stringify(validatedData));
        }
        showBanner('success', 'JSON 데이터 업로드 성공');
      } catch (error: any) {
        showBanner('error', error.message || 'JSON 파싱 실패');
      }
    };
    reader.readAsText(file);
    // Reset input
    e.target.value = '';
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 font-sans p-4 md:p-8">
      {/* Banner */}
      <AnimatePresence>
        {banner && (
          <motion.div
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-lg flex items-center gap-2 ${
              banner.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'
            }`}
          >
            {banner.type === 'success' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
            <span className="font-medium">{banner.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-stone-900">ERP Data Viewer</h1>
            <div className="flex items-center gap-2 mt-1">
              <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                status === 'default' ? 'bg-stone-200 text-stone-600' : 'bg-indigo-100 text-indigo-600'
              }`}>
                {status === 'default' ? '기본 데이터 사용중' : '업로드 데이터 사용중'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:gap-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-stone-900 text-white px-4 py-3 md:py-2 rounded-xl md:rounded-lg hover:bg-stone-800 active:scale-95 transition-all shadow-sm"
            >
              <Upload size={18} />
              <span className="font-medium">JSON 업로드</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".json"
              className="hidden"
            />
            <button
              onClick={loadDefaultData}
              className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white border border-stone-200 text-stone-700 px-4 py-3 md:py-2 rounded-xl md:rounded-lg hover:bg-stone-50 active:scale-95 transition-all shadow-sm"
            >
              <RotateCcw size={18} />
              <span className="font-medium">초기화</span>
            </button>
            
            <div className="w-full md:w-auto flex items-center justify-between md:justify-start gap-2 px-1 md:ml-2">
              <span className="text-sm font-medium text-stone-600 md:hidden">데이터 유지</span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  className="sr-only peer" 
                  checked={keepData}
                  onChange={(e) => setKeepData(e.target.checked)}
                />
                <div className="w-11 h-6 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                <span className="ml-3 text-sm font-medium text-stone-600 hidden md:inline">업로드 데이터 유지</span>
              </label>
            </div>
          </div>
        </header>

        {/* Search */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="md:w-48">
            <select
              value={searchColumn}
              onChange={(e) => setSearchColumn(e.target.value)}
              className="block w-full h-full px-4 py-3 md:py-0 border border-stone-200 rounded-2xl bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-base md:text-sm appearance-none cursor-pointer"
              style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%23a8a29e' stroke-width='2'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 1rem center', backgroundSize: '1.2em' }}
            >
              <option value="all">전체 검색</option>
              <option value="LOCATION">LOCATION</option>
              <option value="ERP_NO">ERP_NO</option>
              <option value="NAME">NAME</option>
              <option value="ERP_SPEC">ERP_SPEC</option>
              <option value="LABEL_SPEC">LABEL_SPEC</option>
              <option value="Maker">Maker</option>
            </select>
          </div>
          <div className="relative group flex-1">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search size={18} className="text-stone-400 group-focus-within:text-indigo-500 transition-colors" />
            </div>
            <input
              type="text"
              placeholder={searchColumn === 'all' ? "검색 후 Enter로 필터 추가..." : `${searchColumn} 필드에서 검색...`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleKeyDown}
              className="block w-full pl-11 pr-12 py-4 border border-stone-200 rounded-2xl bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-base md:text-sm"
            />
            <div className="absolute inset-y-0 right-0 pr-2 flex items-center gap-1">
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="p-2 text-stone-400 hover:text-stone-600 active:scale-90 transition-all"
                >
                  <X size={18} />
                </button>
              )}
              <button
                onClick={addFilter}
                className="p-2 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-100 active:scale-95 transition-all mr-1"
                title="필터 추가"
              >
                <Upload size={16} className="rotate-90" />
              </button>
            </div>
          </div>
        </div>

        {/* Active Filters Chips */}
        <AnimatePresence>
          {filters.length > 0 && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="flex flex-wrap gap-2 overflow-hidden"
            >
              {filters.map((filter) => (
                <motion.div
                  layout
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.8, opacity: 0 }}
                  key={filter.id}
                  className="flex items-center gap-1.5 bg-indigo-600 text-white px-3 py-1.5 rounded-full text-xs font-medium shadow-sm"
                >
                  <span className="opacity-70">{filter.column === 'all' ? '전체' : filter.column}:</span>
                  <span>{filter.value}</span>
                  <button
                    onClick={() => removeFilter(filter.id)}
                    className="hover:bg-white/20 rounded-full p-0.5 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </motion.div>
              ))}
              <button
                onClick={() => setFilters([])}
                className="text-xs font-bold text-stone-400 hover:text-stone-600 px-2 py-1.5 transition-colors"
              >
                모두 지우기
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Table/Card Area */}
        <div className="bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden">
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200">
                  <th className="px-4 py-3 text-xs font-bold text-stone-500 uppercase tracking-wider">LOCATION</th>
                  <th className="px-4 py-3 text-xs font-bold text-stone-500 uppercase tracking-wider">ERP_NO</th>
                  <th className="px-4 py-3 text-xs font-bold text-stone-500 uppercase tracking-wider">NAME</th>
                  <th className="px-4 py-3 text-xs font-bold text-stone-500 uppercase tracking-wider">ERP_SPEC</th>
                  <th className="px-4 py-3 text-xs font-bold text-stone-500 uppercase tracking-wider">Maker</th>
                  <th className="px-4 py-3 text-xs font-bold text-stone-500 uppercase tracking-wider">moq</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredData.length > 0 ? (
                  filteredData.map((row, idx) => (
                    <tr
                      key={idx}
                      onClick={() => setSelectedRow(row)}
                      className="hover:bg-indigo-50/50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-4 text-sm font-medium text-stone-900 whitespace-nowrap">{row.LOCATION}</td>
                      <td className="px-4 py-4 text-sm text-stone-600 whitespace-nowrap font-mono">{row.ERP_NO}</td>
                      <td className="px-4 py-4 text-sm text-stone-600 min-w-[200px]">{row.NAME}</td>
                      <td className="px-4 py-4 text-sm text-stone-600 whitespace-nowrap">{row.ERP_SPEC}</td>
                      <td className="px-4 py-4 text-sm text-stone-600 whitespace-nowrap">{row.Maker}</td>
                      <td className="px-4 py-4 text-sm text-stone-600 whitespace-nowrap">{row.moq?.toLocaleString()}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-stone-400">
                      검색 결과가 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Card View */}
          <div className="md:hidden divide-y divide-stone-100">
            {filteredData.length > 0 ? (
              filteredData.map((row, idx) => (
                <div
                  key={idx}
                  onClick={() => setSelectedRow(row)}
                  className="p-4 active:bg-stone-100 cursor-pointer transition-colors space-y-2"
                >
                  <div className="flex justify-between items-start">
                    <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded uppercase tracking-wider">
                      {row.LOCATION}
                    </span>
                    <span className="text-xs font-mono text-stone-400">{row.ERP_NO}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-stone-900 leading-tight">
                    {row.NAME || 'No Name'}
                  </h3>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-stone-400">SPEC:</span>
                      <span>{row.ERP_SPEC || '-'}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-stone-400">Maker:</span>
                      <span>{row.Maker || '-'}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-stone-400">MOQ:</span>
                      <span>{row.moq?.toLocaleString() || '0'}</span>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="px-4 py-12 text-center text-stone-400">
                검색 결과가 없습니다.
              </div>
            )}
          </div>
        </div>

        {/* Detail Panel */}
        <AnimatePresence>
          {selectedRow && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/20 backdrop-blur-sm"
              onClick={() => setSelectedRow(null)}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between bg-stone-50">
                  <div className="flex items-center gap-2">
                    <Info size={20} className="text-indigo-600" />
                    <h2 className="text-lg font-bold text-stone-900">상세 정보</h2>
                  </div>
                  <button
                    onClick={() => setSelectedRow(null)}
                    className="p-1 hover:bg-stone-200 rounded-full transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>
                <div className="p-5 space-y-4 max-h-[60vh] md:max-h-[70vh] overflow-y-auto">
                  {Object.entries(selectedRow).map(([key, value]) => (
                    <div key={key} className="flex flex-col border-b border-stone-50 pb-3 last:border-0">
                      <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest mb-1">{key}</span>
                      <span className="text-sm md:text-base text-stone-800 break-words font-medium">
                        {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="px-6 py-4 bg-stone-50 text-right">
                  <button
                    onClick={() => setSelectedRow(null)}
                    className="px-6 py-2 bg-stone-900 text-white rounded-lg font-medium hover:bg-stone-800 transition-colors"
                  >
                    닫기
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
