"""Owned by the independent host. No task or admission inputs from the renderer."""
from dataclasses import asdict, dataclass
from hashlib import sha256
import json
import os
from pathlib import Path
from queue import Queue, Empty
import re
import sqlite3
from threading import Thread
import time
from uuid import uuid4

ROUTES = ("foreground", "child", "nested", "kanban", "external")
REQUIRED = frozenset(("llm_request", "llm_execution", "pre_tool_call",
                      "subagent_start", "subagent_stop"))


def fingerprint(data):
    return "sha256:" + sha256(data).hexdigest()


@dataclass(frozen=True)
class Release:
    version: str
    adapter: str
    bundle: str
    policy: str
    digest: str
    profiles: dict

    def valid(self):
        return (all(re.fullmatch(r"[0-9]{1,6}(?:\.[0-9]{1,6}){2}", v)
                    for v in (self.version, self.adapter))
                and re.fullmatch(r"[1-9][0-9]{0,5}", self.policy)
                and all(re.fullmatch(r"[a-z][a-z0-9-]{0,63}", key) for key in self.profiles)
                and all(re.fullmatch(r"sha256:[0-9a-f]{64}", digest)
                        for digest in (self.bundle, self.digest, *self.profiles.values())))


@dataclass(frozen=True)
class Binding:
    assistant: str
    route: str
    run: str
    attempt: int
    session: str
    instance: str
    release: Release | None
    epoch: str
    brief: str
    request: str


@dataclass(frozen=True)
class Evidence:
    binding: Binding
    hooks: frozenset


def measure(observe, timeout):
    # Only the trusted host gets an observer. It has no dispatch capability.
    result = Queue(maxsize=1)

    def read():
        try:
            result.put((True, observe()))
        except TimeoutError:
            result.put((False, TimeoutError()))
        except Exception:
            result.put((False, OSError()))

    Thread(target=read, daemon=True).start()
    try:
        success, value = result.get(timeout=timeout)
    except Empty as expired:
        raise TimeoutError from expired
    if not success:
        raise value
    return value


class Ledger:
    """One local ledger per assistant. No grants are inferred from old receipts."""

    def __init__(self, path, assistant):
        self.assistant = assistant
        self.db = sqlite3.connect(path, timeout=2)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS releases(
                assistant TEXT PRIMARY KEY, epoch TEXT, active TEXT, previous TEXT, routes TEXT);
            CREATE TABLE IF NOT EXISTS decisions(
                sequence INTEGER PRIMARY KEY, assistant TEXT, checked INTEGER,
                route TEXT, run TEXT, attempt INTEGER, session TEXT, instance TEXT,
                expected TEXT, observed TEXT, decision TEXT,
                UNIQUE (assistant,run,attempt));
        """)

    def current(self):
        row = self.db.execute("SELECT * FROM releases WHERE assistant=?",
                              (self.assistant,)).fetchone()
        if not row:
            return "", None, None, set()
        return (row["epoch"], Release(**json.loads(row["active"])),
                Release(**json.loads(row["previous"])) if row["previous"] else None,
                set(json.loads(row["routes"])))

    def promote(self, release, inspect, routes, *, compatible, rollback=False):
        # The host must stage out of place and qualify before promotion. It owns
        # compatibility (including coexistence with still-running attempts).
        epoch, active, previous, _ = self.current()
        if (compatible is not True or not routes or not set(routes) <= set(ROUTES)
                or not release or not release.valid() or (rollback and release != previous)
                or (active and int(active.policy) > int(release.policy))
                or measure(inspect, 3) != release):
            raise ValueError("Incompatible or unverified Axiom stage")
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            if self.current()[0] != epoch:
                raise ValueError("Review the changed installation")
            prior = previous if release == active else active
            self.db.execute("INSERT OR REPLACE INTO releases VALUES(?,?,?,?,?)",
                            (self.assistant, str(uuid4()), json.dumps(asdict(release)),
                             json.dumps(asdict(prior)) if prior else None, json.dumps(sorted(routes))))

    def rollback(self, inspect, routes, *, compatible):
        self.promote(self.current()[2], inspect, routes, compatible=compatible, rollback=True)

    def prepare(self, route, run, attempt, brief, request):
        if route not in ROUTES or not run or type(attempt) is not int or attempt < 1:
            raise ValueError("Missing worker binding")
        epoch, release, _, _ = self.current()
        return Binding(self.assistant, route, run, attempt, str(uuid4()),
                       f"{os.getpid()}-{uuid4()}", release, epoch,
                       fingerprint(brief), fingerprint(request))

    def guard(self, task, observe, deliver, *, timeout=3):
        # The worker process may inspect the staged adapter, not the workspace.
        # A late observer can write only its private queue. Never release on error.
        evidence = None
        decision = "unavailable"
        if task.release:
            try:
                evidence = measure(observe, timeout)
                decision = "missing" if evidence is None else "unreadable"
            except TimeoutError:
                decision = "timeout"
            except OSError:
                decision = "unreadable"
        observed = None
        if (isinstance(evidence, Evidence) and isinstance(evidence.binding, Binding)
                and isinstance(evidence.hooks, frozenset)):
            observed = evidence.binding.release
            if evidence.binding != task or not task.instance.startswith(f"{os.getpid()}-"):
                decision = "mismatch"
            elif not REQUIRED <= evidence.hooks:
                decision = "disabled"
            elif task.release and callable(deliver):
                decision = "admitted"
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            epoch, active, _, routes = self.current()
            if (task.assistant != self.assistant or task.epoch != epoch
                    or task.release != active or task.route not in routes):
                decision = "unavailable" if not active else "stale"
            if self.db.execute(
                "SELECT 1 FROM decisions WHERE assistant=? AND run=? AND (attempt>=? OR decision='admitted')",
                (self.assistant, task.run, task.attempt)
            ).fetchone():
                return False
            self.db.execute(
                """INSERT INTO decisions(assistant,checked,route,run,attempt,session,instance,
                   expected,observed,decision) VALUES(?,?,?,?,?,?,?,?,?,?)""",
                (self.assistant, int(time.time()), task.route, task.run, task.attempt,
                 task.session, task.instance, json.dumps(asdict(task.release)) if task.release else None,
                 json.dumps(asdict(observed)) if isinstance(observed, Release) else None, decision))
        if decision != "admitted":
            return False
        deliver()
        return True

    def latest(self):
        return [dict(row) for row in self.db.execute(
            """SELECT * FROM decisions WHERE assistant=? ORDER BY sequence DESC LIMIT 5""",
            (self.assistant,))]


def worker_ledger(profile):
    root = profile / "governance"
    root.mkdir(exist_ok=True)
    if root.resolve() != root:
        raise ValueError("Redirected governance directory")
    for name in ("workers.db", "workers.db-journal", "workers.db-shm", "workers.db-wal"):
        if (root / name).resolve() != root / name:
            raise ValueError("Redirected ledger")
    return Ledger(root / "workers.db", profile.name)
