"""List only visible models returned for the signed-in Hermes Codex account."""
import json
import sys

sys.path.insert(0, sys.argv[1])


def catalog():
    from hermes_cli.auth import (
        _codex_access_token_is_expiring,
        resolve_codex_runtime_credentials,
    )
    from hermes_cli.auth_codex import DEFAULT_CODEX_BASE_URL
    from hermes_cli.codex_models import _ranked_slugs
    from agent.model_metadata import _codex_catalog_probe_allowed, fetch_codex_catalog_entries
    from agent.codex_headers import codex_account_headers
    import httpx

    try:
        route = resolve_codex_runtime_credentials(read_only=True)
    except Exception:
        return "signin", []
    token = route.get("api_key")
    if not token or _codex_access_token_is_expiring(token, 0):
        return "signin", []
    base = route.get("base_url")
    if base != DEFAULT_CODEX_BASE_URL or not _codex_catalog_probe_allowed(token, base):
        return "custom", []
    headers = {"Authorization": f"Bearer {token}", **codex_account_headers(token)}
    with httpx.Client(timeout=6, follow_redirects=False, trust_env=False) as client:
        rows, status = fetch_codex_catalog_entries(
            lambda url: client.get(url, headers=headers), base_url=base
        )
    if status == 401:
        return "signin", []
    if status == 403:
        return "denied", []
    names = _ranked_slugs(rows)
    return ("ready", names) if status == 200 and names else ("unavailable", [])


try:
    state, models = catalog()
except Exception:
    state, models = "unavailable", []
print(json.dumps(dict(state=state, models=models)))
