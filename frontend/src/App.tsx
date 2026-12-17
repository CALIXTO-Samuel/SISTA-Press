import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Activity, AudioLines, BookOpen, CircleHelp, FileText, FolderOpen,
  LayoutDashboard, ListChecks, MessageSquareMore, MessageSquareText, Mic, Search, Settings2, ShieldCheck, StickyNote,
} from "lucide-react";

type Tab = "overview" | "sessions" | "audio" | "transcript" | "analysis" | "questions" | "consolidated" | "overall" | "factcheck" | "sources" | "report" | "notes";
type Segment = { start: number | null; end: number | null; text: string; speaker_id?:string; speaker_name?:string };
type TranscriptAnalysis = { analysis_version?: number; resumo?: string; temas?: string[]; argumentos?: { argumento?: string; segmento_indices?: number[]; observacao?: string; classificacao?: string; justificativa_classificacao?: string }[]; perguntas_respostas?: { pergunta?: string; resposta?: string; segmentos_indices?: number[] }[]; perguntas_comitiva?: { pergunta: string; motivo?: string; prioridade?: string; relacionada_a?: string; segmentos_indices?: number[] }[]; alegacoes?: { segmento_indice?: number; citacao_exata?: string; alegacao_normalizada?: string; verificavel?: boolean; motivo?: string }[]; contradicoes_internas?: { descricao?: string; segmentos_indices?: number[] }[]; pontos_editoriais?: string[]; limitacoes?: string[]; model?: string; disclaimer?: string; analysis_complete?: boolean; analysis_chunks?: number; analysis_chunks_completed?: number };
type Transcript = { id: string; filename: string; text: string; model: string; language: string; duration: number | null; segments: Segment[]; processing?: {converted_to_flac_mono_16khz?:boolean;chunk_count?:number;overlap_seconds?:number}; created_at: string; analysis?: { analysis: TranscriptAnalysis; updated_at: string } | null };
type AudioFile = { id: string; transcription_id: string; filename: string; mime_type: string; size_bytes: number; created_at: string };
type Report = { title: string; event: string; date: string; location: string; startTime: string; endTime: string; sessionType: string; committee: string; topic: string; agenda: string; objective: string; context: string; participants: string; keyEvents: string; questions: string; answers: string; decisions: string; timeline: string; journalistNotes: string; editorialStatus: string; consolidated_text?: string; consolidated_updated_at?: string };
type Session = { id: string; title: string; event: string; created_at: string; updated_at: string; transcription_count?: number; report?: Report; transcriptions?: Transcript[]; audio_files?: AudioFile[] };
type Claim = { id: string; session_id: string; transcription_id: string | null; source_note_id?: string | null; segment_index: number | null; exact_quote: string; normalized_claim: string; speaker: string; status: string; confidence: string; rationale: string; editorial_notes: string; research_status?: string; research_query?: string; researched_at?: string; created_at: string; updated_at: string };
type Evidence = { id: string; session_id: string; claim_id: string | null; title: string; institution: string; author: string; url: string; publication_date: string; accessed_at: string; excerpt: string; page_section: string; relation: string; notes: string; created_at: string; updated_at: string };

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const emptyReport: Report = {
  title: "Cobertura jornalística — SISTA IV", event: "SISTA IV", date: "", location: "Centro Educacional São Tomás de Aquino",
  startTime: "", endTime: "", sessionType: "", committee: "", topic: "DEPENDÊNCIA", agenda: "", objective: "", context: "SISTA IV 2027 — 21, 22 e 23 de maio de 2027. Tema oficial: DEPENDÊNCIA. Referência conceitual: Amartya Sen. O cenário divulgado destaca recursos, energia, tecnologia e alianças em negociações nas quais a autonomia pode depender da cooperação. A cobertura deve investigar assimetrias, alternativas, poder de negociação, concessões, acordos e distribuição de custos e benefícios, sem presumir posições nem antecipar conclusões.",
  participants: "", keyEvents: "", questions: "", answers: "", decisions: "", timeline: "", journalistNotes: "", editorialStatus: "em preparação",
};
const navigation: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Painel", icon: LayoutDashboard },
  { id: "sessions", label: "Sessões", icon: FolderOpen },
  { id: "audio", label: "Áudio", icon: Mic },
  { id: "transcript", label: "Transcrição literal", icon: AudioLines },
  { id: "analysis", label: "Análise da IA", icon: MessageSquareText },
  { id: "factcheck", label: "Afirmações e argumentos", icon: ShieldCheck },
  { id: "sources", label: "Biblioteca de evidências", icon: BookOpen },
  { id: "consolidated", label: "Texto da seção", icon: FileText },
  { id: "report", label: "Informações do relatório", icon: FileText },
  { id: "notes", label: "Anotações e observações", icon: StickyNote },
  { id: "overall", label: "Relatório geral", icon: FileText },
  { id: "questions", label: "Perguntas para a comitiva", icon: MessageSquareMore },
];
const navGroups: { title: string; ids: Tab[] }[] = [
  {title:"PAINEL",ids:["overview"]},
  {title:"SESSÃO",ids:["sessions","audio","transcript"]},
  {title:"ANÁLISE E APURAÇÃO",ids:["analysis","factcheck","sources"]},
  {title:"EDIÇÃO E REGISTROS",ids:["consolidated","report","notes","overall"]},
  {title:"ETAPA FINAL",ids:["questions"]},
];
const statusLabels: Record<Tab, string> = {
  overview: "Visão geral", sessions: "Sessões", audio: "Captação e gravações",
  transcript: "Registro literal das falas", analysis: "Interpretação e organização", questions: "Questões para aprofundar a apuração", consolidated: "Texto editorial da seção", overall: "Relatório geral da cobertura",
  factcheck: "Afirmações e argumentos", sources: "Biblioteca de evidências",
  report: "Dados editoriais da cobertura", notes: "Registros de voluntários e observações",
};

function App() {
  const [tab, setTab] = useState<Tab>("overview");
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">("checking");
  const [groqConfigured, setGroqConfigured] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [dashboardClaims, setDashboardClaims] = useState<Claim[]>([]);
  const [dashboardEvidence, setDashboardEvidence] = useState<Evidence[]>([]);
  const [currentSession, setCurrentSession] = useState<Session | null>(null);
  const [report, setReport] = useState<Report>(emptyReport);
  const [saved, setSaved] = useState<"saved" | "saving" | "error">("saved");
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [sessionTitle, setSessionTitle] = useState("Cobertura jornalística — SISTA IV");
  const [sessionEvent, setSessionEvent] = useState("SISTA IV");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [transcription, setTranscription] = useState<(Transcript & { saved_transcription_id?: string }) | null>(null);
  const [transcriptionError, setTranscriptionError] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordingConsent, setRecordingConsent] = useState(false);
  const [recordingError, setRecordingError] = useState("");
  const [recordingReady, setRecordingReady] = useState(false);
  const [microphones,setMicrophones]=useState<{deviceId:string;label:string}[]>([]);
  const [selectedMicrophone,setSelectedMicrophone]=useState("");
  const [microphoneLevel,setMicrophoneLevel]=useState(0);
  const [micTestActive,setMicTestActive]=useState(false);
  const audioContextRef=useRef<AudioContext|null>(null);
  const meterStreamRef=useRef<MediaStream|null>(null);
  const meterFrameRef=useRef<number|null>(null);
  const [deletingAudioId, setDeletingAudioId] = useState("");
  const [audioDeleteError, setAudioDeleteError] = useState("");
  const [deletingSessionId, setDeletingSessionId] = useState("");
  const [sessionDeleteError, setSessionDeleteError] = useState("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const processedInvestigationJobRef = useRef("");

  async function loadSession(id: string) {
    const response = await fetch(`${API}/api/sessions/${id}`);
    if (!response.ok) throw new Error("Não foi possível abrir a sessão.");
    const data: Session = await response.json();
    setCurrentSession(data);
    const loadedReport = { ...emptyReport, ...(data.report || {}) };
    loadedReport.event = loadedReport.event || emptyReport.event;
    loadedReport.location = loadedReport.location || emptyReport.location;
    loadedReport.topic = loadedReport.topic || emptyReport.topic;
    loadedReport.context = loadedReport.context || emptyReport.context;
    setReport(loadedReport);
  }

  async function refreshSessions() {
    const response = await fetch(`${API}/api/sessions`);
    if (!response.ok) throw new Error("Não foi possível carregar as sessões.");
    const data: Session[] = await response.json();
    setSessions(data);
    return data;
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const configResponse = await fetch(`${API}/api/config`);
        if (!configResponse.ok) throw new Error("API indisponível");
        const config = await configResponse.json();
        if (!active) return;
        setApiStatus("online");
        setGroqConfigured(Boolean(config.groq_configured));
        let data = await refreshSessions();
        if (data.length === 0) {
          await fetch(`${API}/api/sessions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "Cobertura jornalística — SISTA IV", event: "SISTA IV" }) });
          data = await refreshSessions();
        }
        if (active && data[0]) {
          await loadSession(data[0].id);
          const loadedResponse = await fetch(`${API}/api/sessions/${data[0].id}`);
          const loaded: Session = await loadedResponse.json();
          const needsReanalysis = (loaded.transcriptions || []).some(
            item => !item.analysis?.analysis || (item.analysis.analysis.analysis_version || 0) < 4 || item.analysis.analysis.analysis_complete === false
          );
          if (config.groq_configured && needsReanalysis) {
            await fetch(`${API}/api/sessions/${loaded.id}/investigate`, { method: "POST" });
          }
        }
      } catch {
        if (active) setApiStatus("offline");
      } finally {
        if (active) setWorkspaceLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!currentSession || workspaceLoading || apiStatus !== "online") return;
    setSaved("saving");
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`${API}/api/sessions/${currentSession.id}/report`, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ report }),
        });
        if (!response.ok) throw new Error("Falha ao salvar");
        setSaved("saved");
        await refreshSessions();
      } catch {
        setSaved("error");
      }
    }, 650);
    return () => window.clearTimeout(timeout);
  }, [report, currentSession?.id, workspaceLoading, apiStatus]);

  useEffect(() => {
    if (!currentSession || apiStatus !== "online") {
      setDashboardClaims([]);
      setDashboardEvidence([]);
      return;
    }
    let active = true;
    Promise.all([
      fetch(API + "/api/sessions/" + currentSession.id + "/claims").then(r => r.ok ? r.json() : []),
      fetch(API + "/api/sessions/" + currentSession.id + "/evidence").then(r => r.ok ? r.json() : []),
    ]).then(([claims, evidence]) => {
      if (active) {
        setDashboardClaims(Array.isArray(claims) ? claims : []);
        setDashboardEvidence(Array.isArray(evidence) ? evidence : []);
      }
    }).catch(() => {
      if (active) { setDashboardClaims([]); setDashboardEvidence([]); }
    });
    return () => { active = false; };
  }, [currentSession?.id, currentSession?.updated_at, apiStatus, tab]);

  useEffect(() => {
    if (!currentSession || apiStatus !== "online") return;
    let active = true;
    const pollCompletedInvestigation = async () => {
      try {
        const response = await fetch(`${API}/api/sessions/${currentSession.id}/investigation-status`);
        if (!response.ok) return;
        const job = await response.json();
        if (!active || !job.job_id || !["completed", "failed"].includes(job.status)) return;
        if (processedInvestigationJobRef.current === job.job_id) return;
        processedInvestigationJobRef.current = job.job_id;
        await loadSession(currentSession.id);
        await refreshSessions();
      } catch {
        // A falha de atualização não interrompe a gravação nem o processamento em segundo plano.
      }
    };
    const timer = window.setInterval(() => { void pollCompletedInvestigation(); }, 1800);
    void pollCompletedInvestigation();
    return () => { active = false; window.clearInterval(timer); };
  }, [currentSession?.id, apiStatus]);

  const activeLabel = useMemo(() => statusLabels[tab], [tab]);
  const activeSessionId = currentSession?.id ?? "";

  async function createSession() {
    const response = await fetch(`${API}/api/sessions`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: sessionTitle.trim() || "Nova cobertura", event: sessionEvent.trim() }),
    });
    if (!response.ok) { setTranscriptionError("Não foi possível criar a sessão."); return; }
    const created: Session = await response.json();
    await refreshSessions();
    await loadSession(created.id);
    setTab("sessions");
    setSessionTitle("Nova cobertura");
  }

  async function deleteSession(sessionId: string, title: string) {
    const confirmed = window.confirm(
      `Excluir a seção “${title}”? Todos os áudios armazenados no SISTA Press, transcrições, análises, anotações, afirmações, evidências e informações do relatório desta seção serão apagados. Arquivos que você baixou separadamente no Mac não serão removidos. Esta ação não pode ser desfeita.`
    );
    if (!confirmed) return;
    setDeletingSessionId(sessionId);
    setSessionDeleteError("");
    try {
      const response = await fetch(`${API}/api/sessions/${sessionId}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Não foi possível excluir a seção.");
      const remaining = await refreshSessions();
      if (currentSession?.id === sessionId) {
        if (remaining[0]) await loadSession(remaining[0].id);
        else { setCurrentSession(null); setReport(emptyReport); }
      }
    } catch (error) {
      setSessionDeleteError(error instanceof Error ? error.message : "Erro ao excluir a seção.");
    } finally {
      setDeletingSessionId("");
    }
  }

  function stopMicrophoneMeter(stopTracks:boolean=true) {
    if(meterFrameRef.current!==null){window.cancelAnimationFrame(meterFrameRef.current);meterFrameRef.current=null;}
    if(stopTracks)meterStreamRef.current?.getTracks().forEach(track=>track.stop());
    meterStreamRef.current=null;
    if(audioContextRef.current){void audioContextRef.current.close().catch(()=>{});audioContextRef.current=null;}
    setMicrophoneLevel(0);setMicTestActive(false);
  }

  function startMicrophoneMeter(stream:MediaStream) {
    stopMicrophoneMeter(false);
    meterStreamRef.current=stream;
    try{
      const context=new AudioContext();
      const analyser=context.createAnalyser();analyser.fftSize=512;
      const source=context.createMediaStreamSource(stream);source.connect(analyser);
      const samples=new Uint8Array(analyser.fftSize);
      audioContextRef.current=context;
      let frame=0;
      const draw=()=>{
        analyser.getByteTimeDomainData(samples);
        let energy=0;
        for(const sample of samples){const value=(sample-128)/128;energy+=value*value;}
        const rms=Math.sqrt(energy/samples.length);
        if(frame++%6===0)setMicrophoneLevel(Math.max(0,Math.min(100,Math.round(rms*300))));
        meterFrameRef.current=window.requestAnimationFrame(draw);
      };
      void context.resume();draw();setMicTestActive(true);
    }catch{setMicrophoneLevel(0);}
  }

  async function refreshMicrophones() {
    setRecordingError("");
    try{
      const permission=await navigator.mediaDevices.getUserMedia({audio:true});
      permission.getTracks().forEach(track=>track.stop());
      const devices=await navigator.mediaDevices.enumerateDevices();
      const inputs=devices.filter(device=>device.kind==="audioinput").map((device,index)=>({
        deviceId:device.deviceId,label:device.label||"Microfone "+(index+1)
      }));
      setMicrophones(inputs);
      if(selectedMicrophone&&!inputs.some(item=>item.deviceId===selectedMicrophone))setSelectedMicrophone("");
    }catch(error){setRecordingError(error instanceof Error?error.message:"Não foi possível listar os microfones.");}
  }

  async function toggleMicrophoneTest() {
    if(micTestActive){stopMicrophoneMeter(true);return;}
    setRecordingError("");
    try{
      const stream=await navigator.mediaDevices.getUserMedia({
        audio:{
          ...(selectedMicrophone?{deviceId:{exact:selectedMicrophone}}:{}),
          echoCancellation:false,noiseSuppression:false,autoGainControl:false
        }
      });
      startMicrophoneMeter(stream);
    }catch(error){setRecordingError(error instanceof Error?error.message:"Não foi possível testar o microfone.");}
  }

  async function startRecording() {
    setRecordingError(""); setRecordingReady(false);
    if (!recordingConsent) { setRecordingError("Confirme a autorização da organização e informe as pessoas envolvidas antes de gravar."); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setRecordingError("Este navegador não oferece suporte à gravação. Use a importação de arquivo."); return; }
    try {
      if(micTestActive)stopMicrophoneMeter(true);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: {
        ...(selectedMicrophone?{deviceId:{exact:selectedMicrophone}}:{}),
        echoCancellation: false, noiseSuppression: false, autoGainControl: false
      } });
      mediaStreamRef.current = stream;
      startMicrophoneMeter(stream);
      const mimeType = MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordingChunksRef.current = [];
      recorder.ondataavailable = event => { if (event.data.size > 0) recordingChunksRef.current.push(event.data); };
      recorder.onerror = () => setRecordingError("O navegador encontrou um erro durante a gravação.");
      recorder.onstop = () => {
        const type = recorder.mimeType || "audio/webm";
        const blob = new Blob(recordingChunksRef.current, { type });
        const extension = type.includes("mp4") ? "mp4" : "webm";
        const file = new File([blob], `sista-press-gravacao-${new Date().toISOString().replace(/[:.]/g, "-")}.${extension}`, { type });
        setAudioFile(file); setRecordingReady(true);
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a"); anchor.href = url; anchor.download = file.name; anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        stopMicrophoneMeter(false);
        stream.getTracks().forEach(track => track.stop()); mediaStreamRef.current = null;
      };
      mediaRecorderRef.current = recorder; recorder.start(); setRecording(true);
    } catch (error) {
      setRecordingError(error instanceof Error ? error.message : "Não foi possível acessar o microfone.");
      stopMicrophoneMeter(true);
      mediaStreamRef.current?.getTracks().forEach(track => track.stop()); mediaStreamRef.current = null;
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop(); setRecording(false);
    }
  }

  useEffect(()=>()=>{stopMicrophoneMeter(true);},[]);

  async function deleteAudio(audioId: string, filename: string) {
    if (!currentSession) return;
    const confirmed = window.confirm(
      `Excluir “${filename}” do SISTA Press? A transcrição, os segmentos, a análise da IA e o texto consolidado relacionado também serão apagados. O arquivo baixado no Mac permanecerá intacto.`
    );
    if (!confirmed) return;
    setDeletingAudioId(audioId); setAudioDeleteError("");
    try {
      const response = await fetch(`${API}/api/sessions/${currentSession.id}/audio/${audioId}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Não foi possível excluir o áudio.");
      if (transcription?.saved_transcription_id && currentSession.transcriptions?.some(item => item.id === transcription.saved_transcription_id)) {
        setTranscription(null);
      }
      await loadSession(currentSession.id);
      await refreshSessions();
    } catch (error) {
      setAudioDeleteError(error instanceof Error ? error.message : "Erro ao excluir o áudio.");
    } finally {
      setDeletingAudioId("");
    }
  }

  async function deleteLegacyTranscription(transcriptionId: string, filename: string) {
    if (!currentSession) return;
    const confirmed = window.confirm(
      `Excluir o registro antigo de “${filename}” do SISTA Press? A transcrição, os segmentos, a análise da IA e o texto consolidado da sessão serão apagados. Nenhum arquivo baixado no Mac será alterado.`
    );
    if (!confirmed) return;
    setDeletingAudioId(transcriptionId); setAudioDeleteError("");
    try {
      const response = await fetch(`${API}/api/sessions/${currentSession.id}/transcriptions/${transcriptionId}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Não foi possível excluir o registro.");
      setTranscription(null);
      await loadSession(currentSession.id);
      await refreshSessions();
    } catch (error) {
      setAudioDeleteError(error instanceof Error ? error.message : "Erro ao excluir o registro.");
    } finally {
      setDeletingAudioId("");
    }
  }

  async function transcribe() {
    if (!audioFile || !currentSession) return;
    setTranscribing(true); setTranscriptionError(""); setTranscription(null);
    try {
      const body = new FormData();
      body.append("file", audioFile);
      body.append("session_id", currentSession.id);
      const response = await fetch(`${API}/api/transcription/file`, { method: "POST", body });
      const started = await response.json();
      if (!response.ok) throw new Error(started.detail || "Não foi possível iniciar a transcrição.");
      const completed = await waitForBackgroundJob(started.job_id);
      if (completed.status !== "completed" || !completed.result) {
        throw new Error(completed.error || "A transcrição não foi concluída.");
      }
      const data = completed.result;
      setTranscription(data);
      setTranscriptionError(
        data.investigation_job_id
          ? "Transcrição salva. Análise e investigação foram enfileiradas automaticamente no servidor; você pode mudar de aba ou atualizar a página."
          : "Transcrição salva. A investigação automática não foi iniciada; confira a configuração da Groq."
      );
      await loadSession(currentSession.id);
      await refreshSessions();
    } catch (error) {
      setTranscriptionError(error instanceof Error ? error.message : "Erro inesperado.");
    } finally {
      setTranscribing(false);
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Activity size={21} /></div><div><strong>SISTA Press</strong><span>JORNALISMO · PESQUISA</span></div></div>
        <div className="workspace-label">ESPAÇO DE TRABALHO</div>
        <nav className="sidebar-navigation">
          {navGroups.map(group=><div className="nav-group" key={group.title}><span className="nav-group-title">{group.title}</span>{group.ids.map(id=>{const item=navigation.find(entry=>entry.id===id);if(!item)return null;const Icon=item.icon;return <button key={id} className={tab===id?"nav-item active":"nav-item"} onClick={()=>setTab(id)}><Icon size={16} strokeWidth={1.8}/><span>{item.label}</span></button>;})}</div>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="connection"><span className={apiStatus === "online" ? "dot online" : "dot"} />API local: {apiStatus === "online" ? "conectada" : apiStatus === "offline" ? "indisponível" : "verificando"}</div>
          <div className="connection"><span className={groqConfigured ? "dot online" : "dot"} />Groq: {groqConfigured ? "configurada" : "não configurada"}</div>
          <div className="version">Versão 0.21.0 · SQLite local</div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar"><div><span className="eyebrow">SISTA IV / CENTRAL DE IMPRENSA</span><h1>{activeLabel}</h1></div><div className="topbar-right"><span className="local-badge"><span className="dot online" />Ambiente local</span><button className="icon-button" aria-label="Configurações"><Settings2 size={18}/></button></div></header>
        <BackgroundJobsStatus/>
        {workspaceLoading && <section className="content"><div className="coming-panel"><Activity size={24}/><h2>Carregando espaço de trabalho</h2><p>Conectando ao banco de dados local…</p></div></section>}
        {!workspaceLoading && apiStatus === "offline" && <section className="content"><div className="coming-panel"><CircleHelp size={24}/><h2>Servidor local indisponível</h2><p>Inicie o backend para acessar as sessões e os dados salvos.</p></div></section>}
        {!workspaceLoading && apiStatus === "online" && <>
          {tab === "overview" && <section className="content dashboard-content">
            <div className="welcome-row"><div><h2>Painel da cobertura</h2><p>Uma visão do que já foi registrado, do que está em análise e do que ainda precisa de atenção.</p></div><span className="draft-pill">VISÃO GERAL DA OPERAÇÃO</span></div>
            <div className="edition-context-panel">
              <div className="edition-context-heading"><span>EDIÇÃO 2027</span><strong>DEPENDÊNCIA</strong></div>
              <p><strong>21, 22 e 23 de maio de 2027</strong> · Centro Educacional São Tomás de Aquino</p>
              <p>Referência conceitual: Amartya Sen. Como as relações de dependência moldam, garantem ou privam a liberdade no cenário global?</p>
              <small>Contexto editorial de referência. Não substitui a verificação dos fatos nem deve direcionar previamente as conclusões.</small>
            </div>
            {currentSession ? <>
              <div className="dashboard-session-head"><div><span className="dashboard-kicker">SESSÃO EM FOCO</span><h3>{currentSession.title}</h3><p>{currentSession.event || "Evento não informado"} · Atualizada em {new Date(currentSession.updated_at).toLocaleString("pt-BR")}</p></div><button className="secondary-button" onClick={()=>setTab("sessions")}>Trocar sessão</button></div>
              <div className="dashboard-metrics">
                <button className="dashboard-metric" onClick={()=>setTab("audio")}><span>Áudios</span><strong>{currentSession.audio_files?.length ?? 0}</strong><small>Arquivos vinculados</small></button>
                <button className="dashboard-metric" onClick={()=>setTab("transcript")}><span>Transcrições</span><strong>{currentSession.transcriptions?.length ?? 0}</strong><small>Registros disponíveis</small></button>
                <button className="dashboard-metric" onClick={()=>setTab("analysis")}><span>Análises concluídas</span><strong>{(currentSession.transcriptions??[]).filter(t=>Boolean(t.analysis?.analysis)).length}</strong><small>De {(currentSession.transcriptions??[]).length} transcrição(ões)</small></button>
                <button className="dashboard-metric" onClick={()=>setTab("factcheck")}><span>Afirmações</span><strong>{dashboardClaims.length}</strong><small>{dashboardClaims.filter(c=>c.status==="Não verificada").length} não verificadas</small></button>
                <button className="dashboard-metric" onClick={()=>setTab("sources")}><span>Evidências</span><strong>{dashboardEvidence.length}</strong><small>Referências reunidas</small></button>
                <button className="dashboard-metric" onClick={()=>setTab("questions")}><span>Perguntas</span><strong>{(currentSession.transcriptions??[]).reduce((sum,t)=>sum+(t.analysis?.analysis.perguntas_comitiva?.length??0),0)}</strong><small>Para a comitiva</small></button>
              </div>
              <div className="dashboard-columns">
                <div className="form-section dashboard-panel"><div className="dashboard-panel-heading"><div><h3>Andamento da cobertura</h3><p>Etapas e registros da sessão selecionada.</p></div></div>
                  <div className="workflow-list">
                    <button onClick={()=>setTab("audio")}><span className="workflow-number">01</span><span><strong>Captação de material</strong><small>{(currentSession.audio_files?.length??0)>0?"Há arquivos de áudio vinculados":"Nenhum áudio registrado"}</small></span><b>{(currentSession.audio_files?.length??0)>0?"Registrado":"Pendente"}</b></button>
                    <button onClick={()=>setTab("transcript")}><span className="workflow-number">02</span><span><strong>Transcrição literal</strong><small>{(currentSession.transcriptions?.length??0)>0?"Texto preservado para consulta":"Aguardando áudio ou texto manual"}</small></span><b>{(currentSession.transcriptions?.length??0)>0?"Registrado":"Pendente"}</b></button>
                    <button onClick={()=>setTab("analysis")}><span className="workflow-number">03</span><span><strong>Análise editorial</strong><small>Temas, argumentos, alegações e lacunas</small></span><b>{(currentSession.transcriptions??[]).some(t=>t.analysis?.analysis)?"Em andamento / disponível":"Pendente"}</b></button>
                    <button onClick={()=>setTab("factcheck")}><span className="workflow-number">04</span><span><strong>Apuração e evidências</strong><small>{dashboardClaims.length} afirmação(ões) · {dashboardEvidence.length} evidência(s)</small></span><b>{dashboardClaims.length?"Em apuração":"Pendente"}</b></button>
                    <button onClick={()=>setTab("consolidated")}><span className="workflow-number">05</span><span><strong>Texto da seção</strong><small>{currentSession.report?.consolidated_updated_at?"Rascunho salvo":"Ainda não há texto consolidado"}</small></span><b>{currentSession.report?.consolidated_updated_at?"Salvo":"Pendente"}</b></button>
                  </div>
                </div>
                <div className="form-section dashboard-panel"><div className="dashboard-panel-heading"><div><h3>Dados editoriais</h3><p>Informações básicas do relatório.</p></div><button className="text-link-button" onClick={()=>setTab("report")}>Abrir relatório</button></div>
                  <dl className="dashboard-details"><div><dt>Evento</dt><dd>{currentSession.report?.event||currentSession.event||"Não informado"}</dd></div><div><dt>Data</dt><dd>{currentSession.report?.date||"Não informada"}</dd></div><div><dt>Local</dt><dd>{currentSession.report?.location||"Não informado"}</dd></div><div><dt>Comissão / tribunal</dt><dd>{currentSession.report?.committee||"Não informado"}</dd></div><div><dt>Tema</dt><dd>{currentSession.report?.topic||"Não informado"}</dd></div><div><dt>Situação editorial</dt><dd>{currentSession.report?.editorialStatus||"Em preparação"}</dd></div></dl>
                  <div className="dashboard-shortcuts"><button onClick={()=>setTab("report")}>Completar informações</button><button onClick={()=>setTab("notes")}>Ver anotações</button><button onClick={()=>setTab("overall")}>Relatório geral</button></div>
                </div>
              </div>
            </> : <div className="form-section"><Empty text="Nenhuma sessão selecionada. Crie ou selecione uma sessão para acompanhar a cobertura."/><button className="secondary-button" onClick={()=>setTab("sessions")}>Abrir sessões</button></div>}
            <div className="dashboard-integrations"><span><i className={apiStatus==="online"?"status-light on":"status-light"}/>Servidor local {apiStatus==="online"?"conectado":"indisponível"}</span><span><i className={groqConfigured?"status-light on":"status-light"}/>Groq {groqConfigured?"configurada":"não configurada"}</span><span>Banco local · SQLite</span></div>
          </section>}
          {tab === "sessions" && <section className="content narrow">
            <div className="welcome-row"><div><h2>Gerenciar sessões</h2><p>Cada sessão mantém seu próprio relatório e suas transcrições.</p></div><span className="autosave">{sessions.length} sessão(ões)</span></div>
            <div className="form-section"><div className="form-section-title"><FolderOpen size={18}/><div><h3>Criar sessão</h3><p>Separe cada comissão, tribunal ou cobertura.</p></div></div><div className="form-grid"><Field label="Nome da sessão" value={sessionTitle} onChange={setSessionTitle}/><Field label="Evento" value={sessionEvent} onChange={setSessionEvent}/></div><div className="form-footer session-create-footer"><span>O registro será salvo no SQLite local.</span><button className="secondary-button" onClick={createSession}>Criar sessão</button></div></div>
            <div className="section-heading"><h3>Suas sessões</h3></div>
            {sessionDeleteError && <p className="error-message">{sessionDeleteError}</p>}
            <div className="session-list">{sessions.map(session=><div key={session.id} style={{display:"flex",gap:".6rem",alignItems:"stretch",marginBottom:".65rem"}}>
              <button className={currentSession?.id===session.id?"session-card selected":"session-card"} style={{flex:1}} onClick={async()=>{await loadSession(session.id);setTab("report");}}>
                <div><strong>{session.title}</strong><span>{session.event || "Evento não informado"}</span><small>Atualizada em {new Date(session.updated_at).toLocaleString("pt-BR")}</small></div>
                <span className="session-count">{session.transcription_count ?? 0} áudio(s) transcrito(s)</span>
              </button>
              <button className="danger-button" disabled={deletingSessionId!==""} onClick={()=>deleteSession(session.id,session.title)}>{deletingSessionId===session.id?"Excluindo…":"Excluir seção"}</button>
            </div>)}
            {sessions.length===0 && <Empty text="Nenhuma seção cadastrada. Crie uma nova sessão para começar."/>}</div>
          </section>}
          {tab === "audio" && <section className="content narrow">
            <div className="welcome-row"><div><h2>Áudio e transcrição</h2><p>Importe uma gravação e associe o resultado à sessão selecionada.</p></div><button className="secondary-button" onClick={()=>setTab("transcript")}>Não tenho o áudio — inserir texto</button></div>
            <div className="notice"><ShieldCheck size={19}/><div><strong>Privacidade e envio</strong><p>O arquivo é enviado ao backend local e encaminhado à API Groq. Use somente gravações autorizadas. A transcrição será salva no banco local da sessão.</p></div></div>
            <div className="form-section"><div className="form-section-title"><Mic size={18}/><div><h3>Gravar pelo microfone</h3><p>Gravação no navegador; ao parar, o arquivo será baixado no computador.</p></div></div>
              <div className="microphone-setup">
                <label className="field"><span>Microfone selecionado</span><select value={selectedMicrophone} disabled={recording} onChange={e=>setSelectedMicrophone(e.target.value)}><option value="">Microfone padrão do sistema</option>{microphones.map((device,index)=><option value={device.deviceId} key={device.deviceId||index}>{device.label}</option>)}</select></label>
                <div className="button-row"><button className="text-link-button" disabled={recording} onClick={refreshMicrophones}>Atualizar microfones</button><button className="text-link-button" disabled={recording} onClick={toggleMicrophoneTest}>{micTestActive?"Encerrar teste":"Testar nível de áudio"}</button></div>
                <div className="microphone-meter" role="progressbar" aria-label="Nível de entrada do microfone" aria-valuemin={0} aria-valuemax={100} aria-valuenow={microphoneLevel}><div style={{width:microphoneLevel+"%"}}/></div>
                <small>{micTestActive?"Teste ativo; nenhum áudio está sendo gravado.":"Teste o nível antes de iniciar a gravação."}</small>
              </div>
              <div className="recording-consent"><label><input type="checkbox" checked={recordingConsent} onChange={e=>setRecordingConsent(e.target.checked)} disabled={recording}/> Confirmo que a gravação foi autorizada e que as pessoas envolvidas foram informadas.</label></div>
              <div className="recording-controls"><span className={recording?"recording-indicator active":"recording-indicator"}>{recording?"Gravando agora":"Microfone parado"}</span>{!recording?<button className="secondary-button" disabled={!recordingConsent||!currentSession} onClick={startRecording}><Mic size={15}/> Iniciar gravação</button>:<button className="danger-button" onClick={stopRecording}>Parar e salvar gravação</button>}</div>
              {recordingReady&&<p className="helper-success">Arquivo baixado e selecionado abaixo para transcrição.</p>}{recordingError&&<p className="error-message">{recordingError}</p>}
            </div>
            <div className="form-section"><div className="form-section-title"><Mic size={18}/><div><h3>Sessão de destino</h3><p>{currentSession?.title ?? "Nenhuma sessão selecionada"}</p></div></div><label className="upload-zone"><input type="file" accept="audio/*,.mp3,.mp4,.m4a,.wav,.webm,.ogg,.flac" onChange={e=>{setAudioFile(e.target.files?.[0]??null);setTranscription(null);setTranscriptionError("");}}/><AudioLines size={24}/><strong>{audioFile?audioFile.name:"Selecionar arquivo de áudio"}</strong><span>{audioFile?(audioFile.size/1024/1024).toFixed(2)+" MiB":"MP3, MP4, M4A, WAV, WebM, OGG ou FLAC · até 95 MiB; compressão e divisão automática"}</span></label><div className="form-footer"><span>O áudio original não é alterado.</span><button className="secondary-button" disabled={!audioFile||transcribing||!groqConfigured||!currentSession} onClick={transcribe}>{transcribing?"Transcrevendo…":"Transcrever e salvar"}</button></div>{!groqConfigured&&<p className="helper-warning">Configure GROQ_API_KEY no arquivo .env do backend.</p>}{transcriptionError&&<p className={transcriptionError.startsWith("Transcrição salva")?"helper-success":"error-message"}>{transcriptionError}</p>}</div>
            <div className="form-section">
              <div className="form-section-title"><FolderOpen size={18}/><div><h3>Áudios salvos nesta sessão</h3><p>Arquivos mantidos na pasta local do SISTA Press. Excluir aqui remove também todos os dados derivados daquele áudio.</p></div></div>
              {(currentSession?.audio_files ?? []).length === 0
                ? <p className="helper-warning">Nenhum áudio armazenado no sistema nesta sessão.</p>
                : <div className="transcript-history">{(currentSession?.audio_files ?? []).map(audio => <article className="audio-file-row" key={audio.id}>
                    <div><strong>{audio.filename}</strong><small>{(audio.size_bytes / 1024 / 1024).toFixed(2)} MiB · {new Date(audio.created_at).toLocaleString("pt-BR")}</small></div>
                    <button className="danger-button" disabled={deletingAudioId !== ""} onClick={() => deleteAudio(audio.id, audio.filename)}>{deletingAudioId === audio.id ? "Excluindo…" : "Excluir áudio e dados"}</button>
                  </article>)}</div>}
              {audioDeleteError && <p className="error-message">{audioDeleteError}</p>}
              {((currentSession?.transcriptions ?? []).filter(item => !(currentSession?.audio_files ?? []).some(audio => audio.transcription_id === item.id))).length > 0 && <>
                <div className="section-heading"><h3>Registros anteriores</h3><span>Sem arquivo interno</span></div>
                <p className="helper-warning">Estes registros foram criados antes do armazenamento de áudio no SISTA Press. É possível apagar a transcrição e os dados derivados; o arquivo baixado no Mac não será alterado.</p>
                <div className="transcript-history">{(currentSession?.transcriptions ?? []).filter(item => !(currentSession?.audio_files ?? []).some(audio => audio.transcription_id === item.id)).map(item => <article className="audio-file-row" key={item.id}>
                  <div><strong>{item.filename}</strong><small>Registro de {new Date(item.created_at).toLocaleString("pt-BR")}</small></div>
                  <button className="danger-button" disabled={deletingAudioId !== ""} onClick={() => deleteLegacyTranscription(item.id, item.filename)}>{deletingAudioId === item.id ? "Excluindo…" : "Excluir registro e dados"}</button>
                </article>)}</div>
              </>}
            </div>
            {transcription&&<div className="form-section"><div className="form-section-title"><AudioLines size={18}/><div><h3>Transcrição salva</h3><p>Modelo: {transcription.model}. Registro armazenado no SQLite. {transcription.processing?.chunk_count&&transcription.processing.chunk_count>1?"Processado em "+transcription.processing.chunk_count+" trechos com sobreposição.":transcription.processing?.converted_to_flac_mono_16khz?"Cópia de processamento FLAC mono 16 kHz criada; o original foi preservado.":""}</p></div></div><div className="transcript-text">{transcription.text}</div>{transcription.segments?.some(segment=>segment.text?.trim())&&<div className="segment-list">{transcription.segments.filter(segment=>segment.text?.trim()).map((segment,index)=><div className="segment-row" key={index}><time>{typeof segment.start==="number"&&Number.isFinite(segment.start)?formatTime(segment.start):"Tempo indisponível"}</time><span>{segment.text}</span></div>)}</div>}</div>}
          </section>}
          {tab === "transcript" && <section className="content narrow"><div className="welcome-row"><div><h2>Transcrições da sessão</h2><p>Consulte transcrições feitas por áudio ou fornecidas diretamente em texto.</p></div></div>{currentSession&&<><ManualTranscriptionForm sessionId={currentSession.id} onSaved={async()=>{await loadSession(activeSessionId);await refreshSessions();}}/><SpeakerManager sessionId={currentSession.id} transcriptions={currentSession.transcriptions??[]} onUpdated={()=>loadSession(currentSession.id)}/></>}{(currentSession?.transcriptions??[]).length===0?<Empty text="Ainda não há transcrições nesta sessão. Use o formulário acima ou importe um áudio na área Áudio."/ >:<div className="transcript-history">{currentSession?.transcriptions?.map(item=><article className="form-section" key={item.id}><div className="form-section-title"><AudioLines size={18}/><div><h3>{item.filename}</h3><p>{new Date(item.created_at).toLocaleString("pt-BR")} · {item.model==="Texto fornecido manualmente"?"Transcrição manual":item.model}</p></div></div><div className="transcript-text">{item.text}</div>{item.segments?.some(segment=>segment.text?.trim())&&<div className="segment-list">{item.segments.filter(segment=>segment.text?.trim()).map((segment,index)=><div className="segment-row" key={index}><time>{typeof segment.start==="number"&&Number.isFinite(segment.start)?formatTime(segment.start):"Sem marcação de tempo"}</time><span>{segment.text}</span></div>)}</div>}</article>)}</div>}</section>}
          {tab === "questions" && <section className="content narrow"><div className="welcome-row"><div><h2>Perguntas para a comitiva</h2><p>A IA sugere perguntas de acompanhamento com base no que foi dito, no que ficou sem resposta e no que ainda precisa de comprovação.</p></div></div><QuestionsPanel sessionId={currentSession?.id??""} transcriptions={currentSession?.transcriptions??[]}/></section>}
          {tab === "notes" && <section className="content narrow"><div className="welcome-row"><div><h2>Anotações e observações</h2><p>Registre relatos, percepções e informações importantes da cobertura. O texto original é preservado.</p></div></div>{currentSession?<NotesPanel sessionId={currentSession.id} groqConfigured={groqConfigured} onChanged={()=>loadSession(currentSession.id)}/>:<Empty text="Selecione uma sessão para registrar anotações."/>}</section>}
          {tab === "overall" && <section className="content narrow"><div className="welcome-row"><div><h2>Relatório geral da cobertura</h2><p>Integra todas as seções cadastradas, mantendo a identificação da origem dos áudios e das anotações.</p></div></div><OverallReportPanel groqConfigured={groqConfigured}/></section>}
          {tab === "consolidated" && <section className="content narrow"><div className="welcome-row"><div><h2>Texto consolidado</h2><p>Rascunho editorial gerado a partir das transcrições, anotações e informações do relatório. Somente o texto final é exibido para cópia.</p></div></div>{currentSession?<><ConsolidatedTextPanel session={currentSession} groqConfigured={groqConfigured} onUpdated={()=>loadSession(currentSession.id)}/><RevisionHistoryPanel sessionId={currentSession.id} kind="consolidated" onRestored={()=>loadSession(currentSession.id)}/></>:<Empty text="Selecione uma sessão para gerar o texto consolidado."/>}</section>}
          {tab === "report" && <section className="content narrow">
            <div className="welcome-row"><div><h2>Informações do relatório</h2><p>Dados editoriais associados à sessão selecionada.</p></div><span className="autosave">{saved==="saving"?"Salvando…":saved==="error"?"Falha ao salvar":"Salvo no SQLite"}</span></div>
            <div className="form-section"><div className="form-section-title"><FileText size={18}/><div><h3>Identificação</h3><p>Informações gerais da cobertura.</p></div></div><div className="form-grid">
              <Field label="Título do relatório" value={report.title} onChange={v=>setReport({...report,title:v})} wide/><Field label="Evento" value={report.event} onChange={v=>setReport({...report,event:v})}/><Field label="Data" type="date" value={report.date} onChange={v=>setReport({...report,date:v})}/><Field label="Local" value={report.location} onChange={v=>setReport({...report,location:v})}/><Field label="Horário de início" type="time" value={report.startTime} onChange={v=>setReport({...report,startTime:v})}/><Field label="Horário de encerramento" type="time" value={report.endTime} onChange={v=>setReport({...report,endTime:v})}/><Field label="Tipo de sessão" value={report.sessionType} onChange={v=>setReport({...report,sessionType:v})}/><Field label="Comissão / tribunal" value={report.committee} onChange={v=>setReport({...report,committee:v})}/><Field label="Tema central" value={report.topic} onChange={v=>setReport({...report,topic:v})} wide/><Field label="Pauta" value={report.agenda} onChange={v=>setReport({...report,agenda:v})} multiline/><Field label="Objetivo da sessão" value={report.objective} onChange={v=>setReport({...report,objective:v})} multiline/><Field label="Contexto histórico e institucional" value={report.context} onChange={v=>setReport({...report,context:v})} multiline wide/><Field label="Participantes, delegações e representantes" value={report.participants} onChange={v=>setReport({...report,participants:v})} multiline wide/><Field label="Principais acontecimentos" value={report.keyEvents} onChange={v=>setReport({...report,keyEvents:v})} multiline wide/><Field label="Perguntas levantadas" value={report.questions} onChange={v=>setReport({...report,questions:v})} multiline/><Field label="Respostas relevantes" value={report.answers} onChange={v=>setReport({...report,answers:v})} multiline/><Field label="Decisões e encaminhamentos" value={report.decisions} onChange={v=>setReport({...report,decisions:v})} multiline wide/><Field label="Cronologia dos acontecimentos" value={report.timeline} onChange={v=>setReport({...report,timeline:v})} multiline wide/><Field label="Observações do jornalista" value={report.journalistNotes} onChange={v=>setReport({...report,journalistNotes:v})} multiline wide/><label className="field"><span>Situação editorial</span><select value={report.editorialStatus} onChange={e=>setReport({...report,editorialStatus:e.target.value})}><option value="em preparação">Em preparação</option><option value="em revisão">Em revisão</option><option value="finalizado">Finalizado</option></select></label>
            </div></div><div className="form-footer"><span>Salvamento automático no banco de dados local.</span><div className="button-row"><button className="secondary-button" onClick={()=>window.print()}>Exportar PDF</button><button className="secondary-button" onClick={()=>{const blob=new Blob([JSON.stringify(report,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="sista-press-relatorio.json";a.click();URL.revokeObjectURL(url);}}>Exportar dados</button></div></div>
            {currentSession&&<RevisionHistoryPanel sessionId={currentSession.id} kind="report" onRestored={()=>loadSession(currentSession.id)}/>}
          </section>}
          {tab==="analysis"&&<section className="content narrow"><div className="welcome-row"><div><h2>Análise da IA</h2><p>Análises editoriais vinculadas às transcrições e aos trechos originais. O texto literal nunca é substituído.</p></div>{currentSession&&<button className="danger-button" onClick={async()=>{if(!window.confirm("Apagar todas as análises de IA desta sessão? Transcrições e anotações originais serão preservadas."))return;const r=await fetch(API+"/api/sessions/"+currentSession.id+"/ai-analyses",{method:"DELETE"});if(r.ok){await loadSession(currentSession.id);window.alert("Análises apagadas. Os registros originais foram preservados.");}else window.alert("Não foi possível apagar as análises.");}}>Apagar análises</button>}</div>{currentSession?<TranscriptionAnalysisPanel sessionId={currentSession.id} transcriptions={currentSession.transcriptions??[]} groqConfigured={groqConfigured} onUpdated={()=>loadSession(currentSession.id)}/>:<Empty text="Selecione uma sessão para analisar as transcrições."/>}</section>}
          {["factcheck","sources"].includes(tab)&&<section className="content"><div className="welcome-row"><div><h2>{activeLabel}</h2><p>{tab==="factcheck"?"A IA identifica argumentos e afirmações nos áudios, pesquisa as afirmações verificáveis e preenche esta área automaticamente.":"A IA registra automaticamente as fontes, trechos e relações encontrados durante a pesquisa das afirmações."}</p></div></div>{currentSession?<InvestigationPanel key={currentSession.id} sessionId={currentSession.id} transcriptions={currentSession.transcriptions??[]} mode={tab as "factcheck"|"sources"} groqConfigured={groqConfigured} onUpdated={()=>loadSession(currentSession.id)}/>:<Empty text="Selecione uma sessão para investigar afirmações e organizar evidências."/>}</section>}
        </>}
      </main>
    </div>
  );
}

function formatTime(seconds:number) { const mins=Math.floor(seconds/60); const secs=(seconds%60).toFixed(1).padStart(4,"0"); return `${String(mins).padStart(2,"0")}:${secs}`; }
function Empty({text}:{text:string}) { return <div className="coming-panel"><p>{text}</p></div>; }
function Field({label,value,onChange,type="text",multiline=false,wide=false}:{label:string;value:string;onChange:(v:string)=>void;type?:string;multiline?:boolean;wide?:boolean}) {
  return <label className={wide?"field wide":"field"}><span>{label}</span>{multiline?<textarea value={value} onChange={e=>onChange(e.target.value)} rows={4} placeholder="Preencha quando tiver as informações…"/>:<input type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder="Preencha quando tiver as informações…"/>}</label>;
}
export default App;


type Speaker={id:string;name:string;role:string};

function SpeakerManager({sessionId,transcriptions,onUpdated}:{sessionId:string;transcriptions:Transcript[];onUpdated:()=>Promise<void>}) {
  const [speakers,setSpeakers]=useState<Speaker[]>([]);
  const [name,setName]=useState("");
  const [role,setRole]=useState("");
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  async function load(){
    const response=await fetch(API+"/api/sessions/"+sessionId+"/speakers");
    if(!response.ok)throw new Error("Não foi possível carregar os falantes cadastrados.");
    setSpeakers(await response.json());
  }
  useEffect(()=>{let active=true;fetch(API+"/api/sessions/"+sessionId+"/speakers").then(r=>r.ok?r.json():[]).then(data=>{if(active)setSpeakers(Array.isArray(data)?data:[]);}).catch(()=>{if(active)setError("Não foi possível carregar os falantes.");});return()=>{active=false;};},[sessionId]);
  async function addSpeaker(){
    if(name.trim().length<2||busy)return;
    setBusy("add");setError("");setMessage("");
    try{
      const response=await fetch(API+"/api/sessions/"+sessionId+"/speakers",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:name.trim(),role:role.trim()})});
      const data=await response.json();if(!response.ok)throw new Error(data.detail||"Não foi possível cadastrar o falante.");
      setName("");setRole("");await load();setMessage("Falante cadastrado para esta sessão.");
    }catch(e){setError(e instanceof Error?e.message:"Erro ao cadastrar falante.");}
    finally{setBusy("");}
  }
  async function assign(transcriptionId:string,index:number,speakerId:string){
    setBusy(transcriptionId+":"+index);setError("");setMessage("");
    try{
      const response=await fetch(API+"/api/sessions/"+sessionId+"/transcriptions/"+transcriptionId+"/speakers",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({assignments:{[index]:speakerId}})});
      const data=await response.json();if(!response.ok)throw new Error(data.detail||"Não foi possível salvar a identificação.");
      await onUpdated();setMessage("Identificação salva. O texto literal não foi alterado.");
    }catch(e){setError(e instanceof Error?e.message:"Erro ao salvar identificação.");}
    finally{setBusy("");}
  }
  async function removeSpeaker(speaker:Speaker){
    if(!window.confirm("Remover "+speaker.name+" desta sessão? As identificações associadas serão limpas, sem alterar o texto das transcrições."))return;
    setBusy(speaker.id);setError("");
    try{const response=await fetch(API+"/api/sessions/"+sessionId+"/speakers/"+speaker.id,{method:"DELETE"});const data=await response.json();if(!response.ok)throw new Error(data.detail||"Não foi possível remover o falante.");await load();await onUpdated();}
    catch(e){setError(e instanceof Error?e.message:"Erro ao remover falante.");}
    finally{setBusy("");}
  }
  return <div className="form-section speaker-manager">
    <div className="form-section-title"><AudioLines size={18}/><div><h3>Falantes desta sessão</h3><p>Cadastre nomes e funções e atribua cada trecho manualmente. A Groq Whisper não identifica automaticamente a identidade de quem fala.</p></div></div>
    <div className="form-grid"><label className="field"><span>Nome ou identificação</span><input value={name} maxLength={160} onChange={e=>setName(e.target.value)} placeholder="Ex.: Debatedora 1"/></label><label className="field"><span>Função ou posição</span><input value={role} maxLength={160} onChange={e=>setRole(e.target.value)} placeholder="Ex.: A favor / Contra / Mediação"/></label></div>
    <div className="form-footer"><span>Os nomes ficam salvos nesta sessão e podem ser reutilizados.</span><button className="secondary-button" disabled={busy!==""||name.trim().length<2} onClick={addSpeaker}>{busy==="add"?"Salvando…":"Cadastrar falante"}</button></div>
    {speakers.length>0&&<div className="speaker-roster">{speakers.map(speaker=><div className="revision-row" key={speaker.id}><div><strong>{speaker.name}</strong><small>{speaker.role||"Função não informada"}</small></div><button className="danger-button" disabled={busy!==""} onClick={()=>removeSpeaker(speaker)}>Remover</button></div>)}</div>}
    {transcriptions.map(transcript=><div className="speaker-transcript" key={transcript.id}><h4>{transcript.filename}</h4>{(transcript.segments||[]).map((segment,index)=><label className="speaker-assignment" key={index}><span><time>{typeof segment.start==="number"?formatTime(segment.start):"Sem horário"}</time>{segment.text}</span><select value={segment.speaker_id||""} disabled={busy!==""||speakers.length===0} onChange={e=>void assign(transcript.id,index,e.target.value)}><option value="">Falante não identificado</option>{speakers.map(speaker=><option value={speaker.id} key={speaker.id}>{speaker.name}{speaker.role?" — "+speaker.role:""}</option>)}</select></label>)}</div>)}
    {message&&<p className="helper-success">{message}</p>}{error&&<p className="error-message">{error}</p>}
  </div>;
}

type Note = {
  id: string;
  session_id: string;
  category: string;
  content: string;
  ai_analysis: {
    tipo?: string;
    resumo?: string;
    relevancia?: string;
    motivos_relevancia?: string[];
    pontos_para_relatorio?: string[];
    verificacoes_sugeridas?: string[];
    cuidados_editoriais?: string[];
    disclaimer?: string;
    model?: string;
  };
  analysis_status: string;
  created_at: string;
  updated_at: string;
};

function NotesPanel({sessionId,groqConfigured,onChanged}:{sessionId:string;groqConfigured:boolean;onChanged:()=>Promise<void>}) {
  const [category,setCategory]=useState("observacao");
  const [content,setContent]=useState("");
  const [notes,setNotes]=useState<Note[]>([]);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [analyzing,setAnalyzing]=useState("");
  const [editingId,setEditingId]=useState("");
  const [editCategory,setEditCategory]=useState("observacao");
  const [editContent,setEditContent]=useState("");
  const [noteActionBusy,setNoteActionBusy]=useState("");
  const [error,setError]=useState("");

  async function loadNotes() {
    const response=await fetch(`${API}/api/sessions/${sessionId}/notes`);
    if(!response.ok) throw new Error("Não foi possível carregar as anotações.");
    setNotes(await response.json());
  }
  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");setNotes([]);
    fetch(`${API}/api/sessions/${sessionId}/notes`)
      .then(async response=>{if(!response.ok)throw new Error("Não foi possível carregar as anotações.");return response.json();})
      .then(data=>{if(active)setNotes(data);})
      .catch(err=>{if(active)setError(err instanceof Error?err.message:"Erro ao carregar.");})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[sessionId]);

  async function createNote() {
    if(content.trim().length<3){setError("Escreva pelo menos três caracteres.");return;}
    setSaving(true);setError("");
    try {
      const response=await fetch(`${API}/api/sessions/${sessionId}/notes`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({category,content:content.trim()})
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"Não foi possível salvar a anotação.");
      setContent("");
      await loadNotes();
      if(groqConfigured){const investigation=await fetch(`${API}/api/sessions/${sessionId}/investigate`,{method:"POST"});if(!investigation.ok){const detail=await investigation.json();throw new Error(detail.detail||"A anotação foi salva, mas a investigação automática falhou.");}await onChanged();}
    } catch(err) {setError(err instanceof Error?err.message:"Erro ao salvar.");}
    finally {setSaving(false);}
  }

  function beginEdit(note:Note) {
    setEditingId(note.id);setEditCategory(note.category);setEditContent(note.content);setError("");
  }

  function cancelEdit() {
    setEditingId("");setEditContent("");setError("");
  }

  async function saveEdit(noteId:string) {
    if(editContent.trim().length<3){setError("A anotação precisa ter pelo menos três caracteres.");return;}
    setNoteActionBusy(noteId);setError("");
    try {
      const response=await fetch(`${API}/api/sessions/${sessionId}/notes/${noteId}`,{
        method:"PUT",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({category:editCategory,content:editContent.trim()})
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"Não foi possível atualizar a anotação.");
      setNotes(current=>current.map(note=>note.id===noteId?data:note));
      cancelEdit();
      if(groqConfigured){const investigation=await fetch(`${API}/api/sessions/${sessionId}/investigate`,{method:"POST"});if(!investigation.ok){const detail=await investigation.json();throw new Error(detail.detail||"A anotação foi atualizada, mas a investigação automática falhou.");}}
      await onChanged();
    } catch(err) {setError(err instanceof Error?err.message:"Erro ao atualizar a anotação.");}
    finally {setNoteActionBusy("");}
  }

  async function removeNote(noteId:string) {
    if(!window.confirm("Excluir esta anotação permanentemente? A transcrição e as demais anotações serão preservadas."))return;
    setNoteActionBusy(noteId);setError("");
    try {
      const response=await fetch(`${API}/api/sessions/${sessionId}/notes/${noteId}`,{method:"DELETE"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"Não foi possível excluir a anotação.");
      setNotes(current=>current.filter(note=>note.id!==noteId));
      if(editingId===noteId)cancelEdit();
      await onChanged();
    } catch(err) {setError(err instanceof Error?err.message:"Erro ao excluir a anotação.");}
    finally {setNoteActionBusy("");}
  }

  async function analyzeNote(noteId:string) {
    setAnalyzing(noteId);setError("");
    try {
      const response=await fetch(`${API}/api/sessions/${sessionId}/notes/${noteId}/analyze`,{method:"POST"});
      const started=await response.json();
      if(!response.ok)throw new Error(started.detail||"Não foi possível iniciar a análise.");
      const completed=await waitForBackgroundJob(started.job_id);
      if(completed.status!=="completed"||!completed.result)throw new Error(completed.error||"A análise da anotação não foi concluída.");
      setNotes(current=>current.map(note=>note.id===noteId?completed.result:note));
    } catch(err) {setError(err instanceof Error?err.message:"Erro na análise.");}
    finally {setAnalyzing("");}
  }

  return <>
    <div className="form-section">
      <div className="form-section-title"><StickyNote size={18}/><div><h3>Nova anotação</h3><p>Use este espaço para relatos, percepções pessoais, informações recebidas ou pontos que merecem atenção.</p></div></div>
      <div className="form-grid">
        <label className="field"><span>Tipo de registro</span><select value={category} onChange={e=>setCategory(e.target.value)}><option value="relato">Relato de algo presenciado</option><option value="observacao">Observação</option><option value="percepcao">Percepção pessoal</option><option value="duvida">Dúvida ou ponto a investigar</option><option value="outro">Outro</option></select></label>
        <Field label="Anotação" value={content} onChange={setContent} multiline wide/>
      </div>
      <div className="form-footer"><span>O texto original será salvo no banco local e não será reescrito pela IA.</span><button className="secondary-button" disabled={saving||content.trim().length<3} onClick={createNote}>{saving?"Salvando…":"Salvar anotação"}</button></div>
      {error&&<p className="error-message">{error}</p>}
    </div>
    <div className="section-heading"><h3>Registros desta sessão</h3><span>{notes.length} anotação(ões)</span></div>
    {loading?<Empty text="Carregando anotações…"/>:notes.length===0?<Empty text="Ainda não há anotações nesta sessão."/>:
      <div className="transcript-history">{notes.map(note=><article className="form-section note-card" key={note.id}>
        <div className="form-section-title"><StickyNote size={18}/><div><h3>{note.category==="relato"?"Relato":note.category==="percepcao"?"Percepção pessoal":note.category==="duvida"?"Dúvida":note.category==="observacao"?"Observação":"Outro registro"}</h3><p>{new Date(note.created_at).toLocaleString("pt-BR")}</p></div></div>
        {editingId===note.id?<div className="form-section note-edit-fields">
          <label className="field"><span>Tipo de registro</span><select value={editCategory} onChange={e=>setEditCategory(e.target.value)}><option value="relato">Relato de algo presenciado</option><option value="observacao">Observação</option><option value="percepcao">Percepção pessoal</option><option value="duvida">Dúvida ou ponto a investigar</option><option value="outro">Outro</option></select></label>
          <Field label="Corrigir anotação" value={editContent} onChange={setEditContent} multiline wide/>
          <div className="button-row"><button className="secondary-button" disabled={noteActionBusy===note.id} onClick={()=>saveEdit(note.id)}>{noteActionBusy===note.id?"Salvando…":"Salvar alterações"}</button><button className="secondary-button" disabled={noteActionBusy===note.id} onClick={cancelEdit}>Cancelar</button></div>
          <small>A análise anterior será apagada. Depois de salvar, você poderá analisar novamente.</small>
        </div>:<div className="note-original"><span className="eyebrow">TEXTO ORIGINAL · SEM REESCRITA</span><p>{note.content}</p></div>}
        {editingId!==note.id&&note.ai_analysis?.resumo&&<div className="note-analysis"><div className="note-analysis-head"><strong>Análise editorial da IA</strong><span className={note.ai_analysis.relevancia==="alta"?"relevance high":note.ai_analysis.relevancia==="baixa"?"relevance low":"relevance medium"}>Relevância {note.ai_analysis.relevancia||"não definida"}</span></div><MarkdownContent source={note.ai_analysis.resumo}/>
          {(note.ai_analysis.motivos_relevancia??[]).length>0&&<><strong>Por que pode ser importante</strong><ul>{(note.ai_analysis.motivos_relevancia??[]).map((item,i)=><li key={i}>{item}</li>)}</ul></>}
          {(note.ai_analysis.pontos_para_relatorio??[]).length>0&&<><strong>Pontos que podem contribuir para o relatório</strong><ul>{(note.ai_analysis.pontos_para_relatorio??[]).map((item,i)=><li key={i}>{item}</li>)}</ul></>}
          {(note.ai_analysis.verificacoes_sugeridas??[]).length>0&&<><strong>O que merece verificação</strong><ul>{(note.ai_analysis.verificacoes_sugeridas??[]).map((item,i)=><li key={i}>{item}</li>)}</ul></>}
          {(note.ai_analysis.cuidados_editoriais??[]).length>0&&<><strong>Cuidados editoriais</strong><ul>{(note.ai_analysis.cuidados_editoriais??[]).map((item,i)=><li key={i}>{item}</li>)}</ul></>}
          <small>{note.ai_analysis.disclaimer} · Modelo: {note.ai_analysis.model}</small>
        </div>}
        <div className="note-actions"><span>{note.ai_analysis?.resumo?"Análise salva":note.analysis_status==="pending"?"Sem análise atual":"Ainda não analisada"}</span><div className="button-row">{editingId!==note.id&&<><button className="secondary-button" disabled={noteActionBusy!==""||analyzing!==""} onClick={()=>beginEdit(note)}>Editar</button><button className="danger-button" disabled={noteActionBusy!==""||analyzing!==""} onClick={()=>removeNote(note.id)}>Excluir</button><button className="secondary-button" disabled={!groqConfigured||analyzing!==""||noteActionBusy!==""} onClick={()=>analyzeNote(note.id)}>{analyzing===note.id?"Analisando…":note.ai_analysis?.resumo?"Analisar novamente":"Analisar com IA"}</button></>}</div></div>
      </article>)}
    </div>}
    {!groqConfigured&&<p className="helper-warning">Configure GROQ_API_KEY no backend para habilitar a análise por IA. O salvamento das anotações funciona sem a Groq.</p>}
  </>;
}

function QuestionsPanel({sessionId,transcriptions}:{sessionId:string;transcriptions:Transcript[]}) {
  const [liveTranscriptions,setLiveTranscriptions]=useState(transcriptions);
  useEffect(()=>{setLiveTranscriptions(transcriptions);},[transcriptions]);
  useEffect(()=>{
    if(!sessionId)return;
    let active=true;
    const refreshWhileRunning=async()=>{
      try{
        const statusResponse=await fetch(API+"/api/sessions/"+sessionId+"/investigation-status");
        if(!statusResponse.ok)return;
        const status=await statusResponse.json();
        if(status.status!=="running")return;
        const sessionResponse=await fetch(API+"/api/sessions/"+sessionId);
        if(!sessionResponse.ok)return;
        const data=await sessionResponse.json();
        if(active)setLiveTranscriptions(data.transcriptions??[]);
      }catch{/* a próxima atualização tentará novamente */}
    };
    const timer=window.setInterval(()=>{void refreshWhileRunning();},2000);
    void refreshWhileRunning();
    return()=>{active=false;window.clearInterval(timer);};
  },[sessionId]);
  const excludedQuestionPatterns = [
    /participantes?\s+fict[ií]cios?/i,
    /personagens?\s+fict[ií]cios?/i,
    /debate\s+(?:foi|é)\s+simulad[oa]/i,
    /quem\s+criou\s+(?:o\s+)?[áa]udio/i,
    /origem\s+(?:da|do)\s+grava[cç][aã]o/i,
    /teste\s+(?:do|de)\s+(?:aplicativo|sistema)/i,
    /funcionamento\s+do\s+aplicativo/i,
  ];
  const questions=liveTranscriptions.flatMap(t=>(t.analysis?.analysis.perguntas_comitiva??[]).map((q,i)=>({
    key:t.id+"-"+i, filename:t.filename, ...q
  }))).filter(q=>!excludedQuestionPatterns.some(pattern=>pattern.test(q.pergunta||"")));
  const priorityClass=(value:string)=>value==="Alta"?"high":value==="Baixa"?"low":"medium";
  if(questions.length===0) return <div className="form-section"><Empty text="As perguntas aparecerão aqui depois que a IA analisar as transcrições. Elas serão formuladas a partir de lacunas, contradições e pontos que merecem esclarecimento."/><p className="editorial-disclaimer">As perguntas são sugestões editoriais, não afirmações de que houve irregularidade ou erro. Revise a pertinência antes de encaminhá-las à comitiva.</p></div>;
  return <div className="transcript-history">
    <div className="form-footer"><span>{questions.length} pergunta(s) sugerida(s) a partir de {transcriptions.filter(t=>(t.analysis?.analysis.perguntas_comitiva??[]).length>0).length} áudio(s) analisado(s).</span><span>Prioridade editorial automática</span></div>
    {questions.map((q,index)=><article className="form-section committee-question" key={q.key}>
      <div className="question-head"><span className={"relevance "+priorityClass(q.prioridade||"Média")}>Prioridade {q.prioridade||"Média"}</span><small>{q.filename}</small></div>
      <h3>{index+1}. {q.pergunta}</h3>
      {q.motivo&&<p>{q.motivo}</p>}
      {q.relacionada_a&&<div className="claim-meta"><span>Relacionado a: {q.relacionada_a}</span></div>}
      {(q.segmentos_indices?.length??0)>0&&<div className="claim-meta"><span>Segmentos: {q.segmentos_indices!.join(", ")}</span></div>}
    </article>)}
    <small className="editorial-disclaimer">As perguntas são geradas automaticamente a partir do conteúdo registrado. Não substituem a pauta da equipe nem a confirmação das informações com fontes independentes.</small>
  </div>;
}


function TranscriptionAnalysisPanel({sessionId,transcriptions,groqConfigured,onUpdated}:{sessionId:string;transcriptions:Transcript[];groqConfigured:boolean;onUpdated:()=>Promise<void>}) {
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  async function analyze(id:string) {
    setBusy(id);setError("");
    try {
      const response=await fetch(API+"/api/sessions/"+sessionId+"/transcriptions/"+id+"/analyze",{method:"POST"});
      const started=await response.json();
      if(!response.ok)throw new Error(started.detail||"Não foi possível iniciar a análise da transcrição.");
      const completed=await waitForBackgroundJob(started.job_id);
      if(completed.status!=="completed")throw new Error(completed.error||"A análise da transcrição não foi concluída.");
      await onUpdated();
    } catch(err) {setError(err instanceof Error?err.message:"Erro durante a análise.");}
    finally {setBusy("");}
  }
  if(transcriptions.length===0)return <Empty text="Ainda não há transcrições nesta sessão. Grave ou importe um áudio primeiro."/>;
  return <>
    {transcriptions.map(item=>{
      const a=item.analysis?.analysis;
      return <article className="form-section" key={item.id}>
        <div className="form-section-title"><AudioLines size={18}/><div><h3>{item.filename}</h3><p>{new Date(item.created_at).toLocaleString("pt-BR")} · {item.segments?.length??0} segmento(s)</p></div></div>
        {a?<div className="note-analysis">
          <div className="note-analysis-head"><strong>Resumo editorial</strong><span className="relevance medium">Análise automática</span></div>
          <MarkdownContent source={a.resumo||"A IA não produziu um resumo."}/>
          {(a.temas??[]).length>0&&<><strong>Temas identificados</strong><ul>{a.temas?.map((x,i)=><li key={i}>{x}</li>)}</ul></>}
          {(a.argumentos??[]).length>0&&<><strong>Argumentos apresentados</strong><ul>{a.argumentos?.map((x,i)=><li key={i}><b>{x.argumento}</b> <span className="claim-status neutral">{x.classificacao||"Não classificado"}</span>{x.observacao?" — "+x.observacao:""}{x.justificativa_classificacao?" Justificativa: "+x.justificativa_classificacao:""}{x.segmento_indices?.length?" (segmentos: "+x.segmento_indices.join(", ")+")":""}</li>)}</ul></>}
          {(a.perguntas_respostas??[]).length>0&&<><strong>Perguntas e respostas</strong><ul>{a.perguntas_respostas?.map((x,i)=><li key={i}><b>Pergunta:</b> {x.pergunta||"Não identificada"} <b>Resposta:</b> {x.resposta||"Não identificada"}</li>)}</ul></>}
          {(a.alegacoes??[]).length>0&&<><strong>Alegações que merecem verificação</strong><ul>{a.alegacoes?.map((x,i)=><li key={i}>{x.citacao_exata&&<blockquote>“{x.citacao_exata}”</blockquote>}<b>Formulação para investigação:</b> {x.alegacao_normalizada||"Não normalizada"}{x.motivo?" — "+x.motivo:""}{typeof x.segmento_indice==="number"?" (segmento "+x.segmento_indice+")":""}</li>)}</ul></>}
          {(a.contradicoes_internas??[]).length>0&&<><strong>Possíveis contradições internas</strong><ul>{a.contradicoes_internas?.map((x,i)=><li key={i}>{x.descricao}</li>)}</ul></>}
          {(a.pontos_editoriais??[]).length>0&&<><strong>Pontos editoriais</strong><ul>{a.pontos_editoriais?.map((x,i)=><li key={i}>{x}</li>)}</ul></>}
          {(a.limitacoes??[]).length>0&&<><strong>Limitações da análise</strong><ul>{a.limitacoes?.map((x,i)=><li key={i}>{x}</li>)}</ul></>}
          <small>{a.disclaimer} · Modelo: {a.model} · Análise salva em {item.analysis?.updated_at?new Date(item.analysis.updated_at).toLocaleString("pt-BR"):""}</small>
        </div>:<div className="coming-note"><CircleHelp size={16}/> Esta transcrição ainda não foi analisada.</div>}
        <div className="note-actions"><span>{a?"Análise persistida no SQLite":"A transcrição original permanece preservada"}</span><button className="secondary-button" disabled={!groqConfigured||busy!==""} onClick={()=>analyze(item.id)}>{busy===item.id?"Analisando…":a?"Analisar novamente":"Analisar com IA"}</button></div>
      </article>;
    })}
    {error&&<p className="error-message">{error}</p>}
    {!groqConfigured&&<p className="helper-warning">Configure GROQ_API_KEY no backend para habilitar a análise.</p>}
  </>;
}



type BackgroundJob = {job_id:string;kind:string;session_id:string|null;status:string;progress:number;stage:string;error:string;result:any;created_at:string};

async function waitForBackgroundJob(jobId:string,onJob?:(job:BackgroundJob)=>void):Promise<BackgroundJob> {
  const started=Date.now();
  while(Date.now()-started<30*60*1000) {
    const response=await fetch(API+"/api/jobs/"+encodeURIComponent(jobId));
    if(!response.ok)throw new Error("Não foi possível consultar o andamento da tarefa.");
    const job:BackgroundJob=await response.json();
    onJob?.(job);
    if(["completed","failed","interrupted"].includes(job.status))return job;
    await new Promise(resolve=>window.setTimeout(resolve,1400));
  }
  throw new Error("A tarefa continua registrada, mas o acompanhamento excedeu o limite desta tela. Consulte o painel de tarefas.");
}

type EditorialRevision={id:string;kind:"report"|"consolidated";label:string;created_at:string};

function RevisionHistoryPanel({sessionId,kind,onRestored}:{sessionId:string;kind:"report"|"consolidated";onRestored:()=>Promise<void>}) {
  const [items,setItems]=useState<EditorialRevision[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const refresh=async()=>{
    const response=await fetch(API+"/api/sessions/"+sessionId+"/revisions");
    if(!response.ok)throw new Error("Não foi possível carregar o histórico.");
    const data=await response.json();
    setItems((Array.isArray(data)?data:[]).filter((item:EditorialRevision)=>item.kind===kind));
  };
  useEffect(()=>{
    let active=true;
    fetch(API+"/api/sessions/"+sessionId+"/revisions").then(r=>r.ok?r.json():[]).then(data=>{
      if(active)setItems((Array.isArray(data)?data:[]).filter((item:EditorialRevision)=>item.kind===kind));
    }).catch(()=>{if(active)setError("Não foi possível carregar o histórico de versões.");}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[sessionId,kind]);
  async function restore(item:EditorialRevision){
    if(!window.confirm("Restaurar esta versão? O conteúdo atual será preservado no histórico antes da restauração."))return;
    setBusy(item.id);setError("");
    try{
      const response=await fetch(API+"/api/sessions/"+sessionId+"/revisions/"+item.id+"/restore",{method:"POST"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"Não foi possível restaurar a versão.");
      await onRestored();await refresh();
    }catch(e){setError(e instanceof Error?e.message:"Falha ao restaurar a versão.");}
    finally{setBusy("");}
  }
  return <div className="form-section revision-history">
    <div className="form-section-title"><FileText size={18}/><div><h3>Histórico de versões</h3><p>Versões anteriores são preservadas automaticamente antes das alterações.</p></div></div>
    {loading?<p className="helper-warning">Carregando histórico…</p>:items.length===0?<p className="helper-warning">Ainda não há versões anteriores. O histórico será criado quando o conteúdo mudar.</p>:
      <div className="revision-list">{items.map(item=><article className="revision-row" key={item.id}>
        <div><strong>{item.label||"Versão anterior"}</strong><small>{new Date(item.created_at).toLocaleString("pt-BR")}</small></div>
        <button className="secondary-button" disabled={busy!==""} onClick={()=>restore(item)}>{busy===item.id?"Restaurando…":"Restaurar"}</button>
      </article>)}</div>}
    {error&&<p className="error-message">{error}</p>}
  </div>;
}

function BackgroundJobsStatus() {
  const [jobs,setJobs]=useState<BackgroundJob[]>([]);
  useEffect(()=>{
    let active=true;
    const refresh=async()=>{
      try{const response=await fetch(API+"/api/jobs");if(response.ok){const data=await response.json();if(active)setJobs(Array.isArray(data)?data:[]);}}
      catch{/* a próxima consulta tenta novamente */}
    };
    void refresh();
    const timer=window.setInterval(()=>void refresh(),1800);
    return()=>{active=false;window.clearInterval(timer);};
  },[]);
  const running=jobs.filter(job=>["queued","running"].includes(job.status));
  const recent=jobs.filter(job=>["failed","interrupted"].includes(job.status)).slice(0,2);
  const label=(kind:string)=>({
    relatorio_geral:"Relatório geral",texto_da_secao:"Texto da seção",
    transcricao_audio:"Transcrição de áudio",analise_transcricao:"Análise de transcrição",
    analise_anotacao:"Análise de anotação",investigacao:"Investigação e apuração"
  }[kind]||kind.replaceAll("_"," "));
  if(!running.length&&!recent.length)return null;
  return <section className="background-jobs-panel" aria-live="polite">
    {running.map(job=><div className="background-job-row" key={job.job_id}>
      <span className="dot online"/><strong>{label(job.kind)}</strong>
      <span>{job.stage||"Na fila"} · {job.progress||0}%</span>
    </div>)}
    {recent.map(job=><div className="background-job-row" key={job.job_id}>
      <span className="dot"/><strong>{label(job.kind)}</strong>
      <span>{job.status==="interrupted"?"Interrompida após reinício":job.error||"Falha"}</span>
    </div>)}
  </section>;
}

function OverallReportPanel({groqConfigured}:{groqConfigured:boolean}) {
  const [content,setContent]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [sectionCount,setSectionCount]=useState(0);
  useEffect(()=>{
    let active=true;
    fetch(API+"/api/jobs").then(r=>r.ok?r.json():[]).then(async(data:BackgroundJob[])=>{
      const latest=data.find(job=>job.kind==="relatorio_geral");
      if(!active||!latest)return;
      if(latest.status==="completed"&&latest.result){setContent(latest.result.content||"");setSectionCount(latest.result.sections_included||0);setMessage("Relatório geral recuperado do histórico de tarefas.");}
      else if(["queued","running"].includes(latest.status)){setBusy(true);try{const done=await waitForBackgroundJob(latest.job_id);if(!active)return;if(done.status==="completed"&&done.result){setContent(done.result.content||"");setSectionCount(done.result.sections_included||0);setMessage("Relatório geral concluído. Revise antes de publicar.");}else setMessage(done.error||"A geração foi interrompida.");}catch(e){if(active)setMessage(e instanceof Error?e.message:"Falha ao acompanhar a tarefa.");}finally{if(active)setBusy(false);}}
    }).catch(()=>{});
    return()=>{active=false;};
  },[]);
  async function generate() {
    setBusy(true);setMessage("");
    try {
      const response=await fetch(API+"/api/coverage/consolidate",{method:"POST"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"Não foi possível iniciar o relatório geral.");
      const done=await waitForBackgroundJob(data.job_id);
      if(done.status!=="completed"||!done.result)throw new Error(done.error||"A geração do relatório não foi concluída.");
      setContent(done.result.content||"");
      setSectionCount(done.result.sections_included||0);
      setMessage("Relatório geral gerado com "+(done.result.sections_included||0)+" seção(ões). Revise antes de publicar.");
    } catch(error) {
      setMessage(error instanceof Error?error.message:"Erro ao gerar o relatório geral.");
    } finally {setBusy(false);}
  }
  async function copyText() {
    try {await navigator.clipboard.writeText(stripMarkdown(content));setMessage("Relatório copiado sem marcação Markdown.");}
    catch {setMessage("Não foi possível copiar automaticamente. Selecione o texto e copie manualmente.");}
  }
  return <div className="form-section">
    <div className="form-section-title"><FileText size={18}/><div><h3>Documento integrado</h3><p>Reúne os materiais de todas as seções existentes no momento da geração.</p></div></div>
    <div className="form-footer"><span>{sectionCount?sectionCount+" seção(ões) incluída(s).":"O relatório ainda não foi gerado."}</span><button className="secondary-button" disabled={!groqConfigured||busy} onClick={generate}>{busy?"Integrando seções…":content?"Atualizar relatório geral":"Gerar relatório geral"}</button></div>
    {content&&<><div className="consolidated-preview"><MarkdownContent source={content}/></div><div className="form-footer"><span>O relatório geral é um documento gerado sob demanda; os textos individuais das seções permanecem separados.</span><div className="button-row"><button className="secondary-button" onClick={()=>window.print()}>Exportar PDF</button><button className="secondary-button" onClick={copyText}>Copiar relatório</button></div></div></>}
    {message&&<p className={message.includes("não foi")||message.includes("Erro")?"error-message":"helper-success"}>{message}</p>}
    {!groqConfigured&&<p className="helper-warning">Configure GROQ_API_KEY para gerar o relatório geral.</p>}
    <small className="editorial-disclaimer">A geração inclui todas as seções cadastradas naquele momento. Se novas seções, transcrições ou anotações forem adicionadas, gere novamente para incorporá-las. O relatório é um rascunho editorial e exige revisão humana.</small>
  </div>;
}

function ConsolidatedTextPanel({session,groqConfigured,onUpdated}:{session:Session;groqConfigured:boolean;onUpdated:()=>Promise<void>}) {
  const [content,setContent]=useState(session.report?.consolidated_text||"");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    setContent(session.report?.consolidated_text||"");
    let active=true;
    fetch(API+"/api/jobs").then(r=>r.ok?r.json():[]).then(async(data:BackgroundJob[])=>{
      const latest=data.find(job=>job.kind==="texto_da_secao"&&job.session_id===session.id);
      if(!active||!latest)return;
      if(latest.status==="completed"&&latest.result?.content){setContent(latest.result.content);await onUpdated();}
      else if(["queued","running"].includes(latest.status)){setBusy(true);try{const done=await waitForBackgroundJob(latest.job_id);if(!active)return;if(done.status==="completed"&&done.result?.content){setContent(done.result.content);await onUpdated();setMessage("Texto gerado e recuperado da tarefa em segundo plano.");}else setMessage(done.error||"A geração foi interrompida.");}catch(e){if(active)setMessage(e instanceof Error?e.message:"Falha ao acompanhar a tarefa.");}finally{if(active)setBusy(false);}}
    }).catch(()=>{});
    return()=>{active=false;};
  },[session.id,session.report?.consolidated_text]);
  async function generate() {
    setBusy(true);setMessage("");
    try {
      const response=await fetch(API+"/api/sessions/"+session.id+"/consolidate",{method:"POST"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"Não foi possível iniciar a geração do texto.");
      const done=await waitForBackgroundJob(data.job_id);
      if(done.status!=="completed"||!done.result?.content)throw new Error(done.error||"A geração do texto não foi concluída.");
      setContent(done.result.content);await onUpdated();setMessage("Texto gerado e salvo. Revise antes de publicar.");
    } catch(err) {setMessage(err instanceof Error?err.message:"Erro ao gerar o texto.");}
    finally {setBusy(false);}
  }
  async function copyText() {
    try {await navigator.clipboard.writeText(stripMarkdown(content));setMessage("Texto copiado sem marcação Markdown.");}
    catch {setMessage("Não foi possível copiar automaticamente. Selecione o texto e copie manualmente.");}
  }
  return <div className="form-section">
    <div className="form-section-title"><FileText size={18}/><div><h3>Rascunho editorial</h3><p>É atualizado automaticamente após a análise e a investigação de todos os áudios, reunindo argumentos, afirmações, evidências e anotações.</p></div></div>
    {content?<><div className="consolidated-preview"><MarkdownContent source={content}/></div><div className="form-footer"><span>Texto salvo no banco local · revise nomes, contexto e pontos não confirmados.</span><div className="button-row"><button className="secondary-button" onClick={()=>window.print()}>Exportar PDF</button><button className="secondary-button" onClick={copyText}>Copiar texto</button><button className="secondary-button" disabled={!groqConfigured||busy} onClick={generate}>{busy?"Gerando…":"Atualizar com novos registros"}</button></div></div></>:<><p className="helper-warning">O rascunho será gerado automaticamente quando a análise e a investigação terminarem. Você também pode solicitar uma geração imediata com os registros já disponíveis.</p><div className="form-footer"><span>Os registros originais não serão alterados.</span><button className="secondary-button" disabled={!groqConfigured||busy} onClick={generate}>{busy?"Gerando…":"Gerar agora"}</button></div></>}
    {message&&<p className={message.includes("não foi")||message.includes("Erro")?"error-message":"helper-success"}>{message}</p>}
    {!groqConfigured&&<p className="helper-warning">Configure GROQ_API_KEY para gerar o texto editorial.</p>}
    <small className="editorial-disclaimer">Rascunho produzido por IA com base apenas nos materiais registrados. Não equivale a uma checagem de fatos nem a um relatório publicado.</small>
  </div>;
}



function stripMarkdown(source:string) {
  return source
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/_(.*?)_/g, "$1")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 ($2)")
    .replace(/^>\s?/gm, "")
    .replace(/^\s*[-*_]{3,}\s*$/gm, "")
    .trim();
}


function renderInlineMarkdown(text:string, prefix:string):ReactNode[] {
  const pattern=/\[\[STATUS:(?:Confirmada|Contradita|Divergente|Não verificada|Opinião)\]\]|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|_[^_]+_|\x60[^\x60]+\x60|\[[^\]]+\]\(https?:\/\/[^)\s]+\)/g;
  const nodes:ReactNode[]=[];
  let cursor=0, match:RegExpExecArray|null, index=0;
  while((match=pattern.exec(text))!==null) {
    if(match.index>cursor) nodes.push(text.slice(cursor,match.index));
    const token=match[0], key=prefix+"-"+index++;
    if(token.startsWith("[[STATUS:")) {
      const label=token.slice(9,-2);
      const css=label==="Confirmada"?"confirmed":label==="Contradita"?"contradicted":label==="Divergente"?"divergent":label==="Opinião"?"opinion":"unverified";
      nodes.push(<span key={key} className={"claim-status "+css}>{label}</span>);
    }
    else if(token.startsWith("**")) nodes.push(<strong key={key}>{token.slice(2,-2)}</strong>);
    else if(token.startsWith("__")) nodes.push(<strong key={key}>{token.slice(2,-2)}</strong>);
    else if(token.startsWith("~~")) nodes.push(<del key={key}>{token.slice(2,-2)}</del>);
    else if(token.startsWith("*")||token.startsWith("_")) nodes.push(<em key={key}>{token.slice(1,-1)}</em>);
    else if(token.startsWith("`")) nodes.push(<code key={key}>{token.slice(1,-1)}</code>);
    else {
      const parsed=token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if(parsed) nodes.push(<a key={key} href={parsed[2]} target="_blank" rel="noreferrer noopener">{parsed[1]}</a>);
    }
    cursor=pattern.lastIndex;
  }
  if(cursor<text.length) nodes.push(text.slice(cursor));
  return nodes;
}


function MarkdownContent({source}:{source:string}) {
  const lines=source.replace(/\r\n?/g,"\n").split("\n");
  const blocks:ReactNode[]=[];
  let paragraph:string[]=[], list:string[]=[], ordered=false, quote:string[]=[], code:string[]=[];
  let inCode=false, blockIndex=0;
  const flushParagraph=()=>{if(paragraph.length){blocks.push(<p key={"p"+blockIndex++}>{renderInlineMarkdown(paragraph.join(" ").trim(),"p"+blockIndex)}</p>);paragraph=[];}};
  const flushList=()=>{if(list.length){const items=list;blocks.push(ordered?<ol key={"ol"+blockIndex++}>{items.map((x,i)=><li key={i}>{renderInlineMarkdown(x,"ol"+i)}</li>)}</ol>:<ul key={"ul"+blockIndex++}>{items.map((x,i)=><li key={i}>{renderInlineMarkdown(x,"ul"+i)}</li>)}</ul>);list=[];}};
  const flushQuote=()=>{if(quote.length){blocks.push(<blockquote key={"q"+blockIndex++}>{quote.map((x,i)=><p key={i}>{renderInlineMarkdown(x,"q"+i)}</p>)}</blockquote>);quote=[];}};
  const flushCode=()=>{if(code.length){blocks.push(<pre key={"code"+blockIndex++}><code>{code.join("\n")}</code></pre>);code=[];}};
  for(const raw of lines) {
    const line=raw.trimEnd(), trimmed=line.trim();
    if(inCode){if(trimmed.startsWith("```")){flushCode();inCode=false;}else code.push(line);continue;}
    if(trimmed.startsWith("```")){flushParagraph();flushList();flushQuote();inCode=true;continue;}
    if(!trimmed){flushParagraph();flushList();flushQuote();continue;}
    const heading=trimmed.match(/^(#{1,3})\s+(.+)$/);
    if(heading){flushParagraph();flushList();flushQuote();const level=heading[1].length;const content=renderInlineMarkdown(heading[2],"h"+blockIndex);blocks.push(level===1?<h2 key={"h"+blockIndex++}>{content}</h2>:level===2?<h3 key={"h"+blockIndex++}>{content}</h3>:<h4 key={"h"+blockIndex++}>{content}</h4>);continue;}
    if(/^([-*_])\1\1+\s*$/.test(trimmed)){flushParagraph();flushList();flushQuote();blocks.push(<hr key={"hr"+blockIndex++}/>);continue;}
    const unordered=trimmed.match(/^[-*+]\s+(.+)$/), numbered=trimmed.match(/^\d+[.)]\s+(.+)$/);
    if(unordered||numbered){flushParagraph();flushQuote();const isOrdered=Boolean(numbered);if(list.length&&ordered!==isOrdered)flushList();ordered=isOrdered;list.push((unordered||numbered)![1]);continue;}
    if(trimmed.startsWith(">")){flushParagraph();flushList();quote.push(trimmed.replace(/^>\s?/,""));continue;}
    flushList();flushQuote();paragraph.push(trimmed);
  }
  flushParagraph();flushList();flushQuote();flushCode();
  return <div className="markdown-content">{blocks}</div>;
}


function InvestigationPanel({sessionId,transcriptions,mode,groqConfigured,onUpdated}:{sessionId:string;transcriptions:Transcript[];mode:"factcheck"|"sources";groqConfigured:boolean;onUpdated:()=>Promise<void>}) {
  const [claims,setClaims]=useState<Claim[]>([]);
  const [evidence,setEvidence]=useState<Evidence[]>([]);
  const [loading,setLoading]=useState(true);
  const [investigating,setInvestigating]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");

  async function load() {
    const [cr,er]=await Promise.all([
      fetch(API+"/api/sessions/"+sessionId+"/claims"),
      fetch(API+"/api/sessions/"+sessionId+"/evidence")
    ]);
    if(!cr.ok||!er.ok)throw new Error("Não foi possível carregar afirmações e evidências.");
    const [cd,ed]=await Promise.all([cr.json(),er.json()]);
    setClaims(cd);setEvidence(ed);
  }

  async function runInvestigation(silent=false,force=false) {
    if(!groqConfigured||investigating)return;
    setInvestigating(true);setError("");
    try {
      const response=await fetch(API+"/api/sessions/"+sessionId+"/investigate"+(force?"?force=true":""),{method:"POST"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"Não foi possível iniciar a investigação.");
      if(!silent)setMessage("Investigação iniciada em segundo plano. Os resultados serão atualizados enquanto você continua trabalhando.");
      await load();
    } catch(e) {
      setInvestigating(false);
      if(!silent)setError(e instanceof Error?e.message:"Erro ao iniciar a investigação.");
    }
  }

  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");
    load().then(async()=>{
      if(!active)return;
      const response=await fetch(API+"/api/sessions/"+sessionId+"/investigation-status");
      const status=response.ok?await response.json():{status:"idle"};
      if(!active)return;
      if(["queued","running"].includes(status.status))setInvestigating(true);
      else if(groqConfigured)void runInvestigation(true);
    }).catch(e=>{if(active)setError(e.message||"Erro ao carregar.");})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[sessionId,groqConfigured]);

  useEffect(()=>{
    if(!investigating)return;
    let active=true;
    let pollCount=0;
    const poll=async()=>{
      try {
        pollCount+=1;
        const response=await fetch(API+"/api/sessions/"+sessionId+"/investigation-status");
        if(!response.ok)return;
        const data=await response.json();
        if(!active)return;
        await load();
        if(pollCount%3===0)await onUpdated();
        if(data.status==="completed"){
          setInvestigating(false);
          const result=data.result||{};
          setMessage("Investigação concluída: "+(result.new_claims||0)+" nova(s) afirmação(ões), "+(result.researched_claims||0)+" pesquisada(s), "+(result.claims_without_results||0)+" sem resultados. "+(result.consolidated_text_generated?"O rascunho editorial da seção foi atualizado automaticamente.":(result.consolidation_error?"A apuração foi salva, mas o rascunho automático falhou: "+result.consolidation_error:"Não havia material suficiente para gerar o rascunho.")));
          await onUpdated();
        } else if(data.status==="failed"){
          setInvestigating(false);
          setError(data.error||"A investigação falhou. As transcrições originais foram preservadas.");
          await onUpdated();
        }
      } catch { /* a próxima consulta tentará novamente */ }
    };
    const timer=window.setInterval(()=>{void poll();},1800);
    void poll();
    return()=>{active=false;window.clearInterval(timer);};
  },[investigating,sessionId]);

  if(loading)return <Empty text="Carregando afirmações, argumentos e evidências…"/>;
  const statusClass=(status:string)=>status==="Confirmada"?"confirmed":status==="Contradita"?"contradicted":status==="Divergente"?"divergent":status==="Opinião"?"opinion":"unverified";
  const argumentsFound=transcriptions.flatMap(t=>(t.analysis?.analysis.argumentos??[]).map((a,i)=>({
    key:t.id+"-"+i,
    filename:t.filename,
    argument:a.argumento||"Argumento não detalhado",
    observation:a.observacao||"",
    classification:a.classificacao||"Não classificado",
    classificationReason:a.justificativa_classificacao||"",
    segments:a.segmento_indices??[]
  })));

  return <div className="investigation-layout">
    <div className="form-footer">
      <span>{investigating?"Investigação em andamento. Os resultados aparecem aqui enquanto você continua adicionando áudios e informações.":groqConfigured?"Processamento automático ativado. Novas transcrições são analisadas e pesquisadas sem preenchimento manual.":"Configure GROQ_API_KEY no backend para ativar a análise e a pesquisa automáticas."}</span>
      <button className="secondary-button" disabled={!groqConfigured||investigating} onClick={()=>void runInvestigation(false,true)}>{investigating?"Atualizando…":"Atualizar investigação"}</button>
    </div>
    <small className="editorial-disclaimer">As afirmações e os argumentos são extraídos automaticamente dos áudios. A IA pesquisa as afirmações verificáveis e registra as fontes encontradas na Biblioteca de Evidências. Argumentos são apresentados como raciocínios; suas premissas factuais são verificadas separadamente. As consultas são enviadas a um mecanismo de busca externo. Abra as fontes originais antes de utilizá-las. As classificações são preliminares e exigem revisão editorial.</small>
    {mode==="factcheck"?<>
      <div className="section-heading"><h3>Argumentos identificados automaticamente</h3><span>{argumentsFound.length} item(ns)</span></div>
      {argumentsFound.length===0
        ?<Empty text="Nenhum argumento foi identificado nas análises de áudio desta sessão. Quando houver transcrições, a IA fará essa identificação automaticamente."/>
        :<div className="transcript-history">{argumentsFound.map(a=><article className="form-section claim-card" key={a.key}>
          <div className="claim-card-head"><span className="claim-status neutral">Argumento identificado</span><span>{a.filename}</span></div>
          <div className="claim-card-head"><span className="claim-status neutral">{a.classification}</span></div>
          <h3>{a.argument}</h3>
          {a.observation&&<p className="claim-detail">{a.observation}</p>}
          {a.classificationReason&&<p className="claim-detail"><strong>Justificativa da classificação:</strong> {a.classificationReason}</p>}
          {a.segments.length>0&&<div className="claim-meta"><span>Segmentos: {a.segments.join(", ")}</span></div>}
          <small className="editorial-disclaimer">Identificação automática de estrutura argumentativa; não representa confirmação dos fatos mencionados.</small>
        </article>)}</div>}
      <div className="section-heading"><h3>Afirmações extraídas e pesquisadas automaticamente</h3><span>{claims.length} item(ns)</span></div>
      {claims.length===0
        ?<Empty text="Ainda não há afirmações identificadas. Ao enviar um áudio, a IA analisará a transcrição, extrairá afirmações verificáveis e iniciará a pesquisa automaticamente."/>
        :<div className="transcript-history">{claims.map(c=><article className="form-section claim-card" key={c.id}>
          <div className="claim-card-head"><span className={"claim-status "+statusClass(c.status)}>{c.status}</span><span>{c.confidence?"Confiança: "+c.confidence:"Confiança não definida"}</span></div>
          <div className="claim-meta"><span>Pesquisa: {c.research_status||"Pendente"}</span>{c.researched_at&&<span>Atualizada em {new Date(c.researched_at).toLocaleString("pt-BR")}</span>}</div>
          {c.research_query&&<p className="claim-detail">Consulta utilizada: {c.research_query}</p>}
          <h3>{c.normalized_claim}</h3>
          {c.exact_quote&&<blockquote className="claim-quote">“{c.exact_quote}”</blockquote>}
          <div className="claim-meta">{c.speaker&&<span>{c.speaker}</span>}{c.source_note_id&&<span>Origem: anotação de campo</span>}{c.transcription_id&&<span>{transcriptions.find(t=>t.id===c.transcription_id)?.filename||"Transcrição vinculada"}</span>}{typeof c.segment_index==="number"&&<span>Segmento {c.segment_index}</span>}</div>
          {c.rationale&&<p className="claim-detail">{c.rationale}</p>}
          {c.editorial_notes&&<p className="claim-detail">{c.editorial_notes}</p>}
          <div className="note-actions"><span>{evidence.filter(e=>e.claim_id===c.id).length} evidência(s) vinculada(s)</span></div>
        </article>)}</div>}
    </>:<>
      <div className="section-heading"><h3>Fontes encontradas automaticamente</h3><span>{evidence.length} fonte(s)</span></div>
      {evidence.length===0
        ?<Empty text="A biblioteca será preenchida automaticamente conforme a IA pesquisar as afirmações identificadas nos áudios."/>
        :<div className="transcript-history">{evidence.map(e=><article className="form-section evidence-card" key={e.id}>
          <div className="evidence-head"><div><h3>{e.title}</h3><p>{[e.institution,e.author,e.publication_date].filter(Boolean).join(" · ")||"Dados bibliográficos incompletos"}</p></div><div className="evidence-badges">{e.claim_id&&claims.find(c=>c.id===e.claim_id)&&<span className={"claim-status "+statusClass(claims.find(c=>c.id===e.claim_id)!.status)}>Afirmação: {claims.find(c=>c.id===e.claim_id)!.status}</span>}<span className={"evidence-relation "+(e.relation==="A favor"?"supports":e.relation==="Contrária"?"opposes":"context")}>{e.relation}</span></div></div>
          {e.url&&<a className="source-link" href={e.url} target="_blank" rel="noreferrer noopener">{e.url}</a>}
          {e.excerpt&&<blockquote className="claim-quote">{e.excerpt}</blockquote>}
          <div className="claim-meta">{e.page_section&&<span>{e.page_section}</span>}{e.accessed_at&&<span>Consultada em {e.accessed_at}</span>}{e.claim_id&&<span>Afirmação: {claims.find(c=>c.id===e.claim_id)?.normalized_claim||"Vínculo não disponível"}</span>}</div>
          {e.notes&&<p className="claim-detail">{e.notes}</p>}
        </article>)}</div>}
    </>}
    {error&&<p className="error-message">{error}</p>}
    {message&&<p className="helper-success">{message}</p>}
    <p className="editorial-disclaimer">Nenhum formulário é necessário nestas abas. Os registros são gerados pelo processamento dos áudios. A ausência de resultados não significa que uma afirmação seja falsa; consulte as fontes originais e revise as classificações antes de publicar.</p>
  </div>;
}


function ManualTranscriptionForm({sessionId,onSaved}:{sessionId:string;onSaved:()=>Promise<void>}) {
  const [title,setTitle]=useState("Transcrição fornecida pela equipe");
  const [text,setText]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");

  async function saveManualTranscript() {
    if(text.trim().length<3||busy)return;
    setBusy(true);setMessage("");setError("");
    try {
      const response=await fetch(API+"/api/sessions/"+sessionId+"/transcriptions/manual",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({filename:title,text})
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"Não foi possível salvar a transcrição.");
      setText("");
      let notice="Transcrição manual salva no SQLite. O texto original foi preservado.";
      if(data.investigation_job_id) {
        notice+=" A análise e a investigação foram enfileiradas automaticamente no servidor.";
      } else {
        notice+=" A análise automática ficará disponível quando a Groq estiver configurada.";
      }
      await onSaved();
      setMessage(notice);
    } catch(err) {
      setError(err instanceof Error?err.message:"Erro ao salvar a transcrição.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="form-section manual-transcript-form">
    <div className="form-section-title"><FileText size={18}/><div><h3>Adicionar transcrição sem áudio</h3><p>Cole ou digite o texto quando não houver gravação disponível.</p></div></div>
    <label className="field"><span>Identificação do registro</span><input value={title} maxLength={180} onChange={event=>setTitle(event.target.value)} placeholder="Ex.: Transcrição recebida da organização"/></label>
    <label className="field"><span>Texto da transcrição</span><textarea value={text} onChange={event=>setText(event.target.value)} rows={12} maxLength={100000} placeholder={"Moderador: ...\nDebatedor a favor 1: ...\nDebatedora contra 1: ..."} /></label>
    <div className="manual-transcript-help"><strong>Identificação dos falantes</strong><p>Se souber quem está falando, coloque um rótulo antes de cada fala, por exemplo: “Moderador:”, “Debatedor a favor 1:” ou “Debatedora contra 1:”. Coloque cada fala em uma linha. Se não souber, não invente: deixe sem identificação.</p><p>Não é necessário informar timestamps. O sistema marcará esses trechos como sem horário disponível.</p></div>
    <div className="form-footer"><span>{text.length.toLocaleString("pt-BR")} / 100.000 caracteres · Texto original sem reescrita</span><button className="secondary-button" disabled={busy||text.trim().length<3} onClick={saveManualTranscript}>{busy?"Salvando…":"Salvar transcrição manual"}</button></div>
    {message&&<p className="helper-success">{message}</p>}
    {error&&<p className="error-message">{error}</p>}
  </div>;
}
