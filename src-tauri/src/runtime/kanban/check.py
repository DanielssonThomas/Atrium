"""An isolated Hermes board with one finite, non-model worker and no task input."""
import json
import os
from pathlib import Path
import sys
import time
from uuid import UUID

project, action, previous, attempt, operation = sys.argv[1:]
sys.path.insert(0, project)

from hermes_cli import kanban_db as board
from hermes_cli.kanban_db_connect import connect
from hermes_cli.kanban_db_dispatch import adopt_worker_pid, heartbeat_worker

OWNER = "atrium-check"
TITLE = "Check Kanban continuity"
CANCEL = "Cancelled by Atrium"
RESULT = "Six board checks passed"
SAMPLES = 6
STALE = 12


def approved(task):
    return (task.assignee == OWNER and task.created_by == OWNER and task.title == TITLE
            and not task.body and task.workspace_kind == "scratch" and not task.workspace_path
            and not task.skills and not task.project_id and not task.branch_name)


def observe(db):
    # Read the task, run and events at one revision even across settlement.
    db.execute("BEGIN")
    try:
        return snapshot(db)
    finally:
        db.rollback()


def snapshot(db):
    last = db.execute("SELECT id FROM tasks ORDER BY rowid DESC LIMIT 1").fetchone()
    if not last:
        return None
    task = board.get_task(db, last[0])
    run = board.latest_run(db, task.id)
    key = str(UUID(task.idempotency_key))
    samples = 0
    phase = "checking"
    if not approved(task):
        phase = "blocked"
    elif run is None:
        if task.status != "ready" or time.time() - task.created_at > STALE:
            phase = "blocked"
    elif run.profile != OWNER:
        phase = "blocked"
    elif task.status == "blocked" and run.outcome == "blocked":
        phase = "cancelled" if run.summary == CANCEL else "blocked"
    elif run.status == "running" and task.current_run_id == run.id and task.status == "running":
        age = time.time() - (run.last_heartbeat_at or run.started_at)
        if not 0 <= age < STALE or (run.claim_expires or 0) <= time.time():
            phase = "stale"
        elif run.worker_pid and task.worker_pid == run.worker_pid and run.last_heartbeat_at:
            phase = "working"
    elif (task.status == "done" and task.result == RESULT and run.outcome == "completed"
          and run.status == "done" and run.worker_pid and run.ended_at and run.summary == RESULT
          and run.metadata == {"operation": key, "samples": SAMPLES}):
        phase = "completed"
    else:
        phase = "blocked"
    if run:
        samples, completed = db.execute(
            "SELECT count(*) FILTER (WHERE kind='heartbeat'), count(*) FILTER (WHERE kind='completed') "
            "FROM task_events WHERE task_id=? AND run_id=?", (task.id, run.id),
        ).fetchone()
        if phase == "completed" and (samples != SAMPLES or completed != 1):
            phase = "blocked"
    return dict(operation=key, task=task.id, phase=phase, attempt=run.id if run else None,
                worker=run.worker_pid if run else None, heartbeat=run.last_heartbeat_at if run else None,
                ended=run.ended_at if run else None, samples=samples)


def emit(db):
    print(json.dumps(observe(db)), flush=True)


def worker(db):
    key = str(UUID(operation))
    task = board.create_task(db, title=TITLE, assignee=OWNER, created_by=OWNER,
                             workspace_kind="scratch", idempotency_key=key,
                             max_runtime_seconds=45, max_retries=0)
    claimed = board.claim_task(db, task, ttl_seconds=45, expect_assignee=OWNER)
    if not claimed:
        return emit(db)
    run = claimed.current_run_id

    def deny():
        board.block_task(db, task, reason="Check refused", kind="needs_input", expected_run_id=run)
        # A modified card cannot convert the continuity check to a coding job.
        # Record the refusal in this process even after the desktop has gone.
        ledger = worker_ledger(Path(os.environ["HERMES_HOME"]).resolve().parent)
        try:
            binding = ledger.prepare("kanban", key, run, b"", b"")
            ledger.guard(binding, lambda: None, None)
        finally:
            ledger.db.close()

    if not approved(claimed) or not adopt_worker_pid(db, task, run, os.getpid()):
        deny()
        return emit(db)
    for index in range(SAMPLES):
        if index:
            time.sleep(3)
        current = board.get_task(db, task)
        if current.current_run_id != run or current.status != "running":
            return
        if (not approved(current) or current.worker_pid != os.getpid()
                or current.idempotency_key != key or time.time() >= current.claim_expires
                or db.execute("PRAGMA quick_check(1)").fetchone()[0] != "ok"):
            deny()
            return
        if not heartbeat_worker(db, task, expected_run_id=run):
            return
        if not index:
            # The desktop only waits for this admission. Losing the pipe is not cancellation.
            try:
                emit(db)
            except OSError:
                pass
    board.complete_task(db, task, expected_run_id=run, result=RESULT, summary=RESULT,
                        metadata={"operation": key, "samples": SAMPLES})


def main():
    db = connect(Path(os.environ["HERMES_HOME"]) / "kanban.db")
    try:
        if action == "status":
            return emit(db)
        current = observe(db)
        if (current["operation"] if current else "") != previous:
            raise ValueError("Stale operation")
        if action == "cancel":
            if (not current or current["phase"] not in ("working", "stale", "checking")
                    or current["attempt"] != int(attempt)):
                raise ValueError("Stale attempt")
            board.block_task(db, current["task"], reason=CANCEL, kind="needs_input",
                             expected_run_id=current["attempt"])
            return emit(db)
        if action != "start" or (current and current["phase"] not in ("completed", "cancelled")):
            raise ValueError("Check not approved")
        worker(db)
    finally:
        db.close()


main()
