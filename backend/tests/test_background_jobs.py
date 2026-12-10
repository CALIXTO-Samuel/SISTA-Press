from __future__ import annotations

import json
import tempfile
import time
from threading import Event
import unittest
from pathlib import Path
from unittest.mock import patch

from app import database, jobs


class BackgroundJobsTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temp.name) / "sista_test.db"
        self.path_patch = patch("app.database._database_file", return_value=self.database_path)
        self.path_patch.start()
        database.initialize()
        jobs.initialize()

    def tearDown(self):
        self.path_patch.stop()
        self.temp.cleanup()

    def _wait(self, job_id: str):
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            job = jobs.get(job_id)
            if job and job["status"] in {"completed", "failed", "interrupted"}:
                return job
            time.sleep(0.02)
        self.fail("A tarefa não terminou dentro do limite do teste.")

    def test_job_result_is_persisted_and_retrievable(self):
        submitted = jobs.submit("teste", None, lambda: {"value": "persistido"})
        completed = self._wait(submitted["job_id"])
        self.assertEqual(completed["status"], "completed")
        self.assertEqual(completed["result"], {"value": "persistido"})
        self.assertEqual(jobs.get(submitted["job_id"])["result"]["value"], "persistido")

    def test_failed_job_keeps_error_without_losing_job_record(self):
        def fail():
            raise RuntimeError("falha simulada")
        submitted = jobs.submit("teste", None, fail)
        failed = self._wait(submitted["job_id"])
        self.assertEqual(failed["status"], "failed")
        self.assertIn("falha simulada", failed["error"])
        self.assertIsNone(failed["result"])

    def test_progress_is_persisted_while_job_is_running(self):
        started, release = Event(), Event()
        def work():
            jobs.progress(41, "Pesquisando fontes")
            started.set()
            release.wait(2)
            return {"ok": True}
        submitted = jobs.submit("teste", None, work)
        self.assertTrue(started.wait(2))
        current = jobs.get(submitted["job_id"])
        self.assertEqual(current["progress"], 41)
        self.assertEqual(current["stage"], "Pesquisando fontes")
        release.set()
        self.assertEqual(self._wait(submitted["job_id"])["status"], "completed")

    def test_progress_never_moves_backwards(self):
        started, release = Event(), Event()
        def work():
            jobs.progress(75, "Consolidação")
            jobs.progress(18, "Subetapa interna")
            started.set()
            release.wait(2)
            return {"ok": True}
        submitted = jobs.submit("teste", None, work)
        self.assertTrue(started.wait(2))
        current = jobs.get(submitted["job_id"])
        self.assertEqual(current["progress"], 75)
        self.assertEqual(current["stage"], "Subetapa interna")
        release.set()
        self.assertEqual(self._wait(submitted["job_id"])["status"], "completed")

    def test_identical_active_job_requests_are_deduplicated(self):
        started, release = Event(), Event()
        def work():
            started.set()
            release.wait(2)
            return {"ok": True}
        first = jobs.submit("teste", "session-1", work, dedupe_key="same-request")
        self.assertTrue(started.wait(2))
        second = jobs.submit("teste", "session-1", lambda: {"wrong": True}, dedupe_key="same-request")
        self.assertEqual(first["job_id"], second["job_id"])
        release.set()
        self.assertEqual(self._wait(first["job_id"])["result"], {"ok": True})

    def test_startup_marks_inflight_jobs_as_interrupted(self):
        with database.connect() as db:
            db.execute(
                """INSERT INTO background_jobs
                (id,kind,status,created_at) VALUES(?,?,?,?)""",
                ("job-restart", "teste", "running", database.now()),
            )
        jobs.initialize()
        recovered = jobs.get("job-restart")
        self.assertEqual(recovered["status"], "interrupted")
        self.assertIn("reiniciado", recovered["error"])


if __name__ == "__main__":
    unittest.main()
