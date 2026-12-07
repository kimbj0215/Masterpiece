import sys
import os
import socket
import threading
import http.server
import socketserver
import webview

PORT = 8080
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

def is_port_in_use(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(('127.0.0.1', port)) == 0

class QuietHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass  # 조용한 로깅

def start_server():
    if is_port_in_use(PORT):
        print(f"[안내] 8080 포트 http.server가 이미 작동 중입니다.")
        return
    try:
        os.chdir(DIRECTORY)
        with socketserver.TCPServer(("127.0.0.1", PORT), QuietHTTPRequestHandler) as httpd:
            print(f"[안내] http.server가 {PORT} 포트에서 구동되었습니다.")
            httpd.serve_forever()
    except Exception as e:
        print(f"[서버 안내] {e}")

def on_closed():
    # 위젯 창이 닫히는 순간 8080 포트 및 파이썬 프로세스를 100% 즉시 완전 종료
    os._exit(0)

if __name__ == '__main__':
    # 1. 로컬 HTTP 서버 데몬 스레드 구동
    server_thread = threading.Thread(target=start_server, daemon=True)
    server_thread.start()

    # 2. 파이썬 원시 무테(Frameless) 바탕화면 위젯 창 오픈
    window = webview.create_window(
        title='My Story Widget',
        url=f'http://127.0.0.1:{PORT}',
        width=430,
        height=820,
        frameless=True,       # 상단 창 테두리 및 타이틀바 100% 제거 (진짜 위젯 형태)
        easy_drag=True,        # 바탕화면 어느 곳이든 클릭 드래그로 이동 가능
        transparent=False,
        resizable=True
    )

    # 창 닫힘 이벤트 연결 (종료 시 포트 및 프로세스 즉시 해제)
    window.events.closed += on_closed

    webview.start()
