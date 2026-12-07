# Implementation Plan.md - 나의 재산 탭 & 자산 변동 그래프 구현 계획

## 마스터 실행 계획 (Exact Path Coordinates)

- [ ] Phase 1. UI 구조 변경: `c:\Users\kjh04\OneDrive\바탕 화면\김범진\masterpiece\index.html` 내 '나의 재산' 탭 버튼, 자산 입력 폼, Canvas 차트 영역, 자산 내역 리스트 추가
- [ ] Phase 2. CSS 스타일 구현: `c:\Users\kjh04\OneDrive\바탕 화면\김범진\masterpiece\style.css` 내 자산 요약 카드, 차트 캔버스 레스폰시브 스타일, 상승/하락 트렌드 뱃지 스타일 구현
- [ ] Phase 3. JavaScript 로직 구현: `c:\Users\kjh04\OneDrive\바탕 화면\김범진\masterpiece\script.js` 내 Canvas 2D 기반 자산 추이 그래프 렌더링 엔진, Supabase `assets` 테이블 CRUD 및 로컬스토리지 병합 로직 작성
- [ ] Phase 4. 마스터 설명서 작성: `c:\Users\kjh04\OneDrive\바탕 화면\김범진\masterpiece\Readme.md` 신규 자산 기능 및 Supabase DB SQL (`assets` 테이블 및 RLS 정책) 문서 업데이트
