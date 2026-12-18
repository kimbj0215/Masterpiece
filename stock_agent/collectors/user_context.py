from pathlib import Path
from typing import List, Optional
from bs4 import BeautifulSoup
import requests

from stock_agent import config


def fetch_url_text(url: str, max_chars: int = 3000) -> str:
    """
    사용자가 직접 제공한 기사/리포트 링크에서 본문 텍스트만 안전하게 추출합니다.
    """
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        )
    }
    try:
        resp = requests.get(url, headers=headers, timeout=config.HTTP_TIMEOUT_SEC)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        for tag in soup(["script", "style", "nav", "footer", "header"]):
            tag.decompose()
        text = " ".join(soup.get_text(separator=" ").split())
        return text[:max_chars]
    except Exception as exc:
        return f"[URL 본문 로드 실패 ({url}): {exc}]"


def build_user_context_bundle(
    memo: Optional[str] = None,
    urls: Optional[List[str]] = None,
    file_paths: Optional[List[str]] = None,
) -> str:
    """
    사용자가 입력한 메모, URL 본문, 로컬 텍스트 파일(.txt, .md)을 하나의 문자열로 묶습니다.
    """
    sections: List[str] = []

    if memo and memo.strip():
        sections.append(f"[사용자 직접 메모]\n{memo.strip()}")

    for url in urls or []:
        clean_url = url.strip()
        if clean_url:
            extracted = fetch_url_text(clean_url)
            sections.append(f"[사용자 제공 링크: {clean_url}]\n{extracted}")

    for path_str in file_paths or []:
        p = Path(path_str.strip())
        if p.exists() and p.is_file():
            try:
                content = p.read_text(encoding="utf-8")[:4000]
                sections.append(f"[사용자 제공 파일: {p.name}]\n{content}")
            except Exception as exc:
                sections.append(f"[파일 읽기 실패 ({p.name}): {exc}]")

    return "\n\n".join(sections)
