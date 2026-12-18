import json
import os
import sys
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
import lambda_handler as api  # noqa: E402


class TestDogOpsDemoApi(unittest.TestCase):
    def test_health(self):
        res = api.lambda_handler({"httpMethod": "GET", "path": "/health"})
        self.assertEqual(res["statusCode"], 200)
        self.assertEqual(json.loads(res["body"])["service"], "dogops-demo-api")

    def test_cors_preflight(self):
        res = api.lambda_handler({
            "httpMethod": "OPTIONS",
            "path": "/session/demo1234",
            "headers": {"Origin": "https://dogops.co"},
        })
        self.assertEqual(res["statusCode"], 204)
        self.assertEqual(res["headers"]["Access-Control-Allow-Origin"], "https://dogops.co")

    def test_session_rejects_bad_id(self):
        res = api.lambda_handler({"httpMethod": "GET", "path": "/session/..bad!"})
        self.assertEqual(res["statusCode"], 400)

    def test_session_put_sets_ttl(self):
        mock_table = MagicMock()
        with patch.object(api, "get_table", return_value=mock_table):
            res = api.lambda_handler({
                "httpMethod": "PUT",
                "path": "/session/abc12345",
                "body": json.dumps({"state": {"profile": {"name": "לונה"}, "todos": []}}),
            })
        self.assertEqual(res["statusCode"], 200)
        body = json.loads(res["body"])
        self.assertEqual(body["status"], "synced")
        self.assertGreater(body["expires_at"], 0)
        mock_table.put_item.assert_called_once()

    def test_session_get_returns_state(self):
        mock_table = MagicMock()
        mock_table.get_item.return_value = {
            "Item": {
                "state_json": json.dumps({"profile": {"name": "לונה"}, "todos": [{"id": 1}]}),
                "updated_at": "2026-12-18T16:00:00+00:00",
                "expires_at": 1800000000,
            }
        }
        with patch.object(api, "get_table", return_value=mock_table):
            res = api.lambda_handler({"httpMethod": "GET", "path": "/session/abc12345"})
        self.assertEqual(res["statusCode"], 200)
        self.assertEqual(json.loads(res["body"])["state"]["profile"]["name"], "לונה")

    def test_visits_post(self):
        mock_table = MagicMock()
        mock_table.update_item.return_value = {"Attributes": {"count": 7}}
        with patch.object(api, "get_table", return_value=mock_table):
            res = api.lambda_handler({"httpMethod": "POST", "path": "/visits"})
        self.assertEqual(res["statusCode"], 200)
        self.assertEqual(json.loads(res["body"])["visits"], 7)


if __name__ == "__main__":
    unittest.main()
