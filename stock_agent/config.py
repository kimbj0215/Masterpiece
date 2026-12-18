import os
from pathlib import Path
from dotenv import load_dotenv

# stock_agent 폴더와 상위 루트(masterpiece) 폴더 경로 계산
BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent

# 루트 폴더의 .env 파일 로드 (기존 시스템 환경변수는 덮어쓰지 않음)
load_dotenv(dotenv_path=ROOT_DIR / ".env", override=False)

# 디렉토리 및 파일 경로 설정
PROFILE_PATH = BASE_DIR / "user_profile.json"
OUTPUT_DIR = BASE_DIR / "output"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
TOSS_TOKEN_CACHE_PATH = BASE_DIR / ".toss_token_cache.json"

# Gemini API 설정 (모델 ID는 AI Studio에서 확인 후 루트 .env에 입력)
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_FAST_MODEL = os.getenv("GEMINI_FAST_MODEL", "gemini-2.5-flash").strip()
GEMINI_PRO_MODEL = os.getenv("GEMINI_PRO_MODEL", "gemini-2.5-pro").strip()

# 토스증권 오픈API 설정 (읽기 전용 조회용 - OAuth 2.0 Client Credentials)
TOSS_API_BASE_URL = os.getenv(
    "TOSS_API_BASE_URL", "https://openapi.tossinvest.com"
).strip().rstrip("/")
TOSS_CLIENT_ID = os.getenv("TOSS_CLIENT_ID", "").strip()
TOSS_CLIENT_SECRET = os.getenv("TOSS_CLIENT_SECRET", "").strip()
TOSS_TOKEN_PATH = os.getenv("TOSS_TOKEN_PATH", "/oauth2/token").strip()
TOSS_QUOTE_PATH = os.getenv("TOSS_QUOTE_PATH", "/api/v1/prices").strip()
TOSS_CANDLE_PATH = os.getenv("TOSS_CANDLE_PATH", "/api/v1/candles").strip()
TOSS_STOCK_PATH = os.getenv("TOSS_STOCK_PATH", "/api/v1/stocks").strip()
TOSS_EXCHANGE_RATE_PATH = os.getenv(
    "TOSS_EXCHANGE_RATE_PATH", "/api/v1/exchange-rate"
).strip()

# 외부 뉴스 API 설정
FINNHUB_API_KEY = os.getenv("FINNHUB_API_KEY", "").strip()

# 기본 타임존 및 네트워크 안전 설정
KST_TZ = "Asia/Seoul"
US_MARKET_TZ = "America/New_York"
HTTP_TIMEOUT_SEC = 10
