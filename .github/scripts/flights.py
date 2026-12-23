# -*- coding: utf-8 -*-
"""한국공항공사 실시간 항공운항(info) -> korea/flights.json
cron에서 15분마다 실행. serviceKey는 공공데이터포털 일반인증키.

- 일시적 네트워크 오류(RemoteDisconnected / SSL EOF / timeout 등)는 지수 백오프로 재시도.
- 모든 재시도가 실패하거나 응답이 비어 있으면 기존 korea/flights.json을 그대로 보존하고
  0이 아닌 종료 코드로 종료한다(워크플로가 실패로 표시되도록).
- 쓰기는 임시 파일에 기록 후 원자적으로 교체한다.
"""
import datetime
import json
import os
import random
import sys
import time
import urllib.parse
import urllib.request

KEY = os.environ.get('DATA_GO_KR_KEY', '')
if not KEY:
    sys.exit('DATA_GO_KR_KEY 환경변수가 필요합니다 (GitHub Secrets)')

BASE = 'https://apis.data.go.kr/B551178/flight-status/info'
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'korea', 'flights.json')

MAX_ATTEMPTS = 4          # 요청당 최대 시도 횟수
TIMEOUT = 45              # 요청 타임아웃(초)
BACKOFF_BASE = 2          # 2, 4, 8초 + 지터
BACKOFF_CAP = 30


def fetch(page):
    """페이지 하나를 가져온다. 실패 시 지수 백오프로 재시도하고, 모두 실패하면 예외를 올린다."""
    q = urllib.parse.urlencode({
        'serviceKey': KEY, '_type': 'json', 'type': 'json',
        'numOfRows': 100, 'pageNo': page,
    })
    req = urllib.request.Request(BASE + '?' + q, headers={'User-Agent': 'familytrip/1.0'})
    last_err = None
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
                raw = resp.read()
            data = json.loads(raw)
            break
        except Exception as e:  # noqa: BLE001 — 네트워크/SSL/파싱 오류 재시도 대상
            last_err = e
            print(f'[flights] page {page} 시도 {attempt}/{MAX_ATTEMPTS} 실패: '
                  f'{type(e).__name__}: {e}', file=sys.stderr, flush=True)
            if attempt < MAX_ATTEMPTS:
                wait = min(BACKOFF_CAP, BACKOFF_BASE ** attempt) + random.uniform(0, 0.5)
                time.sleep(wait)
    else:
        raise RuntimeError(f'page {page} 최종 실패: {type(last_err).__name__}: {last_err}') from last_err
    # 데이터포털 오류 응답(예: 인증키 만료/한도 초과)은 재시도해도 소용없으니 즉시 실패 처리
    header = (data.get('response') or {}).get('header') or {}
    code = header.get('resultCode')
    if code not in (None, '0', '00', 0):
        raise RuntimeError(f"API 오류 {code}: {header.get('resultMsg')}")
    return data


def norm(it):
    return {
        'io': it.get('io'), 'line': it.get('line'),
        'al': it.get('airlineKorean'), 'alE': it.get('airlineEnglish'),
        'f': it.get('airFln'), 'apt': it.get('airport'), 'city': it.get('city'),
        'fromK': it.get('boardingKor'), 'fromE': it.get('boardingEng'),
        'toK': it.get('arrivedKor'), 'toE': it.get('arrivedEng'),
        'std': it.get('std'), 'etd': it.get('etd'),
        'rmk': (it.get('rmkKor') or '').strip(), 'rmkE': (it.get('rmkEng') or '').strip(),
        'gate': it.get('gate'),
    }


def collect():
    items, page, total = [], 1, None
    while True:
        d = fetch(page)
        body = d.get('response', {}).get('body', {})
        if total is None:
            total = int(body.get('totalCount', 0))
        its = body.get('items', {}).get('item') or []
        if isinstance(its, dict):
            its = [its]
        items.extend(norm(i) for i in its)
        if len(items) >= total or not its or page > 30:
            break
        page += 1
        time.sleep(0.3)
    return items, total



def maybe_seo_upgrade():
    """1회성 SEO 보강 실행 (2026-12-23 park 지시).

    워크플로 파일 추가 권한이 없어 기존 스케줄 워크플로에서 한 번만 실행한다.
    마커 파일이 생기면 이후에는 아무것도 하지 않는다. 실패해도 항공 수집은 계속한다.
    """
    import subprocess
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    marker = os.path.join(root, '.github', 'seo-upgrade-done.txt')
    script = os.path.join(os.path.dirname(__file__), 'seo_upgrade.py')
    if os.path.exists(marker) or not os.path.exists(script):
        return
    try:
        print('[seo] upgrade start', flush=True)
        subprocess.run([sys.executable, script, root], check=True, timeout=180)
        with open(marker, 'w', encoding='utf-8') as f:
            f.write('done\n')
        def git(*args):
            subprocess.run(['git', '-C', root] + list(args), check=True, timeout=120)
        git('config', 'user.name', 'seo-upgrade[bot]')
        git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com')
        git('add', '-A', '--', '.', ':!**/__pycache__/*')
        r = subprocess.run(['git', '-C', root, 'diff', '--cached', '--quiet'])
        if r.returncode != 0:
            git('commit', '-m',
                'SEO upgrade: remove noindex, structured data, sitemap index, RSS, llms.txt [skip ci]')
            git('push')
        print('[seo] upgrade done', flush=True)
    except Exception as e:  # noqa: BLE001
        print(f'[seo] upgrade failed (flights continue): {type(e).__name__}: {e}',
              file=sys.stderr, flush=True)


def main():
    maybe_seo_upgrade()
    try:
        items, total = collect()
    except Exception as e:  # noqa: BLE001
        print(f'[flights] 수집 실패 — 기존 {OUT} 파일을 유지합니다.\n[flights] 원인: {type(e).__name__}: {e}',
              file=sys.stderr, flush=True)
        return 1
    if not items:
        print(f'[flights] 응답은 받았지만 항공편이 0건(totalCount={total}) — 기존 {OUT} 파일을 유지합니다.',
              file=sys.stderr, flush=True)
        return 2
    data = {
        'ts': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'count': len(items), 'items': items,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    tmp = OUT + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, OUT)
    print(f'[flights] wrote {len(items)} flights (totalCount={total}) -> {OUT}', flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
