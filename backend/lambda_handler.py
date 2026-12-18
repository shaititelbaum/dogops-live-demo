"""
dogops.co — $0/mo Serverless AWS Demo Backend (Lambda + API Gateway + DynamoDB TTL)
Provides real per-visitor AWS cloud persistence (isolated SESSION#<id> partitions with
automatic 7-day DynamoDB TTL expiration) + live health & demo visit counter.
"""
import datetime
import json
import os
import re
import time
import urllib.request
import boto3
from botocore.exceptions import BotoCoreError, ClientError

TABLE_NAME = os.environ.get("DYNAMODB_TABLE_NAME", "dogops-demo-sessions")
ALLOWED_ORIGIN = os.environ.get("ALLOWED_ORIGIN", "https://dogops.co")
SLACK_WEBHOOK_URL = os.environ.get("SLACK_WEBHOOK_URL", "").strip()
NOTIFY_ON_VISIT = os.environ.get("NOTIFY_ON_VISIT", "true").strip().lower() == "true"
AWS_REGION = os.environ.get("AWS_REGION", os.environ.get("AWS_DEFAULT_REGION", "il-central-1"))
AWS_ENDPOINT_URL = os.environ.get("AWS_ENDPOINT_URL", "").strip()
TTL_SECONDS = 7 * 24 * 3600  # 7-day automatic DynamoDB TTL cleanup
MAX_STATE_BYTES = 120_000    # 120 KB per demo session cap (FinOps & abuse guard)

SESSION_RE = re.compile(r"^[a-zA-Z0-9_-]{6,48}$")
_TABLE = None


def get_table():
    global _TABLE
    if _TABLE is None:
        kwargs = {"region_name": AWS_REGION}
        if AWS_ENDPOINT_URL:
            kwargs["endpoint_url"] = AWS_ENDPOINT_URL
        _TABLE = boto3.resource("dynamodb", **kwargs).Table(TABLE_NAME)
    return _TABLE


def cors_headers(event: dict) -> dict:
    headers = event.get("headers") or {}
    origin = headers.get("origin") or headers.get("Origin") or ""
    allowed = ALLOWED_ORIGIN
    if origin in (
        "https://dogops.co",
        "https://www.dogops.co",
        "https://shai.services",
        "https://www.shai.services",
        "https://shaititelbaum.github.io",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ):
        allowed = origin
    return {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": allowed,
        "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Cache-Control": "no-store",
    }


def resp(event: dict, code: int, payload: dict) -> dict:
    return {"statusCode": code, "headers": cors_headers(event), "body": json.dumps(payload)}


def notify_slack_visit(count: int, event: dict) -> None:
    if not SLACK_WEBHOOK_URL or not NOTIFY_ON_VISIT:
        return
    headers = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    ua = str(headers.get("user-agent", ""))
    device = "Mobile" if any(m in ua for m in ("Mobile", "Android", "iPhone", "iPad")) else "Desktop"
    ref = "Direct"
    try:
        body = json.loads(event.get("body") or "{}")
        if body.get("referrer"):
            ref = str(body["referrer"])[:120]
    except Exception:
        pass
    payload = json.dumps({
        "attachments": [
            {
                "color": "#F59E0B",
                "mrkdwn_in": ["text", "fields"],
                "text": f":feet: *New Live Demo Visitor — dogops.co* (`Visit #{count}`)",
                "fields": [
                    {"title": "Source / Referrer", "value": ref, "short": True},
                    {"title": "Device", "value": device, "short": True},
                ],
                "footer": f"AWS Lambda ({AWS_REGION}) | DynamoDB TTL: {TABLE_NAME}",
            }
        ]
    }).encode("utf-8")
    req = urllib.request.Request(
        SLACK_WEBHOOK_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=3):
            pass
    except Exception:
        pass


def handle_visits(event: dict, method: str) -> dict:
    table = get_table()
    if method == "POST":
        res = table.update_item(
            Key={"pk": "META", "sk": "VISITS"},
            UpdateExpression="SET #c = if_not_exists(#c, :z) + :inc, updated_at = :ts",
            ExpressionAttributeNames={"#c": "count"},
            ExpressionAttributeValues={
                ":z": 0,
                ":inc": 1,
                ":ts": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            },
            ReturnValues="UPDATED_NEW",
        )
        count = int(res["Attributes"]["count"])
        notify_slack_visit(count, event)
    else:
        res = table.get_item(Key={"pk": "META", "sk": "VISITS"})
        count = int(res.get("Item", {}).get("count", 0))
    return resp(event, 200, {"visits": count, "region": AWS_REGION, "status": "ok"})


def handle_session(event: dict, method: str, session_id: str) -> dict:
    if not SESSION_RE.match(session_id):
        return resp(event, 400, {"error": "Invalid session_id format"})

    table = get_table()
    key = {"pk": f"SESSION#{session_id}", "sk": "STATE"}

    if method == "GET":
        res = table.get_item(Key=key)
        item = res.get("Item")
        if not item:
            return resp(event, 404, {"status": "not_found"})
        return resp(
            event,
            200,
            {
                "status": "ok",
                "session_id": session_id,
                "state": json.loads(item["state_json"]),
                "updated_at": item.get("updated_at", ""),
                "expires_at": int(item.get("expires_at", 0)),
            },
        )

    if method in ("POST", "PUT"):
        raw = event.get("body") or "{}"
        if len(raw.encode("utf-8")) > MAX_STATE_BYTES:
            return resp(event, 413, {"error": "Session payload too large"})
        try:
            body = json.loads(raw)
        except json.JSONDecodeError:
            return resp(event, 400, {"error": "Invalid JSON"})

        state = body.get("state")
        if not isinstance(state, dict):
            return resp(event, 400, {"error": "Missing state object"})

        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        expires_at = int(time.time()) + TTL_SECONDS
        table.put_item(
            Item={
                "pk": key["pk"],
                "sk": key["sk"],
                "state_json": json.dumps(state, ensure_ascii=False),
                "updated_at": now_iso,
                "expires_at": expires_at,
            }
        )
        return resp(
            event,
            200,
            {
                "status": "synced",
                "session_id": session_id,
                "region": AWS_REGION,
                "updated_at": now_iso,
                "expires_at": expires_at,
            },
        )

    return resp(event, 405, {"error": "Method not allowed"})


def lambda_handler(event: dict, context=None) -> dict:
    method = (
        event.get("httpMethod")
        or event.get("requestContext", {}).get("http", {}).get("method")
        or "GET"
    ).upper()
    path = (event.get("path") or event.get("rawPath") or "/").rstrip("/") or "/"

    if method == "OPTIONS":
        return resp(event, 204, {})

    try:
        if path.endswith("/health"):
            return resp(event, 200, {"status": "healthy", "service": "dogops-demo-api", "region": AWS_REGION})
        if path.endswith("/visits"):
            return handle_visits(event, method)
        if "/session/" in path:
            session_id = path.split("/session/", 1)[1].split("/", 1)[0]
            return handle_session(event, method, session_id)
        return resp(event, 404, {"error": f"Route not found: {method} {path}"})
    except (BotoCoreError, ClientError) as exc:
        return resp(event, 500, {"error": "Backend storage error", "detail": str(exc)})
