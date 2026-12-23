#!/usr/bin/env python3
"""familytrip SEO/AEO/GEO/NEO/AI 인용 보강 변환 스크립트.

- 핵심 콘텐츠 페이지의 noindex를 해제한다(리다이렉트·얇은 페이지는 유지).
- 제목/설명/H1/hreflang/구조화 데이터/AEO 핵심 요약을 보강한다.
- sitemap index(유형별 분리, lastmod 포함), rss.xml, llms.txt, robots.txt를 생성한다.
기존 본문 사실은 바꾸지 않으며, 없는 정보(문의 이메일 등)는 만들지 않는다.
"""
import html
import json
import os
import re
import subprocess
import sys
from datetime import date, datetime, timezone, timedelta
from email.utils import format_datetime
from pathlib import Path
from urllib.parse import quote

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
BASE = "https://jaehoonlee80-art.github.io/familytrip"
SITE_KO = "온 가족 여행 연구소"
SITE_EN = "FamilyTrip"
TODAY = (datetime.now(timezone.utc) + timedelta(hours=9)).date().isoformat()

GENERIC_DESC = {
    "아이와 함께 가도 후회 없는 여행, 직접 다녀온 가족여행 가이드",
    "FamilyTrip — Korea & world travel guides, live cameras and price tools",
}

# 핵심 페이지: 제목/설명/H1/FAQ를 사실 범위 안에서 직접 지정
CORE = {
    "index.html": {
        "h1": "아이와 함께 가도 후회 없는 여행, 직접 다녀온 가족여행 가이드",
        "faq": [
            ("온 가족 여행 연구소는 어떤 사이트인가요?",
             "가족 단위 여행자를 위한 무료 여행 정보 사이트로, 가족여행 가이드·코스별 일정·준비물 체크리스트·실시간 카메라와 날씨를 제공합니다."),
            ("회원가입이 필요한가요?",
             "아니요. 회원가입 없이 모든 콘텐츠를 무료로 이용할 수 있습니다."),
            ("실시간 카메라는 어디서 볼 수 있나요?",
             "실시간 카메라 페이지에서 국립공원·연안·지자체 등 공공기관 CCTV를 지도에서 탐색할 수 있습니다."),
        ],
    },
    "live.html": {
        "title": "실시간 카메라 | 전국 CCTV·날씨 한눈에 보기 - 온 가족 여행 연구소",
        "desc": "전국 공공기관 CCTV와 날씨를 한곳에서 확인하는 실시간 카메라 페이지입니다. 제주·서울·부산 등 주요 여행지의 현재 현장 상황을 출발 전에 확인할 수 있습니다.",
        "h1": "실시간 카메라 — 전국 CCTV와 날씨",
        "faq": [
            ("실시간 카메라에서는 무엇을 확인할 수 있나요?",
             "공공기관 CCTV 영상과 지역 날씨를 확인할 수 있어, 출발 전에 여행지의 현재 현장 상황을 파악할 수 있습니다."),
            ("카메라 영상이 안 나올 때는 어떻게 하나요?",
             "운영 기관 사정으로 송출이 중단될 수 있습니다. 그 경우 스냅샷 이미지나 다른 지점 카메라로 대체해 확인하세요."),
        ],
    },
    "about.html": {
        "title": "서비스 소개 | 온 가족 여행 연구소가 하는 일과 운영 방식",
        "desc": "온 가족 여행 연구소(FamilyTrip)가 제공하는 한국 여행 실데이터, 실시간 카메라, 세계 도시 가이드와 운영 원칙을 소개합니다.",
        "h1": "서비스 소개 — 온 가족 여행 연구소",
        "faq": [
            ("온 가족 여행 연구소는 어떤 정보를 제공하나요?",
             "한국관광공사 TourAPI 기반 관광지·맛집·전통시장·축제 정보, 공공기관 실시간 카메라, 세계 도시 가이드와 여행 도구를 제공합니다."),
            ("정보의 출처는 어디인가요?",
             "모든 데이터의 출처 기관을 각 페이지에 명시하며, 자세한 내용은 출처 및 이용 안내 페이지에서 확인할 수 있습니다."),
        ],
    },
    "privacy.html": {
        "title": "개인정보처리방침 | 온 가족 여행 연구소",
        "h1": "개인정보처리방침",
    },
    "terms.html": {
        "title": "이용약관 | 온 가족 여행 연구소",
        "h1": "이용약관",
    },
    "credits.html": {
        "title": "출처 및 이용 안내 | 온 가족 여행 연구소",
        "h1": "출처 및 이용 안내",
    },
    "cities.html": {
        "faq": [
            ("세계 도시 가이드는 무엇을 담고 있나요?",
             "도시별 명소·음식·교통·날씨·가족 팁을 정리한 가이드로, 아이와 함께 가는 가족여행 기준으로 구성했습니다."),
        ],
    },
    "korea.html": {
        "faq": [
            ("한국 여행 페이지에서는 무엇을 찾을 수 있나요?",
             "지역별 관광지·맛집·전통시장·축제 정보를 주소·전화·좌표와 주변 교통 정보까지 함께 확인할 수 있습니다."),
        ],
    },
    "checklists.html": {
        "faq": [
            ("준비물 체크리스트는 어떻게 활용하나요?",
             "연령별·상황별 체크리스트를 따라 짐을 싸면 빠뜨리는 물건을 줄일 수 있습니다. 기내 반입과 위탁 수하물 분리 포장 방법도 안내합니다."),
        ],
    },
    "itineraries.html": {
        "faq": [
            ("코스별 일정은 어떤 기준으로 짰나요?",
             "가족 단위 이동 동선을 기준으로, 렌터카·대중교통 이동 시간과 아이 동반 시 무리 없는 일정을 우선해 구성했습니다."),
        ],
    },
}

SEGMENT_KO = {
    "tripfinder": "여행 가이드", "itineraries": "코스별 일정", "checklists": "준비물",
    "cities": "세계 도시", "korea": "한국 여행", "live": "실시간 카메라",
    "places": "가볼만한 곳", "tools": "여행 도구", "pilgrimage": "순례길",
    "en": "English", "guides": "여행 가이드",
}
SEGMENT_EN = {
    "tripfinder": "Guides", "itineraries": "Itineraries", "checklists": "Checklists",
    "cities": "World Cities", "korea": "Korea Travel", "live": "Live Cameras",
    "places": "Places", "tools": "Tools", "pilgrimage": "Pilgrimage",
}


def clean(s):
    s = html.unescape(re.sub(r"<[^>]+>", " ", s or ""))
    s = s.replace("\ufffd", "")
    return re.sub(r"\s+", " ", s).strip()


def esc(s):
    return html.escape(s or "", quote=True)


def get_title(t):
    m = re.search(r"<title[^>]*>(.*?)</title>", t, re.I | re.S)
    return clean(m.group(1)) if m else ""


def get_meta(t, key, attr="name"):
    for pat in (
        rf'<meta[^>]+{attr}=["\']{re.escape(key)}["\'][^>]+content=["\'](.*?)["\']',
        rf'<meta[^>]+content=["\'](.*?)["\'][^>]+{attr}=["\']{re.escape(key)}["\']',
    ):
        m = re.search(pat, t, re.I | re.S)
        if m:
            return clean(m.group(1))
    return ""


def set_meta(t, key, value, attr="name"):
    tag = f'<meta {attr}="{key}" content="{esc(value)}">'
    pat = re.compile(rf'<meta[^>]+{attr}=["\']{re.escape(key)}["\'][^>]*>', re.I)
    if pat.search(t):
        return pat.sub(lambda _: tag, t, count=1)
    return t.replace("</head>", tag + "\n</head>", 1) if "</head>" in t else t


def get_h1(t):
    m = re.search(r"<h1[^>]*>(.*?)</h1>", t, re.I | re.S)
    return clean(m.group(1)) if m else ""


def visible_text(t):
    t = re.sub(r"<(script|style|head|header|footer|nav)[^>]*>.*?</\1>", " ", t, flags=re.I | re.S)
    return clean(t)


def derive_desc(t, title):
    for m in re.finditer(r"<(p|li)[^>]*>(.*?)</\1>", t, re.I | re.S):
        s = clean(m.group(2))
        if len(s) >= 45 and not any(k in s for k in ("제휴 링크", "쿠키", "페이지가 이동", "수수료가 발생")):
            return (s[:152] + "…") if len(s) > 155 else s
    core = re.split(r"\s*[|—-]\s*", title)[0]
    return f"{core} 정보를 온 가족 여행 연구소에서 확인하세요. 가족여행 기준으로 필요한 내용을 정리했습니다."


def page_url(rel):
    if rel == "index.html":
        return BASE + "/"
    return BASE + "/" + "/".join(quote(p) for p in rel.split("/"))


def counterpart(rel):
    """ko <-> en 대응 페이지가 실제로 있을 때만 경로 반환."""
    cands = []
    if rel == "index.html":
        cands = ["en/home.html", "en.html"]
    elif rel in ("en/home.html", "en.html"):
        cands = ["index.html"]
    elif rel.startswith("en/"):
        cands = [rel[3:]]
    else:
        cands = ["en/" + rel]
    for c in cands:
        if (ROOT / c).exists():
            return c
    return None


def git_lastmod():
    """git log 한 번으로 파일별 최신 커밋 날짜를 구한다."""
    out = {}
    try:
        r = subprocess.run(
            ["git", "-C", str(ROOT), "log", "--format=COMMIT %cs", "--name-only"],
            capture_output=True, text=True, timeout=120)
        cur = None
        for line in r.stdout.splitlines():
            if line.startswith("COMMIT "):
                cur = line[7:].strip()
            elif line.strip() and cur and line.strip() not in out:
                out[line.strip()] = cur
    except Exception:
        pass
    return out


def entity_type(rel):
    if rel == "index.html":
        return "WebPage"
    if re.search(r"(^|/)spot-[^/]+\.html$", rel) or "/place-" in rel:
        return "TouristAttraction"
    if rel in ("cities.html", "korea.html", "places.html", "live.html",
               "itineraries.html", "checklists.html", "en/cities.html",
               "en/korea.html", "en/places.html", "en/live.html"):
        return "CollectionPage"
    if rel.startswith(("tripfinder/", "itineraries/", "checklists/", "cities/",
                       "pilgrimage/", "korea/area-", "korea/festival")):
        return "Article"
    return "WebPage"


def breadcrumb(rel, title, lang):
    seg = SEGMENT_EN if lang == "en" else SEGMENT_KO
    home = "Home" if lang == "en" else "홈"
    items = [{"@type": "ListItem", "position": 1, "name": home,
              "item": BASE + ("/en/home.html" if lang == "en" else "/")}]
    parts = rel.split("/")
    if len(parts) > 1 and parts[0] in seg:
        items.append({"@type": "ListItem", "position": 2, "name": seg[parts[0]],
                      "item": BASE + "/" + parts[0] + ".html"
                      if (ROOT / (parts[0] + ".html")).exists() else page_url(rel)})
    if rel != "index.html":
        items.append({"@type": "ListItem", "position": len(items) + 1,
                      "name": re.split(r"\s*[|]\s*", title)[0], "item": page_url(rel)})
    return {"@type": "BreadcrumbList", "itemListElement": items}


def extract_faq(t):
    if "FAQPage" in t:
        return []
    pairs = []
    for m in re.finditer(r"<h[23][^>]*>([^<]*\?[^<]*)</h[23]>\s*<p[^>]*>(.*?)</p>", t, re.I | re.S):
        q, a = clean(m.group(1)), clean(m.group(2))
        if 5 < len(q) < 120 and len(a) >= 20:
            pairs.append((q, a[:500]))
        if len(pairs) >= 10:
            break
    return pairs if len(pairs) >= 2 else []


def transform(rel, t, lastmod):
    """(새 텍스트, 색인 여부, 메타 dict) 반환."""
    core = CORE.get(rel, {})
    lang = "en" if rel.startswith("en/") or rel == "en.html" else "ko"
    site = SITE_EN if lang == "en" else SITE_KO
    is_redirect = bool(re.search(r'http-equiv=["\']refresh', t, re.I))
    vis = visible_text(t)
    thin = is_redirect or len(vis) < 180 or rel == "404.html" \
        or "/admin/" in rel or "test" in Path(rel).stem.lower()
    if thin:
        return t, False, {}

    # 멱등성: 이전 변환 블록 제거
    t = re.sub(r"<!-- seo-upgrade:start -->.*?<!-- seo-upgrade:end -->\n?", "", t, flags=re.S)
    t = re.sub(r"\n<!-- aeo-summary:start -->.*?<!-- aeo-summary:end -->\n?", "", t, flags=re.S)
    t = re.sub(r"<!-- core-faq:start -->.*?<!-- core-faq:end -->\n?", "", t, flags=re.S)

    title = core.get("title") or get_title(t)
    h1 = core.get("h1") or get_h1(t)
    if not title:
        title = h1 or site
    if site not in title and "FamilyTrip" not in title and len(title) < 38:
        title = f"{title} | {site}"
    if not h1:
        h1 = re.split(r"\s*[|]\s*", title)[0]

    desc = core.get("desc") or get_meta(t, "description")
    if not desc or (desc in GENERIC_DESC and rel not in ("index.html", "en.html", "en/home.html")) \
            or len(desc) < 30:
        desc = derive_desc(t, title)

    # robots: noindex 해제
    t = re.sub(r'<meta[^>]+name=["\']robots["\'][^>]*>\n?', "", t, flags=re.I)
    t = t.replace("</head>",
                  '<meta name="robots" content="index,follow,max-image-preview:large,'
                  'max-snippet:-1,max-video-preview:-1">\n</head>', 1) \
        if "</head>" in t else t

    # title / description / OG / Twitter 동기화
    if re.search(r"<title[^>]*>.*?</title>", t, re.I | re.S):
        t = re.sub(r"<title[^>]*>.*?</title>", f"<title>{esc(title)}</title>", t, count=1, flags=re.I | re.S)
    else:
        t = t.replace("</head>", f"<title>{esc(title)}</title>\n</head>", 1)
    t = set_meta(t, "description", desc)
    t = set_meta(t, "og:title", title, "property")
    t = set_meta(t, "og:description", desc, "property")
    t = set_meta(t, "og:url", page_url(rel), "property")
    t = set_meta(t, "og:site_name", site, "property")
    t = set_meta(t, "twitter:title", title)
    t = set_meta(t, "twitter:description", desc)
    t = set_meta(t, "author", site)
    if not re.search(r'rel=["\']canonical["\']', t, re.I):
        t = t.replace("</head>", f'<link rel="canonical" href="{page_url(rel)}">\n</head>', 1)

    # RSS / hreflang
    extra = []
    if 'type="application/rss+xml"' not in t:
        extra.append(f'<link rel="alternate" type="application/rss+xml" '
                     f'title="{esc(site)} RSS" href="{BASE}/rss.xml">')
    cp = counterpart(rel)
    if cp and 'rel="alternate" hreflang' not in t and "hreflang=" not in t:
        ko_rel, en_rel = (cp, rel) if lang == "en" else (rel, cp)
        extra.append(f'<link rel="alternate" hreflang="ko" href="{page_url(ko_rel)}">')
        extra.append(f'<link rel="alternate" hreflang="en" href="{page_url(en_rel)}">')
        extra.append(f'<link rel="alternate" hreflang="x-default" href="{page_url(ko_rel)}">')
    if extra:
        t = t.replace("</head>", "\n".join(extra) + "\n</head>", 1)

    # H1 보강
    if not get_h1(t):
        h1_tag = f"<h1>{esc(h1)}</h1>\n"
        if re.search(r"<main[^>]*>", t, re.I):
            t = re.sub(r"(<main[^>]*>)", r"\1" + h1_tag, t, count=1, flags=re.I)
        elif "</header>" in t:
            t = t.replace("</header>", "</header>\n<main>" + h1_tag, 1)
        else:
            t = re.sub(r"(<body[^>]*>)", r"\1" + h1_tag, t, count=1, flags=re.I)

    # 상단 네비 전시·공연 링크 복원/유지 (2026-12-23 동시 작업 반영)
    if lang == "ko" and 'korea/exhibitions.html">전시·공연</a>' not in t:
        t = t.replace('/familytrip/korea.html">한국 여행</a>',
                      '/familytrip/korea.html">한국 여행</a>\n    '
                      '<a href="/familytrip/korea/exhibitions.html">전시·공연</a>', 1)

    # 이미지 alt / lazy 보강 (첫 이미지는 eager 유지)
    seen_img = [0]

    def fix_img(m):
        tag = m.group(0)
        seen_img[0] += 1
        if "alt=" not in tag:
            src = re.search(r'src=["\']([^"\']+)', tag)
            name = Path(src.group(1)).stem if src else ""
            alt = re.sub(r"[-_]+", " ", name).strip()
            if len(alt) < 3 or alt.isdigit():
                alt = re.split(r"\s*[|]\s*", title)[0]
            tag = tag[:-1] + f' alt="{esc(alt)}">'
        if seen_img[0] > 1 and "loading=" not in tag:
            tag = tag[:-1] + ' loading="lazy" decoding="async">'
        return tag

    t = re.sub(r"<img\b[^>]*>", fix_img, t, flags=re.I)

    # 날짜 추출 (본문 표기 우선, 없으면 git lastmod)
    mdate = re.search(r"(?:최종 업데이트|업데이트|수정일)[^\d]{0,10}(\d{4}-\d{2}-\d{2})", t)
    modified = mdate.group(1) if mdate else (lastmod or TODAY)

    # 구조화 데이터
    org = {"@type": "Organization", "@id": BASE + "/#organization",
           "name": SITE_KO, "alternateName": SITE_EN, "url": BASE + "/",
           "logo": BASE + "/assets/og-main.jpg",
           "description": "가족 단위 여행자를 위한 무료 여행 정보 사이트"}
    graph = []
    if rel == "index.html":
        graph.append(org)
        graph.append({"@type": "WebSite", "@id": BASE + "/#website",
                      "name": SITE_KO, "alternateName": SITE_EN, "url": BASE + "/",
                      "inLanguage": "ko-KR", "publisher": {"@id": BASE + "/#organization"}})
    etype = entity_type(rel)
    ent = {"@type": etype, "name": re.split(r"\s*[|]\s*", title)[0],
           "headline": re.split(r"\s*[|]\s*", title)[0],
           "description": desc, "url": page_url(rel),
           "inLanguage": "en-US" if lang == "en" else "ko-KR",
           "dateModified": modified,
           "author": {"@type": "Organization", "name": site, "url": BASE + "/"},
           "publisher": {"@type": "Organization", "name": site, "url": BASE + "/"}}
    og_img = get_meta(t, "og:image", "property")
    if og_img:
        ent["image"] = og_img
    if etype in ("WebPage", "CollectionPage"):
        ent.pop("headline", None)
        ent.pop("author", None)
    graph.append(ent)
    graph.append(breadcrumb(rel, title, lang))

    faq_pairs = core.get("faq") or extract_faq(t)
    if faq_pairs and "FAQPage" not in t:
        graph.append({"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q,
             "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq_pairs]})

    ld = json.dumps({"@context": "https://schema.org", "@graph": graph},
                    ensure_ascii=False, indent=1)
    block = ("<!-- seo-upgrade:start -->\n"
             f'<script type="application/ld+json">\n{ld}\n</script>\n'
             "<!-- seo-upgrade:end -->\n")
    t = t.replace("</head>", block + "</head>", 1) if "</head>" in t else block + t

    # AEO 핵심 요약 (콘텐츠 페이지)
    aeo_prefix = ("tripfinder/", "itineraries/", "checklists/", "cities/",
                  "pilgrimage/", "korea/", "tools/")
    if rel.startswith(aeo_prefix) or rel in CORE:
        summary = desc
        if summary.count(".") + summary.count("다.") < 2 and lang == "ko":
            summary += " 자세한 내용과 확인 방법은 아래 본문에서 확인할 수 있습니다."
        heading = "Key takeaways" if lang == "en" else "핵심 요약"
        sec = (f'<!-- aeo-summary:start -->\n<section class="aeo-summary">'
               f"<h2>{heading}</h2><p>{esc(summary)}</p></section>\n"
               "<!-- aeo-summary:end -->\n")
        t = re.sub(r"(</h1>)", r"\1\n" + sec.replace("\\", "\\\\"), t, count=1, flags=re.I)

    # 핵심 페이지 FAQ 본문 노출 (스키마와 일치)
    if core.get("faq"):
        items = "".join(f"<h3>{esc(q)}</h3><p>{esc(a)}</p>" for q, a in core["faq"])
        sec = ('<!-- core-faq:start -->\n<section class="faq"><h2>자주 묻는 질문</h2>'
               + items + "</section>\n<!-- core-faq:end -->\n")
        t = t.replace("</main>", sec + "</main>", 1) if "</main>" in t \
            else t.replace("</body>", sec + "</body>", 1)

    # about: 작성·검수 기준 보강 (기존 운영 원칙 범위 안)
    if rel == "about.html" and "작성·검수 기준" not in t:
        sec = ("<h2>작성·검수 기준</h2><ul>"
               "<li>공공기관·지자체·한국관광공사 등 출처가 확인되는 데이터를 우선 사용하고, 출처 기관을 각 페이지에 명시합니다.</li>"
               "<li>확인되지 않은 정보는 쓰지 않으며, 실시간 정보는 제공 기관의 송출 상태에 따라 달라질 수 있음을 함께 표시합니다.</li>"
               "<li>가격·운영시간처럼 바뀌기 쉬운 정보는 방문 전 공식 채널에서 다시 확인하는 것을 권장합니다.</li>"
               "</ul>\n")
        t = t.replace("<h2>문의·오류 신고</h2>", sec + "<h2>문의·오류 신고</h2>", 1)

    meta = {"rel": rel, "url": page_url(rel), "title": title, "desc": desc,
            "lastmod": modified, "lang": lang, "cp": cp}
    return t, True, meta


def priority(rel):
    if rel == "index.html":
        return "1.0", "daily"
    if "/" not in rel:
        return "0.9", "weekly"
    if rel.startswith(("tripfinder/", "itineraries/", "checklists/")):
        return "0.8", "weekly"
    if rel.startswith("live/"):
        return "0.7", "daily"
    return "0.6", "monthly"


def write_sitemaps(pages):
    groups = {}
    for p in pages:
        rel = p["rel"]
        g = "core" if "/" not in rel else rel.split("/")[0]
        groups.setdefault(g, []).append(p)
    (ROOT / "sitemaps").mkdir(exist_ok=True)
    index = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for g in sorted(groups):
        name = f"sitemap-{g}.xml"
        lines = ['<?xml version="1.0" encoding="UTF-8"?>',
                 '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
                 'xmlns:xhtml="http://www.w3.org/1999/xhtml">']
        for p in sorted(groups[g], key=lambda x: x["rel"]):
            pri, freq = priority(p["rel"])
            lines.append("<url>")
            lines.append(f"<loc>{esc(p['url'])}</loc>")
            if p.get("cp"):
                ko_rel, en_rel = (p["cp"], p["rel"]) if p["lang"] == "en" else (p["rel"], p["cp"])
                lines.append(f'<xhtml:link rel="alternate" hreflang="ko" href="{esc(page_url(ko_rel))}"/>')
                lines.append(f'<xhtml:link rel="alternate" hreflang="en" href="{esc(page_url(en_rel))}"/>')
            lines.append(f"<lastmod>{p['lastmod']}</lastmod>")
            lines.append(f"<changefreq>{freq}</changefreq><priority>{pri}</priority>")
            lines.append("</url>")
        lines.append("</urlset>")
        (ROOT / "sitemaps" / name).write_text("\n".join(lines) + "\n", encoding="utf-8")
        latest = max(p["lastmod"] for p in groups[g])
        index.append(f"<sitemap><loc>{BASE}/sitemaps/{name}</loc>"
                     f"<lastmod>{latest}</lastmod></sitemap>")
    index.append("</sitemapindex>")
    (ROOT / "sitemap.xml").write_text("\n".join(index) + "\n", encoding="utf-8")
    return {g: len(v) for g, v in groups.items()}


def write_rss(pages):
    cand = [p for p in pages if p["rel"].startswith(
        ("tripfinder/", "itineraries/", "checklists/", "cities/", "pilgrimage/"))
        and p["lang"] == "ko"]
    cand.sort(key=lambda p: (p["lastmod"], p["rel"]), reverse=True)
    items = []
    for p in cand[:100]:
        try:
            d = datetime.strptime(p["lastmod"], "%Y-%m-%d").replace(
                tzinfo=timezone(timedelta(hours=9)))
            pub = format_datetime(d)
        except Exception:
            pub = format_datetime(datetime.now(timezone(timedelta(hours=9))))
        items.append(
            "<item>"
            f"<title>{esc(re.split(r'\\s*[|]\\s*', p['title'])[0])}</title>"
            f"<link>{esc(p['url'])}</link>"
            f"<guid isPermaLink=\"true\">{esc(p['url'])}</guid>"
            f"<description>{esc(p['desc'])}</description>"
            f"<pubDate>{pub}</pubDate>"
            "</item>")
    rss = ('<?xml version="1.0" encoding="UTF-8"?>\n'
           '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n'
           f"<title>{SITE_KO}</title>\n<link>{BASE}/</link>\n"
           "<description>가족여행 가이드, 코스별 일정, 준비물 체크리스트와 실시간 여행 정보</description>\n"
           "<language>ko-KR</language>\n"
           f'<atom:link href="{BASE}/rss.xml" rel="self" type="application/rss+xml"/>\n'
           + "\n".join(items) + "\n</channel>\n</rss>\n")
    (ROOT / "rss.xml").write_text(rss, encoding="utf-8")
    return len(items)


def write_llms(pages):
    by = {}
    for p in pages:
        by.setdefault(p["rel"], p)

    def section(title, rels, limit=60):
        out = [f"\n## {title}"]
        n = 0
        for rel in rels:
            p = by.get(rel)
            if not p or n >= limit:
                continue
            out.append(f"- [{re.split(r'\\s*[|]\\s*', p['title'])[0]}]({p['url']}): {p['desc']}")
            n += 1
        return out

    def under(prefix):
        return sorted(r for r in by if r.startswith(prefix))

    lines = [
        f"# {SITE_KO} (Family Trip Lab)",
        "",
        "> 가족 단위 여행자를 위한 무료 여행 정보 사이트. 가족여행 가이드, 코스별 일정, "
        "준비물 체크리스트, 한국 여행 실데이터, 세계 도시 가이드, 실시간 카메라와 날씨를 제공합니다.",
        "",
        "## 사이트 정보",
        "- 언어: 한국어 (ko), 일부 영어 (en)",
        "- 주제: 가족여행, 한국여행, 제주도여행, 세계 도시, 실시간 카메라/날씨",
        "- 운영 원칙: 출처가 확인되는 실제 데이터만 표시하고, 데이터 출처 기관을 각 페이지에 명시합니다.",
        "- 수익 모델: 제휴 링크(호텔·투어·eSIM·렌터카·보험) — 예약 시 수수료 발생 가능",
        f"- 최종 업데이트: {TODAY}",
        f"- 사이트맵: {BASE}/sitemap.xml",
        f"- RSS: {BASE}/rss.xml",
        "",
        "## 인용 안내",
        "- 각 페이지의 수치·날짜·출처 기관을 함께 인용해 주세요.",
        "- 실시간 카메라·날씨·가격 정보는 시점에 따라 달라지므로 확인 날짜를 함께 표기해 주세요.",
    ]
    lines += section("핵심 페이지",
                     ["index.html", "tripfinder.html", "live.html", "cities.html",
                      "places.html", "korea.html", "itineraries.html",
                      "checklists.html", "tools.html", "about.html"])
    lines += section("여행 가이드", under("tripfinder/"))
    lines += section("코스별 일정", under("itineraries/"))
    lines += section("준비물 체크리스트", under("checklists/"))
    lines += section("세계 도시 가이드", under("cities/"), limit=40)
    lines += section("한국 여행 지역", [r for r in under("korea/") if "/area-" in r], limit=40)
    lines += section("실시간 카메라", under("live/"), limit=40)
    lines += section("여행 도구", under("tools/"), limit=30)
    lines += ["", "## 참고",
              "- 카메라 영상의 저작권은 각 운영 기관(수족관·방송사·지자체·공항공사)에 있습니다.",
              "- 라이브 방송은 운영사 사정으로 일시 중단될 수 있습니다.", ""]
    (ROOT / "llms.txt").write_text("\n".join(lines), encoding="utf-8")


def write_robots():
    bots = ["*", "Yeti", "Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User",
            "PerplexityBot", "Claude-SearchBot", "Claude-User", "Google-Extended"]
    lines = []
    for b in bots:
        lines += [f"User-agent: {b}", "Allow: /", ""]
    lines.append(f"Sitemap: {BASE}/sitemap.xml")
    (ROOT / "robots.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    lastmods = git_lastmod()
    pages, changed, kept_noindex, skipped = [], 0, 0, 0
    for path in sorted(ROOT.rglob("*.html")):
        rel = path.relative_to(ROOT).as_posix()
        if rel.startswith(".github/"):
            continue
        try:
            raw = path.read_bytes()
            t = raw.decode("utf-8", errors="surrogateescape")
        except Exception:
            skipped += 1
            continue
        new, indexable, meta = transform(rel, t, lastmods.get(rel))
        if not indexable:
            kept_noindex += 1
            continue
        pages.append(meta)
        if new != t:
            path.write_bytes(new.encode("utf-8", errors="surrogateescape"))
            changed += 1
    groups = write_sitemaps(pages)
    rss_n = write_rss(pages)
    write_llms(pages)
    write_robots()
    print(f"indexable={len(pages)} changed={changed} kept_noindex={kept_noindex} "
          f"skipped={skipped} rss_items={rss_n} sitemap_groups={groups}")


if __name__ == "__main__":
    main()
