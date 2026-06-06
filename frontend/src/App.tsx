import React, { useState, useEffect, useRef } from 'react';
import { 
  Folder, 
  Settings as SettingsIcon, 
  AlertTriangle, 
  CheckCircle, 
  Terminal, 
  FileText, 
  Copy, 
  ExternalLink, 
  ArrowRight, 
  Lock, 
  Unlock, 
  RefreshCw, 
  Sparkles,
  Search,
  Check,
  Info
} from 'lucide-react';
import confetti from 'canvas-confetti';

const API_BASE = "http://127.0.0.1:8000/api";

const GithubIcon = ({ size = 20 }: { size?: number }) => (
  <svg height={size} width={size} viewBox="0 0 16 16" fill="currentColor" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

interface SecurityFinding {
  file: string;
  type: string;
  line: number;
  description: string;
  evidence: string;
}

interface ScanData {
  project_name: string;
  languages: string[];
  technologies: string[];
  has_git: boolean;
  has_gitignore: boolean;
  has_readme: boolean;
  file_tree: string;
  local_absolute_path: string;
  security_findings: SecurityFinding[];
  has_warnings: boolean;
}

interface PublishStep {
  timestamp: string;
  step: string;
  status: string;
  log: string;
}

export default function App() {
  // Views: 'home', 'scanning', 'preview', 'publishing', 'success'
  const [view, setView] = useState<'home' | 'scanning' | 'preview' | 'publishing' | 'success'>('home');
  const [showSettings, setShowSettings] = useState(false);
  
  // App Config Settings
  const [githubToken, setGithubToken] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [configStatus, setConfigStatus] = useState({
    has_github_token: false,
    has_gemini_api_key: false,
    github_username: null as string | null,
    llm_provider: 'gemini',
    excluded_patterns: ''
  });
  
  // Testing Auth States
  const [testingGithub, setTestingGithub] = useState(false);
  const [githubProfile, setGithubProfile] = useState<any>(null);
  const [saveStatus, setSaveStatus] = useState('');

  // Scan folder state
  const [projectPath, setProjectPath] = useState('');
  const [scanError, setScanError] = useState('');
  const [scanData, setScanData] = useState<ScanData | null>(null);

  // Editable generated values
  const [readmeContent, setReadmeContent] = useState('');
  const [gitignoreContent, setGitignoreContent] = useState('');
  const [repoName, setRepoName] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [portfolioDescription, setPortfolioDescription] = useState('');
  const [resumeBullets, setResumeBullets] = useState<string[]>([]);
  const [isPrivate, setIsPrivate] = useState(true);
  const [bypassWarning, setBypassWarning] = useState(false);
  const [activeTab, setActiveTab] = useState<'readme' | 'gitignore' | 'career'>('readme');

  // Publishing process states
  const [publishTaskId, setPublishTaskId] = useState('');
  const [publishSteps, setPublishSteps] = useState<PublishStep[]>([]);
  const [publishStatus, setPublishStatus] = useState('running'); // running, success, failed
  const [publishResult, setPublishResult] = useState<any>(null);
  
  // Copy feedback states
  const [copiedText, setCopiedText] = useState<'readme' | 'portfolio' | 'bullets' | 'repo' | null>(null);

  const logsEndRef = useRef<HTMLDivElement>(null);

  // Load configuration status on startup
  useEffect(() => {
    fetchConfig();
  }, []);

  // Poll publish progress when task is active
  useEffect(() => {
    let interval: any;
    if (view === 'publishing' && publishTaskId) {
      interval = setInterval(() => {
        pollPublishStatus(publishTaskId);
      }, 1500);
    }
    return () => clearInterval(interval);
  }, [view, publishTaskId]);

  // Scroll logs panel to bottom
  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [publishSteps]);

  const fetchConfig = async () => {
    try {
      const res = await fetch(`${API_BASE}/config`);
      const data = await res.json();
      setConfigStatus(data);
    } catch (e) {
      console.error("Failed to load backend config", e);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveStatus('saving');
    try {
      const res = await fetch(`${API_BASE}/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          github_token: githubToken || undefined,
          gemini_api_key: geminiKey || undefined,
        })
      });
      await res.json();
      if (res.ok) {
        setSaveStatus('success');
        setGithubToken('');
        setGeminiKey('');
        fetchConfig();
        setTimeout(() => {
          setSaveStatus('');
          setShowSettings(false);
        }, 1500);
      } else {
        setSaveStatus('error');
        setTimeout(() => setSaveStatus(''), 3000);
      }
    } catch (err) {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus(''), 3000);
    }
  };

  const handleTestGithub = async () => {
    setTestingGithub(true);
    setGithubProfile(null);
    try {
      const res = await fetch(`${API_BASE}/config/test-github`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setGithubProfile(data.profile);
      } else {
        alert(`Failed to test connection: ${data.detail}`);
      }
    } catch (e) {
      alert("Failed to connect to backend server.");
    } finally {
      setTestingGithub(false);
    }
  };

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectPath.trim()) return;
    
    setScanError('');
    setView('scanning');
    
    try {
      // Step 1: Scan directories
      const scanRes = await fetch(`${API_BASE}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: projectPath.trim() })
      });
      
      const scanJSON = await scanRes.json();
      if (!scanRes.ok) {
        throw new Error(scanJSON.detail || "Scanning failed.");
      }
      
      const sData: ScanData = scanJSON.data;
      setScanData(sData);

      // Step 2: Request AI generation
      const genRes = await fetch(`${API_BASE}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_name: sData.project_name,
          languages: sData.languages,
          technologies: sData.technologies,
          file_tree: sData.file_tree
        })
      });
      
      const genJSON = await genRes.json();
      if (!genRes.ok) {
        throw new Error(genJSON.detail || "AI Documentation generation failed.");
      }

      const meta = genJSON.metadata;
      setReadmeContent(meta.readme);
      setGitignoreContent(meta.gitignore);
      setRepoName(meta.suggested_repo_name);
      setCommitMessage(meta.suggested_commit_message);
      setPortfolioDescription(meta.portfolio_description);
      setResumeBullets(meta.resume_bullet_points || []);
      
      setView('preview');
    } catch (err: any) {
      setScanError(err.message || "An unexpected error occurred during analysis.");
      setView('home');
    }
  };

  const handlePublish = async () => {
    if (!scanData) return;
    
    // Check security warnings block
    if (scanData.has_warnings && !bypassWarning) {
      alert("Please check the security warning checkbox first or resolve exposed secrets before publishing.");
      return;
    }

    setPublishSteps([]);
    setPublishStatus('running');
    setView('publishing');

    try {
      const res = await fetch(`${API_BASE}/git/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: scanData.local_absolute_path,
          repo_name: repoName,
          is_private: isPrivate,
          readme_content: readmeContent,
          gitignore_content: gitignoreContent,
          commit_message: commitMessage,
          project_description: portfolioDescription,
          languages: scanData.languages
        })
      });
      
      const data = await res.json();
      if (res.ok) {
        setPublishTaskId(data.task_id);
      } else {
        setPublishStatus('failed');
        setPublishSteps([{
          timestamp: new Date().toISOString(),
          step: "initialization",
          status: "failed",
          log: `Server error: ${data.detail}`
        }]);
      }
    } catch (e: any) {
      setPublishStatus('failed');
      setPublishSteps([{
        timestamp: new Date().toISOString(),
        step: "initialization",
        status: "failed",
        log: `Network failure connecting to publish API: ${e.message}`
      }]);
    }
  };

  const pollPublishStatus = async (taskId: string) => {
    try {
      const res = await fetch(`${API_BASE}/git/publish/status/${taskId}`);
      const data = await res.json();
      
      setPublishSteps(data.steps || []);
      
      if (data.status === 'completed') {
        setPublishStatus('success');
        setPublishResult(data.result);
        
        // Trigger confetti celebration
        try {
          confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
        } catch (e) {}
        
        setView('success');
      } else if (data.status === 'failed') {
        setPublishStatus('failed');
      }
    } catch (e) {
      console.error("Error polling task progress:", e);
    }
  };

  const copyToClipboard = (text: string, type: 'readme' | 'portfolio' | 'bullets' | 'repo') => {
    navigator.clipboard.writeText(text);
    setCopiedText(type);
    setTimeout(() => setCopiedText(null), 2000);
  };

  return (
    <div style={{ position: 'relative', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div className="ambient-glow" style={{ top: '10%', left: '5%' }}></div>
      <div className="ambient-glow" style={{ bottom: '15%', right: '5%', background: 'radial-gradient(circle, hsla(190, 95%, 50%, 0.08) 0%, transparent 70%)' }}></div>

      {/* Header Bar */}
      <header className="glass" style={{ margin: '16px', padding: '16px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ background: 'linear-gradient(135deg, hsl(var(--primary)) 0%, hsl(190 95% 50%) 100%)', width: '40px', height: '40px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 800 }}>
            <GithubIcon size={22} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 700, letterSpacing: '-0.5px' }} className="text-glow">GitHub Automation Assistant</h1>
            <p style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>Local Dev Companion</p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: configStatus.has_github_token ? 'hsl(var(--accent-green))' : 'hsl(var(--accent-red))' }}></span>
            <span style={{ color: 'hsl(var(--text-muted))' }}>
              {configStatus.has_github_token ? `GitHub: @${configStatus.github_username || 'connected'}` : 'GitHub Disconnected'}
            </span>
          </div>

          <button className="btn-sec" style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => setShowSettings(!showSettings)}>
            <SettingsIcon size={16} />
            <span>Settings</span>
          </button>
        </div>
      </header>

      {/* Configuration Settings Modal */}
      {showSettings && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0, 0, 0, 0.7)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div className="glass" style={{ width: '100%', maxWidth: '520px', padding: '32px', position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h2 style={{ fontSize: '1.5rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <SettingsIcon className="text-glow" style={{ color: 'hsl(var(--primary))' }} />
                <span>Application Settings</span>
              </h2>
              <button className="btn-sec" style={{ padding: '4px 10px', fontSize: '0.85rem' }} onClick={() => setShowSettings(false)}>Close</button>
            </div>

            <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '8px', fontWeight: 500, color: 'hsl(var(--text-muted))' }}>
                  GitHub Personal Access Token (PAT)
                </label>
                <input 
                  type="password" 
                  placeholder={configStatus.has_github_token ? "•••••••••••••••••••••••• (Saved)" : "paste github token here"} 
                  style={{ width: '100%' }}
                  value={githubToken}
                  onChange={(e) => setGithubToken(e.target.value)}
                />
                <p style={{ fontSize: '0.75rem', color: 'hsl(var(--text-dimmed))', marginTop: '6px' }}>
                  Required scopes: <code style={{ background: 'rgba(255,255,255,0.05)', padding: '2px 4px', borderRadius: '4px' }}>repo</code>. You can generate one{' '}
                  <a href="https://github.com/settings/tokens/new?scopes=repo&description=GitHub%20Automation%20Assistant" target="_blank" rel="noopener noreferrer" style={{ color: 'hsl(var(--primary))', textDecoration: 'underline' }}>here</a>.
                </p>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '8px', fontWeight: 500, color: 'hsl(var(--text-muted))' }}>
                  Google Gemini API Key
                </label>
                <input 
                  type="password" 
                  placeholder={configStatus.has_gemini_api_key ? "•••••••••••••••••••••••• (Saved)" : "paste gemini key here"} 
                  style={{ width: '100%' }}
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                />
                <p style={{ fontSize: '0.75rem', color: 'hsl(var(--text-dimmed))', marginTop: '6px' }}>
                  Used to write documentation and resume highlights. Get a free API key at{' '}
                  <a href="https://aistudio.google.com/" target="_blank" rel="noopener noreferrer" style={{ color: 'hsl(var(--primary))', textDecoration: 'underline' }}>Google AI Studio</a>.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
                <button type="submit" className="glow-btn" style={{ flex: 1, padding: '12px' }} disabled={saveStatus === 'saving'}>
                  {saveStatus === 'saving' ? 'Saving Credentials...' : saveStatus === 'success' ? 'Saved!' : 'Save Credentials'}
                </button>
                
                {configStatus.has_github_token && (
                  <button type="button" className="btn-sec" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={handleTestGithub} disabled={testingGithub}>
                    {testingGithub ? <RefreshCw size={16} className="animate-spin" /> : <GithubIcon size={16} />}
                    <span>Test Auth</span>
                  </button>
                )}
              </div>
            </form>

            {githubProfile && (
              <div className="glass-card" style={{ marginTop: '20px', padding: '16px', display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(16, 185, 129, 0.05)', borderColor: 'rgba(16, 185, 129, 0.2)' }}>
                <img src={githubProfile.avatar_url} alt="Avatar" style={{ width: '40px', height: '40px', borderRadius: '50%' }} />
                <div>
                  <p style={{ fontWeight: 600, fontSize: '0.9rem' }}>Connection Verified!</p>
                  <p style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>
                    User: @{githubProfile.username} | Public Repos: {githubProfile.public_repos}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content Areas */}
      <main style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '24px', zIndex: 5 }}>
        
        {/* VIEW 1: Folder Selection Dashboard */}
        {view === 'home' && (
          <div className="glass animate-fade-in" style={{ width: '100%', maxWidth: '640px', padding: '40px', display: 'flex', flexDirection: 'column', gap: '28px' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: '70px', height: '70px', borderRadius: '50%', background: 'rgba(147, 51, 234, 0.1)', border: '1px solid rgba(147, 51, 234, 0.2)', display: 'flex', alignItems: 'center', justifySelf: 'center', justifyContent: 'center', color: 'hsl(var(--primary))', marginBottom: '16px', margin: '0 auto' }}>
                <Folder size={32} />
              </div>
              <h2 style={{ fontSize: '1.75rem', fontWeight: 800, letterSpacing: '-0.5px', marginBottom: '8px' }}>
                Initialize & Push Your Project
              </h2>
              <p style={{ color: 'hsl(var(--text-muted))', maxWidth: '440px', margin: '0 auto', fontSize: '0.95rem' }}>
                Select your local repository folder. We'll audit dependencies, check for sensitive files, and auto-build your documentation.
              </p>
            </div>

            <form onSubmit={handleScan} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '0.9rem', fontWeight: 600, color: 'hsl(var(--text-muted))', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>Absolute Folder Path</span>
                  <span title="E.g., C:/Projects/my-awesome-app" style={{ display: 'inline-flex', cursor: 'help' }}>
                    <Info size={14} style={{ color: 'hsl(var(--text-dimmed))' }} />
                  </span>
                </label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input 
                    type="text" 
                    placeholder="E.g., C:/Users/ASUS/Desktop/my-new-project" 
                    value={projectPath}
                    onChange={(e) => setProjectPath(e.target.value)}
                    style={{ width: '100%', paddingLeft: '44px' }}
                    required
                  />
                  <Search size={18} style={{ position: 'absolute', left: '16px', color: 'hsl(var(--text-dimmed))' }} />
                </div>
                <p style={{ fontSize: '0.75rem', color: 'hsl(var(--text-dimmed))' }}>
                  💡 Tip: Shift + Right-click your folder in Windows Explorer and click <b>"Copy as path"</b>, then paste it here.
                </p>
              </div>

              {scanError && (
                <div className="glass" style={{ padding: '12px 16px', color: 'hsl(var(--accent-red))', background: 'rgba(239, 68, 68, 0.05)', borderColor: 'rgba(239, 68, 68, 0.15)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={16} />
                  <span>{scanError}</span>
                </div>
              )}

              {!configStatus.has_github_token && (
                <div className="glass-card" style={{ padding: '16px', background: 'rgba(245, 158, 11, 0.05)', borderColor: 'rgba(245, 158, 11, 0.2)', display: 'flex', gap: '12px' }}>
                  <AlertTriangle style={{ color: 'hsl(var(--accent-orange))', flexShrink: 0 }} size={20} />
                  <div>
                    <h4 style={{ fontWeight: 600, fontSize: '0.9rem', color: 'hsl(var(--accent-orange))' }}>Authentication Config Needed</h4>
                    <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))', marginTop: '4px' }}>
                      You haven't configured a GitHub Personal Access Token. You can scan directories, but you will need to add a token in <b>Settings</b> before pushing to GitHub.
                    </p>
                  </div>
                </div>
              )}

              <button type="submit" className="glow-btn" style={{ padding: '14px', width: '100%', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <Sparkles size={18} />
                <span>Audit & Generate Project Assets</span>
              </button>
            </form>
          </div>
        )}

        {/* VIEW 2: Scanning Loading State */}
        {view === 'scanning' && (
          <div className="glass animate-fade-in" style={{ width: '100%', maxWidth: '440px', padding: '40px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div style={{ position: 'relative', width: '80px', height: '80px', margin: '0 auto' }}>
              <div className="animate-spin" style={{ width: '80px', height: '80px', borderRadius: '50%', border: '4px solid rgba(147, 51, 234, 0.1)', borderTopColor: 'hsl(var(--primary))' }}></div>
              <Sparkles size={24} style={{ position: 'absolute', top: '28px', left: '28px', color: 'hsl(var(--primary))' }} className="animate-pulse" />
            </div>
            
            <div>
              <h3 style={{ fontSize: '1.35rem', fontWeight: 700, marginBottom: '6px' }}>Analyzing Workspace</h3>
              <p style={{ color: 'hsl(var(--text-muted))', fontSize: '0.9rem' }}>Mapping folder layouts, scanning dependencies, running security audits, and prompting Gemini LLM...</p>
            </div>
          </div>
        )}

        {/* VIEW 3: Preview and Configuration Dashboard */}
        {view === 'preview' && scanData && (
          <div className="animate-fade-in" style={{ width: '100%', maxWidth: '1200px', display: 'flex', flexDirection: 'column', gap: '20px', margin: '16px 0' }}>
            
            {/* Project tech stack metadata header bar */}
            <div className="glass" style={{ padding: '20px 24px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
              <div>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'hsl(var(--primary))', textTransform: 'uppercase', letterSpacing: '1px' }}>WORKSPACE AUDIT RESULTS</span>
                <h3 style={{ fontSize: '1.5rem', fontWeight: 800 }}>{scanData.project_name}</h3>
                <p style={{ fontSize: '0.85rem', color: 'hsl(var(--text-dimmed))' }}>Path: {scanData.local_absolute_path}</p>
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                {scanData.languages.map((lang, i) => (
                  <div key={i} className="glass-card" style={{ padding: '6px 12px', fontSize: '0.8rem', fontWeight: 500, borderRadius: '6px', background: 'rgba(255,255,255,0.03)' }}>
                    {lang}
                  </div>
                ))}
                {scanData.technologies.slice(0, 3).map((tech, i) => (
                  <div key={i} className="glass-card" style={{ padding: '6px 12px', fontSize: '0.8rem', fontWeight: 500, borderRadius: '6px', background: 'rgba(147, 51, 234, 0.05)', borderColor: 'rgba(147, 51, 234, 0.2)', color: 'hsl(var(--primary))' }}>
                    {tech}
                  </div>
                ))}
              </div>
            </div>

            {/* Split Screen Layout */}
            <div style={{ display: 'grid', gridTemplateColumns: '7fr 5fr', gap: '20px' }}>
              
              {/* Left Column: Documentation Tabs */}
              <div className="glass" style={{ display: 'flex', flexDirection: 'column', height: '620px' }}>
                <div style={{ display: 'flex', borderBottom: '1px solid hsl(var(--border))', background: 'rgba(0,0,0,0.1)' }}>
                  <button 
                    onClick={() => setActiveTab('readme')} 
                    style={{ flex: 1, padding: '16px', background: activeTab === 'readme' ? 'rgba(255,255,255,0.02)' : 'none', border: 'none', borderBottom: activeTab === 'readme' ? '2px solid hsl(var(--primary))' : 'none', color: activeTab === 'readme' ? 'white' : 'hsl(var(--text-muted))', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  >
                    <FileText size={16} />
                    <span>README.md</span>
                  </button>

                  <button 
                    onClick={() => setActiveTab('gitignore')} 
                    style={{ flex: 1, padding: '16px', background: activeTab === 'gitignore' ? 'rgba(255,255,255,0.02)' : 'none', border: 'none', borderBottom: activeTab === 'gitignore' ? '2px solid hsl(var(--primary))' : 'none', color: activeTab === 'gitignore' ? 'white' : 'hsl(var(--text-muted))', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  >
                    <FileText size={16} />
                    <span>.gitignore</span>
                  </button>

                  <button 
                    onClick={() => setActiveTab('career')} 
                    style={{ flex: 1, padding: '16px', background: activeTab === 'career' ? 'rgba(255,255,255,0.02)' : 'none', border: 'none', borderBottom: activeTab === 'career' ? '2px solid hsl(var(--primary))' : 'none', color: activeTab === 'career' ? 'white' : 'hsl(var(--text-muted))', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  >
                    <Sparkles size={16} />
                    <span>Portfolio & Resume</span>
                  </button>
                </div>

                <div style={{ flex: 1, padding: '20px', display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
                  {activeTab === 'readme' && (
                    <>
                      <textarea 
                        value={readmeContent}
                        onChange={(e) => setReadmeContent(e.target.value)}
                        style={{ flex: 1, width: '100%', resize: 'none', fontFamily: 'var(--font-mono)', fontSize: '0.85rem', lineHeight: '1.6', background: 'rgba(0,0,0,0.2)' }}
                      />
                      <button 
                        className="btn-sec" 
                        style={{ position: 'absolute', right: '32px', top: '32px', padding: '6px 12px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '6px' }}
                        onClick={() => copyToClipboard(readmeContent, 'readme')}
                      >
                        {copiedText === 'readme' ? <Check size={14} style={{ color: 'hsl(var(--accent-green))' }} /> : <Copy size={14} />}
                        <span>{copiedText === 'readme' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </>
                  )}

                  {activeTab === 'gitignore' && (
                    <>
                      <textarea 
                        value={gitignoreContent}
                        onChange={(e) => setGitignoreContent(e.target.value)}
                        style={{ flex: 1, width: '100%', resize: 'none', fontFamily: 'var(--font-mono)', fontSize: '0.85rem', lineHeight: '1.6', background: 'rgba(0,0,0,0.2)' }}
                      />
                    </>
                  )}

                  {activeTab === 'career' && (
                    <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'hsl(var(--primary))' }}>2-Line Portfolio Bio</h4>
                          <button 
                            className="btn-sec" 
                            style={{ padding: '4px 8px', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                            onClick={() => copyToClipboard(portfolioDescription, 'portfolio')}
                          >
                            {copiedText === 'portfolio' ? <Check size={12} /> : <Copy size={12} />}
                            <span>{copiedText === 'portfolio' ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                        <p className="glass-card" style={{ padding: '16px', fontSize: '0.9rem', color: 'hsl(var(--text-muted))', lineHeight: '1.5', fontStyle: 'italic' }}>
                          "{portfolioDescription}"
                        </p>
                      </div>

                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'hsl(var(--primary))' }}>Resume Achievement Bullets</h4>
                          <button 
                            className="btn-sec" 
                            style={{ padding: '4px 8px', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                            onClick={() => copyToClipboard(resumeBullets.join('\n'), 'bullets')}
                          >
                            {copiedText === 'bullets' ? <Check size={12} /> : <Copy size={12} />}
                            <span>{copiedText === 'bullets' ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                          {resumeBullets.map((bullet, i) => (
                            <li key={i} style={{ fontSize: '0.9rem', color: 'hsl(var(--text-muted))', lineHeight: '1.5' }}>
                              {bullet}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Repo setup, git init, secret checks */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                
                {/* Repository Configuration Details */}
                <div className="glass" style={{ padding: '24px' }}>
                  <h4 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ color: 'hsl(var(--primary))', display: 'inline-flex' }}>
                      <GithubIcon size={20} />
                    </span>
                    <span>Publish Options</span>
                  </h4>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'hsl(var(--text-muted))', marginBottom: '6px' }}>
                        Repository Name
                      </label>
                      <input 
                        type="text" 
                        value={repoName}
                        onChange={(e) => setRepoName(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                        style={{ width: '100%' }}
                        required
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'hsl(var(--text-muted))', marginBottom: '6px' }}>
                        Suggested Initial Commit Message
                      </label>
                      <input 
                        type="text" 
                        value={commitMessage}
                        onChange={(e) => setCommitMessage(e.target.value)}
                        style={{ width: '100%' }}
                        required
                      />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid hsl(var(--border))', paddingTop: '16px', marginTop: '4px' }}>
                      <div>
                        <span style={{ fontWeight: 600, fontSize: '0.9rem', display: 'block' }}>Private Repository</span>
                        <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-dimmed))' }}>Keep the project hidden on GitHub</span>
                      </div>
                      
                      <button 
                        className="btn-sec"
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', borderColor: isPrivate ? 'rgba(147, 51, 234, 0.4)' : 'hsl(var(--border))', background: isPrivate ? 'rgba(147, 51, 234, 0.05)' : 'none' }}
                        onClick={() => setIsPrivate(!isPrivate)}
                      >
                        {isPrivate ? <Lock size={16} style={{ color: 'hsl(var(--primary))' }} /> : <Unlock size={16} style={{ color: 'hsl(var(--accent-orange))' }} />}
                        <span>{isPrivate ? "Private" : "Public"}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Security Audit Warnings Panel */}
                <div className="glass" style={{ padding: '24px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <h4 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px', color: scanData.has_warnings ? 'hsl(var(--accent-red))' : 'hsl(var(--accent-green))' }}>
                    <AlertTriangle size={20} />
                    <span>Security Audit</span>
                  </h4>

                  {!scanData.has_warnings ? (
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '20px', textAlign: 'center' }}>
                      <CheckCircle style={{ color: 'hsl(var(--accent-green))' }} size={40} />
                      <div>
                        <p style={{ fontWeight: 600, fontSize: '0.95rem' }}>No Vulnerabilities Detected</p>
                        <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))', marginTop: '4px' }}>
                          We did not detect any plain-text API keys, .env credential configs, or SSH keys in this folder. It's safe to upload.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <p style={{ fontSize: '0.85rem', color: 'hsl(var(--text-muted))' }}>
                        We detected <b>{scanData.security_findings.length} warning(s)</b>. Pushing these files could expose your private credentials publicly on GitHub.
                      </p>

                      <div style={{ flex: 1, overflowY: 'auto', maxHeight: '180px', display: 'flex', flexDirection: 'column', gap: '10px', paddingRight: '4px' }}>
                        {scanData.security_findings.map((warn, i) => (
                          <div key={i} className="glass-card" style={{ padding: '12px', fontSize: '0.8rem', background: 'rgba(239, 68, 68, 0.03)', borderColor: 'rgba(239, 68, 68, 0.15)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, color: 'hsl(var(--accent-red))', marginBottom: '4px' }}>
                              <span>{warn.type}</span>
                              {warn.line > 0 && <span>Line {warn.line}</span>}
                            </div>
                            <p style={{ color: 'hsl(var(--text-muted))', fontWeight: 500, fontSize: '0.75rem' }}>File: {warn.file}</p>
                            <p style={{ color: 'hsl(var(--text-dimmed))', marginTop: '6px' }}>{warn.description}</p>
                            <code style={{ display: 'block', background: 'rgba(0,0,0,0.3)', padding: '4px 6px', borderRadius: '4px', marginTop: '6px', fontSize: '0.7rem', color: 'white', overflowX: 'auto' }}>
                              {warn.evidence}
                            </code>
                          </div>
                        ))}
                      </div>

                      <div style={{ borderTop: '1px solid hsl(var(--border))', paddingTop: '16px' }}>
                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer' }}>
                          <input 
                            type="checkbox" 
                            checked={bypassWarning}
                            onChange={(e) => setBypassWarning(e.target.checked)}
                            style={{ marginTop: '3px' }}
                          />
                          <span style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))', lineHeight: '1.4' }}>
                            I understand the risk of pushing these credentials and wish to bypass the warning.
                          </span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Run publish actions button */}
                <button 
                  className="glow-btn"
                  style={{ padding: '16px', fontSize: '1.05rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  onClick={handlePublish}
                  disabled={!configStatus.has_github_token || (scanData.has_warnings && !bypassWarning)}
                >
                  <GithubIcon size={18} />
                  <span>Configure, Commit & Publish Repo</span>
                  <ArrowRight size={18} />
                </button>
              </div>

            </div>
          </div>
        )}

        {/* VIEW 4: Async Pipeline Logger Panel */}
        {view === 'publishing' && (
          <div className="glass animate-fade-in" style={{ width: '100%', maxWidth: '800px', height: '520px', padding: '32px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Terminal className="text-glow animate-pulse" style={{ color: 'hsl(var(--primary))' }} size={24} />
                <span>Running Git Pipelines</span>
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'hsl(var(--text-muted))' }}>Executing files setup, repository checks, and secure pushes locally...</p>
            </div>

            {/* Terminal styled logs display */}
            <div style={{ flex: 1, background: '#09090d', border: '1px solid hsl(var(--border))', borderRadius: '8px', padding: '16px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: '#38bdf8', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {publishSteps.length === 0 && (
                <div style={{ color: 'hsl(var(--text-dimmed))' }}>Initializing deployment pipeline...</div>
              )}
              {publishSteps.map((step, i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <span style={{ color: 'hsl(var(--text-dimmed))' }}>[{step.timestamp.split('T')[1].substring(0, 8)}]</span>
                    <span style={{ color: step.status === 'success' ? 'hsl(var(--accent-green))' : step.status === 'failed' ? 'hsl(var(--accent-red))' : '#fbbf24', fontWeight: 600 }}>
                      {step.step.toUpperCase()}:
                    </span>
                    <span style={{ color: 'white' }}>{step.log}</span>
                  </div>
                </div>
              ))}
              <div ref={logsEndRef} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.85rem' }}>
                {publishStatus === 'running' && (
                  <>
                    <RefreshCw size={14} className="animate-spin" style={{ color: 'hsl(var(--primary))' }} />
                    <span style={{ color: 'hsl(var(--text-muted))' }}>Publishing code. Do not close this app...</span>
                  </>
                )}
                {publishStatus === 'failed' && (
                  <>
                    <AlertTriangle size={14} style={{ color: 'hsl(var(--accent-red))' }} />
                    <span style={{ color: 'hsl(var(--accent-red))', fontWeight: 600 }}>Pipeline Failed</span>
                  </>
                )}
              </div>

              {publishStatus === 'failed' && (
                <button className="btn-sec" onClick={() => setView('preview')}>
                  Back to Settings
                </button>
              )}
            </div>
          </div>
        )}

        {/* VIEW 5: Final Success & Career Stats Dashboard */}
        {view === 'success' && publishResult && (
          <div className="glass animate-fade-in" style={{ width: '100%', maxWidth: '820px', padding: '40px', display: 'flex', flexDirection: 'column', gap: '32px' }}>
            
            {/* Header section with confirmation check */}
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.2)', display: 'flex', alignItems: 'center', justifySelf: 'center', justifyContent: 'center', color: 'hsl(var(--accent-green))', marginBottom: '16px', margin: '0 auto' }}>
                <CheckCircle size={32} />
              </div>
              <h2 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Repository Published Successfully!</h2>
              <p style={{ color: 'hsl(var(--text-muted))', fontSize: '0.9rem', marginTop: '4px' }}>
                Your project has been structured, documented, checked for leaks, and uploaded to GitHub.
              </p>
            </div>

            {/* Link card pointing to the GitHub repo */}
            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(147, 51, 234, 0.03)', borderColor: 'rgba(147, 51, 234, 0.15)' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '2px 8px', borderRadius: '4px', background: publishResult.private ? 'rgba(255,255,255,0.05)' : 'rgba(190, 242, 255, 0.1)', color: publishResult.private ? 'hsl(var(--text-muted))' : 'hsl(var(--accent-cyan))' }}>
                    {publishResult.private ? 'Private Repository' : 'Public Repository'}
                  </span>
                </div>
                <h4 style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '8px' }}>{publishResult.project_name}</h4>
                <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-dimmed))', wordBreak: 'break-all' }}>{publishResult.repository_url}</p>
              </div>

              <a 
                href={publishResult.repository_url} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="glow-btn"
                style={{ padding: '10px 18px', fontSize: '0.85rem', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <span>View on GitHub</span>
                <ExternalLink size={14} />
              </a>
            </div>

            {/* Career assets copy dashboard */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h5 style={{ fontWeight: 700, color: 'hsl(var(--primary))', fontSize: '0.9rem' }}>Portfolio Feature Text</h5>
                  <button 
                    className="btn-sec" 
                    style={{ padding: '2px 6px', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '3px' }}
                    onClick={() => copyToClipboard(portfolioDescription, 'portfolio')}
                  >
                    {copiedText === 'portfolio' ? <Check size={10} /> : <Copy size={10} />}
                    <span>{copiedText === 'portfolio' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))', lineHeight: '1.5', fontStyle: 'italic' }}>
                  "{portfolioDescription}"
                </p>
              </div>

              <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h5 style={{ fontWeight: 700, color: 'hsl(var(--primary))', fontSize: '0.9rem' }}>Resume Bullet Highlight</h5>
                  <button 
                    className="btn-sec" 
                    style={{ padding: '2px 6px', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '3px' }}
                    onClick={() => copyToClipboard(resumeBullets[0] || "", 'bullets')}
                  >
                    {copiedText === 'bullets' ? <Check size={10} /> : <Copy size={10} />}
                    <span>{copiedText === 'bullets' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))', lineHeight: '1.5' }}>
                  • {resumeBullets[0]}
                </p>
              </div>
            </div>

            {/* Back button */}
            <div style={{ textAlign: 'center', marginTop: '10px' }}>
              <button className="btn-sec" style={{ padding: '12px 24px' }} onClick={() => { setProjectPath(''); setScanData(null); setBypassWarning(false); setView('home'); }}>
                Publish Another Project
              </button>
            </div>
          </div>
        )}

      </main>

      {/* Footer copyright */}
      <footer style={{ padding: '16px', textAlign: 'center', fontSize: '0.75rem', color: 'hsl(var(--text-dimmed))', borderTop: '1px solid rgba(255,255,255,0.02)', zIndex: 10 }}>
        © {new Date().getFullYear()} GitHub Automation Assistant. Runs locally on your machine.
      </footer>
    </div>
  );
}
