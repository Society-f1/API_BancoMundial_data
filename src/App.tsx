import React, { useEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer,
  AreaChart,
  Area,
  ScatterChart,
  Scatter,
  ZAxis,
  ReferenceLine
} from 'recharts';
import { 
  Activity, 
  Users, 
  Globe2, 
  Loader2, 
  AlertCircle,
  Search,
  Table as TableIcon,
  ScatterChart as ScatterIcon,
  ChevronDown,
  X
} from 'lucide-react';
import { cn } from './lib/utils';

// --- Constants & Types ---

const INDICATORS = {
  INFLATION: { id: 'FP.CPI.TOTL.ZG', label: 'Inflación (Anual %)' },
  UNEMPLOYMENT: { id: 'SL.UEM.TOTL.ZS', label: 'Desempleo (% Fuerza Laboral Total)' }
};

interface Country {
  code: string;
  name: string;
  region?: string;
  color?: string;
}

interface DataPoint {
  date: string;
  value: number | null;
  countryCode: string;
}

interface ChartData {
  year: string;
  [key: string]: string | number | null;
}

interface CorrelationPoint {
  x: number;
  y: number;
  year: string;
  country: string;
}

const DEFAULT_COLORS = ['#3f83f8', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

// --- App Component ---

export default function App() {
  const [allCountries, setAllCountries] = useState<Country[]>([]);
  const [selectedCountries, setSelectedCountries] = useState<Country[]>([
    { code: 'USA', name: 'Estados Unidos', color: '#3f83f8' },
    { code: 'ESP', name: 'España', color: '#ef4444' },
    { code: 'ARG', name: 'Argentina', color: '#10b981' }
  ]);
  const [inflationData, setInflationData] = useState<DataPoint[]>([]);
  const [unemploymentData, setUnemploymentData] = useState<DataPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchingCountries, setFetchingCountries] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'inflation' | 'unemployment' | 'correlation' | 'table'>('inflation');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Fetch full country list on mount
  useEffect(() => {
    const fetchCountries = async () => {
      try {
        const response = await fetch('https://api.worldbank.org/v2/country?format=json&per_page=305');
        const data = await response.json();
        if (data && data[1]) {
          const filtered = data[1]
            .filter((c: any) => c.region && c.region.value !== 'Aggregates')
            .map((c: any) => ({
              code: c.id,
              name: c.name,
              region: c.region.value
            }))
            .sort((a: Country, b: Country) => a.name.localeCompare(b.name));
          setAllCountries(filtered);
        }
      } catch (err) {
        console.error('Failed to fetch countries:', err);
      } finally {
        setFetchingCountries(false);
      }
    };
    fetchCountries();
  }, []);

  const fetchData = async () => {
    if (selectedCountries.length === 0) {
      setInflationData([]);
      setUnemploymentData([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const yearRange = '2010:2024';
      const countryCodes = selectedCountries.map(c => c.code).join(';');
      
      const fetchIndicator = async (indicatorId: string) => {
        const url = `https://api.worldbank.org/v2/country/${countryCodes}/indicator/${indicatorId}?date=${yearRange}&format=json&per_page=500`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('API request failed');
        const data = await response.json();
        
        if (!data || !data[1]) return [];
        
        return data[1].map((item: any) => ({
          date: item.date,
          value: item.value,
          countryCode: item.countryiso3code
        }));
      };

      const [inflation, unemployment] = await Promise.all([
        fetchIndicator(INDICATORS.INFLATION.id),
        fetchIndicator(INDICATORS.UNEMPLOYMENT.id)
      ]);

      setInflationData(inflation);
      setUnemploymentData(unemployment);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while fetching data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCountries]);

  const processChartData = (data: DataPoint[]) => {
    const years = Array.from(new Set(data.map(d => d.date))).sort();
    return years.map(year => {
      const point: ChartData = { year };
      data.filter(d => d.date === year).forEach(d => {
        point[d.countryCode] = d.value !== null ? parseFloat(d.value.toFixed(2)) : null;
      });
      return point;
    });
  };

  const formattedInflation = useMemo(() => processChartData(inflationData), [inflationData]);
  const formattedUnemployment = useMemo(() => processChartData(unemploymentData), [unemploymentData]);

  const correlationData = useMemo(() => {
    const data: CorrelationPoint[] = [];
    selectedCountries.forEach(country => {
      const countryInf = inflationData.filter(d => d.countryCode === country.code);
      const countryUem = unemploymentData.filter(d => d.countryCode === country.code);
      
      countryInf.forEach(infPoint => {
        const uemPoint = countryUem.find(u => u.date === infPoint.date);
        if (infPoint.value !== null && uemPoint && uemPoint.value !== null) {
          data.push({
            x: infPoint.value,
            y: uemPoint.value,
            year: infPoint.date,
            country: country.name
          });
        }
      });
    });
    return data;
  }, [selectedCountries, inflationData, unemploymentData]);

  const toggleCountry = (country: Country) => {
    setSelectedCountries(prev => {
      const isSelected = prev.find(c => c.code === country.code);
      if (isSelected) {
        return prev.filter(c => c.code !== country.code);
      } else {
        if (prev.length >= 7) return prev;
        
        // Find a color that is not currently in use
        const usedColors = prev.map(c => c.color);
        const availableColor = DEFAULT_COLORS.find(color => !usedColors.includes(color)) || DEFAULT_COLORS[0];
        
        return [...prev, { ...country, color: availableColor }];
      }
    });
  };

  const filteredCountries = allCountries.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    c.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#020617] text-slate-200 font-sans flex flex-col md:flex-row overflow-hidden">
      
      <div className="md:hidden flex items-center justify-between p-4 bg-slate-900 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          <Globe2 className="w-5 h-5 text-blue-500" />
          <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">Intel Económica</span>
        </div>
        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 text-slate-400">
          {isSidebarOpen ? <X size={20} /> : <ChevronDown size={20} />}
        </button>
      </div>

      <aside className={cn(
        "w-full md:w-80 bg-slate-900 border-r border-slate-800 backdrop-blur-xl flex flex-col transition-all duration-300 shrink-0 z-50",
        isSidebarOpen ? "fixed inset-0 h-full md:relative md:h-auto overflow-y-auto" : "hidden md:flex h-full"
      )}>
        <div className="p-6 border-b border-slate-800 hidden md:block">
          <div className="flex items-center gap-3 mb-1">
            <div className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_#3b82f6]"></div>
            <h1 className="text-[10px] font-mono uppercase tracking-[0.3em] text-slate-500">Intel Global</h1>
          </div>
          <h2 className="text-xl tracking-tight text-white font-medium">Analítica Económica</h2>
        </div>

        <div className="p-4 space-y-4 flex-grow overflow-hidden flex flex-col">
          <div className="space-y-3">
            <h3 className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Entidades Activas</h3>
            <div className="flex flex-wrap gap-2">
              <AnimatePresence>
                {selectedCountries.map(c => (
                  <motion.div 
                    key={c.code}
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.8, opacity: 0 }}
                    className="flex items-center gap-2 px-2 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-[10px] font-mono text-slate-300"
                  >
                    <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c.color }} />
                    {c.code}
                    <button onClick={() => toggleCountry(c)} className="hover:text-white transition-colors cursor-pointer">
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
              {selectedCountries.length === 0 && (
                <div className="text-[10px] text-slate-600 font-mono italic">Sin países activos</div>
              )}
            </div>
          </div>

          <div className="relative group flex-grow flex flex-col overflow-hidden pt-4">
            <div className="absolute left-3 top-7 text-slate-500">
              <Search className="w-3.5 h-3.5" />
            </div>
            <input 
              type="text"
              placeholder="Buscar región o ISO..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-800/30 border border-slate-700/50 rounded-xl py-2 pl-9 pr-4 text-xs font-mono focus:outline-none focus:border-blue-500/50 transition-all text-slate-200 placeholder:text-slate-600"
            />
            
            <div className="mt-4 overflow-y-auto flex-grow space-y-0.5 pr-1 custom-scrollbar">
              {fetchingCountries ? (
                <div className="flex flex-col items-center justify-center py-20 gap-3">
                  <Loader2 className="w-6 h-6 text-slate-700 animate-spin" />
                  <span className="text-[9px] font-mono text-slate-600 uppercase">Obteniendo Registro...</span>
                </div>
              ) : (
                filteredCountries.map(c => {
                  const isSelected = selectedCountries.find(sc => sc.code === c.code);
                  return (
                    <button
                      key={c.code}
                      onClick={() => {
                        toggleCountry(c);
                        if (window.innerWidth < 768) setIsSidebarOpen(false);
                      }}
                      className={cn(
                        "w-full flex items-center justify-between p-2 rounded-lg transition-all group",
                        isSelected 
                          ? "bg-blue-500/10 border border-blue-500/20 text-blue-200" 
                          : "border border-transparent text-slate-500 hover:bg-slate-800/50 hover:text-slate-300"
                      )}
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <div className={cn(
                          "w-1.5 h-1.5 rounded-full shrink-0",
                          isSelected ? "bg-blue-400" : "bg-slate-700"
                        )} />
                        <span className="text-[11px] font-medium truncate uppercase tracking-tight">{c.name}</span>
                      </div>
                      <span className="text-[10px] font-mono opacity-30 group-hover:opacity-100">{c.code}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="p-6 bg-[#0f172a]/30 border-t border-slate-800 shrink-0">
          <div className="text-[10px] font-mono text-blue-500 uppercase mb-2 tracking-widest">Protección de Analítica</div>
          <p className="text-[9px] leading-relaxed text-slate-500 font-mono">
            Análisis de volatilidad cruzada limitado a 7 nodos para preservar la integridad de la señal.
          </p>
        </div>
      </aside>

      <main className="flex-grow flex flex-col p-4 md:p-8 h-screen overflow-y-auto bg-grid-pattern">
        <div className="max-w-6xl mx-auto w-full space-y-8 pb-12">
          
          <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-blue-500 font-mono text-[9px] uppercase tracking-[0.4em] mb-2">
                <Activity size={10} /> Flujo de Datos en Vivo
              </div>
              <h2 className="text-4xl font-light tracking-tighter text-white">
                Inteligencia de <span className="text-blue-500 font-bold italic tracking-normal">Mercado</span> <span className="text-slate-700 font-mono text-xl tracking-normal ml-2">v2.1</span>
              </h2>
              <div className="h-0.5 w-24 bg-blue-600 rounded-full mt-4"></div>
            </div>
            
            <div className="flex flex-wrap items-center gap-1 bg-slate-900 border border-slate-800 rounded-xl p-1 shadow-2xl backdrop-blur-md">
              <NavButton active={activeTab === 'inflation'} onClick={() => setActiveTab('inflation')} icon={<Activity size={14} />} label="Inflación" />
              <NavButton active={activeTab === 'unemployment'} onClick={() => setActiveTab('unemployment')} icon={<Users size={14} />} label="Empleo" />
              <NavButton active={activeTab === 'correlation'} onClick={() => setActiveTab('correlation')} icon={<ScatterIcon size={14} />} label="Correlación" />
              <NavButton active={activeTab === 'table'} onClick={() => setActiveTab('table')} icon={<TableIcon size={14} />} label="Libro Mayor" />
            </div>
          </header>

          <div className="flex flex-col gap-8 min-h-[550px]">
            <AnimatePresence mode="wait">
              {loading && selectedCountries.length > 0 ? (
                <motion.div 
                  key="loading"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.05 }}
                  className="flex-grow flex flex-col items-center justify-center gap-6 bg-slate-900/40 border border-slate-800 rounded-[2.5rem] backdrop-blur-xl"
                >
                  <div className="relative">
                    <div className="absolute inset-0 bg-blue-500/20 blur-2xl rounded-full"></div>
                    <Loader2 className="w-12 h-12 text-blue-500 animate-spin relative z-10" />
                  </div>
                  <div className="text-center">
                    <p className="text-slate-300 font-mono text-[11px] uppercase tracking-[0.3em]">Sincronizando con WB_Core</p>
                    <p className="text-slate-600 font-mono text-[9px] mt-1 italic">Estableciendo conexión de socket segura...</p>
                  </div>
                </motion.div>
              ) : error ? (
                <motion.div 
                  key="error"
                  className="flex-grow flex flex-col items-center justify-center gap-6 bg-rose-950/10 border border-rose-900/30 rounded-[2.5rem]"
                >
                  <div className="w-16 h-16 bg-rose-500/10 rounded-full flex items-center justify-center border border-rose-500/20">
                    <AlertCircle className="w-8 h-8 text-rose-500 shrink-0" />
                  </div>
                  <div className="text-center">
                    <h4 className="text-lg font-medium text-white tracking-tight">Señal Interceptada</h4>
                    <p className="text-slate-500 text-[10px] font-mono mt-2 uppercase tracking-wide px-4">{error}</p>
                  </div>
                  <button onClick={fetchData} className="px-8 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-full transition-all text-[10px] font-mono uppercase tracking-widest shadow-lg shadow-rose-900/20">Reiniciar_Nodos</button>
                </motion.div>
              ) : selectedCountries.length === 0 ? (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex-grow flex flex-col items-center justify-center gap-8 py-20 bg-slate-900/20 border border-slate-800 border-dashed rounded-[2.5rem]"
                >
                  <div className="relative">
                    <Globe2 className="w-16 h-16 text-slate-800" />
                    <div className="absolute -top-1 -right-1 w-4 h-4 bg-slate-800 rounded-full border-4 border-[#020617] animate-pulse"></div>
                  </div>
                  <div className="text-center space-y-3">
                    <h4 className="text-2xl font-light text-slate-500 tracking-tighter italic saturate-50">Seleccione la región de destino en el registro</h4>
                    <p className="text-slate-700 font-mono text-[9px] tracking-[0.4em] uppercase">Datos de vector nulos detectados</p>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex-grow flex flex-col gap-6"
                >
                  {(activeTab === 'inflation' || activeTab === 'unemployment') && (
                    <ChartPanel 
                      title={activeTab === 'inflation' ? 'Índice de Inflación' : 'Índice de Empleo'}
                      subTitle={activeTab === 'inflation' ? 'Tendencias del Índice de Precios al Consumidor' : 'Estado de la Fuerza Laboral Disponible'}
                      data={activeTab === 'inflation' ? formattedInflation : formattedUnemployment}
                      countries={selectedCountries}
                    />
                  )}

                  {activeTab === 'correlation' && (
                    <CorrelationPanel data={correlationData} selectedCountries={selectedCountries} />
                  )}

                  {activeTab === 'table' && (
                    <DataGridPanel 
                      inflationData={inflationData} 
                      unemploymentData={unemploymentData} 
                      selectedCountries={selectedCountries} 
                    />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <footer className="pt-8 border-t border-slate-800/60 flex flex-col md:flex-row items-center justify-between text-[9px] font-mono text-slate-600 uppercase tracking-[0.3em] gap-6">
            <div className="flex flex-wrap justify-center gap-10">
              <div className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_#10b981]"></span> Nodo: Saludable</div>
              <div className="flex items-center gap-2">Protocolo: WB_REST_V2</div>
              <div className="flex items-center gap-2">Entropía: 0.24</div>
            </div>
            <div className="text-slate-500 bg-slate-900 border border-slate-800 px-4 py-1.5 rounded-full">
              Región: Alcance_Global_10
            </div>
          </footer>
        </div>
      </main>
      
      {/* Background Decor */}
      <div className="fixed inset-0 pointer-events-none z-[-1] opacity-20">
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-600/10 blur-[120px] rounded-full translate-x-1/2 -translate-y-1/2"></div>
        <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-rose-600/5 blur-[150px] rounded-full -translate-x-1/2 translate-y-1/2"></div>
      </div>
    </div>
  );
}

// --- Sub-components ---

function NavButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 px-6 py-2.5 rounded-xl font-mono text-[10px] uppercase tracking-widest transition-all duration-300",
        active 
          ? "bg-blue-600 text-white shadow-[0_4px_20px_rgba(37,99,235,0.4)] border border-blue-500/30 font-bold scale-105" 
          : "text-slate-500 hover:text-slate-300 hover:bg-slate-800/40"
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function ChartPanel({ title, subTitle, data, countries }: { title: string, subTitle: string, data: any[], countries: Country[] }) {
  return (
    <section className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] p-8 relative overflow-hidden backdrop-blur-md flex-grow flex flex-col">
      <div className="flex flex-col md:flex-row items-center justify-between mb-10 gap-4">
        <div>
          <h4 className="text-xl font-light text-slate-100 tracking-tight">{title}</h4>
          <p className="text-[10px] text-slate-600 font-mono tracking-widest uppercase mt-1">{subTitle}</p>
        </div>
        <div className="flex gap-4">
          <MetricBadge label="Fuente" value="WB_API" />
          <MetricBadge label="Periodo" value="2010—2024" />
        </div>
      </div>

      <div className="w-full h-[400px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              {countries.map(c => (
                <linearGradient key={`grad-${c.code}`} id={`color-${c.code}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={c.color} stopOpacity={0.3}/>
                  <stop offset="95%" stopColor={c.color} stopOpacity={0}/>
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="5 5" vertical={false} stroke="#1e293b" opacity={0.3} />
            <XAxis 
              dataKey="year" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#334155', fontSize: 10, fontFamily: 'monospace' }}
              dy={15}
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#334155', fontSize: 10, fontFamily: 'monospace' }}
              tickFormatter={(val) => `${val}%`}
            />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: 'rgba(15, 23, 42, 0.9)', 
                border: '1px solid rgba(30, 41, 59, 1)', 
                borderRadius: '16px',
                backdropFilter: 'blur(10px)',
                color: '#f8fafc',
                fontSize: '11px',
                fontFamily: 'monospace',
                boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.5)'
              }}
              itemStyle={{ padding: '2px 0' }}
            />
            {countries.map(c => (
              <Area
                key={c.code}
                type="monotone"
                dataKey={c.code}
                name={c.name}
                stroke={c.color}
                strokeWidth={3}
                fillOpacity={1}
                fill={`url(#color-${c.code})`}
                animationDuration={1500}
                activeDot={{ r: 4, strokeWidth: 0, fill: '#fff' }}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function CorrelationPanel({ data, selectedCountries }: { data: CorrelationPoint[], selectedCountries: Country[] }) {
  const stats = useMemo(() => {
    if (data.length < 2) return null;

    const n = data.length;
    const sumX = data.reduce((acc, d) => acc + d.x, 0);
    const sumY = data.reduce((acc, d) => acc + d.y, 0);
    const sumXY = data.reduce((acc, d) => acc + (d.x * d.y), 0);
    const sumX2 = data.reduce((acc, d) => acc + (d.x * d.x), 0);
    const sumY2 = data.reduce((acc, d) => acc + (d.y * d.y), 0);

    const numerator = (n * sumXY) - (sumX * sumY);
    const denominator = Math.sqrt(((n * sumX2) - (sumX * sumX)) * ((n * sumY2) - (sumY * sumY)));
    
    const r = denominator === 0 ? 0 : numerator / denominator;
    const meanX = sumX / n;
    const meanY = sumY / n;

    let strength = "Negligible";
    let color = "text-slate-500";
    const absR = Math.abs(r);

    if (absR > 0.7) { strength = "Fuerte"; color = "text-rose-500"; }
    else if (absR > 0.4) { strength = "Moderada"; color = "text-amber-500"; }
    else if (absR > 0.2) { strength = "Baja"; color = "text-blue-500"; }
    else { strength = "Insignificante"; color = "text-slate-500"; }

    return { r, meanX, meanY, strength, color };
  }, [data]);

  return (
    <section className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] p-8 backdrop-blur-md flex-grow flex flex-col">
      <div className="flex flex-col md:flex-row items-center justify-between mb-10 gap-4">
        <div>
          <h4 className="text-xl font-light text-slate-100 tracking-tight">Lógica Relacional</h4>
          <p className="text-[10px] text-slate-600 font-mono tracking-widest uppercase mt-1">Inflación (X) vs Desempleo (Y)</p>
        </div>
        <div className="flex gap-4">
          <MetricBadge label="Tamaño de Muestra" value={`${data.length} pts`} />
          <MetricBadge label="Coef (r)" value={stats?.r.toFixed(3) ?? '0.000'} />
        </div>
      </div>

      <div className="w-full h-[450px]">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 20, right: 30, bottom: 20, left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} horizontal={false} />
            <XAxis 
              type="number" 
              dataKey="x" 
              name="Inflación" 
              unit="%" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#334155', fontSize: 10, fontFamily: 'monospace' }} 
              label={{ value: 'Inflación (%)', position: 'bottom', fill: '#475569', fontSize: 9, offset: 0, fontFamily: 'monospace', tracking: 2 }}
              domain={['auto', 'auto']}
            />
            <YAxis 
              type="number" 
              dataKey="y" 
              name="Desempleo" 
              unit="%" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#334155', fontSize: 10, fontFamily: 'monospace' }}
              label={{ value: 'Desempleo (%)', angle: -90, position: 'left', fill: '#475569', fontSize: 9, fontFamily: 'monospace', offset: 10 }}
              domain={['auto', 'auto']}
            />
            {stats && (
              <>
                <ReferenceLine x={stats.meanX} stroke="#3b82f6" strokeDasharray="5 5" label={{ position: 'top', value: 'Prom Inf', fill: '#3b82f6', fontSize: 9, fontFamily: 'monospace' }} />
                <ReferenceLine y={stats.meanY} stroke="#f59e0b" strokeDasharray="5 5" label={{ position: 'right', value: 'Prom Des', fill: '#f59e0b', fontSize: 9, fontFamily: 'monospace' }} />
              </>
            )}
            <ZAxis type="number" dataKey="year" name="Year" range={[100, 300]} />
            <Tooltip 
              cursor={{ strokeDasharray: '4 4', stroke: '#334155' }} 
              contentStyle={{ 
                backgroundColor: 'rgba(15, 23, 42, 0.95)', 
                border: '1px solid #1e293b', 
                borderRadius: '16px',
                color: '#f1f5f9',
                fontSize: '10px',
                fontFamily: 'monospace'
              }}
            />
            <Legend verticalAlign="top" align="right" height={36} iconType="circle" wrapperStyle={{ fontSize: '10px', fontFamily: 'monospace', paddingBottom: '30px' }} />
            {selectedCountries.map(c => (
              <Scatter 
                key={c.code} 
                name={c.name} 
                data={data.filter(d => d.country === c.name)} 
                fill={c.color}
                opacity={0.8}
                shape="circle"
              />
            ))}
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-8 p-6 bg-slate-950/40 border border-slate-800 rounded-3xl backdrop-blur-xl">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          <div className="space-y-1">
            <h5 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Control de Fuerza</h5>
            <div className={cn("text-2xl font-bold tracking-tight", stats?.color)}>
              Correlación {stats?.strength}
            </div>
          </div>
          <div className="col-span-2">
            <h5 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-2">Vector Interpretativo</h5>
            <p className="text-xs text-slate-400 leading-relaxed font-light">
              {stats && Math.abs(stats.r) < 0.2 ? 
                "La correlación débil sugiere que la inflación y el desempleo en estas regiones se están moviendo de forma independiente, potencialmente desacoplados por intervenciones de los bancos centrales o cambios estructurales." :
                stats && stats.r < 0 ? 
                "La correlación negativa sigue la predicción de la Curva de Phillips: a medida que aumenta la inflación, disminuye el desempleo (y viceversa). Esto sugiere un patrón cíclico estándar." :
                "La correlación positiva sugiere condiciones económicas inusuales (como estanflación) donde tanto la inflación como el desempleo aumentan simultáneamente, lo que indica una grave ineficiencia estructural."
              }
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function DataGridPanel({ inflationData, unemploymentData, selectedCountries }: { inflationData: DataPoint[], unemploymentData: DataPoint[], selectedCountries: Country[] }) {
  const tableData = useMemo(() => {
    const rows: { year: string, country: string, inflation: number | null, unemployment: number | null }[] = [];
    const years = Array.from(new Set(inflationData.map(d => d.date))).sort((a,b) => b.localeCompare(a));
    
    years.forEach(year => {
      selectedCountries.forEach(country => {
        const inf = inflationData.find(d => d.date === year && d.countryCode === country.code);
        const uem = unemploymentData.find(d => d.date === year && d.countryCode === country.code);
        if (inf || uem) {
          rows.push({
            year,
            country: country.name,
            inflation: inf?.value ?? null,
            unemployment: uem?.value ?? null
          });
        }
      });
    });
    return rows;
  }, [inflationData, unemploymentData, selectedCountries]);

  return (
    <section className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] overflow-hidden backdrop-blur-md flex flex-col flex-grow">
      <div className="p-8 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h4 className="text-xl font-light text-slate-100 tracking-tight">Libro Mayor Central</h4>
          <p className="text-[10px] text-slate-600 font-mono tracking-widest uppercase mt-1">Historial de Transacciones / Métricas Históricas</p>
        </div>
        <div className="text-[10px] font-mono text-slate-600">FILAS_TOTALES: {tableData.length}</div>
      </div>
      <div className="overflow-x-auto flex-grow custom-scrollbar">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-slate-900/95 backdrop-blur-md z-10">
            <tr className="text-[10px] font-mono text-slate-500 uppercase tracking-widest border-b border-slate-800">
              <th className="px-8 py-5 font-medium">Nodo_Año</th>
              <th className="px-8 py-5 font-medium">Entidad_Destino</th>
              <th className="px-8 py-5 text-right font-medium">Inflación_%</th>
              <th className="px-8 py-5 text-right font-medium">Empleo_%</th>
            </tr>
          </thead>
          <tbody className="text-[11px] text-slate-400 divide-y divide-slate-800/40">
            {tableData.map((row, idx) => (
              <motion.tr 
                key={`${row.year}-${row.country}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: idx * 0.005 }}
                className="hover:bg-blue-500/5 transition-all group"
              >
                <td className="px-8 py-4 font-mono text-slate-600 group-hover:text-slate-400">{row.year}</td>
                <td className="px-8 py-4 font-medium text-slate-200 uppercase tracking-tight">{row.country}</td>
                <td className={cn(
                  "px-8 py-4 text-right font-mono",
                  row.inflation && row.inflation > 10 ? "text-rose-500" : "text-blue-400"
                )}>
                  {row.inflation !== null ? row.inflation.toFixed(2) : '—'}
                </td>
                <td className="px-8 py-4 text-right font-mono text-emerald-500">
                  {row.unemployment !== null ? row.unemployment.toFixed(2) : '—'}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MetricBadge({ label, value }: { label: string, value: string }) {
  return (
    <div className="flex flex-col items-end">
      <span className="text-[9px] uppercase font-mono text-slate-600 tracking-wider">{label}</span>
      <span className="text-xs font-mono font-bold text-slate-300">{value}</span>
    </div>
  );
}
