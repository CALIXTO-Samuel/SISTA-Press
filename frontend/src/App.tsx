import { useEffect, useMemo, useState } from "react";
import {
  Activity, AudioLines, BookOpen, CheckCircle2, CircleHelp, FileText,
  FolderOpen, LayoutDashboard, ListChecks, MessageSquareText, Mic,
  Search, Settings2, ShieldCheck, Users,
} from "lucide-react";

type Tab = "overview" | "sessions" | "audio" | "transcript" | "analysis" | "factcheck" | "sources" | "report";

const navigation: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Painel", icon: LayoutDashboard },
  { id: "sessions", label: "Sessões", icon: FolderOpen },
  { id: "audio", label: "Áudio", icon: Mic },
  { id: "transcript", label: "Transcrição literal", icon: AudioLines },
  { id: "analysis", label: "Análise da IA", icon: MessageSquareText },
  { id: "factcheck", label: "Checagem de fatos", icon: ShieldCheck },
  { id: "sources", label: "Fontes", icon: BookOpen },
  { id: "report", label: "Informações do relatório", icon: FileText },
];

const statusLabels: Record<string, string> = {
  overview: "Visão geral",
  sessions: "Sessões",
  audio: "Captação e gravações",
  transcript: "Registro literal das falas",
  analysis: "Interpretação e organização",
  factcheck: "Investigação de afirmações",
  sources: "Biblioteca de evidências",
  report: "Dados editoriais da cobertura",
};

function App() {
  const [tab, setTab] = useState<Tab>("overview");
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">("checking");
  const [groqConfigured, setGroqConfigured] = useState(false);
  const [report, setReport] = useState({
    title: "Cobertura jornalística — SISTA IV",
    event: "SISTA IV",
    date: "",
    location: "",
    sessionType: "",
    committee: "",
    topic: "",
    agenda: "",
    objective: "",
    context: "",
    participants: "",
    keyEvents: "",
    decisions: "",
    journalistNotes: "",
  });
  const [saved, setSaved] = useState(false);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [transcription, setTranscription] = useState<{text:string;segments:{start:number;end:number;text:string}[];model:string}|null>(null);
  const [transcriptionError, setTranscriptionError] = useState("");

  useEffect(() => {
    fetch("http://127.0.0.1:8000/api/config")
      .then((response) => {
        if (!response.ok) throw new Error("API indisponível");
        return response.json();
      })
      .then((data) => {
        setApiStatus("online");
        setGroqConfigured(Boolean(data.groq_configured));
      })
      .catch(() => setApiStatus("offline"));
  }, []);

  useEffect(() => {
    const raw = localStorage.getItem("sista-press-report");
    if (raw) {
      try { setReport((current) => ({ ...current, ...JSON.parse(raw) })); } catch { /* ignore invalid local draft */ }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("sista-press-report", JSON.stringify(report));
    setSaved(true);
    const timeout = window.setTimeout(() => setSaved(false), 1200);
    return () => window.clearTimeout(timeout);
  }, [report]);

  const activeLabel = useMemo(() => statusLabels[tab], [tab]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Activity size={21} /></div>
          <div><strong>SISTA Press</strong><span>JORNALISMO · PESQUISA</span></div>
        </div>
        <div className="workspace-label">ESPAÇO DE TRABALHO</div>
        <nav>
          {navigation.map(({ id, label, icon: Icon }) => (
            <button key={id} className={tab === id ? "nav-item active" : "nav-item"} onClick={() => setTab(id)}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="connection"><span className={apiStatus === "online" ? "dot online" : "dot"} />API local: {apiStatus === "online" ? "conectada" : apiStatus === "offline" ? "indisponível" : "verificando"}</div>
          <div className="connection"><span className={groqConfigured ? "dot online" : "dot"} />Groq: {groqConfigured ? "configurada" : "não configurada"}</div>
          <div className="version">Versão inicial · 0.1.0</div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div><span className="eyebrow">SISTA IV / CENTRAL DE IMPRENSA</span><h1>{activeLabel}</h1></div>
          <div className="topbar-right"><span className="local-badge"><span className="dot online" />Ambiente local</span><button className="icon-button" aria-label="Configurações"><Settings2 size={18} /></button></div>
        </header>

        {tab === "overview" && <section className="content">
          <div className="welcome-row"><div><h2>Central de cobertura</h2><p>Organize gravações, falas, evidências e informações editoriais em um só lugar.</p></div><span className="draft-pill">PROJETO EM CONFIGURAÇÃO</span></div>
          <div className="notice"><ShieldCheck size={19} /><div><strong>Integridade jornalística</strong><p>A transcrição literal será preservada. A análise da IA ficará separada, com fontes e histórico de verificação.</p></div></div>
          <div className="section-heading"><h3>Áreas de trabalho</h3><span>8 módulos</span></div>
          <div className="module-grid">{navigation.slice(1).map(({ id, label, icon: Icon }, index) => <button className="module-card" key={id} onClick={() => setTab(id)}><div className="module-icon"><Icon size={19} /></div><strong>{label}</strong><span>{["Organize coberturas e sessões","Grave ou importe áudio","Registre exatamente o que foi dito","Identifique argumentos e temas","Pesquise e classifique afirmações","Consulte documentos e referências","Prepare os dados do relatório"][index]}</span></button>)}</div>
          <div className="section-heading"><h3>Estado das integrações</h3></div>
          <div className="integration-grid"><div className="integration-card"><div className="integration-title"><Activity size={18}/><strong>Servidor local</strong></div><span className={apiStatus === "online" ? "state good" : "state pending"}>{apiStatus === "online" ? "Conectado" : apiStatus === "offline" ? "Inicie o backend" : "Verificando"}</span><p>API responsável por dados e processamento.</p></div><div className="integration-card"><div className="integration-title"><Search size={18}/><strong>Groq API</strong></div><span className={groqConfigured ? "state good" : "state pending"}>{groqConfigured ? "Chave detectada" : "Aguardando configuração"}</span><p>Transcrição e análise serão ativadas após configuração segura.</p></div></div>
        </section>}


        {tab === "audio" && <section className="content narrow">
          <div className="welcome-row"><div><h2>Áudio e transcrição</h2><p>Importe uma gravação para testar a primeira integração com a Groq.</p></div><span className="draft-pill">TRANSCRIÇÃO POR ARQUIVO</span></div>
          <div className="notice"><ShieldCheck size={19} /><div><strong>Privacidade e envio</strong><p>O arquivo selecionado será enviado ao backend local e encaminhado à API Groq para transcrição. Use somente gravações autorizadas.</p></div></div>
          <div className="form-section">
            <div className="form-section-title"><Mic size={18}/><div><h3>Importar áudio</h3><p>Formatos aceitos: MP3, MP4, M4A, WAV, WebM, OGG e FLAC. Limite inicial: 24 MiB.</p></div></div>
            <label className="upload-zone"><input type="file" accept="audio/*,.mp3,.mp4,.m4a,.wav,.webm,.ogg,.flac" onChange={(e)=>{setAudioFile(e.target.files?.[0] ?? null);setTranscription(null);setTranscriptionError("");}} /><AudioLines size={24}/><strong>{audioFile ? audioFile.name : "Selecionar arquivo de áudio"}</strong><span>{audioFile ? (audioFile.size/1024/1024).toFixed(2)+" MiB" : "Escolha uma gravação armazenada no computador"}</span></label>
            <div className="form-footer"><span>O áudio original não é alterado por este processo.</span><button className="secondary-button" disabled={!audioFile || transcribing || !groqConfigured} onClick={async()=>{if(!audioFile)return;setTranscribing(true);setTranscriptionError("");setTranscription(null);try{const body=new FormData();body.append("file",audioFile);const response=await fetch("http://127.0.0.1:8000/api/transcription/file",{method:"POST",body});const data=await response.json();if(!response.ok)throw new Error(data.detail||"Falha na transcrição.");setTranscription(data);}catch(error){setTranscriptionError(error instanceof Error?error.message:"Erro inesperado.");}finally{setTranscribing(false);}}}>{transcribing ? "Transcrevendo…" : "Transcrever com Groq"}</button></div>
            {!groqConfigured && <p className="helper-warning">Configure GROQ_API_KEY no arquivo .env do backend para habilitar a transcrição.</p>}
            {transcriptionError && <p className="error-message">{transcriptionError}</p>}
          </div>
          {transcription && <div className="form-section"><div className="form-section-title"><AudioLines size={18}/><div><h3>Transcrição literal retornada pela Groq</h3><p>Modelo: {transcription.model}. Revise nomes próprios e palavras incertas antes de usar.</p></div></div><div className="transcript-text">{transcription.text}</div>{transcription.segments?.length>0 && <div className="segment-list">{transcription.segments.map((segment,index)=><div className="segment-row" key={index}><time>{formatTime(segment.start)}</time><span>{segment.text}</span></div>)}</div>}</div>}
        </section>}

        {tab === "report" && <section className="content narrow">
          <div className="welcome-row"><div><h2>Informações do relatório</h2><p>Dados estruturados para contextualizar e preparar a publicação jornalística.</p></div><span className="autosave">{saved ? "Salvando…" : "Rascunho local"}</span></div>
          <div className="form-section"><div className="form-section-title"><FileText size={18}/><div><h3>Identificação</h3><p>Informações gerais da cobertura.</p></div></div><div className="form-grid">
            <Field label="Título do relatório" value={report.title} onChange={(v) => setReport({...report,title:v})} wide />
            <Field label="Evento" value={report.event} onChange={(v) => setReport({...report,event:v})} />
            <Field label="Data" type="date" value={report.date} onChange={(v) => setReport({...report,date:v})} />
            <Field label="Local" value={report.location} onChange={(v) => setReport({...report,location:v})} />
            <Field label="Tipo de sessão" value={report.sessionType} onChange={(v) => setReport({...report,sessionType:v})} />
            <Field label="Comissão / tribunal" value={report.committee} onChange={(v) => setReport({...report,committee:v})} />
            <Field label="Tema central" value={report.topic} onChange={(v) => setReport({...report,topic:v})} wide />
            <Field label="Pauta" value={report.agenda} onChange={(v) => setReport({...report,agenda:v})} multiline />
            <Field label="Objetivo da sessão" value={report.objective} onChange={(v) => setReport({...report,objective:v})} multiline />
            <Field label="Contexto histórico e institucional" value={report.context} onChange={(v) => setReport({...report,context:v})} multiline wide />
            <Field label="Participantes, delegações e representantes" value={report.participants} onChange={(v) => setReport({...report,participants:v})} multiline wide />
            <Field label="Principais acontecimentos" value={report.keyEvents} onChange={(v) => setReport({...report,keyEvents:v})} multiline wide />
            <Field label="Decisões e encaminhamentos" value={report.decisions} onChange={(v) => setReport({...report,decisions:v})} multiline wide />
            <Field label="Observações do jornalista" value={report.journalistNotes} onChange={(v) => setReport({...report,journalistNotes:v})} multiline wide />
          </div></div>
          <div className="form-footer"><span>Os campos são salvos automaticamente neste navegador.</span><button className="secondary-button" onClick={() => { const blob = new Blob([JSON.stringify(report,null,2)],{type:"application/json"}); const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download="sista-press-relatorio.json"; a.click(); URL.revokeObjectURL(url); }}>Exportar dados</button></div>
        </section>}

        {tab !== "overview" && tab !== "report" && tab !== "audio" && <section className="content"><div className="coming-panel"><div className="coming-icon"><ListChecks size={24}/></div><h2>{activeLabel}</h2><p>Este módulo está previsto na arquitetura e será implementado na próxima etapa. A interface-base e a navegação já estão preparadas.</p><div className="coming-note"><CircleHelp size={17}/> Nenhuma transcrição, pesquisa ou classificação fictícia será apresentada como dado real.</div></div></section>}
      </main>
    </div>
  );
}

function formatTime(seconds:number) { const mins=Math.floor(seconds/60); const secs=(seconds%60).toFixed(1).padStart(4,"0"); return `${String(mins).padStart(2,"0")}:${secs}`; }\n\nfunction Field({label,value,onChange,type="text",multiline=false,wide=false}:{label:string;value:string;onChange:(v:string)=>void;type?:string;multiline?:boolean;wide?:boolean}) {
  return <label className={wide ? "field wide" : "field"}><span>{label}</span>{multiline ? <textarea value={value} onChange={(e)=>onChange(e.target.value)} rows={4} placeholder="Preencha quando tiver as informações…" /> : <input type={type} value={value} onChange={(e)=>onChange(e.target.value)} placeholder="Preencha quando tiver as informações…" />}</label>;
}

export default App;
