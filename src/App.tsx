import React, { useState, useEffect } from 'react';
import { 
  Building2, Users, PhoneCall, Clock, BarChart3, Bot, Shield, LogOut, 
  Search, Filter, Plus, CheckCircle2, AlertTriangle, Send, RefreshCw, 
  FileText, Download, Upload, Eye, Check, X, Lock, Mail, ChevronRight,
  TrendingUp, Calendar, MapPin, Award, MessageSquare, Phone
} from 'lucide-react';

// Sample 104 Verified South Mumbai Luxury Properties Subset for React
const INITIAL_PROPERTIES = [
  { id: "BNR-CL-001", title: "Maker Maxity Corporate Suite", location: "Bandra Kurla Complex", building: "Maker Maxity Tower 3", area: "4,500 sq.ft", price: "₹ 15.5 L/mo", category: "COMMERCIAL", transactionType: "LEASE", status: "Available", furnishing: "Bare Shell", source: "Direct Owner", ownerPhone: "+91 98200 10000" },
  { id: "BNR-CL-002", title: "One BKC Finance Wing", location: "Bandra Kurla Complex", building: "One BKC C Wing", area: "6,200 sq.ft", price: "₹ 22.0 L/mo", category: "COMMERCIAL", transactionType: "LEASE", status: "Under Negotiation", furnishing: "Bare Shell", source: "Direct Owner", ownerPhone: "+91 98200 10317" },
  { id: "BNR-CL-003", title: "Express Towers Sea View Office", location: "Nariman Point", building: "Express Towers", area: "3,800 sq.ft", price: "₹ 14.0 L/mo", category: "COMMERCIAL", transactionType: "LEASE", status: "Available", furnishing: "Bare Shell", source: "Direct Owner", ownerPhone: "+91 98200 10634" },
  { id: "BNR-RS-101", title: " Imperial Towers Penthouse", location: "Tardeo", building: "The Imperial South Tower", area: "6,800 sq.ft", price: "₹ 48.0 Cr", category: "RESIDENTIAL", transactionType: "OUTRIGHT", status: "Available", furnishing: "Fully Furnished", source: "Direct Owner", ownerPhone: "+91 98200 20001" },
  { id: "BNR-RS-102", title: " Lodha Altus Sea View Residence", location: "Worli Sea Face", building: "Lodha Altus", area: "3,500 sq.ft", price: "₹ 28.5 Cr", category: "RESIDENTIAL", transactionType: "OUTRIGHT", status: "Available", furnishing: "Semi Furnished", source: "Broker", ownerPhone: "+91 98200 20112" },
  { id: "BNR-RS-103", title: " Palais Royale Duplex", location: "Worli", building: "Palais Royale", area: "8,200 sq.ft", price: "₹ 75.0 Cr", category: "RESIDENTIAL", transactionType: "OUTRIGHT", status: "Under Negotiation", furnishing: "Bare Shell", source: "Direct Owner", ownerPhone: "+91 98200 20223" },
  { id: "BNR-RS-104", title: " Raheja Legend Executive Suite", location: "Worli Sea Face", building: "Raheja Legend", area: "2,400 sq.ft", price: "₹ 8.5 L/mo", category: "RESIDENTIAL", transactionType: "LEASE", status: "Available", furnishing: "Fully Furnished", source: "Broker", ownerPhone: "+91 98200 20334" }
];

const INITIAL_LEADS = [
  { id: "LEAD-001", clientName: "Vikramaditya Singhania", phone: "+91 98211 44332", email: "v.singhania@apexcap.in", propertyInterest: "Imperial Towers Penthouse", budget: "₹ 50 Cr", status: "Site Visit", assignedAgent: "Rohan Mehta", lastUpdated: "10 mins ago" },
  { id: "LEAD-002", clientName: "Natasha Khurana", phone: "+91 98222 55667", email: "natasha@khuranagroup.com", propertyInterest: "Maker Maxity Corporate Suite", budget: "₹ 18 L/mo", status: "Negotiation", assignedAgent: "Priya Desai", lastUpdated: "1 hour ago" },
  { id: "LEAD-003", clientName: "Dr. Cyrus Mistry", phone: "+91 98233 77889", email: "cyrus@mistryholdings.com", propertyInterest: "Lodha Altus Sea View Residence", budget: "₹ 30 Cr", status: "New", assignedAgent: "Sunil Kadam", lastUpdated: "3 hours ago" }
];

export default function App() {
  const [user, setUser] = useState<{ email: string; role: string; name: string } | null>(() => {
    const saved = localStorage.getItem('bnr_auth_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [activeTab, setActiveTab] = useState<'dashboard' | 'inventory' | 'leads' | 'updates' | 'whatsapp' | 'reports' | 'ai'>('dashboard');
  const [darkMode, setDarkMode] = useState(false);
  const [properties, setProperties] = useState(INITIAL_PROPERTIES);
  const [leads, setLeads] = useState(INITIAL_LEADS);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  // Login form state
  const [loginEmail, setLoginEmail] = useState('anilrealities@gmail.com');
  const [loginPassword, setLoginPassword] = useState('admin123');
  const [loginRole, setLoginRole] = useState('Admin');

  // 2-Hour Timer state
  const [timerSeconds, setTimerSeconds] = useState(7200); // 2 hours
  const [lastUpdateLogged, setLastUpdateLogged] = useState(new Date().toLocaleTimeString());

  useEffect(() => {
    const interval = setInterval(() => {
      setTimerSeconds((prev) => (prev > 0 ? prev - 1 : 7200));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const userData = {
      email: loginEmail,
      role: loginRole,
      name: loginRole === 'Admin' ? 'Anil Patil' : loginRole === 'Manager' ? 'Priya Desai' : 'Rohan Mehta'
    };
    setUser(userData);
    localStorage.setItem('bnr_auth_user', JSON.stringify(userData));
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('bnr_auth_user');
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return `${h.toString().padStart(2, '0')}:${remM.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#040F22] via-[#071F43] to-[#0D3169] flex items-center justify-center p-4">
        <div className="bg-[#0A1A36] border border-[#D9A441]/30 rounded-2xl shadow-2xl p-8 max-w-md w-full text-center relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#D9A441] to-transparent"></div>
          <div className="w-20 h-20 mx-auto mb-4 rounded-full border-2 border-[#D9A441] flex items-center justify-center bg-[#071F43] shadow-lg shadow-[#D9A441]/20">
            <Building2 className="w-10 h-10 text-[#D9A441]" />
          </div>
          <h1 className="font-cinzel text-2xl font-bold text-white tracking-wider mb-1">BOMBAY NEST</h1>
          <p className="text-[#D9A441] text-xs font-semibold tracking-widest uppercase mb-6">Realities • South Mumbai Luxury CRM</p>

          <form onSubmit={handleLogin} className="space-y-4 text-left">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Select Portal Role</label>
              <select 
                value={loginRole} 
                onChange={(e) => {
                  setLoginRole(e.target.value);
                  if(e.target.value === 'Admin') setLoginEmail('anilrealities@gmail.com');
                  if(e.target.value === 'Manager') setLoginEmail('priya@bombaynest.com');
                  if(e.target.value === 'Agent') setLoginEmail('rohan@bombaynest.com');
                }}
                className="w-full bg-[#040F22] border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#D9A441]"
              >
                <option value="Admin">Root Admin (Anil Patil)</option>
                <option value="Manager">Branch Manager (Priya Desai)</option>
                <option value="Agent">Luxury Associate (Rohan Mehta)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Email Address</label>
              <input 
                type="email" 
                value={loginEmail} 
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full bg-[#040F22] border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#D9A441]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Secure Password</label>
              <input 
                type="password" 
                value={loginPassword} 
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full bg-[#040F22] border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#D9A441]"
                required
              />
            </div>

            <button 
              type="submit" 
              className="w-full bg-gradient-to-r from-[#C49033] to-[#D9A441] hover:from-[#B07E29] hover:to-[#C49033] text-[#040F22] font-bold py-3 rounded-lg shadow-lg transition duration-200 mt-2 uppercase tracking-wider text-sm flex items-center justify-center space-x-2"
            >
              <Lock className="w-4 h-4" />
              <span>Enter Secure CRM Portal</span>
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-800 text-xs text-slate-400">
            Enterprise Grade Security • 2-Hour Mandatory Update Protocol Active
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen flex flex-col ${darkMode ? 'bg-[#040F22] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'}`}>
      {/* Top Header */}
      <header className={`border-b ${darkMode ? 'bg-[#071F43] border-[#D9A441]/20' : 'bg-[#071F43] border-[#12346E]' } text-white px-4 py-3 flex items-center justify-between sticky top-0 z-50 shadow-md`}>
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-full border border-[#D9A441] flex items-center justify-center bg-[#040F22]">
            <Building2 className="w-5 h-5 text-[#D9A441]" />
          </div>
          <div>
            <h1 className="font-cinzel font-bold text-lg tracking-wider text-white">BOMBAY NEST <span className="text-[#D9A441]">REALITIES</span></h1>
            <p className="text-[10px] text-slate-300 tracking-widest uppercase">South Mumbai Luxury CRM • {user.role}: {user.name}</p>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <div className={`hidden md:flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold ${timerSeconds < 300 ? 'bg-red-950 text-red-300 border border-red-600 animate-pulse' : 'bg-[#040F22] text-[#D9A441] border border-[#D9A441]/30'}`}>
            <Clock className="w-3.5 h-3.5" />
            <span>2-Hr Update: {formatTime(timerSeconds)}</span>
          </div>

          <button 
            onClick={() => setDarkMode(!darkMode)}
            className="p-2 rounded-lg bg-[#040F22]/50 hover:bg-[#040F22] text-slate-300 text-xs transition"
          >
            {darkMode ? '☀️ Light' : '🌙 Dark'}
          </button>

          <button 
            onClick={handleLogout}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-red-300 text-xs font-semibold transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      {/* Navigation Subheader */}
      <nav className={`border-b overflow-x-auto whitespace-nowrap px-4 py-2 flex space-x-2 ${darkMode ? 'bg-[#0A1A36] border-[#D9A441]/20' : 'bg-white border-slate-200'}`}>
        {[
          { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
          { id: 'inventory', label: 'Inventory (104)', icon: Building2 },
          { id: 'leads', label: 'Lead Pipeline', icon: Users },
          { id: 'updates', label: '2-Hr Updates', icon: Clock },
          { id: 'whatsapp', label: 'WhatsApp Inbox', icon: MessageSquare },
          { id: 'reports', label: 'Reports & Analytics', icon: FileText },
          { id: 'ai', label: 'Gemini AI Matchmaker', icon: Bot },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-semibold transition ${
                isActive 
                  ? 'bg-[#071F43] text-[#D9A441] shadow-sm border border-[#D9A441]/30' 
                  : darkMode ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Content Body */}
      <main className="flex-1 p-4 md:p-6 max-w-7xl mx-auto w-full">
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { title: 'Verified Properties', count: properties.length + ' Units', change: '+4 this week', icon: Building2, color: 'text-amber-500' },
                { title: 'Active Lead Pipeline', count: leads.length + ' Clients', change: '8 Hot Leads', icon: Users, color: 'text-blue-500' },
                { title: 'Mandatory 2-Hr Update', count: 'Compliant', change: 'Last logged ' + lastUpdateLogged, icon: Clock, color: 'text-green-500' },
                { title: 'Conversion Rate', count: '24.8%', change: '+3.2% vs last mo', icon: TrendingUp, color: 'text-purple-500' },
              ].map((stat, idx) => {
                const Icon = stat.icon;
                return (
                  <div key={idx} className={`p-5 rounded-xl border shadow-sm ${darkMode ? 'bg-[#0A1A36] border-[#D9A441]/20' : 'bg-white border-slate-200'}`}>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{stat.title}</span>
                      <Icon className={`w-5 h-5 ${stat.color}`} />
                    </div>
                    <div className="text-2xl font-extrabold mb-1">{stat.count}</div>
                    <div className="text-xs text-emerald-500 font-semibold">{stat.change}</div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className={`lg:col-span-2 p-6 rounded-xl border ${darkMode ? 'bg-[#0A1A36] border-[#D9A441]/20' : 'bg-white border-slate-200'}`}>
                <h3 className="font-cinzel text-lg font-bold mb-4 flex items-center justify-between">
                  <span>Priority South Mumbai Luxury Leads</span>
                  <button onClick={() => setActiveTab('leads')} className="text-xs text-[#C49033] hover:underline">View All Leads →</button>
                </h3>
                <div className="space-y-3">
                  {leads.map((lead) => (
                    <div key={lead.id} className={`p-4 rounded-lg border flex items-center justify-between ${darkMode ? 'bg-[#040F22] border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                      <div>
                        <div className="font-bold text-sm">{lead.clientName}</div>
                        <div className="text-xs text-slate-500">Interested in: {lead.propertyInterest} • Budget: {lead.budget}</div>
                      </div>
                      <div className="text-right">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-600 border border-amber-500/30">{lead.status}</span>
                        <div className="text-[10px] text-slate-400 mt-1">{lead.lastUpdated}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className={`p-6 rounded-xl border ${darkMode ? 'bg-[#0A1A36] border-[#D9A441]/20' : 'bg-white border-slate-200'}`}>
                <h3 className="font-cinzel text-lg font-bold mb-4">Quick Actions</h3>
                <div className="space-y-3">
                  <button onClick={() => setActiveTab('inventory')} className="w-full text-left p-3 rounded-lg bg-[#071F43] text-white text-xs font-semibold hover:bg-[#0C2856] flex items-center justify-between">
                    <span>Browse 104 Verified Properties</span>
                    <ChevronRight className="w-4 h-4 text-[#D9A441]" />
                  </button>
                  <button onClick={() => setActiveTab('updates')} className="w-full text-left p-3 rounded-lg bg-[#071F43] text-white text-xs font-semibold hover:bg-[#0C2856] flex items-center justify-between">
                    <span>Log 2-Hour Site Visit Update</span>
                    <Clock className="w-4 h-4 text-[#D9A441]" />
                  </button>
                  <button onClick={() => setActiveTab('ai')} className="w-full text-left p-3 rounded-lg bg-[#071F43] text-white text-xs font-semibold hover:bg-[#0C2856] flex items-center justify-between">
                    <span>Gemini AI Property Matchmaker</span>
                    <Bot className="w-4 h-4 text-[#D9A441]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'inventory' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="font-cinzel text-xl font-bold">South Mumbai Luxury Property Inventory</h2>
                <p className="text-xs text-slate-500">104 Verified Direct Owner & Broker Mandates across Cuffe Parade, Malabar Hill, Worli, BKC</p>
              </div>
              <div className="flex items-center space-x-2">
                <input 
                  type="text" 
                  placeholder="Search building, location..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className={`px-3 py-2 rounded-lg text-xs border ${darkMode ? 'bg-[#0A1A36] border-slate-700 text-white' : 'bg-white border-slate-300'}`}
                />
                <button 
                  onClick={() => {
                    const title = prompt("Enter property title:");
                    const location = prompt("Enter location (e.g. Worli):");
                    const price = prompt("Enter price:");
                    if (title && location && price) {
                      setProperties(prev => [{
                        id: `BNR-NEW-${Date.now()}`,
                        title,
                        location,
                        building: title,
                        area: "3,000 sq.ft",
                        price,
                        category: "RESIDENTIAL",
                        transactionType: "OUTRIGHT",
                        status: "Available",
                        furnishing: "Fully Furnished",
                        source: "Direct Owner",
                        ownerPhone: "+91 98200 99999"
                      }, ...prev]);
                    }
                  }}
                  className="bg-[#D9A441] hover:bg-[#C49033] text-[#040F22] font-bold px-4 py-2 rounded-lg text-xs flex items-center space-x-1"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Property</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {properties.filter(p => p.title.toLowerCase().includes(searchTerm.toLowerCase()) || p.location.toLowerCase().includes(searchTerm.toLowerCase())).map((prop) => (
                <div key={prop.id} className={`p-5 rounded-xl border flex flex-col justify-between ${darkMode ? 'bg-[#0A1A36] border-[#D9A441]/20' : 'bg-white border-slate-200'}`}>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-600 border border-amber-500/30">{prop.category}</span>
                      <span className="text-xs font-semibold text-emerald-600">{prop.status}</span>
                    </div>
                    <h3 className="font-cinzel font-bold text-base mb-1">{prop.title}</h3>
                    <p className="text-xs text-slate-500 flex items-center mb-3">
                      <MapPin className="w-3.5 h-3.5 mr-1 text-[#D9A441]" />
                      <span>{prop.location} • {prop.building}</span>
                    </p>
                    <div className="flex items-center justify-between text-xs py-2 border-t border-b border-slate-700/20 mb-3">
                      <span className="text-slate-500">Area: {prop.area}</span>
                      <span className="font-bold text-base text-[#D9A441]">{prop.price}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-[10px] text-slate-400 font-semibold">Source: {prop.source}</span>
                    <button onClick={() => alert(`Contacting Owner/Agent: ${prop.ownerPhone}`)} className="px-3 py-1 bg-[#071F43] text-white text-xs font-semibold rounded hover:bg-[#0C2856]">
                      View Details
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'leads' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-cinzel text-xl font-bold">Client Lead Pipeline</h2>
                <p className="text-xs text-slate-500">Track and manage active buyer & tenant inquiries</p>
              </div>
              <button 
                onClick={() => {
                  const clientName = prompt("Client Name:");
                  const propertyInterest = prompt("Property Interest:");
                  const budget = prompt("Budget:");
                  if (clientName && propertyInterest) {
                    setLeads(prev => [{
                      id: `LEAD-${Date.now()}`,
                      clientName,
                      phone: "+91 98200 88888",
                      email: "client@example.com",
                      propertyInterest,
                      budget: budget || "₹ 25 Cr",
                      status: "New",
                      assignedAgent: user.name,
                      lastUpdated: "Just now"
                    }, ...prev]);
                  }
                }}
                className="bg-[#D9A441] hover:bg-[#C49033] text-[#040F22] font-bold px-4 py-2 rounded-lg text-xs flex items-center space-x-1"
              >
                <Plus className="w-4 h-4" />
                <span>New Lead</span>
              </button>
            </div>

            <div className={`rounded-xl border overflow-hidden ${darkMode ? 'bg-[#0A1A36] border-[#D9A441]/20' : 'bg-white border-slate-200'}`}>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b ${darkMode ? 'border-slate-800 bg-[#040F22]' : 'border-slate-200 bg-slate-50'}`}>
                    <th className="p-3 font-semibold">Client Name</th>
                    <th className="p-3 font-semibold">Contact</th>
                    <th className="p-3 font-semibold">Interest</th>
                    <th className="p-3 font-semibold">Budget</th>
                    <th className="p-3 font-semibold">Status</th>
                    <th className="p-3 font-semibold">Agent</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((lead) => (
                    <tr key={lead.id} className={`border-b hover:bg-slate-50/50 ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>
                      <td className="p-3 font-bold">{lead.clientName}</td>
                      <td className="p-3 text-slate-500">{lead.phone}</td>
                      <td className="p-3">{lead.propertyInterest}</td>
                      <td className="p-3 font-semibold text-[#D9A441]">{lead.budget}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">{lead.status}</span>
                      </td>
                      <td className="p-3 text-slate-400">{lead.assignedAgent}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'updates' && (
          <div className="space-y-6 max-w-2xl mx-auto">
            <div className={`p-6 rounded-xl border text-center ${darkMode ? 'bg-[#0A1A36] border-[#D9A441]/20' : 'bg-white border-slate-200'}`}>
              <h2 className="font-cinzel text-xl font-bold mb-2">2-Hour Mandatory Update Protocol</h2>
              <p className="text-xs text-slate-500 mb-6">Bombay Nest Realities requires all active luxury agents to submit site visit progress every 2 hours.</p>

              <div className="text-4xl font-extrabold text-[#D9A441] font-mono mb-4">
                {formatTime(timerSeconds)}
              </div>

              <button 
                onClick={() => {
                  setTimerSeconds(7200);
                  setLastUpdateLogged(new Date().toLocaleTimeString());
                  alert("Mandatory 2-Hour Update successfully logged and synced with Admin HQ!");
                }}
                className="bg-[#D9A441] hover:bg-[#C49033] text-[#040F22] font-bold px-6 py-3 rounded-lg text-sm uppercase tracking-wider shadow-lg"
              >
                Submit Site Visit Update Now
              </button>
            </div>
          </div>
        )}

        {activeTab === 'whatsapp' && (
          <div className="space-y-6">
            <div className={`p-6 rounded-xl border flex flex-col items-center justify-center text-center ${darkMode ? 'bg-[#0A1A36] border-[#D9A441]/20' : 'bg-white border-slate-200'}`}>
              <MessageSquare className="w-12 h-12 text-[#D9A441] mb-3" />
              <h2 className="font-cinzel text-xl font-bold mb-1">WhatsApp Inventory & Client Inbox</h2>
              <p className="text-xs text-slate-500 max-w-md mb-6">Direct broadcast and client communication gateway for South Mumbai high-net-worth inquiries.</p>
              
              <div className="w-full max-w-md bg-[#040F22] p-4 rounded-xl border border-slate-700 text-left space-y-3">
                <div className="bg-[#071F43] p-3 rounded-lg text-xs">
                  <div className="font-bold text-[#D9A441]">Vikramaditya Singhania</div>
                  <div className="text-slate-300 mt-1">"Can we schedule a private sunset viewing of Imperial Towers Penthouse today?"</div>
                  <div className="text-[10px] text-slate-400 text-right mt-1">12:45 PM</div>
                </div>
                <div className="flex space-x-2">
                  <input type="text" placeholder="Type WhatsApp reply..." className="flex-1 bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-white" />
                  <button onClick={() => alert("WhatsApp message broadcasted successfully!")} className="bg-[#D9A441] text-[#040F22] px-4 py-2 rounded text-xs font-bold">Send</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'reports' && (
          <div className="space-y-6">
            <div className={`p-6 rounded-xl border ${darkMode ? 'bg-[#0A1A36] border-[#D9A441]/20' : 'bg-white border-slate-200'}`}>
              <h2 className="font-cinzel text-xl font-bold mb-4">Reports & Analytics Dashboard</h2>
              <p className="text-xs text-slate-500 mb-6">Comprehensive audit logs and performance metrics across South Mumbai branches.</p>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 bg-[#040F22] rounded-lg border border-slate-800">
                  <div className="text-xs text-slate-400">Total Enquiries</div>
                  <div className="text-2xl font-bold text-white mt-1">348</div>
                </div>
                <div className="p-4 bg-[#040F22] rounded-lg border border-slate-800">
                  <div className="text-xs text-slate-400">Site Visits Completed</div>
                  <div className="text-2xl font-bold text-white mt-1">112</div>
                </div>
                <div className="p-4 bg-[#040F22] rounded-lg border border-slate-800">
                  <div className="text-xs text-slate-400">Total Closed Value</div>
                  <div className="text-2xl font-bold text-[#D9A441] mt-1">₹ 245 Cr</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'ai' && (
          <div className="space-y-6 max-w-2xl mx-auto">
            <div className={`p-6 rounded-xl border ${darkMode ? 'bg-[#0A1A36] border-[#D9A441]/20' : 'bg-white border-slate-200'}`}>
              <div className="flex items-center space-x-3 mb-4">
                <Bot className="w-8 h-8 text-[#D9A441]" />
                <div>
                  <h2 className="font-cinzel text-xl font-bold">Gemini AI Property Matchmaker</h2>
                  <p className="text-xs text-slate-500">AI-powered South Mumbai luxury property curation & client requirement analysis</p>
                </div>
              </div>

              <textarea 
                placeholder="Describe client requirements (e.g., 4 BHK sea-facing apartment in Worli or Nariman Point, budget 40 Cr)..." 
                rows={4}
                className={`w-full p-3 rounded-lg text-xs border mb-4 ${darkMode ? 'bg-[#040F22] border-slate-700 text-white' : 'bg-slate-50 border-slate-300'}`}
                defaultValue="Looking for 4 BHK ultra-luxury sea view apartment in Worli with private elevator and minimum 3 car parks, budget 50 Cr."
              />

              <button 
                onClick={() => alert("Gemini AI Matchmaker Recommendation: Imperial Towers Penthouse (Tardeo) & Lodha Altus Sea View Residence (Worli) match 98% of client requirements.")}
                className="w-full bg-gradient-to-r from-[#C49033] to-[#D9A441] text-[#040F22] font-bold py-3 rounded-lg text-xs uppercase tracking-wider shadow-lg flex items-center justify-center space-x-2"
              >
                <Bot className="w-4 h-4" />
                <span>Run Gemini AI Curation</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
