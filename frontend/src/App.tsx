import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Activity, AudioLines, BookOpen, CircleHelp, FileText, FolderOpen,
  LayoutDashboard, ListChecks, MessageSquareText, Mic, Search, Settings2, ShieldCheck, StickyNote,
} from "lucide-react";

type Tab = "overview" | "sessions" | "audio" | "transcript" | "analysis" | "consolidated" | "factcheck" | "sources" | "report" | "notes";
type Segment = { start: number | null; end: number | null; text: string };
type TranscriptAnalysis = { resumo?: string; temas?: string[]; argumentos?: { argumento?: string; segmento_indices?: number[]; observacao?: string }[]; perguntas_respostas?: { pergunta?: string; resposta?: string; segmentos_indices?: number[] }[]; alegacoes?: { segmento_indice?: number; citacao_exata?: string; alegacao_normalizada?: string; verificavel?: boolean; motivo?: string }[]; contradicoes_internas?: { descricao?: string; segmentos_indices?: number[] }[]; pontos_editoriais?: string[]; limitacoes?: string[]; model?: string; disclaimer?: string };
type Transcript = { id: string; filename: string; text: string; model: string; language: string; duration: number | null; segments: Segment[]; created_at: string; analysis?: { analysis: TranscriptAnalysis; updated_at: string } | null };
type AudioFile = { id: string; transcription_id: string; filename: string; mime_type: string; size_bytes: number; created_at: string };
type Report = { title: string; event: string; date: string; location: string; startTime: string; endTime: string; sessionType: string; committee: string; topic: string; agenda: string; objective: string; context: string; participants: string; keyEvents: string; questions: string; answers: string; decisions: string; timeline: string; journalistNotes: string; editorialStatus: string; consolidated_text?: string; consolidated_updated_at?: string };
type Session = { id: string; title: string; event: string; created_at: string; updated_at: string; transcription_count?: number; report?: Report; transcriptions?: Transcript[]; audio_files?: AudioFile[] };
type Claim = { id: string; session_id: string; transcription_id: string | null; source_note_id?: string | null; segment_index: number | null; exact_quote: string; normalized_claim: string; speaker: string; status: string; confidence: string; rationale: string; editorial_notes: string; research_status?: string; research_query?: string; researched_at?: string; created_at: string; updated_at: string };
type Evidence = { id: string; session_id: string; claim_id: string | null; title: string; institution: string; author: string; url: string; publication_date: string; accessed_at: string; excerpt: string; page_section: string; relation: string; notes: string; created_at: string; updated_at: string };

const API = "http://127.0.0.1:8000";
const emptyReport: Report = {
  title: "Cobertura jornalística — SISTA IV", event: "SISTA IV", date: "", location: "",
  startTime: "", endTime: "", sessionType: "", committee: "", topic: "", agenda: "", objective: "", context: "",
  participants: "", keyEvents: "", questions: "", answers: "", decisions: "", timeline: "", journalistNotes: "", editorialStatus: "em preparação",
};
const navigation: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Painel", icon: LayoutDashboard },
  { id: "sessions", label: "Sessões", icon: FolderOpen },
  { id: "audio", label: "Áudio", icon: Mic },
  { id: "transcript", label: "Transcrição literal", icon: AudioLines },
  { id: "analysis", label: "Análise da IA", icon: MessageSquareText },
  { id: "consolidated", label: "Texto consolidado", icon: FileText },
  { id: "factcheck", label: "Investigação de afirmações", icon: ShieldCheck },
  { id: "sources", label: "Biblioteca de evidências", icon: BookOpen },
  { id: "report", label: "Informações do relatório", icon: FileText },
  { id: "notes", label: "Anotações e observações", icon: StickyNote },
];
const statusLabels: Record<Tab, string> = {
  overview: "Visão geral", sessions: "Sessões", audio: "Captação e gravações",
  transcript: "Registro literal das falas", analysis: "Interpretação e organização", consolidated: "Texto editorial consolidado",
  factcheck: "Investigação de afirmações", sources: "Biblioteca de evidências",
  report: "Dados editoriais da cobertura", notes: "Registros de voluntários e observações",
};

function App() {
  const [tab, setTab] = useState<Tab>("overview");
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">("checking");
  const [groqConfigured, setGroqConfigured] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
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
  const [deletingAudioId, setDeletingAudioId] = useState("");
  const [audioDeleteError, setAudioDeleteError] = useState("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);

  async function loadSession(id: string) {
    const response = await fetch(`${API}/api/sessions/${id}`);
    if (!response.ok) throw new Error("Não foi possível abrir a sessão.");
    const data: Session = await response.json();
    setCurrentSession(data);
    setReport({ ...emptyReport, ...(data.report || {}) });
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
        if (active && data[0]) await loadSession(data[0].id);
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

  const activeLabel = useMemo(() => statusLabels[tab], [tab]);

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

  async function startRecording() {
    setRecordingError(""); setRecordingReady(false);
    if (!recordingConsent) { setRecordingError("Confirme a autorização da organização e informe as pessoas envolvidas antes de gravar."); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setRecordingError("Este navegador não oferece suporte à gravação. Use a importação de arquivo."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      mediaStreamRef.current = stream;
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
        stream.getTracks().forEach(track => track.stop()); mediaStreamRef.current = null;
      };
      mediaRecorderRef.current = recorder; recorder.start(); setRecording(true);
    } catch (error) {
      setRecordingError(error instanceof Error ? error.message : "Não foi possível acessar o microfone.");
      mediaStreamRef.current?.getTracks().forEach(track => track.stop()); mediaStreamRef.current = null;
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop(); setRecording(false);
    }
  }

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
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Falha na transcrição.");
      setTranscription(data);
      setTranscriptionError("Transcrição salva. A IA está identificando afirmações e pesquisando fontes automaticamente…");
      const investigationResponse = await fetch(`${API}/api/sessions/${currentSession.id}/investigate`, { method: "POST" });
      if (!investigationResponse.ok) {
        const investigationError = await investigationResponse.json();
        throw new Error("Transcrição salva, mas a investigação automática falhou: " + (investigationError.detail || "verifique a conexão e a configuração."));
      }
      const investigationResult = await investigationResponse.json();
      setTranscriptionError("Transcrição salva. Investigação concluída: " + investigationResult.new_claims + " nova(s) afirmação(ões), " + investigationResult.researched_claims + " investigada(s).");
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
        <nav>{navigation.map(({ id, label, icon: Icon }) => <button key={id} className={tab === id ? "nav-item active" : "nav-item"} onClick={() => setTab(id)}><Icon size={17} strokeWidth={1.8} /><span>{label}</span></button>)}</nav>
        <div className="sidebar-bottom">
          <div className="connection"><span className={apiStatus === "online" ? "dot online" : "dot"} />API local: {apiStatus === "online" ? "conectada" : apiStatus === "offline" ? "indisponível" : "verificando"}</div>
          <div className="connection"><span className={groqConfigured ? "dot online" : "dot"} />Groq: {groqConfigured ? "configurada" : "não configurada"}</div>
          <div className="version">Versão 0.8.0 · SQLite local</div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar"><div><span className="eyebrow">SISTA IV / CENTRAL DE IMPRENSA</span><h1>{activeLabel}</h1></div><div className="topbar-right"><span className="local-badge"><span className="dot online" />Ambiente local</span><button className="icon-button" aria-label="Configurações"><Settings2 size={18}/></button></div></header>
        {workspaceLoading && <section className="content"><div className="coming-panel"><Activity size={24}/><h2>Carregando espaço de trabalho</h2><p>Conectando ao banco de dados local…</p></div></section>}
        {!workspaceLoading && apiStatus === "offline" && <section className="content"><div className="coming-panel"><CircleHelp size={24}/><h2>Servidor local indisponível</h2><p>Inicie o backend para acessar as sessões e os dados salvos.</p></div></section>}
        {!workspaceLoading && apiStatus === "online" && <>
          {tab === "overview" && <section className="content">
            <div className="welcome-row"><div><h2>Central de cobertura</h2><p>Organize gravações, falas, evidências e informações editoriais em um só lugar.</p></div><span className="draft-pill">DADOS ARMAZENADOS LOCALMENTE</span></div>
            <div className="notice"><ShieldCheck size={19}/><div><strong>Integridade jornalística</strong><p>A transcrição literal é preservada separadamente da análise. As sessões e os relatórios ficam no banco SQLite do computador.</p></div></div>
            <div className="section-heading"><h3>Sessão atual</h3><span>{sessions.length} registro(s)</span></div>
            {currentSession && <button className="current-session-card" onClick={()=>setTab("sessions")}><div><strong>{currentSession.title}</strong><span>{currentSession.event || "Evento não informado"}</span></div><span>{currentSession.transcriptions?.length ?? currentSession.transcription_count ?? 0} transcrição(ões)</span></button>}
            <div className="section-heading"><h3>Áreas de trabalho</h3><span>9 módulos</span></div>
            <div className="module-grid">{navigation.slice(1).map(({id,label,icon:Icon},index)=><button className="module-card" key={id} onClick={()=>setTab(id)}><div className="module-icon"><Icon size={19}/></div><strong>{label}</strong><span>{["Organize coberturas e sessões","Grave ou importe áudio","Consulte falas preservadas no banco","Identifique argumentos e temas","Copie o texto editorial integrado","Pesquise e classifique afirmações","Consulte documentos e referências","Prepare os dados do relatório","Registre informações de voluntários e observações"][index]}</span></button>)}</div>
            <div className="section-heading"><h3>Estado das integrações</h3></div>
            <div className="integration-grid"><div className="integration-card"><div className="integration-title"><Activity size={18}/><strong>Servidor local</strong></div><span className="state good">Conectado</span><p>API e banco SQLite ativos.</p></div><div className="integration-card"><div className="integration-title"><Search size={18}/><strong>Groq API</strong></div><span className={groqConfigured?"state good":"state pending"}>{groqConfigured?"Chave detectada":"Aguardando configuração"}</span><p>Transcrição de arquivos disponível.</p></div></div>
          </section>}
          {tab === "sessions" && <section className="content narrow">
            <div className="welcome-row"><div><h2>Gerenciar sessões</h2><p>Cada sessão mantém seu próprio relatório e suas transcrições.</p></div><span className="autosave">{sessions.length} sessão(ões)</span></div>
            <div className="form-section"><div className="form-section-title"><FolderOpen size={18}/><div><h3>Criar sessão</h3><p>Separe cada comissão, tribunal ou cobertura.</p></div></div><div className="form-grid"><Field label="Nome da sessão" value={sessionTitle} onChange={setSessionTitle}/><Field label="Evento" value={sessionEvent} onChange={setSessionEvent}/></div><div className="form-footer session-create-footer"><span>O registro será salvo no SQLite local.</span><button className="secondary-button" onClick={createSession}>Criar sessão</button></div></div>
            <div className="section-heading"><h3>Suas sessões</h3></div>
            <div className="session-list">{sessions.map(session=><button key={session.id} className={currentSession?.id===session.id?"session-card selected":"session-card"} onClick={async()=>{await loadSession(session.id);setTab("report");}}><div><strong>{session.title}</strong><span>{session.event || "Evento não informado"}</span><small>Atualizada em {new Date(session.updated_at).toLocaleString("pt-BR")}</small></div><span className="session-count">{session.transcription_count ?? 0} áudio(s) transcrito(s)</span></button>)}</div>
          </section>}
          {tab === "audio" && <section className="content narrow">
            <div className="welcome-row"><div><h2>Áudio e transcrição</h2><p>Importe uma gravação e associe o resultado à sessão selecionada.</p></div><span className="draft-pill">TRANSCRIÇÃO POR ARQUIVO</span></div>
            <div className="notice"><ShieldCheck size={19}/><div><strong>Privacidade e envio</strong><p>O arquivo é enviado ao backend local e encaminhado à API Groq. Use somente gravações autorizadas. A transcrição será salva no banco local da sessão.</p></div></div>
            <div className="form-section"><div className="form-section-title"><Mic size={18}/><div><h3>Gravar pelo microfone</h3><p>Gravação no navegador; ao parar, o arquivo será baixado no computador.</p></div></div>
              <div className="recording-consent"><label><input type="checkbox" checked={recordingConsent} onChange={e=>setRecordingConsent(e.target.checked)} disabled={recording}/> Confirmo que a gravação foi autorizada e que as pessoas envolvidas foram informadas.</label></div>
              <div className="recording-controls"><span className={recording?"recording-indicator active":"recording-indicator"}>{recording?"Gravando agora":"Microfone parado"}</span>{!recording?<button className="secondary-button" disabled={!recordingConsent||!currentSession} onClick={startRecording}><Mic size={15}/> Iniciar gravação</button>:<button className="danger-button" onClick={stopRecording}>Parar e salvar gravação</button>}</div>
              {recordingReady&&<p className="helper-success">Arquivo baixado e selecionado abaixo para transcrição.</p>}{recordingError&&<p className="error-message">{recordingError}</p>}
            </div>
            <div className="form-section"><div className="form-section-title"><Mic size={18}/><div><h3>Sessão de destino</h3><p>{currentSession?.title ?? "Nenhuma sessão selecionada"}</p></div></div><label className="upload-zone"><input type="file" accept="audio/*,.mp3,.mp4,.m4a,.wav,.webm,.ogg,.flac" onChange={e=>{setAudioFile(e.target.files?.[0]??null);setTranscription(null);setTranscriptionError("");}}/><AudioLines size={24}/><strong>{audioFile?audioFile.name:"Selecionar arquivo de áudio"}</strong><span>{audioFile?(audioFile.size/1024/1024).toFixed(2)+" MiB":"MP3, MP4, M4A, WAV, WebM, OGG ou FLAC · até 24 MiB"}</span></label><div className="form-footer"><span>O áudio original não é alterado.</span><button className="secondary-button" disabled={!audioFile||transcribing||!groqConfigured||!currentSession} onClick={transcribe}>{transcribing?"Transcrevendo…":"Transcrever e salvar"}</button></div>{!groqConfigured&&<p className="helper-warning">Configure GROQ_API_KEY no arquivo .env do backend.</p>}{transcriptionError&&<p className="error-message">{transcriptionError}</p>}</div>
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
            {transcription&&<div className="form-section"><div className="form-section-title"><AudioLines size={18}/><div><h3>Transcrição salva</h3><p>Modelo: {transcription.model}. Registro armazenado no SQLite.</p></div></div><div className="transcript-text">{transcription.text}</div>{transcription.segments?.some(segment=>segment.text?.trim())&&<div className="segment-list">{transcription.segments.filter(segment=>segment.text?.trim()).map((segment,index)=><div className="segment-row" key={index}><time>{typeof segment.start==="number"&&Number.isFinite(segment.start)?formatTime(segment.start):"Tempo indisponível"}</time><span>{segment.text}</span></div>)}</div>}</div>}
          </section>}
          {tab === "transcript" && <section className="content narrow"><div className="welcome-row"><div><h2>Transcrições da sessão</h2><p>Texto reconhecido e marcações de tempo, sem reescrita pela IA.</p></div></div>{(currentSession?.transcriptions??[]).length===0?<Empty text="Ainda não há transcrições nesta sessão. Importe um áudio na área Áudio."/ >:<div className="transcript-history">{currentSession?.transcriptions?.map(item=><article className="form-section" key={item.id}><div className="form-section-title"><AudioLines size={18}/><div><h3>{item.filename}</h3><p>{new Date(item.created_at).toLocaleString("pt-BR")} · {item.model}</p></div></div><div className="transcript-text">{item.text}</div>{item.segments?.some(segment=>segment.text?.trim())&&<div className="segment-list">{item.segments.filter(segment=>segment.text?.trim()).map((segment,index)=><div className="segment-row" key={index}><time>{typeof segment.start==="number"&&Number.isFinite(segment.start)?formatTime(segment.start):"Tempo indisponível"}</time><span>{segment.text}</span></div>)}</div>}</article>)}</div>}</section>}
          {tab === "notes" && <section className="content narrow"><div className="welcome-row"><div><h2>Anotações e observações</h2><p>Registre relatos, percepções e informações importantes da cobertura. O texto original é preservado.</p></div></div>{currentSession?<NotesPanel sessionId={currentSession.id} groqConfigured={groqConfigured} onChanged={()=>loadSession(currentSession.id)}/>:<Empty text="Selecione uma sessão para registrar anotações."/>}</section>}
          {tab === "consolidated" && <section className="content narrow"><div className="welcome-row"><div><h2>Texto consolidado</h2><p>Rascunho editorial gerado a partir das transcrições, anotações e informações do relatório. Somente o texto final é exibido para cópia.</p></div></div>{currentSession?<ConsolidatedTextPanel session={currentSession} groqConfigured={groqConfigured} onUpdated={()=>loadSession(currentSession.id)}/>:<Empty text="Selecione uma sessão para gerar o texto consolidado."/>}</section>}
          {tab === "report" && <section className="content narrow">
            <div className="welcome-row"><div><h2>Informações do relatório</h2><p>Dados editoriais associados à sessão selecionada.</p></div><span className="autosave">{saved==="saving"?"Salvando…":saved==="error"?"Falha ao salvar":"Salvo no SQLite"}</span></div>
            <div className="form-section"><div className="form-section-title"><FileText size={18}/><div><h3>Identificação</h3><p>Informações gerais da cobertura.</p></div></div><div className="form-grid">
              <Field label="Título do relatório" value={report.title} onChange={v=>setReport({...report,title:v})} wide/><Field label="Evento" value={report.event} onChange={v=>setReport({...report,event:v})}/><Field label="Data" type="date" value={report.date} onChange={v=>setReport({...report,date:v})}/><Field label="Local" value={report.location} onChange={v=>setReport({...report,location:v})}/><Field label="Horário de início" type="time" value={report.startTime} onChange={v=>setReport({...report,startTime:v})}/><Field label="Horário de encerramento" type="time" value={report.endTime} onChange={v=>setReport({...report,endTime:v})}/><Field label="Tipo de sessão" value={report.sessionType} onChange={v=>setReport({...report,sessionType:v})}/><Field label="Comissão / tribunal" value={report.committee} onChange={v=>setReport({...report,committee:v})}/><Field label="Tema central" value={report.topic} onChange={v=>setReport({...report,topic:v})} wide/><Field label="Pauta" value={report.agenda} onChange={v=>setReport({...report,agenda:v})} multiline/><Field label="Objetivo da sessão" value={report.objective} onChange={v=>setReport({...report,objective:v})} multiline/><Field label="Contexto histórico e institucional" value={report.context} onChange={v=>setReport({...report,context:v})} multiline wide/><Field label="Participantes, delegações e representantes" value={report.participants} onChange={v=>setReport({...report,participants:v})} multiline wide/><Field label="Principais acontecimentos" value={report.keyEvents} onChange={v=>setReport({...report,keyEvents:v})} multiline wide/><Field label="Perguntas levantadas" value={report.questions} onChange={v=>setReport({...report,questions:v})} multiline/><Field label="Respostas relevantes" value={report.answers} onChange={v=>setReport({...report,answers:v})} multiline/><Field label="Decisões e encaminhamentos" value={report.decisions} onChange={v=>setReport({...report,decisions:v})} multiline wide/><Field label="Cronologia dos acontecimentos" value={report.timeline} onChange={v=>setReport({...report,timeline:v})} multiline wide/><Field label="Observações do jornalista" value={report.journalistNotes} onChange={v=>setReport({...report,journalistNotes:v})} multiline wide/><label className="field"><span>Situação editorial</span><select value={report.editorialStatus} onChange={e=>setReport({...report,editorialStatus:e.target.value})}><option value="em preparação">Em preparação</option><option value="em revisão">Em revisão</option><option value="finalizado">Finalizado</option></select></label>
            </div></div><div className="form-footer"><span>Salvamento automático no banco de dados local.</span><button className="secondary-button" onClick={()=>{const blob=new Blob([JSON.stringify(report,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="sista-press-relatorio.json";a.click();URL.revokeObjectURL(url);}}>Exportar dados</button></div>
          </section>}
          {tab==="analysis"&&<section className="content narrow"><div className="welcome-row"><div><h2>Análise da IA</h2><p>Análises editoriais vinculadas às transcrições e aos trechos originais. O texto literal nunca é substituído.</p></div>{currentSession&&<button className="danger-button" onClick={async()=>{if(!window.confirm("Apagar todas as análises de IA desta sessão? Transcrições e anotações originais serão preservadas."))return;const r=await fetch(API+"/api/sessions/"+currentSession.id+"/ai-analyses",{method:"DELETE"});if(r.ok){await loadSession(currentSession.id);window.alert("Análises apagadas. Os registros originais foram preservados.");}else window.alert("Não foi possível apagar as análises.");}}>Apagar análises</button>}</div>{currentSession?<TranscriptionAnalysisPanel sessionId={currentSession.id} transcriptions={currentSession.transcriptions??[]} groqConfigured={groqConfigured} onUpdated={()=>loadSession(currentSession.id)}/>:<Empty text="Selecione uma sessão para analisar as transcrições."/>}</section>}
          {["factcheck","sources"].includes(tab)&&<section className="content"><div className="welcome-row"><div><h2>{activeLabel}</h2><p>{tab==="factcheck"?"Registre afirmações, acompanhe a apuração e mantenha a classificação editorial sob revisão humana.":"Guarde fontes, trechos e documentos e relacione cada evidência à afirmação correspondente."}</p></div></div>{currentSession?<InvestigationPanel key={currentSession.id} sessionId={currentSession.id} transcriptions={currentSession.transcriptions??[]} mode={tab as "factcheck"|"sources"} groqConfigured={groqConfigured}/>:<Empty text="Selecione uma sessão para investigar afirmações e organizar evidências."/>}</section>}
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
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"Não foi possível analisar a anotação.");
      setNotes(current=>current.map(note=>note.id===noteId?data:note));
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

function TranscriptionAnalysisPanel({sessionId,transcriptions,groqConfigured,onUpdated}:{sessionId:string;transcriptions:Transcript[];groqConfigured:boolean;onUpdated:()=>Promise<void>}) {
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  async function analyze(id:string) {
    setBusy(id);setError("");
    try {
      const response=await fetch(API+"/api/sessions/"+sessionId+"/transcriptions/"+id+"/analyze",{method:"POST"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"Não foi possível analisar a transcrição.");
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
          {(a.argumentos??[]).length>0&&<><strong>Argumentos apresentados</strong><ul>{a.argumentos?.map((x,i)=><li key={i}><b>{x.argumento}</b>{x.observacao?" — "+x.observacao:""}{x.segmento_indices?.length?" (segmentos: "+x.segmento_indices.join(", ")+")":""}</li>)}</ul></>}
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


function ConsolidatedTextPanel({session,groqConfigured,onUpdated}:{session:Session;groqConfigured:boolean;onUpdated:()=>Promise<void>}) {
  const [content,setContent]=useState(session.report?.consolidated_text||"");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{setContent(session.report?.consolidated_text||"");},[session.id,session.report?.consolidated_text]);
  async function generate() {
    setBusy(true);setMessage("");
    try {
      const response=await fetch(API+"/api/sessions/"+session.id+"/consolidate",{method:"POST"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"Não foi possível gerar o texto.");
      setContent(data.content||"");await onUpdated();setMessage("Texto gerado e salvo. Revise antes de publicar.");
    } catch(err) {setMessage(err instanceof Error?err.message:"Erro ao gerar o texto.");}
    finally {setBusy(false);}
  }
  async function copyText() {
    try {await navigator.clipboard.writeText(stripMarkdown(content));setMessage("Texto copiado sem marcação Markdown.");}
    catch {setMessage("Não foi possível copiar automaticamente. Selecione o texto e copie manualmente.");}
  }
  return <div className="form-section">
    <div className="form-section-title"><FileText size={18}/><div><h3>Rascunho editorial</h3><p>Combina informações da sessão, conteúdo literal dos áudios e anotações de campo.</p></div></div>
    {content?<><div className="consolidated-preview"><MarkdownContent source={content}/></div><div className="form-footer"><span>Texto salvo no banco local · revise nomes, contexto e pontos não confirmados.</span><div className="button-row"><button className="secondary-button" onClick={copyText}>Copiar texto</button><button className="secondary-button" disabled={!groqConfigured||busy} onClick={generate}>{busy?"Gerando…":"Atualizar com novos registros"}</button></div></div></>:<><p className="helper-warning">Ainda não há texto consolidado. A IA vai usar os áudios e as anotações já salvos nesta sessão.</p><div className="form-footer"><span>Os registros originais não serão alterados.</span><button className="secondary-button" disabled={!groqConfigured||busy} onClick={generate}>{busy?"Gerando…":"Gerar texto consolidado"}</button></div></>}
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
  const pattern=/\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|_[^_]+_|\x60[^\x60]+\x60|\[[^\]]+\]\(https?:\/\/[^)\s]+\)/g;
  const nodes:ReactNode[]=[];
  let cursor=0, match:RegExpExecArray|null, index=0;
  while((match=pattern.exec(text))!==null) {
    if(match.index>cursor) nodes.push(text.slice(cursor,match.index));
    const token=match[0], key=prefix+"-"+index++;
    if(token.startsWith("**")) nodes.push(<strong key={key}>{token.slice(2,-2)}</strong>);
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


function InvestigationPanel({sessionId,transcriptions,mode,groqConfigured}:{sessionId:string;transcriptions:Transcript[];mode:"factcheck"|"sources";groqConfigured:boolean}) {
  const [claims,setClaims]=useState<Claim[]>([]);
  const [evidence,setEvidence]=useState<Evidence[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [investigating,setInvestigating]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [editingClaim,setEditingClaim]=useState("");
  const [editingEvidence,setEditingEvidence]=useState("");
  const [claimForm,setClaimForm]=useState({transcription_id:"",segment_index:"",exact_quote:"",normalized_claim:"",speaker:"",status:"Não verificada",confidence:"",rationale:"",editorial_notes:""});
  const [evidenceForm,setEvidenceForm]=useState({claim_id:"",title:"",institution:"",author:"",url:"",publication_date:"",excerpt:"",page_section:"",relation:"Contexto",notes:""});
  const claimDefaults={transcription_id:"",segment_index:"",exact_quote:"",normalized_claim:"",speaker:"",status:"Não verificada",confidence:"",rationale:"",editorial_notes:""};
  const evidenceDefaults={claim_id:"",title:"",institution:"",author:"",url:"",publication_date:"",excerpt:"",page_section:"",relation:"Contexto",notes:""};
  async function load() {
    const [cr,er]=await Promise.all([fetch(API+"/api/sessions/"+sessionId+"/claims"),fetch(API+"/api/sessions/"+sessionId+"/evidence")]);
    if(!cr.ok||!er.ok)throw new Error("Não foi possível carregar afirmações e evidências.");
    const [cd,ed]=await Promise.all([cr.json(),er.json()]);
    setClaims(cd);setEvidence(ed);
  }
  async function runInvestigation(silent=false,force=false){
    if(!groqConfigured||investigating)return;
    setInvestigating(true);setError("");
    try{
      const response=await fetch(API+"/api/sessions/"+sessionId+"/investigate"+(force?"?force=true":""),{method:"POST"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||"A investigação automática não foi concluída.");
      await load();
      if(!silent)setMessage("Investigação concluída: "+data.new_claims+" nova(s) afirmação(ões), "+data.researched_claims+" pesquisada(s), "+data.claims_without_results+" sem resultados e "+data.research_failures+" falha(s) de pesquisa.");
    }catch(e){if(!silent)setError(e instanceof Error?e.message:"Erro na investigação automática.");}
    finally{setInvestigating(false);}
  }
  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");
    load().then(()=>{if(active&&groqConfigured)void runInvestigation(true);})
      .catch(e=>{if(active)setError(e.message||"Erro ao carregar.");})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[sessionId,groqConfigured]);
  function editClaim(c:Claim){setEditingClaim(c.id);setClaimForm({transcription_id:c.transcription_id||"",segment_index:c.segment_index===null?"":String(c.segment_index),exact_quote:c.exact_quote,normalized_claim:c.normalized_claim,speaker:c.speaker,status:c.status,confidence:c.confidence,rationale:c.rationale,editorial_notes:c.editorial_notes});}
  function editEvidence(e:Evidence){setEditingEvidence(e.id);setEvidenceForm({claim_id:e.claim_id||"",title:e.title,institution:e.institution,author:e.author,url:e.url,publication_date:e.publication_date,excerpt:e.excerpt,page_section:e.page_section,relation:e.relation,notes:e.notes});}
  async function saveClaim(){
    if(claimForm.normalized_claim.trim().length<3){setError("Escreva a afirmação que será investigada.");return;}
    setBusy(true);setError("");setMessage("");
    const payload={...claimForm,transcription_id:claimForm.transcription_id||null,segment_index:claimForm.segment_index.trim()?Number(claimForm.segment_index):null};
    try{const r=await fetch(API+"/api/sessions/"+sessionId+"/claims"+(editingClaim?"/"+editingClaim:""),{method:editingClaim?"PUT":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok)throw new Error(d.detail||"Não foi possível salvar.");await load();setClaimForm(claimDefaults);setEditingClaim("");setMessage("Afirmação salva. A investigação automática será atualizada.");if(groqConfigured)void runInvestigation(true);}
    catch(e){setError(e instanceof Error?e.message:"Erro ao salvar.");}finally{setBusy(false);}
  }
  async function removeClaim(id:string){if(!window.confirm("Excluir esta afirmação? As fontes relacionadas serão mantidas na biblioteca, sem vínculo com ela."))return;setBusy(true);try{const r=await fetch(API+"/api/sessions/"+sessionId+"/claims/"+id,{method:"DELETE"});if(!r.ok)throw new Error("Não foi possível excluir a afirmação.");await load();}catch(e){setError(e instanceof Error?e.message:"Erro ao excluir.");}finally{setBusy(false);}}
  async function importAiClaims(){
    setBusy(true);setError("");let added=0;
    try{
      const existing=new Set(claims.map(c=>[c.transcription_id||"",c.segment_index??"",c.exact_quote].join("|")));
      for(const t of transcriptions){for(const a of t.analysis?.analysis.alegacoes??[]){const key=[t.id,a.segmento_indice??"",a.citacao_exata||""].join("|");if(existing.has(key))continue;const normalized=a.alegacao_normalizada?.trim();if(!normalized)continue;
        const r=await fetch(API+"/api/sessions/"+sessionId+"/claims",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({transcription_id:t.id,segment_index:typeof a.segmento_indice==="number"?a.segmento_indice:null,exact_quote:a.citacao_exata||"",normalized_claim:normalized,speaker:"",status:"Não verificada",confidence:"",rationale:a.motivo||"Sugerida pela análise automática; ainda precisa de apuração.",editorial_notes:"Importada da análise da IA. A sugestão não constitui confirmação."})});
        if(!r.ok){const d=await r.json();throw new Error(d.detail||"Falha ao importar uma alegação.");}added++;existing.add(key);
      }}
      await load();setMessage(added?added+" afirmação(ões) importada(s) como não verificadas.":"Não há novas alegações para importar.");if(added&&groqConfigured)void runInvestigation(true);
    }catch(e){setError(e instanceof Error?e.message:"Erro ao importar.");}finally{setBusy(false);}
  }
  async function saveEvidence(){
    if(evidenceForm.title.trim().length<2){setError("Informe o título da fonte.");return;}
    if(evidenceForm.url.trim()&&!/^https?:\/\//i.test(evidenceForm.url.trim())){setError("O endereço da fonte deve começar com http:// ou https://.");return;}
    setBusy(true);setError("");setMessage("");
    const payload={...evidenceForm,claim_id:evidenceForm.claim_id||null,accessed_at:new Date().toISOString().slice(0,10)};
    try{const r=await fetch(API+"/api/sessions/"+sessionId+"/evidence"+(editingEvidence?"/"+editingEvidence:""),{method:editingEvidence?"PUT":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok)throw new Error(d.detail||"Não foi possível salvar a fonte.");await load();setEvidenceForm(evidenceDefaults);setEditingEvidence("");setMessage("Fonte salva na biblioteca.");if(groqConfigured)void runInvestigation(true);}
    catch(e){setError(e instanceof Error?e.message:"Erro ao salvar.");}finally{setBusy(false);}
  }
  async function removeEvidence(id:string){if(!window.confirm("Excluir esta evidência da biblioteca?"))return;setBusy(true);try{const r=await fetch(API+"/api/sessions/"+sessionId+"/evidence/"+id,{method:"DELETE"});if(!r.ok)throw new Error("Não foi possível excluir a evidência.");await load();if(groqConfigured)void runInvestigation(true);}catch(e){setError(e instanceof Error?e.message:"Erro ao excluir.");}finally{setBusy(false);}}
  if(loading)return <Empty text="Carregando investigação e biblioteca…"/>;
  const statusClass=(status:string)=>status==="Confirmada"?"confirmed":status==="Contradita"?"contradicted":status==="Divergente"?"divergent":status==="Opinião"?"opinion":"unverified";
  return <div className="investigation-layout">
    <div className="form-footer"><span>{investigating?"IA analisando materiais e pesquisando fontes externas…":groqConfigured?"Investigação automática ativada para transcrições e anotações desta sessão.":"Configure GROQ_API_KEY para ativar a investigação automática."}</span><button className="secondary-button" disabled={!groqConfigured||investigating||busy} onClick={()=>void runInvestigation(false,true)}>{investigating?"Investigando…":"Investigar agora"}</button></div>
    <small className="editorial-disclaimer">As consultas geradas a partir das afirmações são enviadas a um mecanismo de busca externo. Os trechos encontrados são prévias de pesquisa: abra e confira cada página original antes de usar uma fonte. A classificação automática é preliminar e exige revisão editorial.</small>
    {mode==="factcheck"?<>
      <div className="form-section">
        <div className="form-section-title"><ShieldCheck size={18}/><div><h3>{editingClaim?"Editar afirmação":"Nova afirmação para investigação"}</h3><p>Separe a citação literal da formulação normalizada. A classificação exige evidências e revisão humana.</p></div></div>
        <div className="form-grid">
          <label className="field wide"><span>Formulação da afirmação</span><textarea rows={3} value={claimForm.normalized_claim} onChange={e=>setClaimForm({...claimForm,normalized_claim:e.target.value})} placeholder="Escreva uma afirmação objetiva e verificável…"/></label>
          <label className="field wide"><span>Citação exata, se houver</span><textarea rows={2} value={claimForm.exact_quote} onChange={e=>setClaimForm({...claimForm,exact_quote:e.target.value})} placeholder="Copie a fala original sem alterações."/></label>
          <label className="field"><span>Transcrição relacionada</span><select value={claimForm.transcription_id} onChange={e=>setClaimForm({...claimForm,transcription_id:e.target.value})}><option value="">Sem vínculo com áudio</option>{transcriptions.map(t=><option key={t.id} value={t.id}>{t.filename}</option>)}</select></label>
          <label className="field"><span>Índice do segmento</span><input type="number" min="0" value={claimForm.segment_index} onChange={e=>setClaimForm({...claimForm,segment_index:e.target.value})} placeholder="Opcional"/></label>
          <Field label="Pessoa / delegação mencionada" value={claimForm.speaker} onChange={v=>setClaimForm({...claimForm,speaker:v})}/>
          <label className="field"><span>Classificação editorial</span><select value={claimForm.status} onChange={e=>setClaimForm({...claimForm,status:e.target.value})}><option>Não verificada</option><option>Confirmada</option><option>Contradita</option><option>Divergente</option><option>Opinião</option></select></label>
          <label className="field"><span>Confiança na apuração</span><select value={claimForm.confidence} onChange={e=>setClaimForm({...claimForm,confidence:e.target.value})}><option value="">Não definida</option><option>Baixa</option><option>Média</option><option>Alta</option></select></label>
          <Field label="Fundamentação da classificação" value={claimForm.rationale} onChange={v=>setClaimForm({...claimForm,rationale:v})} multiline wide/>
          <Field label="Observações editoriais" value={claimForm.editorial_notes} onChange={v=>setClaimForm({...claimForm,editorial_notes:v})} multiline wide/>
        </div>
        <div className="form-footer"><span>Ausência de evidência não significa que a afirmação seja falsa.</span><div className="button-row"><button className="secondary-button" disabled={busy} onClick={()=>{setClaimForm(claimDefaults);setEditingClaim("");}}>Limpar</button><button className="secondary-button" disabled={busy||claimForm.normalized_claim.trim().length<3} onClick={saveClaim}>{busy?"Salvando…":editingClaim?"Atualizar afirmação":"Salvar afirmação"}</button></div></div>
        {transcriptions.some(t=>(t.analysis?.analysis.alegacoes??[]).length>0)&&<div className="form-footer import-claims"><span>Importa sugestões da análise sem classificá-las como verdadeiras.</span><button className="secondary-button" disabled={busy} onClick={importAiClaims}>Importar alegações da IA</button></div>}
      </div>
      <div className="section-heading"><h3>Afirmações registradas</h3><span>{claims.length} item(ns)</span></div>
      {claims.length===0?<Empty text="Nenhuma afirmação registrada nesta sessão."/>:<div className="transcript-history">{claims.map(c=><article className="form-section claim-card" key={c.id}>
        <div className="claim-card-head"><span className={"claim-status "+statusClass(c.status)}>{c.status}</span><span>{c.confidence?"Confiança: "+c.confidence:"Confiança não definida"}</span></div>
        <div className="claim-meta"><span>Pesquisa: {c.research_status||"Pendente"}</span>{c.researched_at&&<span>Atualizada em {new Date(c.researched_at).toLocaleString("pt-BR")}</span>}</div>
        {c.research_query&&<p className="claim-detail">Consulta: {c.research_query}</p>}
        <h3>{c.normalized_claim}</h3>
        {c.exact_quote&&<blockquote className="claim-quote">“{c.exact_quote}”</blockquote>}
        <div className="claim-meta">{c.speaker&&<span>{c.speaker}</span>}{c.source_note_id&&<span>Origem: anotação de campo</span>}{c.transcription_id&&<span>{transcriptions.find(t=>t.id===c.transcription_id)?.filename||"Transcrição vinculada"}</span>}{typeof c.segment_index==="number"&&<span>Segmento {c.segment_index}</span>}</div>
        {c.rationale&&<p className="claim-detail">{c.rationale}</p>}
        {c.editorial_notes&&<p className="claim-detail">{c.editorial_notes}</p>}
        <div className="note-actions"><span>{evidence.filter(e=>e.claim_id===c.id).length} evidência(s) vinculada(s)</span><div className="button-row"><button className="secondary-button" onClick={()=>{setEvidenceForm({...evidenceDefaults,claim_id:c.id});}}>Adicionar evidência</button><button className="secondary-button" onClick={()=>editClaim(c)}>Editar</button><button className="danger-button" disabled={busy} onClick={()=>removeClaim(c.id)}>Excluir</button></div></div>
      </article>)}</div>}
    </>:<>
      <div className="form-section">
        <div className="form-section-title"><BookOpen size={18}/><div><h3>{editingEvidence?"Editar evidência":"Adicionar fonte à biblioteca"}</h3><p>Registre a origem, o trecho consultado e como ele se relaciona com a afirmação.</p></div></div>
        <div className="form-grid">
          <Field label="Título da fonte / documento" value={evidenceForm.title} onChange={v=>setEvidenceForm({...evidenceForm,title:v})} wide/>
          <Field label="Instituição / veículo" value={evidenceForm.institution} onChange={v=>setEvidenceForm({...evidenceForm,institution:v})}/>
          <Field label="Autor / responsável" value={evidenceForm.author} onChange={v=>setEvidenceForm({...evidenceForm,author:v})}/>
          <Field label="URL da fonte" value={evidenceForm.url} onChange={v=>setEvidenceForm({...evidenceForm,url:v})} wide/>
          <Field label="Data de publicação" value={evidenceForm.publication_date} onChange={v=>setEvidenceForm({...evidenceForm,publication_date:v})}/>
          <Field label="Página / seção" value={evidenceForm.page_section} onChange={v=>setEvidenceForm({...evidenceForm,page_section:v})}/>
          <label className="field"><span>Afirmação relacionada</span><select value={evidenceForm.claim_id} onChange={e=>setEvidenceForm({...evidenceForm,claim_id:e.target.value})}><option value="">Sem vínculo específico</option>{claims.map(c=><option key={c.id} value={c.id}>{c.normalized_claim.slice(0,100)}</option>)}</select></label>
          <label className="field"><span>Relação com a afirmação</span><select value={evidenceForm.relation} onChange={e=>setEvidenceForm({...evidenceForm,relation:e.target.value})}><option>Contexto</option><option>A favor</option><option>Contrária</option><option>Neutra</option></select></label>
          <Field label="Trecho relevante" value={evidenceForm.excerpt} onChange={v=>setEvidenceForm({...evidenceForm,excerpt:v})} multiline wide/>
          <Field label="Notas de leitura / limitações" value={evidenceForm.notes} onChange={v=>setEvidenceForm({...evidenceForm,notes:v})} multiline wide/>
        </div>
        <div className="form-footer"><span>A biblioteca reúne fontes adicionadas manualmente e resultados da investigação automática. Confira sempre a página original.</span><div className="button-row"><button className="secondary-button" onClick={()=>{setEvidenceForm(evidenceDefaults);setEditingEvidence("");}}>Limpar</button><button className="secondary-button" disabled={busy||evidenceForm.title.trim().length<2} onClick={saveEvidence}>{busy?"Salvando…":editingEvidence?"Atualizar fonte":"Salvar fonte"}</button></div></div>
      </div>
      <div className="section-heading"><h3>Biblioteca desta sessão</h3><span>{evidence.length} fonte(s)</span></div>
      {evidence.length===0?<Empty text="Nenhuma fonte foi adicionada a esta sessão."/>:<div className="transcript-history">{evidence.map(e=><article className="form-section evidence-card" key={e.id}>
        <div className="evidence-head"><div><h3>{e.title}</h3><p>{[e.institution,e.author,e.publication_date].filter(Boolean).join(" · ")||"Dados bibliográficos incompletos"}</p></div><span className={"evidence-relation "+(e.relation==="A favor"?"supports":e.relation==="Contrária"?"opposes":"context")}>{e.relation}</span></div>
        {e.url&&<a className="source-link" href={e.url} target="_blank" rel="noreferrer noopener">{e.url}</a>}
        {e.excerpt&&<blockquote className="claim-quote">{e.excerpt}</blockquote>}
        <div className="claim-meta">{e.page_section&&<span>{e.page_section}</span>}{e.accessed_at&&<span>Consultada em {e.accessed_at}</span>}{e.claim_id&&<span>Afirmação: {claims.find(c=>c.id===e.claim_id)?.normalized_claim||"Vínculo não disponível"}</span>}</div>
        {e.notes&&<p className="claim-detail">{e.notes}</p>}
        <div className="note-actions"><span>Registro bibliográfico salvo</span><div className="button-row"><button className="secondary-button" onClick={()=>editEvidence(e)}>Editar</button><button className="danger-button" disabled={busy} onClick={()=>removeEvidence(e.id)}>Excluir</button></div></div>
      </article>)}</div>}
    </>}
    {error&&<p className="error-message">{error}</p>}{message&&<p className="helper-success">{message}</p>}
    <p className="editorial-disclaimer">As classificações são registros editoriais, não decisões automáticas. Consulte a fonte original, registre limitações e revise a conclusão antes de publicar.</p>
  </div>;
}
