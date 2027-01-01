"""Read existing Hermes grants in one private home. No bootstrap or refresh."""
import hashlib
import json
import os
import sys
import time
from datetime import datetime, timezone, timedelta
from pathlib import Path

PORTAL = "https://portal.nousresearch.com"
CALENDAR = "https://www.googleapis.com/calendar/v3/calendars/primary"
GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me/profile"
DRIVE = "https://www.googleapis.com/drive/v3"
SCOPES = {"https://www.googleapis.com/auth/" + suffix: suffix for suffix in
          ("calendar.readonly", "gmail.readonly", "drive.readonly", "drive.metadata.readonly")}


def now():
    return time.time_ns() // 1_000_000


def record(home, name):
    path = home / name
    if not path.exists():
        return {}
    if path.resolve(strict=True) != path or path.stat().st_nlink != 1 or path.stat().st_size > 1_048_576:
        raise ValueError()
    return json.loads(path.read_bytes())


def text(value, limit=200):
    if not isinstance(value, str) or not value.strip() or len(value) > limit or not value.isprintable():
        raise ValueError()
    return value


class Transport:
    def request(self, method, url, *, headers, **options):
        import requests
        if method != "GET" or url not in (PORTAL + "/api/v1/connectors/accounts",
                                         CALENDAR, CALENDAR + "/events", GMAIL, DRIVE + "/about", DRIVE + "/files"):
            raise ValueError()
        with requests.Session() as session:
            session.trust_env = False
            response = session.get(url, params=options.get("params"), headers=headers,
                                   timeout=8, allow_redirects=False)
            if response.status_code != 200:
                raise ValueError()
            return response


def hosted(home, transport):
    # The usual provider reader may borrow global auth. Only a cached, live
    # non-guest token belonging to this home may authorize the identity list.
    state = record(home, "auth.json").get("providers", {}).get("nous")
    if not state:
        raise ValueError()
    from hermes_cli.anon_auth import held_connectors_token, is_guest_state
    from tools.connectors.portal.client import PortalConnectorClient
    if is_guest_state(state):
        raise ValueError()
    token = held_connectors_token(state, skew_seconds=10)
    if not token:
        raise ValueError()
    client = PortalConnectorClient(transport=transport, endpoint_resolver=lambda: PORTAL,
                                   header_provider=lambda _: {"Authorization": "Bearer " + token})
    accounts = client.list_accounts()
    rows = []
    for row in accounts:
        status = "disabled" if row.get("disabled") else text(row["status"])
        rows.append(dict(connector=text(row["connector"]), label=text(row["label"]), status=status))
    if state != record(home, "auth.json").get("providers", {}).get("nous"):
        raise ValueError()
    return rows


def inspect(grant, report):
    scopes = grant.get("scopes")
    if not grant:
        return
    report["grant"] = "unsupported"
    if not isinstance(scopes, list) or len(scopes) != 1 or scopes[0] not in SCOPES:
        return
    report["grant"] = SCOPES[scopes[0]]
    if not grant.get("expiry") or not grant.get("token"):
        return
    expiry = datetime.fromisoformat(grant["expiry"].replace("Z", "+00:00"))
    if not expiry.tzinfo:
        expiry = expiry.replace(tzinfo=timezone.utc)
    report["expiry"] = int(1000 * expiry.timestamp())
    if report["skill"] and report["expiry"] > now() + 10000:
        report["revision"] = hashlib.sha256(json.dumps(grant, sort_keys=True).encode()).hexdigest()


def calendar_day(get):
    # Each midnight resolves its own offset, including on a clock-change weekend.
    start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    end = start + timedelta(days=1)
    data = get(CALENDAR + "/events", "items(summary,start,end,transparency,status),nextPageToken",
               timeMin=start.astimezone().isoformat(), timeMax=end.astimezone().isoformat(),
               singleEvents="true", orderBy="startTime", maxResults=32)
    rows = data["items"]
    if not isinstance(rows, list) or len(rows) > 32:
        raise ValueError()

    def instant(point, all_day):
        if all_day:
            value = datetime.strptime(point["date"], "%Y-%m-%d")
        else:
            value = datetime.fromisoformat(point["dateTime"].replace("Z", "+00:00"))
            if not value.tzinfo:
                raise ValueError()
        return int(value.timestamp() * 1000)

    lower, upper = int(start.timestamp()*1000), int(end.timestamp()*1000)
    events = []
    for row in rows:
        if row.get("status") == "cancelled":
            continue
        all_day = "date" in row["start"]
        left = max(lower, instant(row["start"], all_day))
        right = min(upper, instant(row["end"], all_day))
        if left < right:
            events.append(dict(title=text(row.get("summary") or "Untitled", 160),
                               busy=row.get("transparency") != "transparent",
                               start=left, end=right, all_day=all_day))
    return dict(events=events, start=lower, end=upper, partial=bool(data.get("nextPageToken")))


def google(request, grant, report, transport):
    if not report.get("revision") or report["revision"] != request["revision"]:
        raise ValueError()

    def get(url, fields, **params):
        headers = {"Authorization": "Bearer " + text(grant["token"], 8192)}
        return transport.request("GET", url, headers=headers, params=dict(fields=fields, **params)).json()

    if report["grant"] == "calendar.readonly":
        account = text(get(CALENDAR, "id")["id"])
        report["account"] = account
        if request["action"] == "connect":
            return
        if request["action"] != "today" or request["account"] != account:
            raise ValueError()
        report["today"] = calendar_day(get)
        return
    if request["action"] == "today":
        raise ValueError()
    mail = report["grant"] == "gmail.readonly"
    read = request["action"] == "read"
    if mail:
        data = get(GMAIL, "emailAddress,messagesTotal,threadsTotal" if read else "emailAddress")
        account = text(data["emailAddress"])
    else:
        account = text(get(DRIVE + "/about", "user(emailAddress)")["user"]["emailAddress"])
    report["account"] = account
    if not read:
        return
    if request["account"] != account:
        raise ValueError()
    if mail:
        messages, threads = data["messagesTotal"], data["threadsTotal"]
        if any(type(n) is not int or n < 0 for n in (messages, threads)):
            raise ValueError()
        report["card"] = f"{messages:,} messages · {threads:,} threads"
    else:
        files = get(DRIVE + "/files", "files(name,modifiedTime)", q="trashed=false",
                    pageSize=1, orderBy="modifiedTime desc")["files"]
        report["card"] = (text(files[0]["name"], 512) + " · " + text(files[0]["modifiedTime"])
                          if files else "No files returned")


def review(project, home, request, transport):
    action = request["action"]
    skill = project / "skills/productivity/google-workspace/scripts/google_api.py"
    report = dict(skill=skill.is_file(), grant=None, expiry=None, revision=None,
                  account=None, card=None, hosted=None)
    if action == "hosted":
        report["hosted"] = hosted(home, transport)
    else:
        grant = record(home, "google_token.json")
        inspect(grant, report)
        if action in ("connect", "read", "today"):
            google(request, grant, report, transport)
            if report["expiry"] <= now() or grant != record(home, "google_token.json"):
                raise ValueError()
        elif action != "inspect":
            raise ValueError()
    return dict(report, checked=now())


if __name__ == "__main__":
    project = Path(sys.argv[1])
    sys.path.insert(0, str(project))
    home = Path(os.environ["HERMES_HOME"]).resolve(strict=True)
    print(json.dumps(review(project, home, json.load(sys.stdin), Transport())))
