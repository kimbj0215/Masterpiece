# Stock Agent 단계별 구현 계획서

- [x] **Phase 1. 코어 파이프라인 구축 (완료)**
  - `stock_agent/config.py`, `stock_agent/user_profile.json`
  - `stock_agent/collectors/toss_client.py` (읽기 전용 `.env` 기반 클라이언트)
  - `stock_agent/collectors/macro_client.py` (CNN 공포·탐욕 지수, USD/KRW 환율)
  - `stock_agent/collectors/news_client.py`, `stock_agent/collectors/user_context.py`
  - `stock_agent/core/anomaly.py`, `llm_client.py`, `prompts.py`, `router.py`, `analyzer.py`
  - `stock_agent/reporting/chart.py`, `stock_agent/cli.py`
- [ ] **Phase 2. 토스증권 오픈API 공식 스펙 연결**
  - 수정 파일: `stock_agent/collectors/toss_client.py`
  - 작업 내용: 사용자가 `.env`에 입력한 엔드포인트 및 공식 문서의 인증 헤더·JSON 응답 필드명을 `get_quote()`, `get_daily_candles()`에 매핑
- [ ] **Phase 3. 기존 위젯(`widget.py`, `index.html`) 주식 칸 연동**
  - 생성 파일: `stock_agent/ui/stock.js`, `stock_agent/ui/stock.css`
  - 수정 파일: `widget.py` (분석 API 브릿지 추가), `index.html` (주식 칸 컨테이너 및 `stock.js`/`stock.css` 로드)
- [ ] **Phase 4. 확장 기능 (선택)**
  - 대화 메모리 유지, 아침 자동 브리핑 알림, `toss_client.py`의 MCP 서버 래핑
