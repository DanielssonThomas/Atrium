"""Synthetic host observations, never a production approval authority."""
from dataclasses import replace
from tempfile import TemporaryDirectory
import unittest


class AdmissionTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.store = Ledger(Path(folder.name) / "workers.db", "assistant")
        self.addCleanup(self.store.db.close)
        self.base = Release("1.2.0", "0.2.0", fingerprint(b"bundle"), "2",
                            fingerprint(b"policy"), {"ui": fingerprint(b"profile")})
        self.actions = []
        self.stage(self.base)

    def stage(self, version):
        self.store.promote(version, lambda: version, set(ROUTES), compatible=True)

    def prepare(self, route="child", run=None, attempt=1):
        return self.store.prepare(route, run or str(uuid4()), attempt, b"brief", b"request")

    def effect(self):
        self.actions.extend(["model", "workspace", "tool"])

    def test_denial_before_any_effect(self):
        parent = self.prepare("foreground")
        self.assertTrue(self.store.guard(parent, lambda: Evidence(parent, REQUIRED), self.effect))
        self.actions.clear()
        for route in ROUTES:
            for field, wrong in (
                ("assistant", "other"), ("session", parent.session), ("attempt", 900),
                ("run", parent.run), ("instance", parent.instance), ("route", "other"),
                ("brief", fingerprint(b"other")), ("request", fingerprint(b"wrong")),
                ("epoch", "other"), ("release", None),
            ):
                target = self.prepare(route)
                witness = Evidence(replace(target, **{field: wrong}), REQUIRED)
                self.assertFalse(self.store.guard(target, lambda: witness, self.effect))
            for field, wrong in (
                ("version", "1.2.1"), ("adapter", "0.2.1"), ("bundle", fingerprint(b"new")),
                ("policy", "1"), ("digest", fingerprint(b"miss")), ("profiles", {}),
            ):
                target = self.prepare(route)
                wrong_version = replace(self.base, **{field: wrong})
                witness = Evidence(replace(target, release=wrong_version), REQUIRED)
                self.assertFalse(self.store.guard(target, lambda: witness, self.effect))
            for observe in (
                lambda: None, lambda: Evidence(parent, REQUIRED),
                lambda: Evidence(target, REQUIRED - {"pre_tool_call"}),
                lambda: (_ for _ in ()).throw(PermissionError()),
                lambda: (_ for _ in ()).throw(TimeoutError()),
            ):
                target = self.prepare(route)
                self.assertFalse(self.store.guard(target, observe, self.effect))
        self.assertEqual(self.actions, [])

    def test_receipt_precedes_effect_and_is_never_replayed(self):
        for route in ROUTES:
            task = self.prepare(route)

            def deliver():
                self.assertEqual(self.store.latest()[0]["decision"], "admitted")
                self.effect()

            self.assertTrue(self.store.guard(task, lambda: Evidence(task, REQUIRED), deliver))
            other = self.prepare(route, task.run)
            self.assertFalse(self.store.guard(other, lambda: Evidence(other, REQUIRED), deliver))
            retry = self.prepare(route, task.run, task.attempt + 1)
            self.assertFalse(self.store.guard(retry, lambda: Evidence(task, REQUIRED), deliver))
        self.assertEqual(self.actions, ["model", "workspace", "tool"] * len(ROUTES))

    def test_update_reinstall_rollback_and_stale_queue(self):
        new = replace(self.base, version="1.3.0", bundle=fingerprint(b"upgrade"))
        old = self.prepare()
        self.stage(new)
        pending = self.prepare()
        self.assertFalse(self.store.guard(old, lambda: Evidence(old, REQUIRED), self.effect))
        self.stage(new)
        self.assertFalse(self.store.guard(pending, lambda: Evidence(pending, REQUIRED), self.effect))
        pending = self.prepare()
        self.store.rollback(lambda: self.base, set(ROUTES), compatible=True)
        self.assertFalse(self.store.guard(pending, lambda: Evidence(pending, REQUIRED), self.effect))
        recovered = self.prepare()
        self.assertEqual(recovered.release, self.base)
        self.assertNotEqual(recovered.epoch, old.epoch)
        self.assertTrue(self.store.guard(recovered, lambda: Evidence(recovered, REQUIRED), self.effect))
        self.assertEqual(self.actions, ["model", "workspace", "tool"])
        with self.assertRaises(ValueError):
            self.store.promote(new, lambda: self.base, set(ROUTES), compatible=True)
        with self.assertRaises(ValueError):
            self.stage(replace(new, policy="1"))
        self.assertEqual(self.prepare().release, self.base)

    def test_denial_reasons_and_late_evidence(self):
        task = self.prepare()
        def late():
            time.sleep(0.08)
            return Evidence(task, REQUIRED)

        self.assertFalse(self.store.guard(task, late, self.effect, timeout=0.01))
        self.assertEqual(self.store.latest()[0]["decision"], "timeout")
        for reason, observe in (
            ("missing", lambda: None),
            ("unreadable", lambda: (_ for _ in ()).throw(PermissionError())),
            ("disabled", lambda: Evidence(target, frozenset())),
            ("mismatch", lambda: Evidence(task, REQUIRED)),
        ):
            target = self.prepare()
            self.assertFalse(self.store.guard(target, observe, self.effect))
            self.assertEqual(self.store.latest()[0]["decision"], reason)
        time.sleep(0.1)
        self.assertEqual(self.actions, [])

    def test_update_while_initializing_requires_a_new_attempt(self):
        prior = self.prepare()
        next_release = replace(self.base, version="1.3.0", bundle=fingerprint(b"upgrade"))
        # Open the second host connection inside the same worker as its observer.
        path = self.store.db.execute("PRAGMA database_list").fetchone()[2]
        def changed():
            host = Ledger(path, "assistant")
            try:
                host.promote(next_release, lambda: next_release, set(ROUTES), compatible=True)
            finally:
                host.db.close()
            return Evidence(prior, REQUIRED)

        self.assertFalse(self.store.guard(prior, changed, self.effect))
        self.assertEqual(self.store.latest()[0]["decision"], "stale")
        self.assertEqual(self.actions, [])
        replacement = self.prepare(run=prior.run, attempt=2)
        self.assertTrue(self.store.guard(replacement, lambda: Evidence(replacement, REQUIRED), self.effect))
        self.assertEqual(self.actions, ["model", "workspace", "tool"])


unittest.main(argv=["admission"])
