"""Durable local quality queue and content cache. Camera originals are read-only."""
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import time
import uuid
from media_pipeline import RECIPE, process_bytes
from quality import MAX_BYTES

KINDS = {"quality", "metadata", "thumbnail", "duplicate"}


def private_directory(path):
    path = Path(path)
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    if os.name != "nt":
        # Owner-only directories require traversal permission. Group and other access stay denied.
        # nosemgrep: python.lang.security.audit.insecure-file-permissions.insecure-file-permissions
        os.chmod(path, 0o700)
    return path


def identity(value):
    parsed = uuid.UUID(str(value))
    if parsed.version != 4:
        raise ValueError("Use canonical UUIDv4 identifiers")
    return str(parsed)


def fingerprint(path):
    value = path.stat()
    return value.st_size, value.st_mtime_ns, value.st_ino


def file_hash(path):
    value = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(256 * 1024), b""):
            value.update(chunk)
    return value.hexdigest()


def bands(dhash):
    return [dhash[:3], dhash[3:6], dhash[6:9], dhash[9:12], dhash[12:14], dhash[14:16]]


class LocalQueue:
    def __init__(self, database, root, previews):
        self.root = Path(root).resolve(strict=True)
        self.database = Path(database).resolve()
        self.previews = Path(previews).resolve()
        if not self.root.is_dir() or self.root == Path(self.root.anchor):
            raise ValueError("Choose one explicit event directory")
        if self.database.is_relative_to(self.root) or self.previews.is_relative_to(self.root):
            raise ValueError("Queue and generated previews must be outside the originals")
        private_directory(self.database.parent)
        private_directory(self.previews)
        self.database.touch(mode=0o600, exist_ok=True)
        if os.name != "nt":
            os.chmod(self.database, 0o600)
        with self.connect() as db:
            db.executescript("""
                pragma journal_mode=WAL;
                create table if not exists local_sources(relative_path text primary key,bytes integer not null,mtime_ns integer not null,inode integer not null,source_hash text not null);
                create index if not exists local_sources_hash on local_sources(source_hash);
                create table if not exists local_assets(event_id text not null,asset_id text not null,source_hash text not null,bytes integer not null,relative_path text not null,primary key(event_id,asset_id));
                create index if not exists local_assets_hash on local_assets(event_id,source_hash);
                create table if not exists local_jobs(id text primary key,event_id text not null,asset_id text not null,kind text not null,recipe text not null,state text not null,attempts integer not null default 0,max_attempts integer not null default 3,available_at real not null,lease_token text,lease_until real,result text,error_code text,updated_at real not null,unique(event_id,asset_id,kind,recipe),foreign key(event_id,asset_id) references local_assets(event_id,asset_id));
                create index if not exists local_jobs_claim on local_jobs(state,available_at,id);
                create table if not exists media_cache(source_hash text not null,recipe text not null,result text not null,preview_path text not null,primary key(source_hash,recipe));
                create table if not exists perceptual_bands(recipe text not null,band integer not null,band_key text not null,source_hash text not null,dhash text not null,primary key(recipe,band,band_key,source_hash));
            """)

    def connect(self):
        db = sqlite3.connect(self.database, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("pragma foreign_keys=on")
        return closing(db)

    def source(self, relative_path):
        relative = Path(relative_path)
        if relative.is_absolute() or ".." in relative.parts:
            raise ValueError("Original path must remain within the selected event")
        path = self.root
        for part in relative.parts:
            path = path / part
            if path.is_symlink() or (hasattr(path, "is_junction") and path.is_junction()):
                raise ValueError("Linked originals are unsupported")
        resolved = path.resolve(strict=True)
        if not resolved.is_relative_to(self.root) or not resolved.is_file():
            raise ValueError("Original path escaped the event folder")
        return resolved

    def index_folder(self):
        stats = {"files": 0, "hashed": 0, "fingerprintHits": 0, "bytesHashed": 0}
        seen = set()
        with self.connect() as db, db:
            for directory, directories, filenames in os.walk(self.root, followlinks=False):
                directories[:] = [name for name in directories if not (Path(directory) / name).is_symlink() and not (hasattr(Path(directory) / name, "is_junction") and (Path(directory) / name).is_junction())]
                for filename in filenames:
                    path = Path(directory) / filename
                    if path.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp") or path.is_symlink():
                        continue
                    relative = str(path.relative_to(self.root))
                    path = self.source(relative)
                    before = fingerprint(path)
                    if not 0 < before[0] <= MAX_BYTES:
                        continue
                    stats["files"] += 1
                    seen.add(relative)
                    old = db.execute("select * from local_sources where relative_path=?", (relative,)).fetchone()
                    if old and (old["bytes"], old["mtime_ns"], old["inode"]) == before:
                        stats["fingerprintHits"] += 1
                        continue
                    digest = file_hash(path)
                    if fingerprint(path) != before:
                        raise ValueError("Original changed during inventory")
                    db.execute("insert into local_sources values(?,?,?,?,?) on conflict(relative_path) do update set bytes=excluded.bytes,mtime_ns=excluded.mtime_ns,inode=excluded.inode,source_hash=excluded.source_hash", (relative, *before, digest))
                    stats["hashed"] += 1
                    stats["bytesHashed"] += before[0]
            for row in db.execute("select relative_path from local_sources").fetchall():
                if row[0] not in seen:
                    db.execute("delete from local_sources where relative_path=?", (row[0],))
        return stats

    def path_for_hash(self, digest):
        with self.connect() as db:
            rows = db.execute("select relative_path from local_sources where source_hash=? order by relative_path", (digest,)).fetchall()
        for row in rows:
            path = self.source(row[0])
            if file_hash(path) == digest:
                return row[0]
        return None

    def result_for(self, event_id, asset_id, kind="quality"):
        with self.connect() as db:
            row = db.execute("select * from local_jobs where event_id=? and asset_id=? and kind=? and recipe=?", (event_id, asset_id, kind, RECIPE)).fetchone()
            return dict(row) if row else None

    def enqueue(self, event_id, assets, kind="quality", recipe=RECIPE):
        event_id = identity(event_id)
        if kind not in KINDS or recipe != RECIPE:
            raise ValueError("Only permitted ordinary processing is available")
        queued = 0
        now = time.time()
        with self.connect() as db, db:
            for asset in assets:
                asset_id = identity(asset["id"])
                digest = asset["sha256"]
                if len(digest) != 64 or any(char not in "0123456789abcdef" for char in digest) or type(asset["bytes"]) is not int or not 0 < asset["bytes"] <= MAX_BYTES:
                    raise ValueError("Invalid immutable original identity")
                path = self.source(asset["path"])
                relative = str(path.relative_to(self.root))
                old = db.execute("select * from local_assets where event_id=? and asset_id=?", (event_id, asset_id)).fetchone()
                if old and (old["source_hash"], old["bytes"], old["relative_path"]) != (digest, asset["bytes"], relative):
                    raise ValueError("Original identity cannot change")
                db.execute("insert or ignore into local_assets values(?,?,?,?,?)", (event_id, asset_id, digest, asset["bytes"], relative))
                job_id = str(uuid.uuid5(uuid.NAMESPACE_URL, "/".join((event_id, asset_id, kind, recipe))))
                queued += db.execute("insert or ignore into local_jobs(id,event_id,asset_id,kind,recipe,state,available_at,updated_at) values(?,?,?,?,?,'queued',?,?)", (job_id, event_id, asset_id, kind, recipe, now, now)).rowcount
        return queued

    def claim(self, seconds=90, now=None, job_id=None):
        if not 30 <= seconds <= 300:
            raise ValueError("Use a 30–300 second lease")
        now = time.time() if now is None else now
        with self.connect() as db, db:
            db.execute("begin immediate")
            db.execute("update local_jobs set state='failed',lease_token=null,lease_until=null,error_code='attempt_limit',updated_at=? where state='running' and lease_until<=? and attempts>=max_attempts", (now, now))
            sql = "select * from local_jobs where attempts<max_attempts and ((state='queued' and available_at<=?) or (state='running' and lease_until<=?))"
            parameters = [now, now]
            if job_id:
                sql += " and id=?"
                parameters.append(job_id)
            row = db.execute(sql + " order by available_at,id limit 1", parameters).fetchone()
            if row is None:
                return None
            token = str(uuid.uuid4())
            db.execute("update local_jobs set state='running',attempts=attempts+1,lease_token=?,lease_until=?,updated_at=? where id=?", (token, now + seconds, now, row["id"]))
            return dict(db.execute("select * from local_jobs where id=?", (row["id"],)).fetchone())

    def claim_job(self, job_id, seconds=60, now=None):
        return self.claim(seconds=seconds, now=now, job_id=job_id)

    def retry_failed(self, job_id):
        """Reset terminal local work after a newly authorized remote claim."""
        now = time.time()
        with self.connect() as db, db:
            return db.execute("update local_jobs set state='queued',attempts=0,available_at=?,error_code=null,updated_at=? where id=? and state='failed'", (now, now, job_id)).rowcount == 1

    def heartbeat(self, job_id, token, seconds=90, now=None):
        if not 30 <= seconds <= 300:
            raise ValueError("Use a 30–300 second lease")
        now = time.time() if now is None else now
        with self.connect() as db, db:
            return db.execute("update local_jobs set lease_until=?,updated_at=? where id=? and state='running' and lease_token=? and lease_until>?", (now + seconds, now, job_id, token, now)).rowcount == 1

    def finish(self, job_id, token, result=None, error_code=None, now=None):
        now = time.time() if now is None else now
        if error_code not in (None, "decode_failed", "source_changed", "transient", "unsupported"):
            raise ValueError("Use a controlled failure code")
        encoded = json.dumps(result, allow_nan=False, separators=(",", ":")) if result is not None else None
        if encoded and len(encoded.encode()) > 32768:
            raise ValueError("Analysis result is too large")
        with self.connect() as db, db:
            db.execute("begin immediate")
            row = db.execute("select attempts,max_attempts from local_jobs where id=? and state='running' and lease_token=? and lease_until>?", (job_id, token, now)).fetchone()
            if row is None:
                return False
            state = "done" if result is not None else "failed" if row["attempts"] >= row["max_attempts"] or error_code in ("source_changed", "unsupported") else "queued"
            db.execute("update local_jobs set state=?,result=?,error_code=?,lease_token=null,lease_until=null,available_at=?,updated_at=? where id=?", (state, encoded, error_code, now + min(300, 15 * row["attempts"]), now, job_id))
            return True

    def process(self, job):
        with self.connect() as db:
            asset = db.execute("select * from local_assets where event_id=? and asset_id=?", (job["event_id"], job["asset_id"])).fetchone()
        if asset is None:
            raise ValueError("Queued original is missing")
        path = self.source(asset["relative_path"])
        before = fingerprint(path)
        if before[0] != asset["bytes"]:
            raise ValueError("Original size changed")
        digest = asset["source_hash"]
        with self.connect() as db:
            cached = db.execute("select * from media_cache where source_hash=? and recipe=?", (digest, job["recipe"])).fetchone()
        hit = False
        if cached:
            if file_hash(path) != digest:
                raise ValueError("Original checksum changed")
            preview = Path(cached["preview_path"])
            result = json.loads(cached["result"])
            hit = preview.is_relative_to(self.previews) and preview.is_file() and not preview.is_symlink() and file_hash(preview) == result["preview"]["sha256"]
        if not hit:
            with path.open("rb") as source:
                data = source.read(MAX_BYTES + 1)
            preview = self.previews / (digest + "-" + uuid.uuid4().hex + ".jpg")
            result = process_bytes(data, preview, expected_sha256=digest)
            if fingerprint(path) != before:
                preview.unlink(missing_ok=True)
                raise ValueError("Original changed during processing")
            with self.connect() as db, db:
                db.execute("insert into media_cache values(?,?,?,?) on conflict(source_hash,recipe) do update set result=excluded.result,preview_path=excluded.preview_path", (digest, job["recipe"], json.dumps(result, allow_nan=False), str(preview)))
                for band, key in enumerate(bands(result["metrics"]["dhash"])):
                    db.execute("insert or ignore into perceptual_bands values(?,?,?,?,?)", (job["recipe"], band, key, digest, result["metrics"]["dhash"]))
        if fingerprint(path) != before:
            raise ValueError("Original changed during processing")
        return {**result, "eventId": job["event_id"], "assetId": job["asset_id"]}, {"cacheHit": hit, "previewPath": str(preview)}

    def duplicate_candidates(self, event_id, digest, dhash, limit=20):
        if not 1 <= limit <= 20 or len(dhash) != 16:
            raise ValueError("Choose at most 20 review candidates")
        found = {}
        truncated = False
        with self.connect() as db:
            for band, key in enumerate(bands(dhash)):
                rows = db.execute("select distinct p.source_hash,p.dhash from perceptual_bands p join local_assets a on a.source_hash=p.source_hash where a.event_id=? and p.recipe=? and p.band=? and p.band_key=? and p.source_hash<>? order by p.source_hash limit 257", (event_id, RECIPE, band, key, digest)).fetchall()
                truncated = truncated or len(rows) > 256
                for row in rows[:256]:
                    distance = (int(dhash, 16) ^ int(row["dhash"], 16)).bit_count()
                    if distance <= 5:
                        found[row["source_hash"]] = {"sha256": row["source_hash"], "distance": distance}
        candidates = sorted(found.values(), key=lambda item: (item["distance"], item["sha256"]))
        return {"method": "dhash-hamming-review-only-v1", "candidates": candidates[:limit], "truncated": truncated or len(candidates) > limit}

    def counts(self):
        with self.connect() as db:
            return {row["state"]: row["n"] for row in db.execute("select state,count(*) n from local_jobs group by state")}
