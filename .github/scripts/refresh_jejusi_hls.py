# -*- coding: utf-8 -*-
"""제주시 월파 CCTV HLS URL(uid 토큰) 갱신 → live/kr-cams.json.

jejusi.go.kr WAF가 Cloudflare Workers를 차단해 /jejusi 프록시 엔드포인트가
죽어 있으므로, 로컬(또는 비차단 IP)에서 CSRF 세션을 만들어 hlsUrl을 받아
kr-cams.json의 embed='hlsnap' + hls 필드에 기록한다.
uid 토큰은 수 시간 유효 — Task Scheduler로 2시간마다 실행 권장.
"""
import io, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KRCAMS = os.path.join(ROOT, 'live', 'kr-cams.json')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cctv_snap import jejusi_session, jejusi_hls_url  # noqa: E402


def main():
    cams = json.load(io.open(KRCAMS, encoding='utf-8'))
    targets = [c for c in cams if c.get('src') == 'jejusi-wave']
    if not targets:
        print('no jejusi-wave cams')
        return
    sess = jejusi_session()
    if not sess or not sess[0]:
        print('jejusi session failed (csrf)')
        sys.exit(2)
    op, _ = sess
    ok = fail = 0
    for c in targets:
        try:
            url = jejusi_hls_url(c['sid'], sess)
        except Exception as e:
            url = None
            print(f"  {c['id']}: err {e}")
        if url and '.m3u8' in url:
            if c.get('hls') != url:
                c['hls'] = url
                c['embed'] = 'hlsnap'
            ok += 1
        else:
            fail += 1
            print(f"  {c['id']}: no hlsUrl")
    json.dump(cams, io.open(KRCAMS, 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    print(f'jejusi-wave hls: {ok} ok, {fail} fail')


if __name__ == '__main__':
    main()
