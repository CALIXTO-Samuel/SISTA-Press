from __future__ import annotations

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.groq_runtime import groq_chat_completion, reset_limiter_for_tests


class FakeCompletions:
    def __init__(self, outcomes):
        self.outcomes = list(outcomes)
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


class GroqRuntimeFallbackTests(unittest.TestCase):
    def setUp(self):
        reset_limiter_for_tests()
        self.settings = patch("app.groq_runtime._settings", return_value=(100000, 0.72, 0, 3))
        self.settings.start()

    def tearDown(self):
        self.settings.stop()
        reset_limiter_for_tests()

    def test_retries_without_response_format_after_gateway_json_validation_error(self):
        expected = SimpleNamespace(choices=[], usage=None)
        completions = FakeCompletions([
            RuntimeError("Error code: 400 - json_validate_failed"),
            expected,
        ])
        client = SimpleNamespace(chat=SimpleNamespace(completions=completions))

        result = groq_chat_completion(
            client,
            model="openai/gpt-oss-20b",
            response_format={"type": "json_object"},
            messages=[{"role": "system", "content": "Return only valid JSON."}],
        )

        self.assertIs(result, expected)
        self.assertEqual(len(completions.calls), 2)
        self.assertEqual(completions.calls[0]["response_format"], {"type": "json_object"})
        self.assertNotIn("response_format", completions.calls[1])
        self.assertEqual(completions.calls[0]["messages"], completions.calls[1]["messages"])

    def test_does_not_retry_unrelated_bad_request(self):
        completions = FakeCompletions([RuntimeError("Error code: 400 - invalid model")])
        client = SimpleNamespace(chat=SimpleNamespace(completions=completions))

        with self.assertRaisesRegex(RuntimeError, "invalid model"):
            groq_chat_completion(
                client,
                model="not-a-real-model",
                response_format={"type": "json_object"},
                messages=[{"role": "user", "content": "test"}],
            )

        self.assertEqual(len(completions.calls), 1)

    def test_does_not_use_json_fallback_when_response_format_is_absent(self):
        completions = FakeCompletions([RuntimeError("json_validate_failed")])
        client = SimpleNamespace(chat=SimpleNamespace(completions=completions))

        with self.assertRaisesRegex(RuntimeError, "json_validate_failed"):
            groq_chat_completion(
                client,
                model="model",
                messages=[{"role": "user", "content": "Return JSON"}],
            )

        self.assertEqual(len(completions.calls), 1)


if __name__ == "__main__":
    unittest.main()
