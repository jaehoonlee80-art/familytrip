# 「이번 주말, 아이랑 어디 가지?」 데이터 스키마

- 정체성: 아이와 이번 주말 어디 갈지, 연령·주차·유모차·총비용까지 검증해서 바로 예약하게 해주는 가족 나들이 가이드.
- MVP: 일반인이 단체관광 금액으로 입장권을 살 수 있게, 원하는 장소의 할인 알림을 신청해 두면 단체가가 열리는 순간 알려준다.
- MVP에 들어가지 않는 것: 예약·결제, 전국 확장, 개인화 추천, 제휴 상품 연결.
- 상태: noindex 유지. CPA·제휴 상품 링크는 붙이지 않는다. 도메인 구매 후 단계에서 다시 결정한다.

## 해소하는 불편

1. 단체 요금은 단체로 가야만 받을 수 있어 가족 단위 일반인은 정가를 다 내야 하는 것 — 수요를 모아 단체 조건을 만들고 할인 가격이 확정되면 신청자에게 알린다.
2. 할인 정보가 흩어져 있어 놓치는 것 — 할인티켓 페이지에서 장소별 일반가·단체 목표가·최소 인원을 한곳에 모은다.
3. 주말마다 어디 갈지 정하는 결정 피로 — 검증된 7곳만 추리고 연령·예산·실내 여부로 바로 좁힌다.
4. 연령 적합·주차·유모차·총비용 정보가 흩어져 있는 것 — 카드와 상세에 결정 값을 한곳에 모은다.
5. 막상 가면 휴관·예약 마감·주차 만차인 것 — 주말 운영 여부와 예약 필요 여부를 공식 안내로 확인해 표기한다.

## 검증 규칙

- 공식 안내 페이지에서 직접 확인한 사실만 게시한다. 확인하지 못한 항목은 게시하지 않는다(필드 생략 또는 null).
- 주말 운영 여부, 요금, 연령 기준, 예약 필요 여부 중 하나라도 확인이 안 되면 목록에서 제외한다.
- 검색 결과 스니펫·블로그·카페 글만으로 사실을 확정하지 않는다.
- 각 사실의 출처 URL과 확인일을 `sources`에 남기고, 가격·운영 정보에는 확인일을 화면에도 표기한다.
- 남의 사진·포스터·전시 이미지·로고와 홍보 문구는 사용하지 않는다. 확인한 사실을 자체 문장으로 쓴다.

## 파일

- `data.json` — 목록·상세 공용 데이터. 허브와 주간 목록, 상세 페이지는 이 데이터로 생성한다.
- `index.html` — 주말 허브 (고정 URL `/weekend/`)
- `tickets.html` — 할인티켓 알림받기 페이지 (가장 중요한 MVP. 지금은 판매·결제가 아니라 할인 알림 신청 단계이며, 신청 저장 엔드포인트는 도메인 확정 후 연결한다)
- `2026-12-26/index.html` — 주간 목록 아카이브 1회분
- `2026-12-26/<slug>.html` — 상세 페이지

## data.json 필드

최상위: `schema_version`, `identity`, `mvp`, `mvp_excludes`, `weekend`(`slug`, `label`, `checked_at`), `items[]`.

항목(`items[]`) 필드:

| 필드 | 설명 |
|---|---|
| `slug` | 상세 페이지 파일명 |
| `name` | 상품명·장소명 (사실 명칭) |
| `category` | 카테고리 |
| `region` | 지역 |
| `address` | 주소 |
| `indoor` | 실내 여부 |
| `themes`, `theme_labels` | 테마 코드와 표시명 |
| `period` | 운영 기간 (`label`, `start`, `end`, `deadline` 마감일) |
| `closed_days` | 휴관일 |
| `hours` | 운영 시간 |
| `last_entry` | 입장 마감 |
| `prices` | `adult`, `child` 요금, `adult_label`, `child_label` 연령 기준, `discounts` 할인 조건, `checked_at` 가격 확인일 |
| `age` | 적합 연령 (`min`, `max`, `label`, `basis` 근거) |
| `stroller` | 유모차 (`entry` 반입, `rental` 대여, `elevator`, `label`, `card_label`, `verified_ok`) |
| `nursing` | 수유실 (`room`, `diaper` 기저귀 교환대, `label`) |
| `parking` | 주차 (`available`, `fee_label` 요금, `estimate_2h` 2시간 환산, `congestion` 혼잡도, `label`) |
| `reservation` | 예약 (`required`, `label`, `method` 예약 방식) |
| `duration_label` | 소요 시간 |
| `why` | 왜 골랐는지 (자체 문장) |
| `age_points` | 아이 연령별 관람 포인트 |
| `downside` | 솔직한 단점 최소 1개 |
| `directions` | 가는 법 |
| `nearby` | 주변 연계 |
| `faq` | 자주 묻는 질문 |
| `sources` | 출처 (`label`, `url`, `checked_at`, `fields` 확인한 항목) |
| `status` | 상태 |
| `transit` | 대중교통 (`subway` 노선·역·출구·도보 경로·엘리베이터, `bus` 정류장·노선, `transfer_examples` 환승 경로, `car_compare`, `return_notes`, `sources`) |
| `parking_detail` | 주차 상세 (`main` 본 주차장 요금, `discounts`, `payment` 정산, `alternatives[]` 대체 주차장 이름·주소·요금·운영시간·도보·절약액·출처, `full_plan` 만차 시 대안 순서) |
| `viewing` | 예상 관람 시간 (`range_label`, `age_note`, `latest_arrival`, `crowd_note`, `total_label`, `basis` 공식/예상 구분) |
| `prices.discount_options` | 총비용 계산 모듈 할인 선택지 (`id`, `label`, `adult`, `child`, `condition`) |
| `prices.discount_notes` | 입장권 할인 혜택 전체 설명 |
| `ticket` | 할인티켓 (`group_adult`, `group_child` 단체 목표가, `min_people` 단체 최소 인원, `status` 신청 상태, `checked_at`, `note`, `source`). 무료 장소는 null. 알림 신청 수는 실측 데이터가 없어 기록하지 않는다 |
| `affiliate` | 제휴 (`platform`, `link`, `commission_rate`) — 현재 전부 null, 링크를 붙이지 않는다 |

확인하지 못한 값은 `null`로 두고 화면에 표시하지 않는다.

## 공용 스크립트·스타일 (2026-12-23 추가)

- `weekend/weekend.css`, `weekend/weekend.js` — 주말 허브·주간 목록·상세 페이지가 함께 불러쓴다.
- 필터: 연령·지역(`data.json`의 `region` 앞 지역명에서 자동 생성)·예산·조건(실내·유모차·예약 없이). 카드의 `data-slug`, `data-region`, `data-age-min/max`, `data-total`, `data-indoor`, `data-stroller`, `data-reservation` 속성을 읽는다.
- 일정표에 담기: `localStorage` 키 `ft_weekend_plan_v1`에 `[{slug,name,region,total,href}]` 배열로 저장한다. `/familytrip/tools/trip-planner.html?wk=1`에서 목록을 보여주고, `?wk=<slug>`로도 담을 수 있다. localStorage를 쓸 수 없으면 클립보드 복사로 대체한다.
- 제휴 링크: `item.affiliate.link`가 있을 때만 카드에 `.wk-cta` / 상세의 `예약 연결은 준비 중입니다` 버튼 자리를 제휴 링크(`rel="noopener sponsored"`, `data-affiliate="1"`)로 바꾸고 공정위 문구(`#wk-disclosure`, 푸터 `#wkFootAff`)를 표시한다. 전부 null인 동안에는 아무 것도 바뀌지 않는다.
- `noindex`·robots 메타태그는 이 스크립트에서 건드리지 않는다.
