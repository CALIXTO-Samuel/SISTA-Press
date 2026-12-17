import json
import os
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app import database, groq_runtime, groq_service, research_service


class ResearchServiceTests(unittest.TestCase):
    def test_search_query_builder_is_deterministic_and_does_not_call_groq(self):
        claim = 'A UNESCO publicou uma orientação sobre inteligência artificial em 2023.'
        with patch.object(research_service, '_groq_client', side_effect=AssertionError('não deve chamar IA')):
            queries = research_service._build_search_queries(claim)
        self.assertEqual(len(queries), 2)
        self.assertEqual(queries[0], claim)
        self.assertIn('UNESCO', queries[1])

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        database_url = "sqlite:///" + os.path.join(self.temp_dir.name, "research.db")
        self.env_patch = patch.dict(os.environ, {
            "DATABASE_URL": database_url,
            "GROQ_API_KEY": "test-key",
            "SISTA_GROQ_TPM_LIMIT": "8000",
            "SISTA_GROQ_TPM_SAFETY_FACTOR": "0.72",
            "SISTA_GROQ_MIN_INTERVAL_SECONDS": "0",
            "SISTA_GROQ_MAX_ATTEMPTS": "3",
        })
        self.env_patch.start()
        groq_runtime.reset_limiter_for_tests()
        database.initialize()

    def tearDown(self):
        self.env_patch.stop()
        self.temp_dir.cleanup()

    def test_trusted_source_allowlist_rejects_social_forums_blogs_and_wikipedia(self):
        rejected = [
            "https://www.instagram.com/reel/example",
            "https://www.reddit.com/r/example",
            "https://personalblog.example/post",
            "https://pt.wikipedia.org/wiki/Exemplo",
        ]
        accepted = [
            "https://www.ibge.gov.br/",
            "https://www.un.org/",
            "https://www.scielo.br/",
            "https://www.reuters.com/world/",
            "https://www.university.edu.br/research",
        ]
        for url in rejected:
            self.assertFalse(research_service._is_trusted_source_url(url), url)
        for url in accepted:
            self.assertTrue(research_service._is_trusted_source_url(url), url)

    def test_note_claim_extractor_receives_original_note_and_category(self):
        note = {"content": "Um delegado retirou uma bandeira.", "category": "relato"}
        expected = [{"normalized_claim": "Um delegado retirou uma bandeira."}]
        with patch.object(research_service, "_extract_note_claims_from_text", return_value=expected) as extract:
            result = research_service._extract_note_claims_from_note(note)
        self.assertEqual(result, expected)
        extract.assert_called_once_with(note["content"], "relato")

    def test_search_snippets_alone_cannot_confirm_claim(self):
        payload = {
            "status": "Confirmada",
            "confianca": "Alta",
            "justificativa": "Dois snippets parecem apoiar a afirmação.",
            "relacoes": [
                {"indice": 0, "relacao": "A favor", "trecho_relevante": ""},
                {"indice": 1, "relacao": "A favor", "trecho_relevante": ""},
            ],
        }
        response = SimpleNamespace(choices=[
            SimpleNamespace(message=SimpleNamespace(content=json.dumps(payload, ensure_ascii=False)))
        ])
        fake_client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(create=lambda **kwargs: response)
            )
        )
        sources = [
            {"url": "https://one.example/source", "page_fetched": False},
            {"url": "https://two.example/source", "page_fetched": False},
        ]
        with patch.object(research_service, "_groq_client", return_value=(fake_client, "test-model")):
            result = research_service._assess_claim({"normalized_claim": "Afirmação verificável."}, sources)
        self.assertEqual(result["status"], "Não verificada")
        self.assertEqual(result["confidence"], "Baixa")

    def test_transcript_claim_is_created_researched_and_linked_to_sources(self):
        session = database.create_session("Sessão de apuração", "SISTA IV")
        session_id = session["id"]
        transcript = database.save_transcription(session_id, "fala.wav", {
            "text": "A cidade possui três hospitais.",
            "segments": [{"start": 0, "end": 2, "text": "A cidade possui três hospitais."}],
        })
        database.save_transcription_analysis(transcript["id"], {
            "analysis_version": 5,
            "alegacoes": [{
                "segmento_indice": 0,
                "citacao_exata": "A cidade possui três hospitais.",
                "alegacao_normalizada": "A cidade possui três hospitais.",
                "verificavel": True,
                "motivo": "Afirmação factual.",
            }]
        })
        sources = [
            {
                "title": "Cadastro municipal",
                "url": "https://saude.gov.br/hospitais",
                "snippet": "Três unidades hospitalares.",
                "page_text": "O município possui três hospitais cadastrados.",
                "page_fetched": True,
                "domain": "saude.gov.br",
            },
            {
                "title": "Relatório estadual",
                "url": "https://estado.gov.br/relatorio",
                "snippet": "Relação de hospitais.",
                "page_text": "A cidade possui três hospitais.",
                "page_fetched": True,
                "domain": "estado.gov.br",
            },
        ]
        assessment = {
            "status": "Confirmada",
            "confidence": "Alta",
            "rationale": "Duas fontes independentes consultadas sustentam a informação.",
            "relations": [
                {"indice": 0, "relacao": "A favor", "trecho_relevante": "O município possui três hospitais cadastrados."},
                {"indice": 1, "relacao": "A favor", "trecho_relevante": "A cidade possui três hospitais."},
            ],
        }
        with patch.object(research_service, "_search_web", return_value=sources), patch.object(
            research_service, "_assess_claim", return_value=assessment
        ), patch.object(research_service, "create_consolidated_text", return_value="Rascunho automático"):
            result = research_service.investigate_session(session_id)

        claims = database.list_claims(session_id)
        evidence = database.list_evidence(session_id)
        self.assertEqual(result["new_claims"], 1)
        self.assertEqual(result["researched_claims"], 1)
        self.assertEqual(claims[0]["status"], "Confirmada")
        self.assertEqual(claims[0]["research_status"], "Concluída")
        self.assertEqual(len(evidence), 2)
        self.assertTrue(all(item["claim_id"] == claims[0]["id"] for item in evidence))


    def test_investigation_generates_analysis_and_claims_from_audio_automatically(self):
        session = database.create_session("Sessão automática", "SISTA IV")
        session_id = session["id"]
        transcript = database.save_transcription(session_id, "fala.wav", {
            "text": "A cidade possui três hospitais.",
            "segments": [{"start": 0, "end": 2, "text": "A cidade possui três hospitais."}],
        })
        generated_analysis = {
            "argumentos": [{
                "argumento": "A fala usa o número de hospitais como justificativa.",
                "segmento_indices": [0],
                "observacao": "Estrutura argumentativa identificada.",
            }],
            "alegacoes": [{
                "segmento_indice": 0,
                "citacao_exata": "A cidade possui três hospitais.",
                "alegacao_normalizada": "A cidade possui três hospitais.",
                "verificavel": True,
                "motivo": "Dado objetivo que pode ser comparado com registros oficiais.",
            }],
        }
        sources = [{
            "title": "Cadastro municipal",
            "url": "https://saude.gov.br/hospitais",
            "snippet": "Relação de hospitais.",
            "page_text": "O município possui três hospitais cadastrados.",
            "page_fetched": True,
            "domain": "saude.gov.br",
        }]
        assessment = {
            "status": "Não verificada",
            "confidence": "Baixa",
            "rationale": "Foi localizada uma fonte, quantidade insuficiente para confirmação.",
            "relations": [{"indice": 0, "relacao": "A favor", "trecho_relevante": "O município possui três hospitais cadastrados."}],
        }
        with patch.object(research_service, "analyze_transcription", return_value=generated_analysis), \
             patch.object(research_service, "_search_web", return_value=sources), \
             patch.object(research_service, "_assess_claim", return_value=assessment), \
             patch.object(research_service, "create_consolidated_text", return_value="Rascunho automático"):
            result = research_service.investigate_session(session_id)

        loaded = database.get_session(session_id)
        claims = database.list_claims(session_id)
        self.assertEqual(result["analyzed_transcriptions"], 1)
        self.assertEqual(result["new_claims"], 1)
        self.assertEqual(len(claims), 1)
        self.assertEqual(claims[0]["normalized_claim"], "A cidade possui três hospitais.")
        self.assertEqual(loaded["transcriptions"][0]["analysis"]["analysis"]["argumentos"][0]["argumento"],
                         generated_analysis["argumentos"][0]["argumento"])
        self.assertEqual(claims[0]["status"], "Não verificada")
        self.assertTrue(result["consolidated_text_generated"])
        self.assertEqual(loaded["report"]["consolidated_text"], "Rascunho automático")

    def test_audio_analysis_normalizes_arguments_and_rejects_invalid_claim_quotes(self):
        response_payload = {
            "resumo": "Resumo de teste.",
            "argumentos": [
                {"argumento": "Argumento válido.", "segmento_indices": [0, 99, "1"], "observacao": "Nota."},
                "texto solto que não é um objeto",
            ],
            "alegacoes": [
                {"segmento_indice": 0, "citacao_exata": "Trecho inventado.", "alegacao_normalizada": "Afirmação objetiva verificável.", "verificavel": True},
                {"segmento_indice": 99, "citacao_exata": "A fala original.", "alegacao_normalizada": "Outra afirmação objetiva verificável.", "verificavel": True},
            ],
        }
        response = SimpleNamespace(choices=[
            SimpleNamespace(message=SimpleNamespace(content=json.dumps(response_payload, ensure_ascii=False)))
        ])
        fake_client = SimpleNamespace(chat=SimpleNamespace(
            completions=SimpleNamespace(create=lambda **kwargs: response)
        ))
        with patch.object(groq_service, "Groq", return_value=fake_client):
            result = groq_service.analyze_transcription(
                "A fala original.", [{"start": 0, "end": 1, "text": "A fala original."}]
            )
        self.assertEqual(len(result["argumentos"]), 1)
        self.assertEqual(result["argumentos"][0]["segmento_indices"], [0])
        self.assertEqual(result["alegacoes"][0]["citacao_exata"], "")
        self.assertIsNone(result["alegacoes"][1]["segmento_indice"])

    def test_search_uses_alternative_engines_when_auto_backend_fails(self):
        calls = []

        class FakeSearch:
            def __enter__(self):
                return self

            def __exit__(self, exc_type, exc, tb):
                return False

            def text(self, query, **kwargs):
                backend = kwargs.get("backend")
                calls.append(backend)
                if backend == "auto":
                    raise RuntimeError("provider unavailable")
                if backend == "bing":
                    return [{
                        "href": "https://www.ibge.gov.br/exemplo",
                        "title": "Fonte oficial",
                        "body": "Resumo da busca",
                    }]
                return []

        with patch.object(research_service, "_build_search_queries", return_value=["consulta de teste"]), \
             patch.object(research_service, "DDGS", FakeSearch), \
             patch.object(research_service, "_fetch_page_text", return_value="Conteúdo integral da página"):
            results = research_service._search_web("Afirmação de teste verificável.")

        self.assertEqual(calls, ["auto", "bing"])
        self.assertEqual(len(results), 1)
        self.assertTrue(results[0]["page_fetched"])
        self.assertEqual(results[0]["page_text"], "Conteúdo integral da página")

    def test_assessment_failure_is_marked_for_retry_not_as_completed(self):
        session = database.create_session("Sessão com falha de avaliação", "SISTA IV")
        claim = database.create_claim(session["id"], {
            "normalized_claim": "A cidade possui três hospitais.",
            "status": "Não verificada",
        })
        sources = [{
            "title": "Fonte oficial",
            "url": "https://www.ibge.gov.br/exemplo",
            "snippet": "Resumo",
            "page_text": "Conteúdo recuperado.",
            "page_fetched": True,
            "domain": "ibge.gov.br",
        }]
        with patch.object(research_service, "_search_web", return_value=sources), \
             patch.object(research_service, "_assess_claim", side_effect=RuntimeError("modelo indisponível")):
            result = research_service._investigate_claim(session["id"], claim)

        saved = database.list_claims(session["id"])[0]
        self.assertEqual(result, "failed")
        self.assertEqual(saved["research_status"], "Falha na análise")
        self.assertEqual(saved["status"], "Não verificada")

    def test_overall_report_passes_all_sections_claims_and_sources_to_editor(self):
        sections = [{
            "id": "section-1",
            "title": "Primeira seção",
            "event": "SISTA IV",
            "report": {"topic": "Educação e IA"},
            "transcriptions": [{"filename": "fala.mp3", "text": "Texto da fala.", "analysis": None}],
            "notes": [{"category": "observacao", "content": "Anotação."}],
            "claims": [{
                "id": "claim-1",
                "normalized_claim": "A UNESCO publicou uma orientação em 2023.",
                "exact_quote": "A UNESCO publicou uma orientação.",
                "status": "Confirmada",
                "confidence": "Alta",
                "research_status": "Concluída",
                "rationale": "Duas fontes independentes sustentam a afirmação.",
                "research_query": "UNESCO orientação 2023",
            }],
            "evidence": [{
                "claim_id": "claim-1",
                "title": "Documento da UNESCO",
                "institution": "UNESCO",
                "url": "https://www.unesco.org/documento",
                "excerpt": "Trecho original.",
                "relation": "A favor",
                "notes": "Página consultada.",
            }],
        }, {
            "id": "section-2",
            "title": "Segunda seção",
            "event": "SISTA IV",
            "report": {},
            "transcriptions": [],
            "notes": [],
            "claims": [],
            "evidence": [],
        }]
        with patch.object(groq_service, "create_consolidated_text", return_value="Relatório integrado") as editor:
            result = groq_service.create_overall_consolidated_text(sections)

        self.assertEqual(result, "Relatório integrado")
        report_arg, transcripts_arg, notes_arg = editor.call_args.args
        self.assertEqual(len(report_arg["sections"]), 2)
        self.assertEqual(report_arg["afirmacoes_investigadas"][0]["status"], "Confirmada")
        self.assertEqual(report_arg["fontes_evidencia"][0]["url"], "https://www.unesco.org/documento")
        self.assertIn("Primeira seção", transcripts_arg[0]["filename"])
        self.assertIn("Primeira seção", notes_arg[0]["content"])

    def test_old_transcription_analysis_is_refreshed_and_metadata_claims_are_replaced(self):
        session = database.create_session("Sessão antiga", "SISTA IV")
        session_id = session["id"]
        transcript = database.save_transcription(session_id, "teste.mp3", {
            "text": "Esta é uma simulação criada por inteligência artificial para testar um sistema. A UNESCO publicou uma orientação em 2023.",
            "segments": [
                {"start": 0, "end": 2, "text": "Esta é uma simulação criada por inteligência artificial para testar um sistema."},
                {"start": 2, "end": 4, "text": "A UNESCO publicou uma orientação em 2023."},
            ],
        })
        database.save_transcription_analysis(transcript["id"], {
            "alegacoes": [{
                "segmento_indice": 0,
                "citacao_exata": "Esta é uma simulação criada por inteligência artificial para testar um sistema.",
                "alegacao_normalizada": "Esta é uma simulação criada por inteligência artificial para testar um sistema.",
                "verificavel": True,
            }]
        })
        old_claim = database.create_claim(session_id, {
            "transcription_id": transcript["id"],
            "segment_index": 0,
            "normalized_claim": "Esta é uma simulação criada por inteligência artificial para testar um sistema.",
            "status": "Não verificada",
        })
        database.create_evidence(session_id, {
            "claim_id": old_claim["id"],
            "title": "Evidência antiga",
            "url": "https://www.unesco.org/old",
        })
        updated_analysis = {
            "analysis_version": 2,
            "argumentos": [],
            "alegacoes": [{
                "segmento_indice": 1,
                "citacao_exata": "A UNESCO publicou uma orientação em 2023.",
                "alegacao_normalizada": "A UNESCO publicou uma orientação em 2023.",
                "verificavel": True,
                "motivo": "Afirmação factual.",
            }],
        }
        with patch.object(research_service, "analyze_transcription", return_value=updated_analysis), \
             patch.object(research_service, "_search_web", return_value=[]), \
             patch.object(research_service, "create_consolidated_text", return_value="Rascunho automático"):
            result = research_service.investigate_session(session_id)

        claims = database.list_claims(session_id)
        evidence = database.list_evidence(session_id)
        self.assertEqual(result["analyzed_transcriptions"], 1)
        self.assertEqual(len(claims), 1)
        self.assertEqual(claims[0]["normalized_claim"], "A UNESCO publicou uma orientação em 2023.")
        self.assertEqual(len(evidence), 0)



    def test_note_claim_extraction_runs_without_undefined_source_list(self):
        payload = {"afirmacoes": [{
            "citacao_exata": "A escola recebeu novos computadores.",
            "afirmacao": "A escola recebeu novos computadores.",
            "verificavel": True,
            "motivo": "Relato factual que pode ser conferido.",
            "pessoa_ou_fonte": "Anotação",
        }]}
        response = SimpleNamespace(choices=[
            SimpleNamespace(message=SimpleNamespace(content=json.dumps(payload, ensure_ascii=False)))
        ])
        fake_client = SimpleNamespace(chat=SimpleNamespace(
            completions=SimpleNamespace(create=lambda **kwargs: response)
        ))
        with patch.object(research_service, "_groq_client", return_value=(fake_client, "test-model")):
            result = research_service._extract_note_claims_from_text(
                "A escola recebeu novos computadores.", "relato"
            )
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["normalized_claim"], "A escola recebeu novos computadores.")

    def test_global_groq_budget_rejects_oversized_request_before_api_call(self):
        fake = SimpleNamespace(chat=SimpleNamespace(
            completions=SimpleNamespace(create=lambda **kwargs: self.fail("API não deveria ser chamada"))
        ))
        with patch.dict(os.environ, {
            "SISTA_GROQ_TPM_LIMIT": "1000",
            "SISTA_GROQ_TPM_SAFETY_FACTOR": "0.72",
        }):
            with self.assertRaises(groq_runtime.GroqRequestTooLarge):
                groq_runtime.groq_chat_completion(
                    fake, model="test", max_tokens=300,
                    messages=[{"role": "user", "content": "x" * 5000}],
                )


    def test_long_429_wait_renews_the_token_reservation(self):
        clock = {"now": 100.0}
        def monotonic():
            return clock["now"]
        def sleep(seconds):
            clock["now"] += seconds
        calls = {"count": 0}
        response = SimpleNamespace(choices=[
            SimpleNamespace(message=SimpleNamespace(content='{"ok": true}'))
        ])
        class FakeCompletions:
            def create(self, **kwargs):
                calls["count"] += 1
                if calls["count"] == 1:
                    raise RuntimeError("429 rate limit; try again in 61s")
                return response
        client = SimpleNamespace(chat=SimpleNamespace(completions=FakeCompletions()))
        with patch.object(groq_runtime.time, "monotonic", side_effect=monotonic), \
             patch.object(groq_runtime.time, "sleep", side_effect=sleep):
            result = groq_runtime.groq_chat_completion(
                client, model="test", max_tokens=300,
                messages=[{"role": "user", "content": "texto curto"}],
            )
        self.assertEqual(result, response)
        self.assertEqual(calls["count"], 2)
        self.assertEqual(len(groq_runtime._RESERVATIONS), 1)
        self.assertGreaterEqual(groq_runtime._RESERVATIONS[-1][0], 161.0)

    def test_retry_parser_respects_waits_longer_than_one_minute(self):
        delay = groq_runtime._retry_after_seconds(
            RuntimeError("rate limit; try again in 1m2.5s"), 0
        )
        self.assertAlmostEqual(delay, 62.5, places=1)

    def test_consolidation_sends_all_records_instead_of_fixed_item_caps(self):
        calls = []
        class FakeCompletions:
            def create(self, **kwargs):
                calls.append(kwargs)
                return SimpleNamespace(choices=[
                    SimpleNamespace(message=SimpleNamespace(content="Parte editorial processada."))
                ])
        fake_client = SimpleNamespace(chat=SimpleNamespace(completions=FakeCompletions()))
        claims = [{
            "id": f"claim-{index}",
            "normalized_claim": f"Afirmação factual número {index} sobre a cobertura.",
            "status": "Não verificada",
            "research_status": "Pendente",
        } for index in range(65)]
        evidence = [{
            "id": f"evidence-{index}",
            "claim_id": f"claim-{index % 65}",
            "title": f"Fonte {index}",
            "url": f"https://example.org/{index}",
            "excerpt": "",
            "relation": "Contexto",
        } for index in range(85)]
        transcription = {
            "filename": "fala longa.mp3",
            "text": "Trecho original completo da fala.",
            "analysis": {"analysis": {
                "resumo": "Resumo.",
                "argumentos": [{
                    "argumento": f"Argumento {index}",
                    "classificacao": "Forte",
                    "justificativa_classificacao": "Justificativa.",
                } for index in range(14)],
            }},
        }
        notes = [{"category": "observacao", "content": f"Anotação {index}"} for index in range(35)]
        with patch.dict(os.environ, {"SISTA_GROQ_TPM_LIMIT": "100000", "SISTA_GROQ_TPM_SAFETY_FACTOR": "0.9"}), \
             patch.object(groq_service, "Groq", return_value=fake_client):
            output = groq_service.create_consolidated_text(
                {"afirmacoes_investigadas": claims, "fontes_evidencia": evidence},
                [transcription], notes
            )
        sent = "\n".join(
            str(message.get("content") or "")
            for call in calls
            for message in call.get("messages", [])
        )
        self.assertGreater(len(calls), 1)
        self.assertIn("Afirmação factual número 64", sent)
        self.assertIn("Fonte 84", sent)
        self.assertIn("Argumento 13", sent)
        self.assertIn("Anotação 34", sent)
        self.assertIn("Parte editorial processada.", output)

    def test_rate_limit_retry_waits_and_retries(self):
        calls = {"count": 0}
        response = SimpleNamespace(choices=[
            SimpleNamespace(message=SimpleNamespace(content='{"ok": true}'))
        ])

        class FakeCompletions:
            def create(self, **kwargs):
                calls["count"] += 1
                if calls["count"] == 1:
                    raise RuntimeError("Error code: 429 - rate limit; try again in 0.01s")
                return response

        client = SimpleNamespace(chat=SimpleNamespace(completions=FakeCompletions()))
        with patch.object(research_service.time, "sleep") as sleep:
            result = research_service._groq_completion_with_rate_limit_retry(client, model="test")

        self.assertEqual(calls["count"], 2)
        self.assertEqual(result, response)
        sleep.assert_called_once()


    def test_transcription_analysis_resumes_from_saved_chunk_checkpoint(self):
        segments = [
            {"start": index * 10, "end": (index + 1) * 10, "text": f"Segmento {index}. " + ("conteúdo " * 700)}
            for index in range(3)
        ]
        checkpoints = []

        def response_for(index):
            payload = {
                "resumo": f"Resumo {index}.",
                "temas": [f"Tema {index}"],
                "argumentos": [{
                    "argumento": f"Argumento do segmento {index}",
                    "segmento_indices": [index],
                    "classificacao": "Forte",
                    "justificativa_classificacao": "Premissas relacionadas.",
                }],
                "alegacoes": [{
                    "segmento_indice": index,
                    "citacao_exata": "",
                    "alegacao_normalizada": f"Afirmação factual do segmento {index} com detalhe.",
                    "verificavel": True,
                    "motivo": "Afirmação objetiva.",
                }],
            }
            return SimpleNamespace(choices=[
                SimpleNamespace(message=SimpleNamespace(content=json.dumps(payload, ensure_ascii=False)))
            ])

        class FirstCompletions:
            def __init__(self):
                self.calls = 0
            def create(self, **kwargs):
                self.calls += 1
                if self.calls == 2:
                    raise RuntimeError("Falha temporária de conexão.")
                payload = json.loads(kwargs["messages"][1]["content"])
                index = payload["segmentos_com_indices_globais"][0]["index"]
                return response_for(index)

        first_client = SimpleNamespace(chat=SimpleNamespace(completions=FirstCompletions()))
        with patch.dict(os.environ, {"SISTA_GROQ_TPM_LIMIT": "100000", "SISTA_GROQ_TPM_SAFETY_FACTOR": "0.9"}):
            with patch.object(groq_service, "Groq", return_value=first_client):
                with self.assertRaises(RuntimeError):
                    groq_service.analyze_transcription(
                        " ".join(item["text"] for item in segments),
                        segments,
                        checkpoint_callback=checkpoints.append,
                    )

        self.assertTrue(checkpoints)
        partial = checkpoints[-1]
        self.assertFalse(partial["analysis_complete"])
        self.assertEqual(len(partial["partial_chunk_results"]), 1)

        class ResumeCompletions:
            def __init__(self):
                self.calls = 0
            def create(self, **kwargs):
                self.calls += 1
                payload = json.loads(kwargs["messages"][1]["content"])
                index = payload["segmentos_com_indices_globais"][0]["index"]
                return response_for(index)

        resumed_client = SimpleNamespace(chat=SimpleNamespace(completions=ResumeCompletions()))
        with patch.dict(os.environ, {"SISTA_GROQ_TPM_LIMIT": "100000", "SISTA_GROQ_TPM_SAFETY_FACTOR": "0.9"}):
            with patch.object(groq_service, "Groq", return_value=resumed_client):
                result = groq_service.analyze_transcription(
                    " ".join(item["text"] for item in segments),
                    segments,
                    resume_state=partial,
                    checkpoint_callback=checkpoints.append,
                )

        self.assertEqual(resumed_client.chat.completions.calls, 2)
        self.assertEqual(result["analysis_chunks"], 3)
        self.assertTrue(result["analysis_complete"])
        self.assertEqual(len(result["argumentos"]), 3)
        self.assertEqual(len(result["alegacoes"]), 3)

    def test_long_transcription_is_analyzed_in_multiple_chunks(self):
        calls = {"count": 0}

        class FakeCompletions:
            def create(self, **kwargs):
                index = calls["count"]
                calls["count"] += 1
                payload = {
                    "resumo": f"Resumo do bloco {index + 1}.",
                    "temas": [f"Tema {index + 1}"],
                    "argumentos": [{
                        "argumento": f"Argumento do bloco {index + 1}",
                        "segmento_indices": [index],
                        "classificacao": "Forte",
                        "justificativa_classificacao": "Premissas e conclusão relacionadas.",
                    }],
                    "alegacoes": [{
                        "segmento_indice": index,
                        "citacao_exata": "",
                        "alegacao_normalizada": f"Afirmação verificável do bloco {index + 1}.",
                        "verificavel": True,
                        "motivo": "Afirmação factual.",
                    }],
                }
                return SimpleNamespace(choices=[
                    SimpleNamespace(message=SimpleNamespace(content=json.dumps(payload, ensure_ascii=False)))
                ])

        fake_client = SimpleNamespace(chat=SimpleNamespace(completions=FakeCompletions()))
        segments = [
            {"start": index * 10, "end": (index + 1) * 10, "text": f"Segmento {index}. " + ("conteúdo " * 700)}
            for index in range(3)
        ]
        with patch.dict(os.environ, {"SISTA_GROQ_TPM_LIMIT": "100000", "SISTA_GROQ_TPM_SAFETY_FACTOR": "0.9"}), \
             patch.object(groq_service, "Groq", return_value=fake_client):
            result = groq_service.analyze_transcription(" ".join(item["text"] for item in segments), segments)

        self.assertEqual(calls["count"], 3)
        self.assertEqual(result["analysis_chunks"], 3)
        self.assertTrue(result["analysis_complete"])
        self.assertEqual(len(result["argumentos"]), 3)
        self.assertTrue(all(item["classificacao"] == "Forte" for item in result["argumentos"]))
        self.assertEqual(len(result["alegacoes"]), 3)


    def test_atomic_transcription_chunk_uses_compact_fallback_instead_of_failing(self):
        segment = {
            "start": 0,
            "end": 8,
            "text": "A comissão apresentou uma proposta de política pública com metas e prazos verificáveis.",
            "index": 0,
        }
        payload = {
            "resumo": "A comissão apresentou uma proposta.",
            "temas": ["Política pública"],
            "argumentos": [],
            "perguntas_respostas": [],
            "alegacoes": [{
                "segmento_indice": 0,
                "citacao_exata": "A comissão apresentou uma proposta",
                "alegacao_normalizada": "A comissão apresentou uma proposta de política pública.",
                "verificavel": True,
                "motivo": "Declaração objetiva.",
            }],
            "contradicoes_internas": [],
            "perguntas_comitiva": [],
            "pontos_editoriais": [],
            "limitacoes": [],
        }
        response = SimpleNamespace(choices=[
            SimpleNamespace(finish_reason="stop", message=SimpleNamespace(
                content=json.dumps(payload, ensure_ascii=False)
            ))
        ])
        calls = []

        def fake_call(_client, **kwargs):
            calls.append(kwargs)
            if len(calls) == 1:
                raise groq_service.GroqRequestTooLarge("orçamento de teste excedido")
            return response

        with patch.object(groq_service, "Groq", return_value=SimpleNamespace()):
            with patch.object(groq_service, "_groq_chat_with_retry", side_effect=fake_call):
                result = groq_service.analyze_transcription(segment["text"], [segment])

        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[1]["max_tokens"], 1200)
        self.assertTrue(result["analysis_complete"])
        self.assertEqual(len(result["alegacoes"]), 1)
        self.assertEqual(result["alegacoes"][0]["segmento_indice"], 0)


    def test_atomic_chunk_splits_again_when_compact_response_is_truncated(self):
        segment = {
            "start": 0, "end": 20,
            "text": ("A comissão apresentou uma proposta pública com metas verificáveis. " * 12).strip(),
            "index": 0,
        }
        payload = {"resumo": "Trecho analisado.", "temas": [], "argumentos": [],
                   "perguntas_respostas": [], "alegacoes": [], "contradicoes_internas": [],
                   "perguntas_comitiva": [], "pontos_editoriais": [], "limitacoes": []}
        calls = []

        def fake_call(_client, **kwargs):
            calls.append(kwargs)
            if len(calls) == 1:
                raise groq_service.GroqRequestTooLarge("orçamento excedido")
            if len(calls) == 2:
                return SimpleNamespace(choices=[SimpleNamespace(
                    finish_reason="length",
                    message=SimpleNamespace(content='{"resumo":"incompleto"')
                )])
            return SimpleNamespace(choices=[SimpleNamespace(
                finish_reason="stop",
                message=SimpleNamespace(content=json.dumps(payload, ensure_ascii=False))
            )])

        with patch.object(groq_service, "Groq", return_value=SimpleNamespace()):
            with patch.object(groq_service, "_groq_chat_with_retry", side_effect=fake_call):
                result = groq_service.analyze_transcription(segment["text"], [segment])

        self.assertEqual([call["max_tokens"] for call in calls], [900, 1200, 900, 900])
        self.assertTrue(result["analysis_complete"])
        self.assertEqual(result["analysis_chunks"], 2)

    def test_tiny_chunk_records_limitation_instead_of_failing_job(self):
        segment = {"start": 0, "end": 2, "text": "Trecho curto preservado para revisão editorial.", "index": 0}
        calls = []

        def fake_call(_client, **kwargs):
            calls.append(kwargs)
            if len(calls) == 1:
                raise groq_service.GroqRequestTooLarge("orçamento excedido")
            return SimpleNamespace(choices=[SimpleNamespace(
                finish_reason="length",
                message=SimpleNamespace(content='{"resumo":"incompleto"')
            )])

        with patch.object(groq_service, "Groq", return_value=SimpleNamespace()):
            with patch.object(groq_service, "_groq_chat_with_retry", side_effect=fake_call):
                result = groq_service.analyze_transcription(segment["text"], [segment])

        self.assertFalse(result["analysis_complete"])
        self.assertTrue(any("análise automática deste fragmento" in item.lower()
                            for item in result["limitacoes"]))
        self.assertEqual(len(result["analysis_warnings"]), 1)
        self.assertEqual(result["analysis_warnings"][0]["bloco"], "1/1")
        self.assertEqual(result["analysis_chunks"], 1)

if __name__ == "__main__":
    unittest.main()
