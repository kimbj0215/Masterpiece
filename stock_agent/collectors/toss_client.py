import json
import os
import random
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import requests

from stock_agent import config


class TossAPIError(RuntimeError):
    """토스증권 Open API 에러 envelope 정보를 안전하게 감싸는 예외 클래스입니다."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        request_id: str = "",
    ) -> None:
        self.status_code = status_code
        self.code = code
        self.api_message = message
        self.request_id = request_id
        detail = f"[HTTP {status_code} / {code}] {message}"
        if request_id:
            detail += f" (requestId={request_id})"
        super().__init__(detail)


class TossReadOnlyClient:
    """
    토스증권 Open API 읽기 전용(Read-Only) 클라이언트.
    - 인증: OAuth 2.0 Client Credentials Grant (POST /oauth2/token)
    - 데이터 조회: 시세·종목 정보·환율 GET 요청만 구현
    - 보안 제한: 계좌·자산, 주문, 조건주문 API 및 X-Tossinvest-Account 헤더는 구현하지 않습니다.
    """

    # 문서에 명시된 Rate Limits Group별 보수적 최소 호출 간격(초)
    GROUP_MIN_INTERVALS: Dict[str, float] = {
        "AUTH": 0.25,               # 초당 최대 5회
        "MARKET_INFO": 0.35,        # 초당 최대 3회
        "STOCK": 0.25,              # 초당 최대 5회
        "MARKET_DATA": 0.08,        # 초당 최대 15회
        "MARKET_DATA_CHART": 0.06,  # 초당 최대 20회
    }

    def __init__(self, use_file_cache: bool = True) -> None:
        self.base_url = config.TOSS_API_BASE_URL
        self.client_id = config.TOSS_CLIENT_ID
        self.client_secret = config.TOSS_CLIENT_SECRET
        self.token_path = config.TOSS_TOKEN_PATH
        self.quote_path = config.TOSS_QUOTE_PATH
        self.candle_path = config.TOSS_CANDLE_PATH
        self.stock_path = config.TOSS_STOCK_PATH
        self.exchange_rate_path = config.TOSS_EXCHANGE_RATE_PATH

        self.use_file_cache = use_file_cache
        self.token_cache_path: Path = config.TOSS_TOKEN_CACHE_PATH

        self._token_lock = threading.Lock()
        self._access_token: Optional[str] = None
        self._token_expires_at: float = 0.0
        self._last_call_by_group: Dict[str, float] = {}
        self._group_lock = threading.Lock()

        if self.use_file_cache:
            self._load_token_cache()

    def is_configured(self) -> bool:
        """필수 OAuth 2.0 환경변수 설정 여부를 확인합니다."""
        return bool(self.base_url and self.client_id and self.client_secret)

    def _load_token_cache(self) -> None:
        """로컬 캐시 파일에서 유효한 토큰이 있으면 메모리에 복원합니다."""
        if not self.token_cache_path.exists():
            return
        try:
            cached = json.loads(self.token_cache_path.read_text(encoding="utf-8"))
            token = cached.get("access_token")
            expires_at = float(cached.get("expires_at", 0))
            if token and time.time() < expires_at:
                self._access_token = str(token)
                self._token_expires_at = expires_at
        except Exception:
            self._clear_token_cache()

    def _save_token_cache(self, token: str, expires_at: float) -> None:
        if not self.use_file_cache:
            return
        payload = {"access_token": token, "expires_at": expires_at}
        try:
            self.token_cache_path.write_text(
                json.dumps(payload, ensure_ascii=False), encoding="utf-8"
            )
            try:
                os.chmod(self.token_cache_path, 0o600)
            except OSError:
                pass
        except OSError:
            pass

    def _clear_token_cache(self) -> None:
        self._access_token = None
        self._token_expires_at = 0.0
        if self.use_file_cache and self.token_cache_path.exists():
            try:
                self.token_cache_path.unlink()
            except OSError:
                pass

    def _rate_limit_guard(self, group: str) -> None:
        """API 그룹별 초당 요청 한도 초과를 선제적으로 방지합니다."""
        min_interval = self.GROUP_MIN_INTERVALS.get(group, 0.25)
        with self._group_lock:
            now = time.time()
            last_ts = self._last_call_by_group.get(group, 0.0)
            wait_sec = min_interval - (now - last_ts)
            if wait_sec > 0:
                time.sleep(wait_sec)
            self._last_call_by_group[group] = time.time()

    @staticmethod
    def _parse_error(response: requests.Response) -> Tuple[str, str, str]:
        """토스 에러 envelope 및 OAuth 2.0 에러 응답을 안전하게 파싱합니다."""
        request_id = (
            response.headers.get("X-Request-Id")
            or response.headers.get("referenceId")
            or response.headers.get("x-amz-cf-id")
            or ""
        )
        try:
            body = response.json()
        except ValueError:
            return "unknown-error", f"HTTP {response.status_code} 응답", request_id

        err = body.get("error")
        if isinstance(err, dict):
            code = str(err.get("code", "unknown-error"))
            message = str(err.get("message", "요청 실패"))
            request_id = str(err.get("requestId", request_id))
            return code, message, request_id

        if isinstance(err, str):
            # OAuth 2.0 표준 에러 형식 (예: access_denied)
            description = str(body.get("error_description", "인증 요청 실패"))
            return err, description, request_id

        return "unknown-error", f"HTTP {response.status_code} 응답", request_id

    @staticmethod
    def _compute_backoff(response: requests.Response, attempt: int) -> float:
        """429 수신 시 Retry-After 헤더 또는 지수 백오프(1s -> 2s -> 4s) + jitter를 계산합니다."""
        retry_after = response.headers.get("Retry-After")
        if retry_after:
            try:
                return max(0.2, float(retry_after)) + random.uniform(0.05, 0.25)
            except ValueError:
                pass
        return (2 ** attempt) + random.uniform(0.1, 0.4)

    def _issue_token(self) -> str:
        """POST /oauth2/token으로 OAuth 2.0 Access Token을 발급받습니다."""
        if not self.is_configured():
            raise RuntimeError(
                "루트 .env에 TOSS_CLIENT_ID 및 TOSS_CLIENT_SECRET을 먼저 설정해 주세요."
            )

        url = f"{self.base_url}/{self.token_path.lstrip('/')}"
        form_data = {
            "grant_type": "client_credentials",
            "client_id": self.client_id,
            "client_secret": self.client_secret,
        }
        headers = {"Content-Type": "application/x-www-form-urlencoded"}

        max_retries = 3
        for attempt in range(max_retries):
            self._rate_limit_guard("AUTH")
            response = requests.post(
                url,
                headers=headers,
                data=form_data,
                timeout=config.HTTP_TIMEOUT_SEC,
            )

            if response.status_code == 429 and attempt < max_retries - 1:
                time.sleep(self._compute_backoff(response, attempt))
                continue

            if not response.ok:
                code, message, req_id = self._parse_error(response)
                if response.status_code == 403 or code in {"access_denied", "ip-not-allowed"}:
                    raise TossAPIError(
                        response.status_code,
                        code,
                        f"허용되지 않은 IP이거나 인증이 거부됐습니다. WTS 설정 > Open API > 허용 IP 관리를 확인하세요. ({message})",
                        req_id,
                    )
                raise TossAPIError(response.status_code, code, message, req_id)

            payload = response.json()
            token = payload.get("access_token")
            if not token:
                raise RuntimeError("토큰 발급 응답에 access_token 필드가 없습니다.")

            # expires_in 누락 시 보수적으로 3600초 기본값 사용(실제 만료 시 401 재발급으로 보완)
            raw_expires = payload.get("expires_in", 3600)
            try:
                expires_in = max(60, int(float(raw_expires)))
            except (TypeError, ValueError):
                expires_in = 3600

            safety_margin = min(60, expires_in // 10)
            expires_at = time.time() + (expires_in - safety_margin)
            self._access_token = str(token)
            self._token_expires_at = expires_at
            self._save_token_cache(self._access_token, expires_at)
            return self._access_token

        raise RuntimeError("토스증권 OAuth 토큰 발급 재시도 한도를 초과했습니다.")

    def get_access_token(
        self, force_refresh: bool = False, failed_token: Optional[str] = None
    ) -> str:
        """유효한 캐시 토큰을 반환하고, 만료/무효 시 스레드 안전하게 1회 재발급합니다."""
        with self._token_lock:
            now = time.time()
            is_valid = bool(self._access_token and now < self._token_expires_at)

            if not force_refresh and is_valid:
                return self._access_token  # type: ignore[return-value]

            # 다른 스레드가 이미 failed_token을 교체한 경우 중복 발급 방지
            if force_refresh and failed_token and is_valid and self._access_token != failed_token:
                return self._access_token  # type: ignore[return-value]

            return self._issue_token()

    def _get(
        self,
        path: str,
        group: str,
        params: Optional[Dict[str, Any]] = None,
    ) -> Any:
        """읽기 전용 GET 요청 전용 헬퍼 (401 1회 재발급, 429 백오프, 403 IP 안내)."""
        if not path:
            raise RuntimeError("조회 엔드포인트 경로가 비어 있습니다.")

        url = f"{self.base_url}/{path.lstrip('/')}"
        token_retried = False
        rate_retries = 0
        max_rate_retries = 3

        while True:
            token = self.get_access_token()
            headers = {
                "Authorization": f"Bearer {token}",
                "Accept": "application/json",
            }
            self._rate_limit_guard(group)
            response = requests.get(
                url,
                headers=headers,
                params=params or {},
                timeout=config.HTTP_TIMEOUT_SEC,
            )

            # 429 Rate Limit 대응
            if response.status_code == 429 and rate_retries < max_rate_retries:
                time.sleep(self._compute_backoff(response, rate_retries))
                rate_retries += 1
                continue

            # 잔여 토큰이 거의 없을 때 선제적 완충 대기
            remaining = response.headers.get("X-RateLimit-Remaining")
            if remaining is not None:
                try:
                    if int(remaining) <= 1:
                        reset_sec = float(response.headers.get("X-RateLimit-Reset", 0.5))
                        time.sleep(min(max(reset_sec, 0.1), 2.0))
                except ValueError:
                    pass

            if response.ok:
                return response.json()

            code, message, req_id = self._parse_error(response)

            # 토큰 만료/재발급으로 무효화된 경우 캐시를 비우고 1회 재발급 후 재시도
            if (
                response.status_code == 401
                and code in {"expired-token", "token-revoked", "invalid-token"}
                and not token_retried
            ):
                token_retried = True
                self._clear_token_cache()
                self.get_access_token(force_refresh=True, failed_token=token)
                continue

            if response.status_code == 403 and code == "ip-not-allowed":
                raise TossAPIError(
                    response.status_code,
                    code,
                    f"허용 IP 목록에 없는 IP입니다. WTS 설정 > Open API > 허용 IP 관리에서 현재 IP를 등록하세요. ({message})",
                    req_id,
                )

            raise TossAPIError(response.status_code, code, message, req_id)

    def get_stocks(self, symbols: str) -> Any:
        """
        종목 기본 정보 조회 (문서 예시 확인 완료: GET /api/v1/stocks?symbols=005930).
        복수 종목 조회 형식 확인 전에는 단일 종목 또는 문서 기준 구분자를 전달하세요.
        """
        return self._get(
            self.stock_path,
            group="STOCK",
            params={"symbols": symbols},
        )

    def get_prices_raw(self, params: Dict[str, Any]) -> Any:
        """
        현재가 원본 조회 (GET /api/v1/prices).
        세부 파라미터·응답 스키마 확인 후 전용 매퍼 메서드에 연결합니다.
        """
        return self._get(self.quote_path, group="MARKET_DATA", params=params)

    def get_candles_raw(self, params: Dict[str, Any]) -> Any:
        """
        캔들 원본 조회 (GET /api/v1/candles).
        세부 파라미터·응답 스키마 확인 후 전용 매퍼 메서드에 연결합니다.
        """
        return self._get(self.candle_path, group="MARKET_DATA_CHART", params=params)

    def get_exchange_rate_raw(self, params: Optional[Dict[str, Any]] = None) -> Any:
        """KRW<->USD 환율 원본 조회 (GET /api/v1/exchange-rate)."""
        return self._get(self.exchange_rate_path, group="MARKET_INFO", params=params)

    def get_daily_candles(
        self, symbol: str, market: str = "US", count: int = 30
    ) -> List[Dict[str, Any]]:
        """
        [공식 스펙 매핑 대기]
        /api/v1/candles의 정확한 요청 파라미터와 응답 필드명을 확인하기 전에는
        추측으로 파싱하지 않고 예외를 발생시켜 analyzer.py가 보조 시세(yfinance)로 전환하게 합니다.
        """
        raise NotImplementedError(
            f"/api/v1/candles 세부 요청 파라미터 및 응답 필드 스펙 매핑이 필요합니다. (symbol={symbol}, market={market}, count={count})"
        )


def _smoke_test() -> None:
    """토큰 실제 값은 출력하지 않고 인증 및 종목 정보 조회(005930)만 점검합니다."""
    client = TossReadOnlyClient()
    if not client.is_configured():
        print("[중단] 루트 .env에 TOSS_CLIENT_ID / TOSS_CLIENT_SECRET을 먼저 입력해 주세요.")
        return

    client.get_access_token()
    print("[성공] OAuth 2.0 액세스 토큰 발급 및 캐시 완료 (보안상 토큰 값은 출력하지 않음)")

    stock_resp = client.get_stocks("005930")
    print("[성공] GET /api/v1/stocks?symbols=005930 응답:")
    print(json.dumps(stock_resp, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    _smoke_test()
