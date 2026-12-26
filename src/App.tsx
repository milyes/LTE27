/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  Signal, 
  Activity, 
  Cpu, 
  Radio, 
  Zap, 
  BarChart3, 
  Info, 
  Settings, 
  Bell,
  BellOff,
  Wifi,
  Database,
  Globe,
  ArrowUpRight,
  ArrowDownRight,
  MapPin,
  Compass,
  Layers,
  Navigation,
  Search,
  X,
  User,
  Smartphone,
  History,
  ShieldCheck,
  Download,
  AlertTriangle,
  Sliders,
  Clock,
  Timer,
  Trash2,
  Server,
  Link,
  Plus,
  ChevronDown,
  Filter,
  Shield,
  Camera,
  Mic,
  Video,
  Circle as CircleIcon,
  StopCircle,
  Play,
  Square,
  RefreshCw,
  Terminal,
  Skull,
  ZapOff,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Scan
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Toaster, toast } from 'sonner';
import { MapContainer, TileLayer, Marker, Popup, useMap, Circle, LayersControl, LayerGroup } from 'react-leaflet';
import L from 'leaflet';
import { SupportChat } from './components/SupportChat';

// Fix for default Leaflet icon issue in React
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

// Types pour les KPIs LTE
interface LTEStats {
  band: string;
  bandwidth: string;
  throughput_dl: number;
  throughput_ul: number;
  lat: number;
  lon: number;
  sector_id: string;
  eci: string; // E-UTRAN Cell Identifier
  ca_active: boolean; // Carrier Aggregation Active
  ca_config: string; // CA Configuration (e.g., 20+10)
  bler: number; // Block Error Rate (%)
  district?: string;
}

interface ThresholdConfig {
  minThroughputDl: number;
  maxBler: number;
}

interface SiteOverride {
  sectorId: string;
  thresholds: Partial<ThresholdConfig>;
}

interface DataSource {
  id: string;
  name: string;
  type: 'SQL' | 'REST' | 'SNMP' | 'KAFKA';
  endpoint: string;
  refreshInterval: number; // seconds
  status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR';
  lastSync?: string;
}

const MOCK_SITES: LTEStats[] = [
  {
    band: 'B3 (1800 MHz)',
    bandwidth: '20 MHz',
    throughput_dl: 124.5,
    throughput_ul: 32.8,
    lat: 48.8584,
    lon: 2.2945,
    sector_id: "PAR-EIF-03",
    eci: "20810-12894-03",
    ca_active: true,
    ca_config: "20+10+10",
    bler: 0.5,
    district: "7th Arr."
  },
  {
    band: 'B1 (2100 MHz)',
    bandwidth: '15 MHz',
    throughput_dl: 95.2,
    throughput_ul: 24.1,
    lat: 48.8738,
    lon: 2.2950,
    sector_id: "PAR-ARC-01",
    eci: "20810-14502-01",
    ca_active: false,
    ca_config: "N/A",
    bler: 1.2,
    district: "8th Arr."
  },
  {
    band: 'B20 (800 MHz)',
    bandwidth: '10 MHz',
    throughput_dl: 142.8,
    throughput_ul: 41.5,
    lat: 48.8606,
    lon: 2.3376,
    sector_id: "PAR-LOU-02",
    eci: "20810-11045-02",
    ca_active: true,
    ca_config: "20+20",
    bler: 0.1,
    district: "1st Arr."
  },
  {
    band: 'B4 (1700/2100 MHz)',
    bandwidth: '20 MHz',
    throughput_dl: 115.4,
    throughput_ul: 28.2,
    lat: 45.4215,
    lon: -75.6972,
    sector_id: "CAN-OTT-01",
    eci: "30249-10567-01",
    ca_active: true,
    ca_config: "20+10",
    bler: 0.4,
    district: "Ottawa Central"
  }
];

export default function App() {
  const [stats, setStats] = useState<LTEStats>(MOCK_SITES[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [selectedBand, setSelectedBand] = useState<string>('All Bands');
  const [selectedBandwidth, setSelectedBandwidth] = useState<string>('All Bandwidths');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('All Districts');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  
  const bands = ['All Bands', ...new Set(MOCK_SITES.map(s => s.band))];
  const bandwidths = ['All Bandwidths', ...new Set(MOCK_SITES.map(s => s.bandwidth))];
  const districts = ['All Districts', ...new Set(MOCK_SITES.map(s => s.district).filter(Boolean) as string[])];
  
  // Subscriber Tracker State
  const [trackedCellNum, setTrackedCellNum] = useState('');
  const [subscriberData, setSubscriberData] = useState<{
    msisdn: string;
    imsi: string;
    status: 'ATTACHED' | 'DETACHED' | 'IDLE';
    lastSeen: string;
    location: string;
  } | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  
  // Ghost Tracker State
  const [isGhostMode, setIsGhostMode] = useState(false);
  const [ghostLogs, setGhostLogs] = useState<string[]>([]);
  const [isSiteDetailsOpen, setIsSiteDetailsOpen] = useState(false);
  
  // Ghost Traffic State
  const [ghostTraffic, setGhostTraffic] = useState({
    pps: 0,
    bandwidth: 0,
    intercepted: 0,
    history: Array(20).fill(0)
  });

  useEffect(() => {
    if (!isGhostMode) return;
    const interval = setInterval(() => {
      setGhostTraffic(prev => {
        const newPps = Math.floor(Math.random() * 5000) + 1000;
        const newHistory = [...prev.history.slice(1), newPps];
        return {
          pps: newPps,
          bandwidth: Number((Math.random() * 100 + 50).toFixed(2)),
          intercepted: prev.intercepted + Math.floor(Math.random() * 50),
          history: newHistory
        };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isGhostMode]);

  // Surveillance State
  const [isSurveillanceActive, setIsSurveillanceActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const [recordedChunks, setRecordedChunks] = useState<Blob[]>([]);
  const [micLevel, setMicLevel] = useState(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // Simulate KPI impact of engineering adjustments
  const startSurveillance = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: true, 
        audio: true 
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setIsSurveillanceActive(true);
      toast.success("GHOST_SURVEILLANCE: Access Granted", { icon: <Camera className="text-lte-accent" /> });

      // Audio Visualizer Setup
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const source = audioContext.createMediaStreamSource(mediaStream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      const updateMicLevel = () => {
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
        setMicLevel(average);
        animationFrameRef.current = requestAnimationFrame(updateMicLevel);
      };
      updateMicLevel();

    } catch (err) {
      console.error("Surveillance Error:", err);
      toast.error("GHOST_SURVEILLANCE: Access Denied", { description: "Check permissions for camera and microphone." });
    }
  };

  const stopSurveillance = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
    }
    setIsSurveillanceActive(false);
    setIsRecording(false);
    setMicLevel(0);
    toast.info("GHOST_SURVEILLANCE: Connection Terminated");
  };

  const toggleRecording = () => {
    if (!isRecording) {
      if (!stream) return;
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      setRecordedChunks([]);
      
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          setRecordedChunks(prev => [...prev, event.data]);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `GHOST_INTERCEPT_${new Date().getTime()}.webm`;
        a.click();
        toast.success("INTERCEPT_LOG: Data saved to local storage");
      };

      mediaRecorder.start();
      setIsRecording(true);
      toast.warning("GHOST_RECORDER: INTERCEPTING DATA STREAM...", { icon: <CircleIcon className="text-red-500 animate-pulse" /> });
    } else {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
    }
  };

  const prevStatsRef = useRef<LTEStats>(MOCK_SITES[0]);

  // Real-time Simulation Effect
  useEffect(() => {
    const interval = setInterval(() => {
      setStats(prev => {
        prevStatsRef.current = prev;
        return {
          ...prev,
          rsrp: Number((prev.rsrp + (Math.random() * 1.4 - 0.7)).toFixed(1)), // +/- 0.7 dBm
          rsrq: Number((prev.rsrq + (Math.random() * 0.4 - 0.2)).toFixed(1)), // +/- 0.2 dB
          sinr: Number(Math.max(0, prev.sinr + (Math.random() * 0.8 - 0.4)).toFixed(1)), // +/- 0.4 dB
          throughput_dl: Number(Math.max(0, prev.throughput_dl + (Math.random() * 8 - 4)).toFixed(1)), // +/- 4 Mbps
          throughput_ul: Number(Math.max(0, prev.throughput_ul + (Math.random() * 3 - 1.5)).toFixed(1)), // +/- 1.5 Mbps
          bler: Number(Math.max(0, Math.min(100, prev.bler + (Math.random() * 0.1 - 0.05))).toFixed(2)), // +/- 0.05%
        };
      });
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const [terminalLogs, setTerminalLogs] = useState<string[]>([]);
  const [ghostMetrics, setGhostMetrics] = useState<{
    interception: number;
    encryption: string;
    fingerprint: string;
  } | null>(null);

  // Z-Ghost Activation Sequence
  useEffect(() => {
    let keys = '';
    const handleKeyDown = (e: KeyboardEvent) => {
      keys += e.key.toLowerCase();
      if (keys.endsWith('zghost')) {
        setIsGhostMode(prev => !prev);
        keys = '';
        if (!isGhostMode) toast.warning("Z-GHOST PROTOCOL INITIALIZED", { icon: <Skull className="text-lte-accent" /> });
        else toast.info("Z-GHOST Protocol Terminated. System restored.");
      }
      if (keys.length > 20) keys = keys.slice(-10);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isGhostMode]);

  const addTerminalLog = (msg: string) => {
    setTerminalLogs(prev => [...prev.slice(-5), `> ${new Date().toLocaleTimeString()} | ${msg}`]);
  };

  const handleTrackSubscriber = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedCellNum) return;
    
    setIsTracking(true);
    if (isGhostMode) {
      setTerminalLogs([]);
      addTerminalLog("INITIALIZING GHOST_TRACKER V4.2...");
      addTerminalLog("BYPASSING MME FIREWALL...");
    }

    // Simulate HLR/HSS lookup
    setTimeout(() => {
      if (isGhostMode) addTerminalLog("INTERCEPTING S1-AP PACKETS...");
      
      setTimeout(() => {
        if (isGhostMode) {
          addTerminalLog("TRIANGULATING SIGNAL VIA X2 INTERFACE...");
          setGhostMetrics({
            interception: 85 + Math.random() * 10,
            encryption: "AES-256 (CRACKED)",
            fingerprint: `HW-${Math.random().toString(36).substring(7).toUpperCase()}`
          });
        }

        const isCanadian = trackedCellNum.startsWith('+1') || trackedCellNum.startsWith('1') || trackedCellNum.length === 10;
        const mcc = isCanadian ? '302' : '208';
        const mnc = isCanadian ? '490' : '10'; // 490 for Bell Canada, 10 for Orange FR
        
        setSubscriberData({
          msisdn: trackedCellNum,
          imsi: `${mcc}${mnc}${Math.floor(Math.random() * 100000000).toString().padStart(9, '0')}`,
          status: Math.random() > 0.2 ? 'ATTACHED' : 'IDLE',
          lastSeen: new Date().toLocaleTimeString(),
          location: stats.sector_id
        });
        setIsTracking(false);
        if (isGhostMode) {
          addTerminalLog("TARGET ACQUIRED. DATA DECRYPTED.");
          addTerminalLog(`IMSI: ${mcc}${mnc}${Math.floor(Math.random() * 100000000).toString().padStart(9, '0')}`);
          addTerminalLog(`LAST_SEEN: ${new Date().toLocaleTimeString()}`);
        }
      }, isGhostMode ? 2000 : 0);
    }, 1500);
  };

  const handleExportCSV = () => {
    const csvContent = [
      ["Parameter", "Value"],
      ["Sector ID", stats.sector_id],
      ["ECI", stats.eci],
      ["CA Status", stats.ca_active ? "ACTIVE" : "INACTIVE"],
      ["CA Config", stats.ca_config],
      ["Band", stats.band],
      ["Bandwidth", stats.bandwidth],
      ["Latitude", stats.lat],
      ["Longitude", stats.lon],
      ["BLER (%)", stats.bler.toFixed(1)],
      ["Download Throughput (Mbps)", stats.throughput_dl.toFixed(1)],
      ["Upload Throughput (Mbps)", stats.throughput_ul.toFixed(1)],
      ["Export Date", new Date().toLocaleString()]
    ].map(e => e.join(",")).join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `LTE_Site_Data_${stats.sector_id}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredSites = MOCK_SITES.filter(site => {
    const matchesSearch = 
      site.sector_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      site.eci.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (site.district && site.district.toLowerCase().includes(searchQuery.toLowerCase()));
    
    const matchesBand = selectedBand === 'All Bands' || site.band === selectedBand;
    const matchesBandwidth = selectedBandwidth === 'All Bandwidths' || site.bandwidth === selectedBandwidth;
    const matchesDistrict = selectedDistrict === 'All Districts' || site.district === selectedDistrict;

    return matchesSearch && matchesBand && matchesBandwidth && matchesDistrict;
  });

  const handleSelectSite = (site: LTEStats) => {
    setStats(site);
    setSearchQuery('');
    setIsSearchOpen(false);
    setIsSiteDetailsOpen(true);
    
    if (isGhostMode) {
      const newLog = `[${new Date().toLocaleTimeString()}] TARGET_ACQUIRED: ${site.sector_id} (ECI: ${site.eci}) - BYPASSING ENCRYPTION...`;
      setGhostLogs(prev => [newLog, ...prev].slice(0, 10));
      toast.success(`TARGET ACQUIRED: ${site.sector_id}`, {
        icon: <Skull className="w-4 h-4" />,
        className: 'bg-black border-lte-accent text-lte-accent'
      });
    }
  };

  // Alerting System State
  const [baseThresholds, setBaseThresholds] = useState<ThresholdConfig>({
    minThroughputDl: 50,
    maxBler: 5
  });
  
  const [peakThresholds, setPeakThresholds] = useState<ThresholdConfig>({
    minThroughputDl: 80,
    maxBler: 3
  });

  const [peakHours, setPeakHours] = useState({ start: 8, end: 20 });
  const [escalationDelay, setEscalationDelay] = useState(10); // seconds
  const [siteOverrides, setSiteOverrides] = useState<SiteOverride[]>([]);
  const [bandThresholds, setBandThresholds] = useState<Record<string, Partial<ThresholdConfig>>>({
    'B20 (800 MHz)': { minThroughputDl: 30 } // B20 is low frequency, better coverage but lower speed
  });
  const [bandwidthThresholds, setBandwidthThresholds] = useState<Record<string, Partial<ThresholdConfig>>>({
    '10 MHz': { minThroughputDl: 40 },
    '20 MHz': { minThroughputDl: 100 }
  });
  const [isPeakMode, setIsPeakMode] = useState(false);
  const [autoPeakDetection, setAutoPeakDetection] = useState(true);
  
  const [alerts, setAlerts] = useState<{id: string, message: string, time: string, type: 'error' | 'warning', kpi?: string}[]>([]);
  const alertsRef = useRef(alerts);
  useEffect(() => {
    alertsRef.current = alerts;
  }, [alerts]);

  const [isMuted, setIsMuted] = useState(false);
  
  // Escalation tracking: kpi -> startTime
  const warningTimersRef = useRef<Record<string, number>>({});

  // Data Source Management State
  const [dataSources, setDataSources] = useState<DataSource[]>([
    {
      id: '1',
      name: 'Primary OSS SQL',
      type: 'SQL',
      endpoint: '10.24.1.45:5432/lte_metrics',
      refreshInterval: 30,
      status: 'CONNECTED',
      lastSync: '19:12:45'
    },
    {
      id: '2',
      name: 'Real-time Kafka Stream',
      type: 'KAFKA',
      endpoint: 'kafka-cluster-01.prod.net:9092',
      refreshInterval: 5,
      status: 'CONNECTED',
      lastSync: '19:13:02'
    },
    {
      id: '3',
      name: 'LTE CANADA C',
      type: 'REST',
      endpoint: 'api.lte-canada-c.net/v2/metrics',
      refreshInterval: 15,
      status: 'CONNECTED',
      lastSync: '19:13:15'
    }
  ]);

  const [newSource, setNewSource] = useState<Partial<DataSource>>({
    type: 'REST',
    refreshInterval: 60
  });

  const handleAddSource = () => {
    if (!newSource.name || !newSource.endpoint) {
      toast.error("Please fill in all required fields");
      return;
    }
    const source: DataSource = {
      id: Math.random().toString(36).substr(2, 9),
      name: newSource.name,
      type: newSource.type as any,
      endpoint: newSource.endpoint,
      refreshInterval: newSource.refreshInterval || 60,
      status: 'DISCONNECTED'
    };
    setDataSources(prev => [...prev, source]);
    setNewSource({ type: 'REST', refreshInterval: 60 });
    toast.success(`Data source "${source.name}" added`);
    
    // Simulate connection test
    setTimeout(() => {
      setDataSources(prev => prev.map(s => s.id === source.id ? { ...s, status: 'CONNECTED', lastSync: new Date().toLocaleTimeString() } : s));
    }, 2000);
  };

  const handleDeleteSource = (id: string) => {
    setDataSources(prev => prev.filter(s => s.id !== id));
    toast.info("Data source removed");
  };

  // Compute effective thresholds
  const { thresholds, source: thresholdSource } = useMemo(() => {
    let current = isPeakMode ? peakThresholds : baseThresholds;
    let source = isPeakMode ? 'Peak Profile' : 'Base Profile';
    
    // Apply bandwidth-specific overrides
    const bwOverride = bandwidthThresholds[stats.bandwidth];
    if (bwOverride) {
      current = { ...current, ...bwOverride };
      source = `Bandwidth (${stats.bandwidth})`;
    }

    // Apply band-specific overrides
    const bandOverride = bandThresholds[stats.band];
    if (bandOverride) {
      current = { ...current, ...bandOverride };
      source = `Band (${stats.band})`;
    }

    // Apply site-specific overrides last (highest priority)
    const siteOverride = siteOverrides.find(o => o.sectorId === stats.sector_id);
    if (siteOverride) {
      current = { ...current, ...siteOverride.thresholds };
      source = `Site (${stats.sector_id})`;
    }
    return { thresholds: current, source };
  }, [isPeakMode, peakThresholds, baseThresholds, bandwidthThresholds, bandThresholds, siteOverrides, stats.bandwidth, stats.band, stats.sector_id]);

  // Auto peak detection logic
  useEffect(() => {
    if (!autoPeakDetection) return;
    const checkPeak = () => {
      const hour = new Date().getHours();
      // Peak hours: configurable
      setIsPeakMode(hour >= peakHours.start && hour < peakHours.end);
    };
    checkPeak();
    const interval = setInterval(checkPeak, 60000);
    return () => clearInterval(interval);
  }, [autoPeakDetection, peakHours]);

  const triggerAlert = useCallback((message: string, type: 'error' | 'warning', kpi?: string) => {
    if (isMuted) return;
    
    const now = new Date();
    // Prevent duplicate alerts within 5 seconds for the same KPI
    const isDuplicate = alertsRef.current.some(a => 
      (kpi ? a.kpi === kpi : a.message === message) && 
      (now.getTime() - new Date(`1970/01/01 ${a.time}`).getTime()) < 5000
    );
    
    if (!isDuplicate) {
      const newAlert = { id: Math.random().toString(36).substr(2, 9), message, time: now.toLocaleTimeString(), type, kpi };
      setAlerts(prev => [newAlert, ...prev].slice(0, 20));
      if (type === 'error') toast.error(message, { duration: 5000 });
      else toast.warning(message, { duration: 4000 });
    }
  }, [isMuted]);

  // Alert & Escalation Logic
  useEffect(() => {
    const now = Date.now();
    const checkKPI = (kpi: keyof ThresholdConfig, value: number, isBad: boolean, isCritical: boolean, label: string, unit: string) => {
      if (isBad) {
        const startTime = warningTimersRef.current[kpi];
        if (!startTime) {
          // Start warning
          warningTimersRef.current[kpi] = now;
          triggerAlert(`${label} Low: ${value.toFixed(1)}${unit}`, 'warning', kpi);
        } else if (now - startTime > escalationDelay * 1000 || isCritical) {
          // Escalate to error
          triggerAlert(`${label} CRITICAL: ${value.toFixed(1)}${unit}`, 'error', kpi);
        }
      } else {
        // Clear timer if KPI is back to normal
        if (warningTimersRef.current[kpi]) {
          delete warningTimersRef.current[kpi];
        }
      }
    };

    checkKPI('minThroughputDl', stats.throughput_dl, stats.throughput_dl < thresholds.minThroughputDl, stats.throughput_dl < thresholds.minThroughputDl / 2, 'Throughput', ' Mbps');
    checkKPI('maxBler', stats.bler, stats.bler > thresholds.maxBler, stats.bler > thresholds.maxBler * 2, 'BLER', '%');

  }, [stats, thresholds, triggerAlert, escalationDelay]);

  // Simulation de variations réseau
  useEffect(() => {
    const interval = setInterval(() => {
      setStats(prev => ({
        ...prev,
        rsrp: prev.rsrp + (Math.random() > 0.5 ? 1 : -1),
        rsrq: Math.max(-20, Math.min(-3, prev.rsrq + (Math.random() > 0.5 ? 0.5 : -0.5))),
        sinr: Math.max(0, Math.min(30, prev.sinr + (Math.random() > 0.5 ? 1 : -1))),
        throughput_dl: Math.max(80, Math.min(150, prev.throughput_dl + (Math.random() > 0.5 ? 5 : -5))),
        throughput_ul: Math.max(20, Math.min(45, prev.throughput_ul + (Math.random() > 0.5 ? 2 : -2))),
        bler: Math.max(0, Math.min(10, prev.bler + (Math.random() > 0.8 ? 0.5 : Math.random() < 0.2 ? -0.5 : 0))),
      }));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const getSignalQuality = (rsrp: number) => {
    if (rsrp >= -80) return { label: 'Excellent', color: 'text-emerald-400' };
    if (rsrp >= -90) return { label: 'Bon', color: 'text-blue-400' };
    if (rsrp >= -100) return { label: 'Moyen', color: 'text-yellow-400' };
    return { label: 'Faible', color: 'text-red-400' };
  };

  const quality = getSignalQuality(stats.rsrp);

  return (
    <div className={`min-h-screen data-grid-bg flex flex-col font-sans transition-all duration-1000 ${isGhostMode ? 'ghost-mode' : ''}`}>
      <Toaster position="top-right" theme="dark" richColors />
      
      {/* Ghost Overlay Effect */}
      {isGhostMode && (
        <>
          <div className="ghost-scanline" />
          <div className="static-overlay" />
          <div className="fixed inset-0 pointer-events-none z-[10000] overflow-hidden opacity-30">
            <motion.div 
              className="absolute inset-0 bg-purple-900/5"
              animate={{ opacity: [0.05, 0.15, 0.05] }}
              transition={{ duration: 4, repeat: Infinity }}
            />
          </div>
        </>
      )}

      {/* Header */}
      <header className={`h-16 border-b glass-panel flex items-center justify-between px-6 sticky top-0 z-50 transition-all duration-500 ${
        isGhostMode ? 'border-lte-accent/40 bg-black/95' : 'border-lte-grid'
      }`}>
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg transition-all duration-500 ${isGhostMode ? 'bg-lte-accent shadow-[0_0_20px_rgba(0,242,255,0.6)]' : 'bg-lte-blue'}`}>
            {isGhostMode ? <Skull className="text-white w-5 h-5 animate-pulse" /> : <Radio className="text-white w-5 h-5" />}
          </div>
          <div>
            <h1 className={`font-display font-bold text-lg tracking-tight transition-colors duration-500 ${isGhostMode ? 'text-lte-accent ghost-glitch' : 'text-white'}`} data-text={isGhostMode ? 'Z-GHOST CORE' : 'LTE EXPERT PRO'}>
              {isGhostMode ? 'Z-GHOST CORE' : 'LTE EXPERT PRO'}
            </h1>
            <p className={`text-[10px] font-mono uppercase tracking-widest ${isGhostMode ? 'text-lte-accent/60' : 'text-lte-muted'}`}>
              {isGhostMode ? 'Deep Intercept Engine v9.0' : 'Network Analysis Engine v4.2'}
            </p>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-8">
          {['Dashboard', 'Cell Analysis', 'EPC Core', 'Bands', 'Logs'].map((item) => (
            <button key={item} className={`text-xs font-medium transition-colors uppercase tracking-wider ${
              isGhostMode ? 'text-lte-accent/40 hover:text-lte-accent hover:shadow-[0_0_10px_rgba(0,242,255,0.3)]' : 'text-lte-muted hover:text-white'
            }`}>
              {item}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-4">
          <button 
            onClick={() => setIsGhostMode(!isGhostMode)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
              isGhostMode ? 'bg-lte-accent text-white shadow-[0_0_10px_rgba(0,123,255,0.3)]' : 'bg-white/5 text-lte-muted hover:text-white'
            }`}
          >
            {isGhostMode ? <Skull className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {isGhostMode ? 'Z-GHOST ACTIVE' : 'Z-GHOST'}
          </button>

          {/* Search Bar */}
          <div className="relative flex items-center gap-2">
            <div className={`flex items-center bg-lte-grid rounded-lg px-3 py-1.5 transition-all duration-300 ${isSearchOpen ? 'w-64' : 'w-10'}`}>
              <Search 
                className="w-4 h-4 text-lte-muted cursor-pointer hover:text-white transition-colors" 
                onClick={() => setIsSearchOpen(!isSearchOpen)}
              />
              {isSearchOpen && (
                <input 
                  type="text"
                  placeholder="Search Sector ID or ECI..."
                  className="bg-transparent border-none outline-none text-xs text-white ml-2 w-full font-mono"
                  value={searchQuery}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchQuery(val);
                    if (val.toLowerCase() === 'z-ghost' || val.toLowerCase() === 'zghost') {
                      setIsGhostMode(true);
                      setSearchQuery('');
                      setIsSearchOpen(false);
                      toast.warning("Z-GHOST PROTOCOL INITIALIZED", { icon: <Skull className="text-lte-accent" /> });
                    }
                  }}
                  autoFocus
                />
              )}
            </div>

            {isSearchOpen && (
              <button 
                onClick={() => setIsFilterOpen(!isFilterOpen)}
                className={`p-1.5 rounded-lg transition-all ${
                  isFilterOpen || selectedBand !== 'All Bands' || selectedBandwidth !== 'All Bandwidths' || selectedDistrict !== 'All Districts'
                    ? 'bg-lte-accent/20 text-lte-accent' 
                    : 'bg-lte-grid text-lte-muted hover:text-white'
                }`}
                title="Filter Sites"
              >
                <Filter className="w-4 h-4" />
              </button>
            )}

            {/* Search Results & Filters Dropdown */}
            <AnimatePresence>
              {isSearchOpen && (isFilterOpen || searchQuery) && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="absolute top-full right-0 mt-2 w-80 glass-panel rounded-xl border border-lte-grid shadow-2xl z-[60] overflow-hidden"
                >
                  {/* Filters Section */}
                  {isFilterOpen && (
                    <div className="p-4 border-b border-lte-grid bg-black/20">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-[10px] font-bold text-white uppercase tracking-wider">Site Filters</span>
                        <button 
                          onClick={() => {
                            setSelectedBand('All Bands');
                            setSelectedBandwidth('All Bandwidths');
                            setSelectedDistrict('All Districts');
                          }}
                          className="text-[9px] text-lte-accent hover:underline uppercase font-bold"
                        >
                          Reset
                        </button>
                      </div>
                      <div className="space-y-3">
                        <div>
                          <label className="text-[9px] text-lte-muted uppercase mb-1 block">Frequency Band</label>
                          <select 
                            value={selectedBand}
                            onChange={(e) => setSelectedBand(e.target.value)}
                            className="w-full bg-black/40 border border-lte-grid rounded p-1.5 text-[10px] text-white outline-none focus:border-lte-accent"
                          >
                            {bands.map(b => <option key={b} value={b}>{b}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="text-[9px] text-lte-muted uppercase mb-1 block">Bandwidth</label>
                          <select 
                            value={selectedBandwidth}
                            onChange={(e) => setSelectedBandwidth(e.target.value)}
                            className="w-full bg-black/40 border border-lte-grid rounded p-1.5 text-[10px] text-white outline-none focus:border-lte-accent"
                          >
                            {bandwidths.map(bw => <option key={bw} value={bw}>{bw}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="text-[9px] text-lte-muted uppercase mb-1 block">District</label>
                          <select 
                            value={selectedDistrict}
                            onChange={(e) => setSelectedDistrict(e.target.value)}
                            className="w-full bg-black/40 border border-lte-grid rounded p-1.5 text-[10px] text-white outline-none focus:border-lte-accent"
                          >
                            {districts.map(d => <option key={d} value={d}>{d}</option>)}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Results Section */}
                  <div className="p-2 max-h-64 overflow-y-auto">
                    {filteredSites.length > 0 ? (
                      filteredSites.map((site) => (
                        <button
                          key={site.eci}
                          onClick={() => {
                            handleSelectSite(site);
                            setIsFilterOpen(false);
                          }}
                          className="w-full text-left p-3 hover:bg-white/5 rounded-lg transition-colors border-b border-lte-grid last:border-none group"
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-white group-hover:text-lte-accent transition-colors">{site.sector_id}</span>
                            <span className="text-[10px] font-mono text-lte-muted">{site.band}</span>
                          </div>
                          <div className="flex justify-between items-center mt-1">
                            <p className="text-[10px] font-mono text-lte-muted">ECI: {site.eci}</p>
                            <p className="text-[9px] font-mono text-lte-accent uppercase tracking-tighter">{site.district}</p>
                          </div>
                        </button>
                      ))
                    ) : (
                      <div className="p-4 text-center">
                        <p className="text-xs text-lte-muted italic">No sites match your criteria</p>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button className="p-2 text-lte-muted hover:text-white transition-colors relative">
            <Bell className="w-5 h-5" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-lte-dark"></span>
          </button>
          <div className="h-8 w-[1px] bg-lte-grid"></div>
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-bold">G. Bleu</p>
              <p className="text-[10px] text-lte-muted">LTE Architect</p>
            </div>
            <div className="w-8 h-8 rounded-full bg-lte-blue flex items-center justify-center font-bold text-xs">GB</div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Real-time KPIs */}
        <div className="lg:col-span-4 space-y-6">
          {/* New Collapsible Site Details Panel */}
          <section className={`glass-panel rounded-xl overflow-hidden transition-all duration-500 ${
            isGhostMode ? 'border-lte-accent/30 bg-lte-accent/5' : 'border-lte-grid'
          }`}>
            <button 
              onClick={() => setIsSiteDetailsOpen(!isSiteDetailsOpen)}
              className="w-full p-5 flex items-center justify-between hover:bg-white/5 transition-colors"
            >
              <div className="flex items-center gap-2">
                <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 transition-colors ${
                  isGhostMode ? 'text-lte-accent' : 'text-lte-muted'
                }`}>
                  {isGhostMode ? <Skull className="w-4 h-4" /> : <Info className="w-4 h-4 text-lte-accent" />}
                  Site Details: {stats.sector_id}
                </h2>
              </div>
              <motion.div
                animate={{ rotate: isSiteDetailsOpen ? 180 : 0 }}
                transition={{ duration: 0.3 }}
              >
                <ChevronDown className={`w-4 h-4 ${isGhostMode ? 'text-lte-accent' : 'text-lte-muted'}`} />
              </motion.div>
            </button>

            <AnimatePresence>
              {isSiteDetailsOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  className="overflow-hidden"
                >
                  <div className="px-5 pb-5 space-y-3 font-mono text-[11px]">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                      <div className="flex flex-col gap-0.5">
                        <span className={isGhostMode ? 'text-lte-accent/50' : 'text-lte-muted uppercase text-[9px]'}>Site ID</span>
                        <span className="text-white font-bold">{stats.sector_id}</span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className={isGhostMode ? 'text-lte-accent/50' : 'text-lte-muted uppercase text-[9px]'}>ECI</span>
                        <span className="text-white font-bold">{stats.eci}</span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className={isGhostMode ? 'text-lte-accent/50' : 'text-lte-muted uppercase text-[9px]'}>Band</span>
                        <span className="text-white font-bold">{stats.band}</span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className={isGhostMode ? 'text-lte-accent/50' : 'text-lte-muted uppercase text-[9px]'}>Bandwidth</span>
                        <span className="text-white font-bold">{stats.bandwidth}</span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className={isGhostMode ? 'text-lte-accent/50' : 'text-lte-muted uppercase text-[9px]'}>Latitude</span>
                        <span className="text-white font-bold">{stats.lat.toFixed(6)}</span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className={isGhostMode ? 'text-lte-accent/50' : 'text-lte-muted uppercase text-[9px]'}>Longitude</span>
                        <span className="text-white font-bold">{stats.lon.toFixed(6)}</span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* New Section: Ghost Surveillance */}
          {isGhostMode && (
            <section className="glass-panel rounded-xl p-5 space-y-4 border-l-4 border-lte-accent bg-lte-accent/5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-widest flex items-center gap-2 text-lte-accent ghost-glitch" data-text="GHOST SURVEILLANCE">
                  <Camera className="w-4 h-4" />
                  GHOST SURVEILLANCE
                </h2>
                {isRecording && (
                  <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-500/20 border border-red-500/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
                    <span className="text-[8px] font-bold text-red-400 uppercase tracking-tighter">REC</span>
                  </div>
                )}
              </div>

              <div className="relative aspect-video bg-black rounded-lg overflow-hidden border border-lte-accent/20 group">
                {!isSurveillanceActive ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-lte-muted">
                    <Video className="w-8 h-8 opacity-20" />
                    <button 
                      onClick={startSurveillance}
                      className="px-4 py-2 bg-lte-accent/20 border border-lte-accent/40 text-lte-accent text-[10px] font-bold uppercase tracking-widest rounded hover:bg-lte-accent hover:text-white transition-all"
                    >
                      Initialize Feed
                    </button>
                  </div>
                ) : (
                  <>
                    <video 
                      ref={videoRef} 
                      autoPlay 
                      muted 
                      playsInline 
                      className="w-full h-full object-cover opacity-80"
                    />
                    <div className="absolute inset-0 pointer-events-none border-[20px] border-transparent group-hover:border-lte-accent/5 transition-all duration-700"></div>
                    <div className="absolute top-2 left-2 flex flex-col gap-1">
                      <div className="text-[8px] font-mono text-lte-accent bg-black/60 px-1 py-0.5 rounded">CAM_01_FEED</div>
                      <div className="text-[8px] font-mono text-lte-accent bg-black/60 px-1 py-0.5 rounded">ISO_800</div>
                    </div>
                    <div className="absolute bottom-2 right-2 flex flex-col items-end gap-1">
                      <div className="text-[8px] font-mono text-lte-accent bg-black/60 px-1 py-0.5 rounded">FPS: 30.0</div>
                      <div className="text-[8px] font-mono text-lte-accent bg-black/60 px-1 py-0.5 rounded">BITRATE: 4.2MBPS</div>
                    </div>
                  </>
                )}
              </div>

              {isSurveillanceActive && (
                <div className="space-y-3">
                  {/* Mic Visualizer */}
                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="text-[8px] font-bold text-lte-accent/70 uppercase">Audio Intercept</span>
                      <span className="text-[8px] font-mono text-lte-accent">{Math.round(micLevel)}dB</span>
                    </div>
                    <div className="h-1.5 bg-black/40 rounded-full overflow-hidden border border-lte-accent/10 flex items-center px-0.5 gap-0.5">
                      {Array.from({ length: 24 }).map((_, i) => (
                        <div 
                          key={i} 
                          className="flex-1 bg-lte-accent/40 rounded-full transition-all duration-75"
                          style={{ 
                            height: `${Math.max(20, Math.min(100, (micLevel / 100) * (Math.random() * 50 + 50)))}%`,
                            opacity: micLevel > 10 ? 1 : 0.2
                          }}
                        ></div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button 
                      onClick={toggleRecording}
                      className={`flex items-center justify-center gap-2 py-2 rounded text-[10px] font-bold uppercase tracking-widest transition-all ${
                        isRecording 
                          ? 'bg-red-500 text-white shadow-[0_0_10px_rgba(239,68,68,0.3)]' 
                          : 'bg-lte-accent/20 border border-lte-accent/30 text-lte-accent hover:bg-lte-accent hover:text-white'
                      }`}
                    >
                      {isRecording ? <Square className="w-3 h-3" /> : <CircleIcon className="w-3 h-3 fill-current" />}
                      {isRecording ? 'Stop Record' : 'Record'}
                    </button>
                    <button 
                      onClick={stopSurveillance}
                      className="flex items-center justify-center gap-2 py-2 bg-white/5 border border-lte-grid text-lte-muted text-[10px] font-bold uppercase tracking-widest rounded hover:bg-red-500/20 hover:text-red-400 hover:border-red-500/30 transition-all"
                    >
                      <ZapOff className="w-3 h-3" />
                      Terminate
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          <section className={`glass-panel rounded-xl p-5 space-y-4 transition-all duration-500 ${isGhostMode ? 'border-lte-accent/30 bg-lte-accent/5' : ''}`}>
            <div className="flex items-center justify-between">
              <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 transition-colors ${isGhostMode ? 'text-lte-accent' : 'text-lte-muted'}`}>
                {isGhostMode ? <Skull className="w-4 h-4" /> : <Database className="w-4 h-4 text-lte-accent" />}
                {isGhostMode ? 'Z-CORE GHOST CONTROL' : 'Cell Information'}
              </h2>
              {isGhostMode ? (
                <div className="flex items-center gap-1">
                  <span className="text-[8px] font-bold text-lte-accent animate-pulse">ENCRYPTION BYPASSED</span>
                </div>
              ) : (
                <button 
                  onClick={handleExportCSV}
                  className="p-1.5 rounded hover:bg-white/10 text-lte-muted hover:text-lte-accent transition-colors flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider"
                  title="Export Site Data to CSV"
                >
                  <Download className="w-3 h-3" />
                  Export
                </button>
              )}
            </div>
            
            {isGhostMode && (
              <div className="grid grid-cols-2 gap-2 mb-4">
                <button className="bg-lte-accent/20 border border-lte-accent/30 text-[9px] font-bold text-lte-accent py-1.5 rounded hover:bg-lte-accent hover:text-white transition-all uppercase tracking-tighter shadow-[0_0_10px_rgba(0,242,255,0.1)] hover:shadow-[0_0_15px_rgba(0,242,255,0.3)]">
                  Force Handover
                </button>
                <button className="bg-red-500/20 border border-red-500/30 text-[9px] font-bold text-red-400 py-1.5 rounded hover:bg-red-500 hover:text-white transition-all uppercase tracking-tighter shadow-[0_0_10px_rgba(239,68,68,0.1)] hover:shadow-[0_0_15px_rgba(239,68,68,0.3)]">
                  Jam Sector
                </button>
                <button className="bg-lte-accent/20 border border-lte-accent/30 text-[9px] font-bold text-lte-accent py-1.5 rounded hover:bg-lte-accent hover:text-white transition-all uppercase tracking-tighter shadow-[0_0_10px_rgba(0,242,255,0.1)] hover:shadow-[0_0_15px_rgba(0,242,255,0.3)]">
                  Intercept SMS
                </button>
                <button className="bg-lte-accent/20 border border-lte-accent/30 text-[9px] font-bold text-lte-accent py-1.5 rounded hover:bg-lte-accent hover:text-white transition-all uppercase tracking-tighter shadow-[0_0_10px_rgba(0,242,255,0.1)] hover:shadow-[0_0_15px_rgba(0,242,255,0.3)]">
                  Decrypt Voice
                </button>
              </div>
            )}

            <div className="space-y-3 font-mono text-xs">
              <div className={`flex justify-between py-2 border-b transition-colors ${isGhostMode ? 'border-lte-accent/10' : 'border-lte-grid'}`}>
                <span className={isGhostMode ? 'text-lte-accent/60' : 'text-lte-muted'}>Sector ID</span>
                <span className={isGhostMode ? 'text-lte-accent' : 'text-white'}>{stats.sector_id}</span>
              </div>
              <div className={`flex justify-between py-2 border-b transition-colors ${isGhostMode ? 'border-lte-accent/10' : 'border-lte-grid'}`}>
                <span className={isGhostMode ? 'text-lte-accent/60' : 'text-lte-muted'}>ECI (E-UTRAN Cell Identifier)</span>
                <span className={isGhostMode ? 'text-lte-accent' : 'text-white'}>{stats.eci}</span>
              </div>
              <div className={`flex justify-between py-2 border-b transition-colors ${isGhostMode ? 'border-lte-accent/10' : 'border-lte-grid'}`}>
                <span className={isGhostMode ? 'text-lte-accent/60' : 'text-lte-muted'}>Band</span>
                <span className={isGhostMode ? 'text-lte-accent' : 'text-white'}>{stats.band}</span>
              </div>
              <div className={`flex justify-between py-2 border-b transition-colors ${isGhostMode ? 'border-lte-accent/10' : 'border-lte-grid'}`}>
                <span className={isGhostMode ? 'text-lte-accent/60' : 'text-lte-muted'}>District</span>
                <span className={isGhostMode ? 'text-lte-accent' : 'text-white'}>{stats.district || 'N/A'}</span>
              </div>
              <div className={`flex justify-between py-2 border-b transition-colors ${isGhostMode ? 'border-lte-accent/10' : 'border-lte-grid'}`}>
                <span className={isGhostMode ? 'text-lte-accent/60' : 'text-lte-muted'}>Bandwidth</span>
                <span className={isGhostMode ? 'text-lte-accent' : 'text-white'}>{stats.bandwidth}</span>
              </div>
              <div className={`flex justify-between py-2 border-b transition-colors ${isGhostMode ? 'border-lte-accent/10' : 'border-lte-grid'}`}>
                <span className={isGhostMode ? 'text-lte-accent/60' : 'text-lte-muted'}>Carrier Aggregation</span>
                <span className={isGhostMode ? 'text-lte-accent' : 'text-white'}>
                  {stats.ca_active ? `ACTIVE (${stats.ca_config})` : 'INACTIVE'}
                </span>
              </div>
              <div className={`flex justify-between py-2 border-b transition-colors ${isGhostMode ? 'border-lte-accent/10' : 'border-lte-grid'}`}>
                <span className={isGhostMode ? 'text-lte-accent/60' : 'text-lte-muted'}>BLER</span>
                <span className={`font-bold ${stats.bler > 5 ? 'text-red-400' : (isGhostMode ? 'text-lte-accent' : 'text-emerald-400')}`}>
                  {stats.bler.toFixed(1)}%
                </span>
              </div>
            </div>
          </section>

          {/* New Section: Site Engineering */}
          <section className={`glass-panel rounded-xl p-5 space-y-4 border-l-4 transition-all duration-500 ${
            isGhostMode ? 'border-lte-accent bg-lte-accent/5' : 'border-amber-500 bg-amber-500/5'
          }`}>
            <div className="flex items-center justify-between">
              <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 transition-colors ${
                isGhostMode ? 'text-lte-accent' : 'text-amber-500'
              }`}>
                {isGhostMode ? <Skull className="w-4 h-4" /> : <Navigation className="w-4 h-4" />}
                {isGhostMode ? 'GHOST SITE METRICS' : 'Site Engineering'}
              </h2>
              <Compass className={`w-4 h-4 animate-spin-slow transition-colors ${isGhostMode ? 'text-lte-accent' : 'text-amber-500/50'}`} />
            </div>
            
            <div className="grid grid-cols-2 gap-3">
              <div className={`p-3 rounded bg-black/40 border transition-colors ${isGhostMode ? 'border-lte-accent/20' : 'border-amber-500/20'}`}>
                <p className={`text-[9px] font-bold uppercase mb-1 transition-colors ${isGhostMode ? 'text-lte-accent/70' : 'text-amber-500/70'}`}>Latitude</p>
                <p className="text-xs font-mono text-white">{stats.lat.toFixed(4)}°N</p>
              </div>
              <div className={`p-3 rounded bg-black/40 border transition-colors ${isGhostMode ? 'border-lte-accent/20' : 'border-amber-500/20'}`}>
                <p className={`text-[9px] font-bold uppercase mb-1 transition-colors ${isGhostMode ? 'text-lte-accent/70' : 'text-amber-500/70'}`}>Longitude</p>
                <p className="text-xs font-mono text-white">{stats.lon.toFixed(4)}°E</p>
              </div>
              <div className={`p-3 rounded bg-black/40 border transition-colors ${isGhostMode ? 'border-lte-accent/20' : 'border-amber-500/20'}`}>
                <p className={`text-[9px] font-bold uppercase mb-1 transition-colors ${isGhostMode ? 'text-lte-accent/70' : 'text-amber-500/70'}`}>Sector ID</p>
                <p className="text-xs font-mono text-white">{stats.sector_id}</p>
              </div>
              <div className={`p-3 rounded bg-black/40 border transition-colors ${isGhostMode ? 'border-lte-accent/20' : 'border-amber-500/20'}`}>
                <p className={`text-[9px] font-bold uppercase mb-1 transition-colors ${isGhostMode ? 'text-lte-accent/70' : 'text-amber-500/70'}`}>ECI</p>
                <p className="text-xs font-mono text-white">{stats.eci}</p>
              </div>
              <div className={`p-3 rounded bg-black/40 border transition-colors ${isGhostMode ? 'border-lte-accent/20' : 'border-amber-500/20'}`}>
                <p className={`text-[9px] font-bold uppercase mb-1 transition-colors ${isGhostMode ? 'text-lte-accent/70' : 'text-amber-500/70'}`}>Band</p>
                <p className="text-xs font-mono text-white">{stats.band}</p>
              </div>
              <div className={`p-3 rounded bg-black/40 border transition-colors ${isGhostMode ? 'border-lte-accent/20' : 'border-amber-500/20'}`}>
                <p className={`text-[9px] font-bold uppercase mb-1 transition-colors ${isGhostMode ? 'text-lte-accent/70' : 'text-amber-500/70'}`}>Bandwidth</p>
                <p className="text-xs font-mono text-white">{stats.bandwidth}</p>
              </div>
              {stats.district && (
                <div className={`p-3 rounded bg-black/40 border col-span-2 transition-colors ${isGhostMode ? 'border-lte-accent/20' : 'border-amber-500/20'}`}>
                  <p className={`text-[9px] font-bold uppercase mb-1 transition-colors ${isGhostMode ? 'text-lte-accent/70' : 'text-amber-500/70'}`}>District / Region</p>
                  <div className="flex items-center gap-2">
                    <Shield className={`w-3 h-3 transition-colors ${isGhostMode ? 'text-lte-accent/50' : 'text-amber-500/50'}`} />
                    <p className="text-xs font-mono text-white">{stats.district}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Map View */}
            <div className={`h-48 w-full rounded-lg overflow-hidden border relative z-0 transition-colors ${isGhostMode ? 'border-lte-accent/30' : 'border-amber-500/30'}`}>
              <MapContainer 
                center={[stats.lat, stats.lon]} 
                zoom={15} 
                scrollWheelZoom={false}
                className="h-full w-full"
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Marker position={[stats.lat, stats.lon]}>
                  <Popup>
                    <div className="text-xs font-sans">
                      <p className="font-bold">{stats.sector_id}</p>
                      <p>LTE Site Location</p>
                    </div>
                  </Popup>
                </Marker>
                <MapUpdater center={[stats.lat, stats.lon]} />
              </MapContainer>
            </div>
          </section>

          {/* New Section: Threshold Configuration */}
          <section className="glass-panel rounded-xl p-5 space-y-4 border-l-4 border-red-500 bg-red-500/5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-widest text-red-500 flex items-center gap-2">
                <Sliders className="w-4 h-4" />
                Alert Configuration
              </h2>
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setIsMuted(!isMuted)}
                  className={`p-1.5 rounded-lg transition-colors ${isMuted ? 'bg-red-500 text-white' : 'bg-white/5 text-lte-muted hover:text-white'}`}
                  title={isMuted ? "Unmute Alerts" : "Mute Alerts"}
                >
                  {isMuted ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                </button>
                <button 
                  onClick={() => triggerAlert("Manual System Test Alert", "warning")}
                  className="text-[9px] font-bold uppercase tracking-wider text-lte-muted hover:text-white transition-colors"
                >
                  Test
                </button>
              </div>
            </div>

            {/* Active Threshold Source */}
            <div className="px-3 py-1.5 rounded bg-white/5 border border-lte-grid flex items-center justify-between">
              <span className="text-[9px] font-mono text-lte-muted uppercase">Active Policy Source</span>
              <span className="text-[9px] font-bold text-lte-accent uppercase tracking-wider">{thresholdSource}</span>
            </div>

            {/* Time-based Profile Toggle & Peak Hours */}
            <div className="space-y-3 p-3 rounded bg-black/40 border border-lte-grid">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold text-white uppercase flex items-center gap-2">
                    <Clock className="w-3 h-3 text-lte-accent" />
                    Peak Hour Profile
                  </p>
                  <p className="text-[9px] text-lte-muted">Stricter thresholds during high traffic</p>
                </div>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => setAutoPeakDetection(!autoPeakDetection)}
                    className={`text-[9px] font-bold px-2 py-1 rounded border transition-colors ${autoPeakDetection ? 'border-lte-accent text-lte-accent bg-lte-accent/10' : 'border-lte-grid text-lte-muted'}`}
                  >
                    AUTO
                  </button>
                  <button 
                    onClick={() => { setAutoPeakDetection(false); setIsPeakMode(!isPeakMode); }}
                    className={`w-10 h-5 rounded-full relative transition-colors ${isPeakMode ? 'bg-lte-accent' : 'bg-lte-grid'}`}
                  >
                    <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all ${isPeakMode ? 'left-6' : 'left-1'}`} />
                  </button>
                </div>
              </div>
              
              {autoPeakDetection && (
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-lte-grid/30">
                  <div className="space-y-1">
                    <p className="text-[8px] text-lte-muted uppercase font-bold">Start Hour: {peakHours.start}:00</p>
                    <input 
                      type="range" min="0" max="23" step="1"
                      value={peakHours.start}
                      onChange={(e) => setPeakHours(p => ({ ...p, start: parseInt(e.target.value) }))}
                      className="w-full h-1 bg-lte-grid rounded-lg appearance-none cursor-pointer accent-lte-accent"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[8px] text-lte-muted uppercase font-bold">End Hour: {peakHours.end}:00</p>
                    <input 
                      type="range" min="0" max="23" step="1"
                      value={peakHours.end}
                      onChange={(e) => setPeakHours(p => ({ ...p, end: parseInt(e.target.value) }))}
                      className="w-full h-1 bg-lte-grid rounded-lg appearance-none cursor-pointer accent-lte-accent"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-mono text-lte-muted uppercase">
                    <span>Min DL Mbps</span>
                    <span className="text-white">{thresholds.minThroughputDl}</span>
                  </div>
                  <input 
                    type="range" min="0" max="200" step="5"
                    value={isPeakMode ? peakThresholds.minThroughputDl : baseThresholds.minThroughputDl}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      if (isPeakMode) setPeakThresholds(p => ({ ...p, minThroughputDl: val }));
                      else setBaseThresholds(p => ({ ...p, minThroughputDl: val }));
                    }}
                    className="w-full h-1 bg-lte-grid rounded-lg appearance-none cursor-pointer accent-red-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-mono text-lte-muted uppercase">
                    <span>Max BLER</span>
                    <span className="text-white">{thresholds.maxBler}%</span>
                  </div>
                  <input 
                    type="range" min="0" max="20" step="0.5"
                    value={isPeakMode ? peakThresholds.maxBler : baseThresholds.maxBler}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (isPeakMode) setPeakThresholds(p => ({ ...p, maxBler: val }));
                      else setBaseThresholds(p => ({ ...p, maxBler: val }));
                    }}
                    className="w-full h-1 bg-lte-grid rounded-lg appearance-none cursor-pointer accent-red-500"
                  />
                </div>
              </div>

              {/* Site & Band Overrides */}
              <div className="space-y-3">
                <div className="p-3 rounded bg-lte-accent/5 border border-lte-accent/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-lte-accent" />
                      <div>
                        <p className="text-[10px] font-bold text-white uppercase">Site-Specific Override</p>
                        <p className="text-[9px] text-lte-muted">Active for: {stats.sector_id}</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => {
                        const existing = siteOverrides.find(o => o.sectorId === stats.sector_id);
                        if (existing) {
                          setSiteOverrides(prev => prev.filter(o => o.sectorId !== stats.sector_id));
                        } else {
                          setSiteOverrides(prev => [...prev, { sectorId: stats.sector_id, thresholds: { minThroughputDl: 120 } }]);
                        }
                      }}
                      className={`text-[9px] font-bold px-2 py-1 rounded border transition-colors ${siteOverrides.some(o => o.sectorId === stats.sector_id) ? 'bg-lte-accent text-white border-lte-accent' : 'border-lte-grid text-lte-muted hover:text-white'}`}
                    >
                      {siteOverrides.some(o => o.sectorId === stats.sector_id) ? 'ACTIVE' : 'ENABLE'}
                    </button>
                  </div>
                  
                  {siteOverrides.some(o => o.sectorId === stats.sector_id) && (
                    <div className="pt-2 border-t border-lte-accent/10 space-y-2">
                      <div className="flex justify-between text-[9px] font-mono text-lte-muted uppercase">
                        <span>Override Min DL Mbps</span>
                        <span className="text-lte-accent">
                          {siteOverrides.find(o => o.sectorId === stats.sector_id)?.thresholds.minThroughputDl}
                        </span>
                      </div>
                      <input 
                        type="range" min="0" max="200" step="5"
                        value={siteOverrides.find(o => o.sectorId === stats.sector_id)?.thresholds.minThroughputDl || 50}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          setSiteOverrides(prev => prev.map(o => 
                            o.sectorId === stats.sector_id ? { ...o, thresholds: { ...o.thresholds, minThroughputDl: val } } : o
                          ));
                        }}
                        className="w-full h-1 bg-lte-grid rounded-lg appearance-none cursor-pointer accent-lte-accent"
                      />
                    </div>
                  )}
                </div>

                <div className="p-3 rounded bg-blue-500/5 border border-blue-500/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-blue-400" />
                      <div>
                        <p className="text-[10px] font-bold text-white uppercase">Band-Specific Rules</p>
                        <p className="text-[9px] text-lte-muted">Current: {stats.band}</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => {
                        const existing = bandThresholds[stats.band];
                        if (existing) {
                          const next = { ...bandThresholds };
                          delete next[stats.band];
                          setBandThresholds(next);
                        } else {
                          setBandThresholds(prev => ({ ...prev, [stats.band]: { minThroughputDl: 40 } }));
                        }
                      }}
                      className={`text-[9px] font-bold px-2 py-1 rounded border transition-colors ${bandThresholds[stats.band] ? 'bg-blue-500 text-white border-blue-500' : 'border-lte-grid text-lte-muted hover:text-white'}`}
                    >
                      {bandThresholds[stats.band] ? 'ACTIVE' : 'ENABLE'}
                    </button>
                  </div>
                  
                  {bandThresholds[stats.band] && (
                    <div className="pt-2 border-t border-blue-500/10 space-y-2">
                      <div className="flex justify-between text-[9px] font-mono text-lte-muted uppercase">
                        <span>Band Min DL Mbps</span>
                        <span className="text-blue-400">
                          {bandThresholds[stats.band]?.minThroughputDl}
                        </span>
                      </div>
                      <input 
                        type="range" min="0" max="200" step="5"
                        value={bandThresholds[stats.band]?.minThroughputDl || 50}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          setBandThresholds(prev => ({ ...prev, [stats.band]: { ...prev[stats.band], minThroughputDl: val } }));
                        }}
                        className="w-full h-1 bg-lte-grid rounded-lg appearance-none cursor-pointer accent-blue-500"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Escalation Policy Info & Config */}
              <div className="p-3 rounded bg-red-500/10 border border-red-500/20 space-y-3">
                <div className="flex items-start gap-3">
                  <Zap className="w-4 h-4 text-red-500 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-bold text-red-400 uppercase">Escalation Policy</p>
                    <p className="text-[9px] text-lte-muted leading-tight">
                      Warnings escalate to Critical after {escalationDelay}s of sustained degradation.
                    </p>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[8px] font-mono text-lte-muted uppercase">
                    <span>Escalation Delay</span>
                    <span className="text-red-400">{escalationDelay}s</span>
                  </div>
                  <input 
                    type="range" min="2" max="60" step="1"
                    value={escalationDelay}
                    onChange={(e) => setEscalationDelay(parseInt(e.target.value))}
                    className="w-full h-1 bg-lte-grid rounded-lg appearance-none cursor-pointer accent-red-500"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Center/Right Column: Throughput & Architecture */}
        <div className="lg:col-span-8 space-y-6">
          {/* Throughput Section */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className={`glass-panel rounded-xl p-6 relative overflow-hidden group transition-all duration-500 ${isGhostMode ? 'bg-lte-accent/5 border-lte-accent/30 shadow-[0_0_20px_rgba(0,123,255,0.05)]' : ''}`}>
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                {isGhostMode ? <Skull className="w-24 h-24 text-lte-accent" /> : <ArrowDownRight className="w-24 h-24 text-lte-accent" />}
              </div>
              <p className={`text-xs font-bold uppercase tracking-widest mb-1 transition-colors ${isGhostMode ? 'text-lte-accent/70' : 'text-lte-muted'}`}>
                {isGhostMode ? 'INTERCEPT DOWNLINK' : 'Download Speed'}
              </p>
              <div className="flex items-baseline gap-2">
                <span className={`text-4xl font-display font-bold transition-colors ${isGhostMode ? 'text-lte-accent' : 'text-white'}`}>{stats.throughput_dl.toFixed(1)}</span>
                <span className={`font-mono text-sm transition-colors ${isGhostMode ? 'text-lte-accent/50' : 'text-lte-muted'}`}>Mbps</span>
              </div>
              <div className="mt-4 h-1 w-full bg-lte-grid rounded-full overflow-hidden">
                <motion.div 
                  className={`h-full ${isGhostMode ? 'bg-lte-accent shadow-[0_0_10px_rgba(0,123,255,0.5)]' : 'bg-lte-accent'}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${(stats.throughput_dl / 150) * 100}%` }}
                />
              </div>
            </div>

            <div className={`glass-panel rounded-xl p-6 relative overflow-hidden group transition-all duration-500 ${isGhostMode ? 'bg-lte-accent/5 border-lte-accent/30 shadow-[0_0_20px_rgba(0,123,255,0.05)]' : ''}`}>
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                {isGhostMode ? <Zap className="w-24 h-24 text-lte-accent" /> : <ArrowUpRight className="w-24 h-24 text-emerald-400" />}
              </div>
              <p className={`text-xs font-bold uppercase tracking-widest mb-1 transition-colors ${isGhostMode ? 'text-lte-accent/70' : 'text-lte-muted'}`}>
                {isGhostMode ? 'INTERCEPT UPLINK' : 'Upload Speed'}
              </p>
              <div className="flex items-baseline gap-2">
                <span className={`text-4xl font-display font-bold transition-colors ${isGhostMode ? 'text-lte-accent' : 'text-white'}`}>{stats.throughput_ul.toFixed(1)}</span>
                <span className={`font-mono text-sm transition-colors ${isGhostMode ? 'text-lte-accent/50' : 'text-lte-muted'}`}>Mbps</span>
              </div>
              <div className="mt-4 h-1 w-full bg-lte-grid rounded-full overflow-hidden">
                <motion.div 
                  className={`h-full ${isGhostMode ? 'bg-lte-accent shadow-[0_0_10px_rgba(0,123,255,0.5)]' : 'bg-emerald-400'}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${(stats.throughput_ul / 50) * 100}%` }}
                />
              </div>
            </div>

            <div className={`glass-panel rounded-xl p-6 relative overflow-hidden group transition-all duration-500 ${isGhostMode ? 'bg-lte-accent/5 border-lte-accent/30 shadow-[0_0_20px_rgba(0,123,255,0.05)]' : ''}`}>
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <Layers className={`w-24 h-24 ${isGhostMode ? 'text-lte-accent' : 'text-blue-400'}`} />
              </div>
              <p className={`text-xs font-bold uppercase tracking-widest mb-1 transition-colors ${isGhostMode ? 'text-lte-accent/70' : 'text-lte-muted'}`}>
                Carrier Aggregation
              </p>
              <div className="flex items-center gap-2">
                <span className={`text-2xl font-display font-bold transition-colors ${
                  stats.ca_active 
                    ? (isGhostMode ? 'text-lte-accent' : 'text-emerald-400') 
                    : 'text-lte-muted'
                }`}>
                  {stats.ca_active ? 'ACTIVE' : 'INACTIVE'}
                </span>
                {stats.ca_active && (
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded border transition-colors ${
                    isGhostMode ? 'bg-lte-accent/10 border-lte-accent/30 text-lte-accent' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  }`}>
                    {stats.ca_config}
                  </span>
                )}
              </div>
              <p className="text-[10px] font-mono text-lte-muted mt-2">
                {stats.ca_active ? 'Multi-carrier synchronization established' : 'Single carrier mode'}
              </p>
            </div>
          </div>

          {/* New Section: Subscriber Tracker */}
          <section className={`glass-panel rounded-xl p-6 border-l-4 transition-all duration-500 ${
            isGhostMode ? 'border-lte-accent bg-lte-accent/5 shadow-[0_0_30px_rgba(0,123,255,0.1)]' : 'border-lte-blue bg-lte-blue/5'
          }`}>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 transition-colors ${
                  isGhostMode ? 'text-lte-accent ghost-glitch' : 'text-lte-blue'
                }`} data-text={isGhostMode ? 'Ghost Tracker (Deep Core Intercept)' : undefined}>
                  {isGhostMode ? <Skull className="w-4 h-4 animate-pulse" /> : <User className="w-4 h-4" />}
                  {isGhostMode ? 'Ghost Tracker (Deep Core Intercept)' : 'Subscriber Tracker (HLR/HSS)'}
                </h2>
                {isGhostMode && (
                  <span className="bg-lte-accent/20 text-lte-accent text-[8px] px-2 py-0.5 rounded-full font-bold animate-pulse">CLASSIFIED</span>
                )}
              </div>
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => {
                    setIsGhostMode(!isGhostMode);
                    if (!isGhostMode) toast.warning("GHOST MODE ACTIVATED: Unauthorized Access Detected");
                    else toast.info("Ghost Mode Deactivated. Returning to standard HSS access.");
                  }}
                  className={`flex items-center gap-2 px-3 py-1 rounded-full text-[9px] font-bold transition-all ${
                    isGhostMode ? 'bg-lte-accent text-white' : 'bg-white/5 text-lte-muted hover:text-white'
                  }`}
                >
                  {isGhostMode ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  {isGhostMode ? 'GHOST MODE ON' : 'GHOST MODE OFF'}
                </button>
                <div className="flex items-center gap-2">
                  <ShieldCheck className={`w-4 h-4 transition-colors ${isGhostMode ? 'text-lte-accent' : 'text-lte-blue/50'}`} />
                  <span className="text-[10px] font-mono text-lte-muted">{isGhostMode ? 'BYPASSING SECURITY' : 'SECURE CORE ACCESS'}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Input Side */}
              <div className="space-y-4">
                <p className="text-[10px] text-lte-muted uppercase font-bold tracking-wider">Target MSISDN</p>
                <form onSubmit={handleTrackSubscriber} className="flex gap-2">
                  <div className="relative flex-1">
                    <Smartphone className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors ${isGhostMode ? 'text-lte-accent' : 'text-lte-muted'}`} />
                    <input 
                      type="text" 
                      placeholder="+1 (XXX) XXX-XXXX"
                      className={`w-full bg-black/40 border rounded-lg py-2 pl-10 pr-4 text-xs font-mono text-white outline-none transition-all ${
                        isGhostMode ? 'border-lte-accent/50 focus:border-lte-accent shadow-[inset_0_0_10px_rgba(0,123,255,0.1)]' : 'border-lte-grid focus:border-lte-blue'
                      }`}
                      value={trackedCellNum}
                      onChange={(e) => setTrackedCellNum(e.target.value)}
                    />
                  </div>
                  <button 
                    type="submit"
                    disabled={isTracking}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                      isGhostMode ? 'bg-lte-accent hover:shadow-[0_0_15px_rgba(0,123,255,0.4)]' : 'bg-lte-blue hover:bg-blue-600'
                    } text-white disabled:opacity-50`}
                  >
                    {isTracking ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    ) : (
                      isGhostMode ? <Scan className="w-4 h-4" /> : <Search className="w-4 h-4" />
                    )}
                    {isGhostMode ? 'INTERCEPT' : 'TRACK'}
                  </button>
                </form>
                
                {isGhostMode && (
                  <div className="bg-black/60 rounded border border-lte-accent/20 p-3 font-mono text-[9px] text-lte-accent/80 space-y-1 overflow-hidden h-24">
                    <div className="flex items-center gap-2 border-b border-lte-accent/10 pb-1 mb-1">
                      <Terminal className="w-3 h-3" />
                      <span className="font-bold">CORE_TERMINAL_V4.2</span>
                    </div>
                    {terminalLogs.map((log, i) => (
                      <motion.p 
                        key={i}
                        initial={{ opacity: 0, x: -5 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="truncate"
                      >
                        {log}
                      </motion.p>
                    ))}
                    {isTracking && (
                      <motion.span 
                        animate={{ opacity: [0, 1] }} 
                        transition={{ repeat: Infinity, duration: 0.5 }}
                        className="inline-block w-1.5 h-3 bg-lte-accent ml-1"
                      />
                    )}
                  </div>
                )}
                
                <p className="text-[9px] text-lte-muted italic">
                  {isGhostMode ? 'Warning: Interception may trigger network-wide IDS alerts.' : 'Note: Tracking requires authorization from the MME/HSS core node.'}
                </p>
              </div>

              {/* Result Side */}
              <div className={`rounded-lg border p-4 min-h-[120px] flex flex-col justify-center transition-all ${
                isGhostMode ? 'bg-lte-accent/5 border-lte-accent/30' : 'bg-black/40 border-lte-grid'
              }`}>
                <AnimatePresence mode="wait">
                  {subscriberData ? (
                    <motion.div 
                      key="result"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="space-y-3"
                    >
                      <div className="flex justify-between items-center border-b border-lte-grid pb-2">
                        <div className="flex flex-col">
                          <span className="text-[10px] text-lte-muted uppercase font-bold">Target MSISDN</span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono text-white">{subscriberData.msisdn}</span>
                            <button 
                              onClick={() => {
                                navigator.clipboard.writeText(subscriberData.msisdn);
                                toast.success("MSISDN copied to clipboard");
                              }}
                              className="text-lte-accent hover:text-white transition-colors"
                              title="Copy MSISDN"
                            >
                              <Smartphone className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            subscriberData.status === 'ATTACHED' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-yellow-500/20 text-yellow-400'
                          }`}>
                            {isGhostMode && subscriberData.status === 'ATTACHED' ? 'INTERCEPTED' : subscriberData.status}
                          </span>
                          <button 
                            onClick={() => setSubscriberData(null)}
                            className="p-1 text-lte-muted hover:text-white transition-colors"
                            title="Clear Results"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4 text-[10px] font-mono">
                        <div>
                          <p className="text-lte-muted uppercase mb-1 flex items-center justify-between">
                            <span>IMSI</span>
                            <button 
                              onClick={() => {
                                navigator.clipboard.writeText(subscriberData.imsi);
                                toast.success("IMSI copied to clipboard");
                              }}
                              className="text-lte-accent hover:text-white transition-colors"
                              title="Copy IMSI"
                            >
                              <Database className="w-2.5 h-2.5" />
                            </button>
                          </p>
                          <p className="text-white">{subscriberData.imsi}</p>
                        </div>
                        <div>
                          <p className="text-lte-muted uppercase mb-1 flex items-center justify-between">
                            <span>Last Seen</span>
                            <button 
                              onClick={() => {
                                navigator.clipboard.writeText(subscriberData.lastSeen);
                                toast.success("Last seen time copied to clipboard");
                              }}
                              className="text-lte-accent hover:text-white transition-colors"
                              title="Copy Last Seen"
                            >
                              <Clock className="w-2.5 h-2.5" />
                            </button>
                          </p>
                          <p className="text-white">{subscriberData.lastSeen}</p>
                        </div>
                        <div className="col-span-2">
                          <p className="text-lte-muted uppercase mb-1 flex items-center justify-between">
                            <span>Current Location (Cell)</span>
                            <button 
                              onClick={() => {
                                navigator.clipboard.writeText(subscriberData.location);
                                toast.success("Location copied to clipboard");
                              }}
                              className="text-lte-accent hover:text-white transition-colors"
                              title="Copy Location"
                            >
                              <MapPin className="w-2.5 h-2.5" />
                            </button>
                          </p>
                          <div className={`flex items-center gap-2 ${isGhostMode ? 'text-lte-accent' : 'text-lte-blue'}`}>
                            <MapPin className="w-3 h-3" />
                            <span>{subscriberData.location}</span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div 
                      key="placeholder"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="text-center space-y-2"
                    >
                      {isGhostMode ? <Skull className="w-8 h-8 text-lte-accent/30 mx-auto" /> : <History className="w-8 h-8 text-lte-grid mx-auto" />}
                      <p className="text-xs text-lte-muted">
                        {isGhostMode ? 'Awaiting target MSISDN for deep core intercept...' : 'Enter a number to query the HSS database'}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Ghost Metrics (Only in Ghost Mode) */}
              <div className={`rounded-lg border p-4 transition-all ${
                isGhostMode ? 'bg-lte-accent/5 border-lte-accent/30 opacity-100' : 'opacity-0 pointer-events-none'
              }`}>
                <p className="text-[10px] text-lte-accent uppercase font-bold mb-3 flex items-center gap-2">
                  <Zap className="w-3 h-3" />
                  Intercept Metrics
                </p>
                {ghostMetrics ? (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[9px] font-mono">
                        <span className="text-lte-muted">SIGNAL QUALITY</span>
                        <span className="text-lte-accent">{ghostMetrics.interception.toFixed(1)}%</span>
                      </div>
                      <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                        <motion.div 
                          className="h-full bg-lte-accent"
                          initial={{ width: 0 }}
                          animate={{ width: `${ghostMetrics.interception}%` }}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 text-[9px] font-mono">
                      <div className="flex justify-between">
                        <span className="text-lte-muted">ENCRYPTION</span>
                        <span className="text-red-400">{ghostMetrics.encryption}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-lte-muted">FINGERPRINT</span>
                        <span className="text-white">{ghostMetrics.fingerprint}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center">
                    <p className="text-[9px] text-lte-muted italic">No active intercept data</p>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* New Section: Data Source Configuration */}
          <section className={`glass-panel rounded-xl p-6 border-l-4 transition-all duration-500 ${
            isGhostMode ? 'border-lte-accent bg-lte-accent/5 shadow-[0_0_20px_rgba(0,123,255,0.1)]' : 'border-lte-accent bg-lte-accent/5'
          }`}>
            <div className="flex items-center justify-between mb-6">
              <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 transition-colors duration-500 ${
                isGhostMode ? 'text-lte-accent' : 'text-lte-accent'
              }`}>
                {isGhostMode ? <Skull className="w-4 h-4" /> : <Database className="w-4 h-4" />}
                {isGhostMode ? 'SYSTEM EXPLOIT MANAGER' : 'Data Source Configuration'}
              </h2>
              <div className="flex items-center gap-2">
                <Shield className={`w-4 h-4 ${isGhostMode ? 'text-lte-accent' : 'text-lte-accent/50'}`} />
                <span className="text-[10px] font-mono text-lte-muted uppercase tracking-tighter">
                  {isGhostMode ? 'Encrypted Tunnel Manager' : 'Encrypted Connection Manager'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
              {/* Add New Source Form */}
              <div className="xl:col-span-1 space-y-4 border-r border-lte-grid pr-0 xl:pr-8">
                <p className="text-[10px] text-lte-muted uppercase font-bold tracking-wider">Register New System</p>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[9px] text-lte-muted uppercase font-mono">Source Name</label>
                    <input 
                      type="text" 
                      placeholder="e.g. Regional OSS"
                      className="w-full bg-black/40 border border-lte-grid rounded py-1.5 px-3 text-xs text-white focus:border-lte-accent outline-none transition-colors"
                      value={newSource.name || ''}
                      onChange={(e) => setNewSource(prev => ({ ...prev, name: e.target.value }))}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[9px] text-lte-muted uppercase font-mono">Type</label>
                      <select 
                        className="w-full bg-black/40 border border-lte-grid rounded py-1.5 px-2 text-xs text-white focus:border-lte-accent outline-none transition-colors"
                        value={newSource.type}
                        onChange={(e) => setNewSource(prev => ({ ...prev, type: e.target.value as any }))}
                      >
                        <option value="SQL">SQL DB</option>
                        <option value="REST">REST API</option>
                        <option value="SNMP">SNMP</option>
                        <option value="KAFKA">KAFKA</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] text-lte-muted uppercase font-mono">Refresh (s)</label>
                      <input 
                        type="number" 
                        className="w-full bg-black/40 border border-lte-grid rounded py-1.5 px-3 text-xs text-white focus:border-lte-accent outline-none transition-colors"
                        value={newSource.refreshInterval}
                        onChange={(e) => setNewSource(prev => ({ ...prev, refreshInterval: parseInt(e.target.value) }))}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] text-lte-muted uppercase font-mono">Endpoint / Connection String</label>
                    <div className="relative">
                      <Link className="absolute left-3 top-1/2 -translate-y-1/2 w-3 h-3 text-lte-muted" />
                      <input 
                        type="text" 
                        placeholder="https://api.net.com/v1"
                        className="w-full bg-black/40 border border-lte-grid rounded py-1.5 pl-9 pr-3 text-xs text-white focus:border-lte-accent outline-none transition-colors"
                        value={newSource.endpoint || ''}
                        onChange={(e) => setNewSource(prev => ({ ...prev, endpoint: e.target.value }))}
                      />
                    </div>
                  </div>
                  <button 
                    onClick={handleAddSource}
                    className="w-full bg-lte-accent hover:bg-blue-600 text-white py-2 rounded font-bold text-[10px] uppercase tracking-widest transition-colors flex items-center justify-center gap-2"
                  >
                    <Plus className="w-3 h-3" />
                    Add Data Source
                  </button>
                </div>
              </div>

              {/* Active Sources List */}
              <div className="xl:col-span-2 space-y-4">
                <p className="text-[10px] text-lte-muted uppercase font-bold tracking-wider">Active Monitoring Nodes</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {dataSources.map(source => (
                    <div key={source.id} className="p-3 rounded-lg bg-black/40 border border-lte-grid hover:border-lte-accent/30 transition-all group">
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex items-center gap-2">
                          <div className={`p-1.5 rounded bg-white/5 ${
                            source.status === 'CONNECTED' ? 'text-lte-accent' : 'text-red-400'
                          }`}>
                            <Server className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <h3 className="text-[11px] font-bold text-white uppercase">{source.name}</h3>
                            <p className="text-[9px] text-lte-muted font-mono">{source.type} • {source.refreshInterval}s sync</p>
                          </div>
                        </div>
                        <button 
                          onClick={() => handleDeleteSource(source.id)}
                          className="text-lte-muted hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 px-2 py-1 bg-white/5 rounded text-[9px] font-mono text-lte-muted truncate">
                          <Link className="w-2.5 h-2.5 flex-shrink-0" />
                          {source.endpoint}
                        </div>
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-1.5">
                            <div className={`w-1.5 h-1.5 rounded-full ${
                              source.status === 'CONNECTED' ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
                            }`}></div>
                            <span className={`text-[9px] font-bold ${
                              source.status === 'CONNECTED' ? 'text-emerald-400' : 'text-red-400'
                            }`}>{source.status}</span>
                          </div>
                          {source.lastSync && (
                            <span className="text-[9px] text-lte-muted font-mono italic">Last Sync: {source.lastSync}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Global Network Map */}
          <section className="glass-panel rounded-xl p-6 border-l-4 border-lte-blue bg-lte-blue/5">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xs font-bold uppercase tracking-widest text-lte-muted flex items-center gap-2">
                <Globe className="w-4 h-4 text-lte-accent" />
                Global Network Deployment Map
              </h2>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-lte-accent rounded-full"></div>
                  <span className="text-[10px] font-mono text-lte-muted">ACTIVE SITE</span>
                </div>
                <div className="text-[10px] font-mono text-lte-muted">TOTAL SITES: {MOCK_SITES.length}</div>
              </div>
            </div>

            <div className="h-[400px] rounded-lg border border-lte-grid overflow-hidden relative z-0">
              <MapContainer 
                center={[48.8566, 2.3522]} 
                zoom={3} 
                scrollWheelZoom={true} 
                className="h-full w-full"
              >
                <MapUpdater center={[stats.lat, stats.lon]} />
                <LayersControl position="topright">
                  <LayersControl.BaseLayer checked name="Standard Map">
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                  </LayersControl.BaseLayer>
                  <LayersControl.BaseLayer name="Satellite View">
                    <TileLayer
                      attribution='&copy; <a href="https://www.esri.com/">Esri</a>'
                      url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                    />
                  </LayersControl.BaseLayer>

                  <LayersControl.Overlay checked name="Cell Tower Network">
                    <LayerGroup>
                      {MOCK_SITES.map((site) => (
                        <React.Fragment key={site.eci}>
                          <Marker 
                            position={[site.lat, site.lon]}
                            eventHandlers={{
                              click: () => {
                                handleSelectSite(site);
                                toast.info(`Switched to site: ${site.sector_id}`);
                              },
                            }}
                            icon={L.divIcon({
                              className: 'custom-div-icon',
                              html: `<div style="background-color: ${isGhostMode ? '#007bff' : '#007bff'}; width: 12px; height: 12px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 10px ${isGhostMode ? 'rgba(0,123,255,0.8)' : 'rgba(0,123,255,0.5)'};"></div>`,
                              iconSize: [12, 12],
                              iconAnchor: [6, 6]
                            })}
                          >
                            <Popup>
                              <div className="p-1">
                                <p className="text-xs font-bold text-slate-800 mb-1">{site.sector_id}</p>
                                <p className="text-[10px] text-slate-600 font-mono">ECI: {site.eci} • Band: {site.band}</p>
                                <button 
                                  onClick={() => handleSelectSite(site)}
                                  className="mt-2 w-full bg-lte-blue text-white text-[10px] py-1 rounded font-bold uppercase"
                                >
                                  Select Site
                                </button>
                              </div>
                            </Popup>
                          </Marker>
                          {isGhostMode && stats.eci === site.eci && (
                            <Circle 
                              center={[site.lat, site.lon]}
                              radius={500}
                              pathOptions={{ 
                                color: '#007bff', 
                                fillColor: '#007bff', 
                                fillOpacity: 0.1,
                                weight: 1,
                                dashArray: '5, 5'
                              }}
                            />
                          )}
                        </React.Fragment>
                      ))}
                    </LayerGroup>
                  </LayersControl.Overlay>
                </LayersControl>
              </MapContainer>
            </div>
          </section>

          {/* Ghost Terminal Section */}
          {isGhostMode && (
            <section className="glass-panel rounded-xl p-5 border border-lte-accent/30 bg-black/80 font-mono text-[10px] space-y-4">
              <div className="flex items-center justify-between border-b border-lte-accent/20 pb-2">
                <div className="flex items-center gap-2 text-lte-accent">
                  <Terminal className="w-3 h-3" />
                  <span className="font-bold uppercase tracking-widest ghost-glitch" data-text="Z-CORE GHOST TERMINAL">Z-CORE GHOST TERMINAL</span>
                </div>
                <div className="flex gap-1">
                  <div className="w-2 h-2 rounded-full bg-red-500/50" />
                  <div className="w-2 h-2 rounded-full bg-yellow-500/50" />
                  <div className="w-2 h-2 rounded-full bg-emerald-500/50" />
                </div>
              </div>

              {/* Real-time Traffic Stats */}
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-4 p-2 bg-lte-accent/5 rounded border border-lte-accent/10">
                  <div className="space-y-1">
                    <div className="flex justify-between text-lte-accent/50 text-[8px] uppercase">
                      <span>Packets/Sec</span>
                      <Activity className="w-2 h-2 animate-pulse" />
                    </div>
                    <div className="text-lte-accent font-bold text-xs tabular-nums">
                      {ghostTraffic.pps.toLocaleString()} <span className="text-[8px] font-normal">PPS</span>
                    </div>
                    <div className="h-0.5 bg-lte-accent/10 rounded-full overflow-hidden">
                      <motion.div 
                        className="h-full bg-lte-accent"
                        animate={{ width: `${(ghostTraffic.pps / 6000) * 100}%` }}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-lte-accent/50 text-[8px] uppercase">
                      <span>Bandwidth</span>
                      <Zap className="w-2 h-2" />
                    </div>
                    <div className="text-lte-accent font-bold text-xs tabular-nums">
                      {ghostTraffic.bandwidth} <span className="text-[8px] font-normal">MB/S</span>
                    </div>
                    <div className="h-0.5 bg-lte-accent/10 rounded-full overflow-hidden">
                      <motion.div 
                        className="h-full bg-lte-accent"
                        animate={{ width: `${(ghostTraffic.bandwidth / 150) * 100}%` }}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-lte-accent/50 text-[8px] uppercase">
                      <span>Intercepted</span>
                      <Shield className="w-2 h-2" />
                    </div>
                    <div className="text-lte-accent font-bold text-xs tabular-nums">
                      {ghostTraffic.intercepted.toLocaleString()} <span className="text-[8px] font-normal">PKTS</span>
                    </div>
                    <div className="h-0.5 bg-lte-accent/10 rounded-full overflow-hidden">
                      <div className="h-full bg-lte-accent/40 w-full animate-pulse" />
                    </div>
                  </div>
                </div>

                {/* Traffic Sparkline */}
                <div className="h-8 flex items-end gap-0.5 px-1 bg-black/40 rounded border border-lte-accent/5">
                  {ghostTraffic.history.map((val, i) => (
                    <motion.div
                      key={i}
                      className="flex-1 bg-lte-accent/30 rounded-t-sm"
                      initial={{ height: 0 }}
                      animate={{ height: `${(val / 6000) * 100}%` }}
                      transition={{ duration: 0.5 }}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-1 h-32 overflow-y-auto scrollbar-hide ghost-chromatic">
                {ghostLogs.length > 0 ? ghostLogs.map((log, i) => (
                  <div key={i} className="flex gap-2">
                    <span className="text-lte-accent/40">{">>"}</span>
                    <span className="text-lte-accent leading-relaxed">{log}</span>
                  </div>
                )) : (
                  <div className="text-lte-accent/30 italic">Waiting for target acquisition...</div>
                )}
                <div className="flex gap-2 animate-pulse">
                  <span className="text-lte-accent/40">{">>"}</span>
                  <span className="text-lte-accent">SYSTEM_IDLE: LISTENING FOR CELL BROADCAST...</span>
                  <span className="w-1.5 h-3 bg-lte-accent inline-block align-middle" />
                </div>
              </div>
            </section>
          )}

          {/* Network Architecture Visualization */}
          <section className={`glass-panel rounded-xl p-6 transition-all duration-500 ${isGhostMode ? 'border-lte-accent/30 bg-lte-accent/5' : ''}`}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xs font-bold uppercase tracking-widest text-lte-muted flex items-center gap-2">
                {isGhostMode ? <Skull className="w-4 h-4 text-lte-accent" /> : <Globe className="w-4 h-4 text-lte-accent" />}
                {isGhostMode ? 'Z-GHOST DEEP INTERCEPT ARCHITECTURE' : 'LTE Architecture Status (EPC / E-UTRAN)'}
              </h2>
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full animate-pulse ${isGhostMode ? 'bg-lte-accent' : 'bg-emerald-500'}`}></span>
                <span className={`text-[10px] font-mono ${isGhostMode ? 'text-lte-accent' : 'text-emerald-400'}`}>
                  {isGhostMode ? 'INTERCEPT ACTIVE' : 'CONNECTED'}
                </span>
              </div>
            </div>

            <div className={`relative h-64 border rounded-lg flex items-center justify-around px-4 transition-all duration-500 ${
              isGhostMode ? 'bg-black/60 border-lte-accent/20' : 'bg-black/40 border-lte-grid'
            }`}>
              {/* UE */}
              <ArchNode icon={<Wifi className="w-5 h-5" />} label="UE" sub={isGhostMode ? "Target Device" : "User Equipment"} active isGhostMode={isGhostMode} />
              
              <Connector active isGhostMode={isGhostMode} />

              {/* eNodeB */}
              <ArchNode icon={<Radio className="w-5 h-5" />} label="eNodeB" sub={isGhostMode ? "Intercept Node" : "E-UTRAN Node"} active isGhostMode={isGhostMode} />

              <Connector active isGhostMode={isGhostMode} />

              {/* MME / S-GW */}
              <div className="flex flex-col gap-4">
                <ArchNode icon={<Cpu className="w-4 h-4" />} label="MME" sub={isGhostMode ? "Bypass Active" : "Control Plane"} active isGhostMode={isGhostMode} />
                <ArchNode icon={<Database className="w-4 h-4" />} label="S-GW" sub={isGhostMode ? "Data Intercept" : "User Plane"} active isGhostMode={isGhostMode} />
              </div>

              <Connector active isGhostMode={isGhostMode} />

              {/* P-GW / PDN */}
              <ArchNode icon={<Globe className="w-5 h-5" />} label="P-GW" sub={isGhostMode ? "Deep Core Exit" : "Internet Exit"} active isGhostMode={isGhostMode} />
            </div>

            <div className="mt-6 grid grid-cols-3 gap-4">
              <div className="p-3 bg-white/5 rounded-lg border border-lte-grid">
                <p className="text-[10px] font-bold text-lte-muted uppercase mb-1">Protocol Stack</p>
                <p className="text-xs font-mono">RRC / PDCP / RLC / MAC</p>
              </div>
              <div className="p-3 bg-white/5 rounded-lg border border-lte-grid">
                <p className="text-[10px] font-bold text-lte-muted uppercase mb-1">Interfaces</p>
                <p className="text-xs font-mono">S1-MME / S1-U / X2</p>
              </div>
              <div className="p-3 bg-white/5 rounded-lg border border-lte-grid">
                <p className="text-[10px] font-bold text-lte-muted uppercase mb-1">Modulation</p>
                <p className="text-xs font-mono">256-QAM / 4x4 MIMO</p>
              </div>
            </div>
          </section>

          {/* New Section: Alert History */}
          <section className="glass-panel rounded-xl p-6 border-l-4 border-red-500 bg-red-500/5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-bold uppercase tracking-widest text-red-500 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Alert History
              </h2>
              <button 
                onClick={() => setAlerts([])}
                className="text-[10px] font-mono text-lte-muted hover:text-white transition-colors uppercase underline"
              >
                Clear Log
              </button>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
              <AnimatePresence initial={false}>
                {alerts.length > 0 ? (
                  alerts.map((alert) => (
                    <motion.div
                      key={alert.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      className={`p-3 rounded-lg border flex items-start gap-3 ${
                        alert.type === 'error' ? 'bg-red-500/10 border-red-500/20' : 'bg-yellow-500/10 border-yellow-500/20'
                      }`}
                    >
                      <div className={`mt-0.5 p-1 rounded ${alert.type === 'error' ? 'bg-red-500' : 'bg-yellow-500'}`}>
                        <AlertTriangle className="w-3 h-3 text-white" />
                      </div>
                      <div className="flex-1">
                        <div className="flex justify-between items-center mb-1">
                          <span className={`text-[10px] font-bold uppercase ${alert.type === 'error' ? 'text-red-400' : 'text-yellow-400'}`}>
                            {alert.type === 'error' ? 'Critical' : 'Warning'}
                          </span>
                          <span className="text-[9px] font-mono text-lte-muted">{alert.time}</span>
                        </div>
                        <p className="text-xs text-white leading-tight">{alert.message}</p>
                      </div>
                    </motion.div>
                  ))
                ) : (
                  <div className="py-8 text-center text-xs text-lte-muted italic">
                    No active alerts. Network status stable.
                  </div>
                )}
              </AnimatePresence>
            </div>
          </section>
        </div>
      </main>

      {/* Footer Status Bar */}
      <footer className={`h-10 border-t bg-lte-dark/80 backdrop-blur-md flex items-center justify-between px-6 text-[10px] font-mono transition-all duration-500 ${
        isGhostMode ? 'border-lte-accent/30 text-lte-accent' : 'border-lte-grid text-lte-muted'
      }`}>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full ${isGhostMode ? 'bg-lte-accent animate-pulse' : 'bg-lte-accent'}`}></span>
            <span>LATENCY: {isGhostMode ? '0.2ms' : '18ms'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full ${isGhostMode ? 'bg-lte-accent animate-pulse' : 'bg-lte-accent'}`}></span>
            <span>JITTER: {isGhostMode ? '0.1ms' : '2ms'}</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span>{isGhostMode ? 'PLMN: 000-00 (GHOST PROTOCOL)' : 'PLMN: 208-10 (SFR FR)'}</span>
          <span>TAC: {isGhostMode ? '66666' : '14502'}</span>
          <span className={isGhostMode ? 'text-white' : 'text-lte-accent'}>ENB ID: {isGhostMode ? 'GHOST-X' : '12894'}</span>
        </div>
      </footer>
      <SupportChat isGhostMode={isGhostMode} stats={stats} />
    </div>
  );
}

function KPICard({ label, value, desc, trend, isGhostMode }: { label: string, value: string, desc: string, trend: 'up' | 'down', isGhostMode?: boolean }) {
  return (
    <div className={`p-4 rounded-lg bg-white/5 border transition-all duration-500 group ${
      isGhostMode ? 'border-lte-accent/30 bg-lte-accent/5 shadow-[0_0_15px_rgba(0,123,255,0.05)] hover:shadow-[0_0_20px_rgba(0,123,255,0.15)]' : 'border-lte-grid hover:border-lte-accent/30'
    }`}>
      <div className="flex justify-between items-start mb-1">
        <span className={`text-xs font-mono transition-colors duration-500 ${isGhostMode ? 'text-lte-accent/70' : 'text-lte-muted'}`}>{label}</span>
        {trend === 'up' ? (
          <ArrowUpRight className={`w-3 h-3 transition-opacity ${isGhostMode ? 'text-lte-accent opacity-100' : 'text-emerald-400 opacity-0 group-hover:opacity-100'}`} />
        ) : (
          <ArrowDownRight className={`w-3 h-3 transition-opacity ${isGhostMode ? 'text-red-400 opacity-100' : 'text-red-400 opacity-0 group-hover:opacity-100'}`} />
        )}
      </div>
      <div className={`text-xl font-display font-bold mb-1 transition-colors duration-500 ${isGhostMode ? 'text-lte-accent ghost-glitch' : 'text-white'}`} data-text={isGhostMode ? value : undefined}>{value}</div>
      <p className={`text-[10px] italic transition-colors duration-500 ${isGhostMode ? 'text-lte-accent/50' : 'text-lte-muted'}`}>{desc}</p>
    </div>
  );
}

function ArchNode({ icon, label, sub, active, isGhostMode }: { icon: React.ReactNode, label: string, sub: string, active: boolean, isGhostMode?: boolean }) {
  return (
    <div className={`flex flex-col items-center gap-2 p-3 rounded-lg border transition-all duration-500 ${
      active 
        ? (isGhostMode ? 'border-lte-accent bg-lte-accent/20 shadow-[0_0_15px_rgba(0,242,255,0.2)]' : 'border-lte-accent bg-lte-accent/10') 
        : (isGhostMode ? 'border-lte-accent/10 opacity-20' : 'border-lte-grid opacity-40')
    }`}>
      <div className={active ? (isGhostMode ? 'text-lte-accent animate-pulse' : 'text-lte-accent') : 'text-lte-muted'}>{icon}</div>
      <div className="text-center">
        <p className={`text-[10px] font-bold uppercase tracking-tighter ${isGhostMode && active ? 'text-lte-accent' : ''}`}>{label}</p>
        <p className={`text-[8px] font-mono uppercase opacity-60 whitespace-nowrap ${isGhostMode && active ? 'text-lte-accent/70' : 'text-lte-muted'}`}>{sub}</p>
      </div>
    </div>
  );
}

function Connector({ active, isGhostMode }: { active: boolean, isGhostMode?: boolean }) {
  return (
    <div className="flex-1 h-[1px] relative">
      <div className={`absolute inset-0 ${
        active 
          ? (isGhostMode ? 'bg-lte-accent/50 shadow-[0_0_10px_rgba(0,242,255,0.4)]' : 'bg-lte-accent/30') 
          : (isGhostMode ? 'bg-lte-accent/5' : 'bg-lte-grid')
      }`}></div>
      {active && (
        <motion.div 
          className={`absolute top-[-2px] w-1 h-1 rounded-full ${isGhostMode ? 'bg-lte-accent shadow-[0_0_10px_rgba(0,242,255,1)]' : 'bg-lte-accent shadow-[0_0_8px_rgba(56,189,248,0.8)]'}`}
          animate={{ left: ['0%', '100%'] }}
          transition={{ duration: isGhostMode ? 1.5 : 2, repeat: Infinity, ease: "linear" }}
        />
      )}
    </div>
  );
}

function MapUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center);
  }, [center, map]);
  return null;
}
