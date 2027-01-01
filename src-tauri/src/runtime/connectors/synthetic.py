"""Installed-Hermes smoke. All accounts and HTTP replies are fictional."""
import json
import os
import runpy
import sys
import traceback
from pathlib import Path

project = Path(sys.argv[1])
sys.path.insert(0, str(project))
module = runpy.run_path(sys.argv[2])
base = Path(os.environ["HERMES_HOME"])
a, b = base / "a", base / "b"


class Response:
    status_code = 200
    headers = {}

    def __init__(self, value):
        self.value = value

    def json(self):
        return self.value


class Fixture:
    def __init__(self):
        self.calls = []
        self.denied = False

    def request(self, method, url, *, headers, **options):
        assert method == "GET"
        self.calls.append(url)
        if self.denied:
            raise ValueError()
        if url.endswith("/accounts"):
            assert headers["Authorization"] == "Bearer portal-test"
            return Response({"accounts": [{
                "connector": "drive", "label": "Hosted", "active": True, "status": "active",
                "connectionId": "123", "createdAt": "2027-01-01", "updatedAt": "2027-01-01"
            }]})
        if url.endswith("/calendars/primary"):
            return Response({"id": "a@example.invalid"})
        if url.endswith("/primary/events"):
            params = options["params"]
            assert params["singleEvents"] == "true"
            assert params["timeMin"] < params["timeMax"]
            return Response(dict(items=[
                dict(status="cancelled"),
                dict(summary="Briefing", start={"dateTime":params["timeMin"]},
                     end={"dateTime":params["timeMax"]}, transparency="transparent")
            ], nextPageToken="more"))
        if url == module["GMAIL"]:
            assert headers["Authorization"] == "Bearer a-test"
            return Response(dict(emailAddress="a@example.invalid", messagesTotal=7, threadsTotal=5))
        assert headers["Authorization"] == "Bearer b-test"
        if url == module["DRIVE"] + "/about":
            return Response(dict(user=dict(emailAddress="b@example.invalid")))
        assert url == module["DRIVE"] + "/files"
        assert options["params"]["pageSize"] == 1
        return Response(dict(files=[dict(name="Sample", modifiedTime="2027-01-01")]))


transport = Fixture()


def check(home, action, **args):
    result = module["review"](project, home.resolve(), dict(action=action, **args), transport)
    assert "-test" not in json.dumps(result)
    return result


def blocked(home, action, **args):
    try:
        check(home, action, **args)
    except ValueError:
        return
    raise AssertionError("Expected unavailable")


def grant(home, scope, expiry="2099-01-01T00:00:00Z"):
    (home / "google_token.json").write_text(json.dumps({
        "scopes": ["https://www.googleapis.com/auth/" + scope],
        "expiry": expiry, "token": home.name + "-test",
    }))


def verify():
    a.mkdir()
    b.mkdir()
    blocked(a, "hosted")
    assert not list(a.iterdir())
    grant(a, "gmail.readonly")
    grant(b, "drive.metadata.readonly")
    first = check(a, "inspect")
    second = check(b, "inspect")
    assert first["grant"] != second["grant"] and not transport.calls
    for home, revision, expected in [(a, first["revision"], "7 messages"), (b, second["revision"], "Sample")]:
        account = check(home, "connect", revision=revision)["account"]
        assert account == home.name + "@example.invalid"
        assert expected in check(home, "read", account=account, revision=revision)["card"]
    blocked(a, "read", account="b@example.invalid", revision=first["revision"])
    transport.denied = True
    blocked(b, "read", account="b@example.invalid", revision=second["revision"])
    transport.denied = False
    count = len(transport.calls)
    grant(a, "drive")
    blocked(a, "read", account="a@example.invalid", revision=first["revision"])
    assert not check(a, "inspect")["revision"]
    grant(a, "gmail.readonly", "2000-01-01T00:00:00Z")
    assert not check(a, "inspect")["revision"]
    assert count == len(transport.calls)
    auth = dict(providers=dict(nous=dict(access_token="portal-test", expires_at="2099-01-01T00:00:00Z")))
    (a / "auth.json").write_text(json.dumps(auth))
    assert check(a, "hosted")["hosted"] == [dict(connector="drive", label="Hosted", status="active")]
    blocked(b, "hosted")
    assert not (b / "auth.json").exists()
    grant(a, "calendar.readonly")
    revision = check(a, "inspect")["revision"]
    assert revision
    account = check(a, "connect", revision=revision)["account"]
    assert account == "a@example.invalid"
    blocked(a, "today", revision=revision, account="other")
    assert transport.calls[-1].endswith("/calendars/primary")
    blocked(a, "read", revision=revision, account=account)
    day = check(a, "today", revision=revision, account=account)["today"]
    assert day["partial"] and len(day["events"]) == 1
    assert day["events"][0]["busy"] is False
    assert day["start"] == day["events"][0]["start"] < day["end"]
    grant(a, "gmail.readonly")
    blocked(a, "today", revision=revision, account=account)


try:
    verify()
    sys.stdout.write("verified")
except Exception:
    traceback.print_exc(file=sys.stdout)
    raise
