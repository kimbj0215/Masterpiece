# Masterpiece - Supabase 연동 일정 관리 및 가계부/자산 관리/장소 서랍 애플리케이션

## 1. 프로젝트 개요 (Overview)
`Masterpiece` 프로젝트는 순수 JavaScript(ES Modules)와 HTML5, CSS3, 그리고 Supabase 백엔드 BaaS(Backend-as-a-Service)를 연동하여 일정(Task), 사용자 인증(Auth), **나의 가계부(고정 카테고리, 수입/지출 달력 뷰, 나의 재산 상승/하락 추이 그래프)**, **나의 장소 서랍장(도시/지역별 서랍, 태그 및 구글 맵 길찾기 버튼)**을 지원하는 스마트 애플리케이션입니다.

---

## 2. 상세 기술 스택 및 버전 (Tech Stack & Versions)
- **Frontend Core**: Vanilla JavaScript (ES Module - ECMAScript 2020+)
- **Styling**: Vanilla CSS3
- **Data Visualization**: HTML5 Canvas 2D Asset Growth Line Chart (Pure JS, Zero Dependency)
- **Backend / Database / Auth**: Supabase JS Client (`@supabase/supabase-js` v2+, CDN JSModule)
- **Map Navigation Integration**: Google Maps External Search & Directions API (`window.open`)
- **Desktop Native Widget**: PyWebView + Python Thread Server (0px Frameless, Easy Drag)

---

## 3. 디렉토리 아키텍처 맵 (Directory Architecture Map)
```
masterpiece/
├── .gitignore                  # GitHub 업로드 시 보안 제외 규칙 파일
├── .env.example                # Supabase 환경 변수 샘플 템플릿 파일
├── .env                        # [보안 파일] 실제 Supabase URL 및 API Key
├── ai-rules.md.cursorrules     # 수석 아키텍트 에이전트 자율 수행 가이드 규칙
├── index.html                  # 메인 HTML (로그인, 대시보드, 일정 달력, 가계부 달력/리스트/재산 그래프, 장소 서랍장)
├── script.js                   # Supabase Auth, 일정/가계부/재산/장소 서랍 CRUD 비즈니스 로직 및 Canvas 차트 엔진
├── style.css                   # 모바일/위젯 반응형 커스텀 스타일시트
├── manifest.json               # 데스크톱 앱/위젯 설치용 PWA 매니페스트
├── widget.py                   # 데스크톱 무테 위젯 파이썬 메인 엔진
├── run_widget.vbs              # CMD 검은 창 없는 완전 투명 위젯 실행 파일
├── install_startup.bat         # 컴퓨터 켤 때 위젯 자동 시작 1-Click 등록 스크립트
├── remove_from_startup.bat      # 윈도우 시작프로그램 자동 실행 등록 해제 스크립트
├── Readme.md                   # 프로젝트 통합 메인 설명 문서
├── Task.md                     # 기술적 요구사항 및 사이드 이펙트 대책 문서
└── Implementation Plan.md      # 단계별 절대 파일 경로 명시 기획 문서
```

---

## 4. Supabase 데이터베이스 테이블 셋업 (SQL)

Supabase 대시보드의 **SQL Editor**에서 아래 스키마 파일의 SQL을 실행하면 프로젝트에 필요한 테이블(`assets`, `ledgers`, `places`, `schedules`, `security_tree`, `honeypot_logs`)과 RLS 보안 정책이 한 번에 생성됩니다.

- [Supabase 테이블 설정 SQL 보기 (`supabase/schema.sql`)](./supabase/schema.sql)

> **참고:** 새 DB에서 실행할 때는 `schema.sql` 맨 아랫줄 `security_tree` 정책의 `'Your-uid'`를 본인 계정의 Supabase Auth UUID로 교체한 뒤 실행하세요.

---

## 5. 핵심 기능 안내
1. **🗓️ 스마트 일정 달력**: 로컬 시간 기준 연동 일정 관리.
2. **💸 나의 가계부 (고정 카테고리 + 달력 뷰 + 나의 재산 그래프)**:
   - **고정 카테고리 & 직접 입력**: 지출 / 수입 카테고리 고정 옵션 및 직접 입력 모드.
   - **가계부 달력 (Calendar View)**: 일별 수입(🟢)과 지출(🔴) 시각적 집계.
   - **📈 나의 재산 그래프 (Asset Growth Chart)**: 날짜별 총 재산을 입력하면 자산의 상승/하락 변화를 한눈에 볼 수 있는 인터랙티브 라인 그래프 차트 제공!
3. **📂 나의 장소 서랍장 (도시 & 태그 & 위치 확인)**:
   - 도시별 서랍 카드 관리 및 태그 필터링.
   - 🗺️ 구글 맵 원클릭 길찾기/리뷰 연결 버튼.
