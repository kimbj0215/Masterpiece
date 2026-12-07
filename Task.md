# Task.md - 가계부 '나의 재산' 탭 추가, 재산 변동 추이 그래프(Chart) 및 Supabase DB 연동

## 1. 작업 목표
1. **나의 가계부 뷰 확장 (`📈 나의 재산` 탭 신설)**:
   - `📋 내역 리스트`, `📅 가계부 달력` 옆에 `📈 나의 재산` 탭 추가.
2. **날짜별 총 재산 기록 및 입력 기능**:
   - 날짜(`assetDate`), 총 재산 금액(`assetAmount`), 항목/메모(`assetTitle`)를 입력하여 재산 기록 추가.
3. **재산 상승/하락 추이 라인 그래프 (HTML5 Canvas Line Chart)**:
   - 등록된 재산 기록을 날짜순으로 정렬하여 자산의 상승/하락 변화를 아름다운 꺾은선 그래프(그라데이션 차트, 데이터 포인트 hover, 전일 대비 증감 뱃지)로 시각화.
4. **Supabase DB `assets` 테이블 생성 및 RLS 보안 정책 구축**:
   - `assets` 테이블 DDL 및 RLS 권한 부여 SQL 쿼리 제공 및 백엔드 자동 연동.

---

## 2. 기술적 요구사항 (Technical Requirements)
1. **HTML/UI (`index.html`)**:
   - `ledgerScreen` 뷰 전환 바에 `#ledgerViewAssetBtn` 버튼 추가.
   - `#ledgerAssetView` 신규 섹션 작성 (자산 요약 카드, 자산 입력 카드, `#assetChartCanvas` 차트 영역, 자산 내역 리스트 `#assetList`).
2. **CSS 스타일링 (`style.css`)**:
   - 자산 뷰 전용 차트 래퍼, 캔버스 그래픽 커스텀 스타일.
   - 상승(`▲ +금액`, 초록/파랑) 및 하락(`▼ -금액`, 빨강) 트렌드 뱃지 스타일.
3. **JS 비즈니스 로직 (`script.js`)**:
   - `loadAssetData()`, `addAssetRecord()`, `deleteAssetRecord()`.
   - Vanilla HTML5 Canvas 기반의 `renderAssetChart()` 경량 렌더링 엔진 구현 (외부 라이브러리 없이 100% 오프라인 작동).
   - Supabase `assets` 테이블 CRUD 및 `localStorage('my_assets')` 안전 병합/동기화.

---

## 3. 사이드 이펙트 방지 대책 (Side Effect Mitigation)
- 외부 차트 CDN 라이브러리 의존성 없이 순수 Canvas 2D API로 직접 구현하여 데스크톱 위젯(PyWebView) 오프라인 환경에서도 100% 지연 없이 그래프 작동 보장.
- 날짜순 중복 입력 시 최신 데이터 반영 및 자산 데이터 파싱 에러 방지 처리.
