"""Concurrent PostgreSQL quota regression for a disposable CI database only."""

from concurrent.futures import ThreadPoolExecutor
import json
import subprocess
import uuid


def sql(query):
    return subprocess.run(
        ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", query],
        text=True,
        capture_output=True,
        check=True,
        timeout=30,
    ).stdout.strip()


def main():
    tenant = str(uuid.uuid4())
    requests = [str(uuid.uuid4()) for _ in range(20)]
    sql(
        f"insert into public.photographer_tenants(id,name,quota_bytes) values('{tenant}','Disposable concurrency fixture',1000)"
    )

    def reserve(identifier):
        return (
            sql(
                f"set role service_role;select public.tenant_reserve_bytes_v3('{tenant}','{identifier}',100,now()+interval '1 hour')"
            )
            == "t"
        )

    with ThreadPoolExecutor(max_workers=20) as pool:
        accepted = list(pool.map(reserve, requests))
    assert sum(accepted) == 10, accepted
    admitted = [
        identifier for identifier, success in zip(requests, accepted) if success
    ]

    def commit(identifier):
        return (
            sql(
                f"set role service_role;select public.tenant_finish_reservation_v3('{tenant}','{identifier}',true)"
            )
            == "t"
        )

    with ThreadPoolExecutor(max_workers=20) as pool:
        assert all(pool.map(commit, admitted + admitted))
    result = json.loads(
        sql(
            f"select json_build_object('committed',committed_bytes,'reserved',reserved_bytes,'quota',quota_bytes) from public.photographer_tenants where id='{tenant}'"
        )
    )
    assert result == {"committed": 1000, "reserved": 0, "quota": 1000}, result
    print(
        json.dumps(
            {
                "classification": "REAL_DISPOSABLE_POSTGRES_CONCURRENCY",
                "reservation_workers": 20,
                "accepted": 10,
                "duplicate_commits": 10,
                "quota": result,
            }
        )
    )


if __name__ == "__main__":
    main()
