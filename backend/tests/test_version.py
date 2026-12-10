import unittest

from app.main import app, public_config


class VersionConsistencyTests(unittest.TestCase):
    def test_public_api_and_fastapi_metadata_use_the_same_release(self):
        config = public_config()
        self.assertEqual(config["version"], app.version)
        self.assertEqual(config["version"], "0.20.0")


if __name__ == "__main__":
    unittest.main()
