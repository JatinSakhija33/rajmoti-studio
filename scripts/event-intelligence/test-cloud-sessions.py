"""Real concurrent database clients and accelerated session aging in disposable CI."""
from concurrent.futures import ThreadPoolExecutor
import os
import subprocess
from uuid import uuid4


def sql(statement):
    return subprocess.check_output(
        ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-c", statement],
        text=True, timeout=30,
    ).strip()


def main():
    if os.getenv("EVENT_TEST_DATABASE_DISPOSABLE") != "1" or os.getenv("PGHOST") not in ("127.0.0.1", "localhost"):
        raise SystemExit("Requires disposable loopback PostgreSQL")
    owner, other, event = uuid4(), uuid4(), uuid4()
    sql(f"""
        insert into auth.users(id,email,email_confirmed_at) values
          ('{other}','jatinsakhija@gmail.com',now()), ('{owner}','rajmotistudio@gmail.com',now());
        insert into public.user_roles(user_id,role) values ('{other}','admin'), ('{owner}','admin');
        insert into public.event_projects(id,name) values ('{event}','Session concurrency');
        insert into public.event_delivery_audit(event_id,actor_id,action)
          values ('{event}','{owner}','create_project');
    """)
    session = f"public.event_cloud_session_v1('{event}',repeat('e',64))->>'id'"

    def connect(_):
        # Keep each transaction open long enough for the other clients to race.
        return sql(f"set role service_role; select {session}; select pg_sleep(0.15)")

    with ThreadPoolExecutor(max_workers=12) as clients:
        ids = set(clients.map(connect, range(12)))
        assert len(ids) == 1 and "" not in ids, ids
        worker = ids.pop()
        row = f"public.event_worker_sessions where id='{worker}'"
        assert sql(f"select owner_id from {row}") == str(owner)
        sql(f"update public.event_worker_sessions set expires_at=now()-interval '1 second' where id='{worker}'")
        assert set(clients.map(connect, range(12))) == {worker}
        # Advance session age by four hours without changing the server clock.
        for _ in range(24):
            sql(f"update public.event_worker_sessions set expires_at=expires_at-interval '10 minutes' where id='{worker}'")
            assert sql(f"set role service_role; select {session}") == worker
            assert sql(f"select public.event_worker_scope_v1('{event}','{worker}')") == "t"
        sql(f"update public.event_worker_sessions set revoked_at=now() where id='{worker}'")
        assert set(clients.map(connect, range(12))) == {""}
        sql(f"delete from public.user_roles where user_id='{owner}' and role='admin'")
        assert sql(f"set role service_role; select public.event_cloud_session_v1('{event}',repeat('f',64))") == ""
    print("Cloud session creation, renewal and revocation passed with 12 clients and 4 simulated hours")


if __name__ == "__main__":
    main()
