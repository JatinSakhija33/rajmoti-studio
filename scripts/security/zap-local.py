#!/usr/bin/env python3
"""Bounded active and passive ZAP scan of the synthetic loopback fixture only."""
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request

root = Path(__file__).resolve().parents[2]
report = Path(os.environ.get('SECURITY_REPORT_DIR', root / 'security-results')).resolve()
report.mkdir(parents=True, exist_ok=True)
zap_home = Path(os.environ.get('ZAP_HOME', root / '.security-tools/ZAP_2.17.1'))
target = 'http://127.0.0.1:8789'
api = 'http://127.0.0.1:8091'
key = secrets.token_hex(24)
# The target is intentionally fixed. This script never accepts a production URL.
def call(component, category, action, **params):
    query = urllib.parse.urlencode({'apikey':key, **params})
    with urllib.request.urlopen(f'{api}/JSON/{component}/{category}/{action}/?{query}', timeout=30) as response:
        return json.load(response)
def wait_scan(component, scan):
    deadline = time.monotonic() + 240
    while int(call(component,'view','status',scanId=scan)['status']) < 100:
        if time.monotonic() > deadline:
            raise RuntimeError('Local ZAP scan exceeded its budget')
        time.sleep(2)
with tempfile.TemporaryDirectory(prefix='rajmoti-zap-') as directory, \
     open(report / 'zap-daemon.log','w') as zap_log, open(report / 'zap-fixture.log','w') as fixture_log:
    server = subprocess.Popen(['node','--import','./tests/json-imports.mjs','tests/helpers/security-server.mjs'],cwd=root,stdout=fixture_log,stderr=subprocess.STDOUT)
    zap = subprocess.Popen(['java','-Xmx512m','-jar',str(zap_home/'zap-2.17.1.jar'),'-daemon','-host','127.0.0.1','-port','8091','-dir',directory,'-config',f'api.key={key}','-config','autoupdate.checkOnStart=false','-config','autoupdate.downloadNewRelease=false'],cwd=zap_home,stdout=zap_log,stderr=subprocess.STDOUT)
    try:
        for _ in range(90):
            try:
                urllib.request.urlopen(target, timeout=2).close()
                call('core','view','version')
                break
            except Exception:
                if server.poll() is not None or zap.poll() is not None:
                    raise RuntimeError('Local fixture or ZAP failed to start')
                time.sleep(1)
        else:
            raise RuntimeError('Local scan startup timed out')
        context = call('context','action','newContext',contextName='synthetic-loopback')['contextId']
        call('context','action','includeInContext',contextName='synthetic-loopback',regex=r'http://127\.0\.0\.1:8789/.*')
        call('spider','action','setOptionMaxDuration',Integer=1)
        call('ascan','action','setOptionMaxScanDurationInMins',Integer=2)
        call('ascan','action','setOptionMaxRuleDurationInMins',Integer=1)
        for path in ['/', '/gifts', '/portfolios', '/auth', '/admin', '/api/gifts/config', '/api/owner/orders']:
            call('core','action','accessUrl',url=target+path,followRedirects=False)
        scan = call('spider','action','scan',url=target+'/',contextName='synthetic-loopback',subtreeOnly=True)['scan']
        wait_scan('spider',scan)
        scan = call('ascan','action','scan',url=target+'/api/',recurse=True,inScopeOnly=True,contextId=context)['scan']
        wait_scan('ascan',scan)
        for _ in range(60):
            if int(call('pscan','view','recordsToScan')['recordsToScan']) == 0: break
            time.sleep(1)
        alerts = call('core','view','alerts',baseurl=target)['alerts']
        (report/'zap.json').write_text(json.dumps({'target':target,'activeScan':True,'alerts':alerts},indent=2))
        high = [a for a in alerts if int(a.get('riskcode',0)) >= 3]
        print(json.dumps({'alerts':len(alerts),'high':len(high),'target':target}))
        if high: raise SystemExit(1)
    finally:
        for process in [zap,server]:
            process.terminate()
            try: process.wait(timeout=15)
            except subprocess.TimeoutExpired: process.kill(); process.wait()
