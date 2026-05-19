"""
카카오톡 예약 메시지 에이전트 v2

변경사항:
  - win32gui 기반 창 감지 (pywinauto 보조)
  - 30초 하트비트 → 대시보드 상태 표시
  - 채팅방 캐싱 (성공 시 자동 저장)
  - 이미지 전송 (클립보드 붙여넣기)
  - 공지(게시판) 등록 시도
  - 실패 원인 DB 저장
"""

import os, sys, io, time, random, logging, subprocess, tempfile, threading, json, ctypes

# Windows cp949 콘솔에서 한글/특수문자 깨짐 방지
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')
from datetime import datetime, timezone
from typing import Optional

import pyautogui
import pyperclip
import requests
import win32gui
import win32con
import win32clipboard
import win32process
from PIL import Image
from pywinauto import Desktop
from pywinauto.keyboard import send_keys
from supabase import create_client, Client
from dotenv import load_dotenv

# ──────────────────────────────────────────────
# 초기 설정
# ──────────────────────────────────────────────

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), '.env'))

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S',
    handlers=[
        logging.FileHandler(os.path.join(os.path.dirname(__file__), 'agent.log'), encoding='utf-8'),
        logging.StreamHandler(sys.stdout),
    ],
)
logger = logging.getLogger(__name__)

SUPABASE_URL = os.getenv('SUPABASE_URL', '')
SUPABASE_KEY = os.getenv('SUPABASE_SERVICE_KEY', '')
if not SUPABASE_URL or not SUPABASE_KEY:
    logger.error('.env 파일에 SUPABASE_URL과 SUPABASE_SERVICE_KEY를 설정해주세요.')
    sys.exit(1)

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

KAKAO_PATHS = [
    os.path.expandvars(r'%LOCALAPPDATA%\Kakao\KakaoTalk\KakaoTalk.exe'),
    r'C:\Program Files\Kakao\KakaoTalk\KakaoTalk.exe',
    r'C:\Program Files (x86)\Kakao\KakaoTalk\KakaoTalk.exe',
]

POLL_INTERVAL  = 60      # 폴링 주기 (초)
HEARTBEAT_SEC  = 30      # 하트비트 주기 (초)
SEARCH_WAIT    = 2.0     # 검색 결과 대기
OPEN_WAIT      = 2.5     # 채팅창 열림 대기
SEND_DELAY     = (1.5, 3.0)  # 방 사이 지연

pyautogui.FAILSAFE = True
pyautogui.PAUSE    = 0.05


# ──────────────────────────────────────────────
# 창 감지 (win32gui 기반 — 가장 신뢰도 높음)
# ──────────────────────────────────────────────

def _enum_kakao(hwnd: int, result: list) -> None:
    """EnumWindows 콜백: 카카오톡 메인 창 핸들 수집"""
    if not win32gui.IsWindowVisible(hwnd):
        return
    title = win32gui.GetWindowText(hwnd)
    if title == '카카오톡':
        result.append(hwnd)


def find_kakao_hwnd() -> Optional[int]:
    """카카오톡 메인 창 핸들을 반환합니다. 없으면 None."""
    result: list[int] = []
    win32gui.EnumWindows(_enum_kakao, result)
    return result[0] if result else None


def force_foreground(hwnd: int) -> None:
    """
    Windows 보안 제한을 우회해 창을 포어그라운드로 이동합니다.
    AttachThreadInput 방식: 현재 포어그라운드 스레드와 입력 큐를 공유한 뒤 SetForegroundWindow.
    """
    if win32gui.IsIconic(hwnd):
        win32gui.ShowWindow(hwnd, win32con.SW_RESTORE)
        time.sleep(0.3)

    try:
        fg_hwnd = win32gui.GetForegroundWindow()
        fg_tid  = win32process.GetWindowThreadProcessId(fg_hwnd)[0]
        my_tid  = ctypes.windll.kernel32.GetCurrentThreadId()

        if fg_tid and fg_tid != my_tid:
            ctypes.windll.user32.AttachThreadInput(fg_tid, my_tid, True)
            win32gui.SetForegroundWindow(hwnd)
            ctypes.windll.user32.AttachThreadInput(fg_tid, my_tid, False)
        else:
            win32gui.SetForegroundWindow(hwnd)
    except Exception:
        try:
            win32gui.BringWindowToTop(hwnd)
        except Exception:
            pass


def focus_kakao(hwnd: int) -> None:
    """카카오톡 창을 포그라운드로 가져옵니다."""
    force_foreground(hwnd)
    time.sleep(0.7)


def find_chat_hwnd(room_name: str) -> Optional[int]:
    """room_name이 제목에 포함된 채팅 창 핸들을 반환합니다."""
    result: list[int] = []
    def cb(hwnd, _):
        if win32gui.IsWindowVisible(hwnd):
            title = win32gui.GetWindowText(hwnd)
            if room_name in title and title != '카카오톡':
                result.append(hwnd)
    win32gui.EnumWindows(cb, None)
    return result[0] if result else None


# ──────────────────────────────────────────────
# 카카오톡 실행 관리
# ──────────────────────────────────────────────

def launch_kakao() -> bool:
    for path in KAKAO_PATHS:
        if os.path.exists(path):
            try:
                subprocess.Popen(path)
                logger.info(f'카카오톡 실행: {path}')
                time.sleep(7)
                return True
            except Exception as e:
                logger.error(f'실행 실패: {e}')
    logger.error('카카오톡 실행 파일을 찾을 수 없습니다.')
    return False


def ensure_kakao_running() -> bool:
    hwnd = find_kakao_hwnd()
    if hwnd:
        return True
    logger.warning('카카오톡 미실행 → 자동 실행 시도')
    if not launch_kakao():
        return False
    return find_kakao_hwnd() is not None


# ──────────────────────────────────────────────
# 하트비트 (백그라운드 스레드)
# ──────────────────────────────────────────────

def heartbeat_loop() -> None:
    """30초마다 Supabase에 에이전트 상태를 업데이트합니다."""
    while True:
        try:
            kakao_running = find_kakao_hwnd() is not None
            supabase.table('agent_status').upsert({
                'id': 'main',
                'last_seen': datetime.now(timezone.utc).isoformat(),
                'kakao_running': kakao_running,
            }).execute()
            logger.debug(f'하트비트 ✓ (카카오톡: {"실행 중" if kakao_running else "미실행"})')
        except Exception as e:
            logger.error(f'하트비트 오류: {e}')
        time.sleep(HEARTBEAT_SEC)


# ──────────────────────────────────────────────
# 이미지 클립보드 복사
# ──────────────────────────────────────────────

def resolve_image(image_url: str) -> str:
    """
    로컬 파일 경로 또는 URL을 받아 읽을 수 있는 파일 경로를 반환합니다.
    - 로컬 경로(C:\\... 또는 /...): 그대로 반환
    - http/https URL: 다운로드 후 임시 경로 반환
    """
    if image_url.startswith(('http://', 'https://')):
        resp = requests.get(image_url, timeout=30)
        resp.raise_for_status()
        suffix = '.png'
        for ext in ['.jpg', '.jpeg', '.png', '.gif', '.webp']:
            if ext in image_url.lower():
                suffix = ext
                break
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as f:
            f.write(resp.content)
            return f.name
    else:
        # 로컬 파일 경로
        if not os.path.exists(image_url):
            raise FileNotFoundError(f'이미지 파일을 찾을 수 없습니다: {image_url}')
        return image_url  # 이미 로컬이므로 삭제하지 않음


def copy_image_to_clipboard(path: str) -> None:
    """이미지를 CF_DIB 형식으로 클립보드에 복사합니다 (카카오톡 붙여넣기 지원)."""
    img = Image.open(path).convert('RGB')
    buf = io.BytesIO()
    img.save(buf, 'BMP')
    bmp_data = buf.getvalue()[14:]   # BMP 파일 헤더(14바이트) 제거

    win32clipboard.OpenClipboard()
    try:
        win32clipboard.EmptyClipboard()
        win32clipboard.SetClipboardData(win32con.CF_DIB, bmp_data)
    finally:
        win32clipboard.CloseClipboard()


# ──────────────────────────────────────────────
# 채팅창 내 입력 helpers
# ──────────────────────────────────────────────

def _get_input_pos(hwnd: int) -> tuple[int, int]:
    """채팅 입력창 위치 추정 (창 하단 중앙)."""
    left, top, right, bottom = win32gui.GetWindowRect(hwnd)
    return (left + right) // 2, bottom - 50


def _click_input_and_paste(hwnd: int, text: str) -> None:
    """입력창 클릭 후 텍스트/이미지를 붙여넣습니다."""
    x, y = _get_input_pos(hwnd)
    pyautogui.click(x, y)
    time.sleep(0.35)
    pyperclip.copy(text)
    pyautogui.hotkey('ctrl', 'v')
    time.sleep(0.25)


def _send_image_from_clipboard(hwnd: int) -> None:
    """클립보드의 이미지를 채팅창에 붙여넣고 전송합니다."""
    x, y = _get_input_pos(hwnd)
    pyautogui.click(x, y)
    time.sleep(0.35)
    pyautogui.hotkey('ctrl', 'v')
    time.sleep(1.2)  # 미리보기 로딩 대기
    pyautogui.press('enter')
    time.sleep(random.uniform(*SEND_DELAY))


def _type_and_send_text(hwnd: int, message: str) -> None:
    """텍스트를 입력창에 붙여넣고 전송합니다."""
    _click_input_and_paste(hwnd, message)
    pyautogui.press('enter')
    time.sleep(random.uniform(*SEND_DELAY))


# ──────────────────────────────────────────────
# 공지(게시판) 등록 시도
# ──────────────────────────────────────────────

def try_post_as_notice(hwnd: int) -> bool:
    """
    마지막으로 전송된 메시지를 공지로 등록을 시도합니다.
    채팅창 메시지 영역에서 우클릭 → '공지로 등록' 메뉴 선택.
    실패 시 False 반환 (일반 메시지는 이미 전송됨).
    """
    try:
        left, top, right, bottom = win32gui.GetWindowRect(hwnd)
        msg_x = (left + right) // 2
        msg_y = bottom - 130  # 입력창 바로 위 영역 (마지막 메시지 근처)

        # 우클릭으로 컨텍스트 메뉴 열기
        pyautogui.rightClick(msg_x, msg_y)
        time.sleep(0.8)

        # 공지로 등록 메뉴 항목 탐색
        desktop = Desktop(backend='uia')
        menu_items = []
        for win in desktop.windows():
            try:
                if win.is_visible() and win.window_text() == '':
                    items = win.children()
                    for item in items:
                        txt = item.window_text()
                        if '공지' in txt:
                            menu_items.append(item)
            except Exception:
                pass

        if menu_items:
            menu_items[0].click_input()
            time.sleep(1.0)
            # 확인 다이얼로그 처리
            pyautogui.press('enter')
            time.sleep(0.5)
            logger.info('[완료] 공지로 등록 완료')
            return True
        else:
            # 메뉴를 찾지 못하면 ESC로 닫기
            pyautogui.press('escape')
            logger.warning('공지 메뉴를 찾지 못했습니다 (일반 전송으로 완료됨)')
            return False
    except Exception as e:
        logger.warning(f'공지 등록 실패: {e}')
        try:
            pyautogui.press('escape')
        except Exception:
            pass
        return False


# ──────────────────────────────────────────────
# 채팅방 검색 및 열기 (핵심 개선 부분)
# ──────────────────────────────────────────────

def search_and_open_room(main_hwnd: int, room_name: str) -> Optional[int]:
    """
    카카오톡에서 채팅방을 검색해 열고, 열린 채팅창 핸들을 반환합니다.
    찾지 못하면 None 반환.
    """
    focus_kakao(main_hwnd)

    # 1) Ctrl+F 검색창 열기
    pyautogui.hotkey('ctrl', 'f')
    time.sleep(0.9)

    # 2) 검색창 전체 선택 후 채팅방 이름 붙여넣기 (한글 지원)
    pyautogui.hotkey('ctrl', 'a')
    pyperclip.copy(room_name)
    pyautogui.hotkey('ctrl', 'v')
    time.sleep(SEARCH_WAIT)

    # 3) 첫 번째 결과(채팅방) 선택
    #    - Down 키로 "대화방" 결과로 이동 후 Enter
    pyautogui.press('down')
    time.sleep(0.3)
    pyautogui.press('enter')
    time.sleep(OPEN_WAIT)

    # 4-A) 별도 창이 열렸는지 확인
    chat_hwnd = find_chat_hwnd(room_name)
    if chat_hwnd:
        return chat_hwnd

    # 4-B) Enter가 효과 없었을 경우 다시 Enter
    pyautogui.press('enter')
    time.sleep(OPEN_WAIT)
    chat_hwnd = find_chat_hwnd(room_name)
    if chat_hwnd:
        return chat_hwnd

    # 4-C) 메인 창 내 패널에 열렸을 가능성 → 메인 창을 반환
    #       (메인 창 오른쪽 패널 입력영역에 대응)
    logger.info(f'"{room_name}": 별도 채팅창 없음 → 메인 창 패널로 시도')
    return None   # None이면 호출부에서 메인 창 패널로 처리


# ──────────────────────────────────────────────
# 채팅방 캐시 업데이트
# ──────────────────────────────────────────────

def cache_room(room_name: str) -> None:
    """성공적으로 메시지를 보낸 채팅방 이름을 Supabase에 저장합니다."""
    try:
        supabase.table('rooms_cache').upsert({
            'room_name': room_name,
            'last_seen': datetime.now(timezone.utc).isoformat(),
        }).execute()
    except Exception as e:
        logger.debug(f'채팅방 캐시 업데이트 실패: {e}')


# ──────────────────────────────────────────────
# 메시지 전송 메인 함수
# ──────────────────────────────────────────────

def send_to_room(
    main_hwnd: int,
    room_name: str,
    message: str,
    image_url: Optional[str],
    is_notice: bool,
) -> tuple[bool, str]:
    """
    단일 채팅방에 메시지(+이미지)를 전송합니다.
    반환: (성공여부, 실패원인)
    """
    img_paths: list[tuple[str, bool]] = []  # (path, is_temp)
    try:
        # 이미지 준비: JSON 배열 또는 단일 URL/경로 모두 지원
        if image_url:
            raw_urls: list[str] = []
            try:
                parsed = json.loads(image_url)
                raw_urls = parsed if isinstance(parsed, list) else [image_url]
            except (json.JSONDecodeError, TypeError):
                raw_urls = [image_url]

            for raw in raw_urls:
                try:
                    path = resolve_image(raw)
                    is_temp = raw.startswith(('http://', 'https://'))
                    img_paths.append((path, is_temp))
                except Exception as e:
                    logger.warning(f'이미지 준비 실패 (건너뜀): {e}')

        # 채팅방 열기
        chat_hwnd = search_and_open_room(main_hwnd, room_name)

        if chat_hwnd:
            force_foreground(chat_hwnd)
            time.sleep(0.5)
        else:
            # 메인 창 패널 모드: 메인 창에서 우측 패널 사용
            chat_hwnd = main_hwnd

        # ① 이미지 전송 (여러 장 순서대로)
        for img_path, _ in img_paths:
            copy_image_to_clipboard(img_path)
            _send_image_from_clipboard(chat_hwnd)

        # ② 텍스트 전송
        if message.strip():
            _type_and_send_text(chat_hwnd, message)

        # ③ 공지 등록 (요청 시)
        if is_notice and chat_hwnd != main_hwnd:
            try_post_as_notice(chat_hwnd)

        # ④ 채팅창 닫기 (메인 창 패널이 아닌 경우)
        if chat_hwnd != main_hwnd:
            try:
                win32gui.PostMessage(chat_hwnd, win32con.WM_CLOSE, 0, 0)
                time.sleep(0.4)
            except Exception:
                pass

        # ⑤ 성공 캐시 저장
        cache_room(room_name)
        return True, ''

    except Exception as e:
        return False, str(e)

    finally:
        # URL에서 다운로드한 임시 파일만 삭제 (로컬 원본은 유지)
        for img_path, is_temp in img_paths:
            if is_temp:
                try:
                    os.remove(img_path)
                except Exception:
                    pass


# ──────────────────────────────────────────────
# DB 업데이트 helpers
# ──────────────────────────────────────────────

def mark_status(schedule_id: str, status: str) -> None:
    supabase.table('schedules').update({'status': status}).eq('id', schedule_id).execute()


def mark_room_done(room_id: str, error_msg: Optional[str] = None) -> None:
    if error_msg:
        # 실패: sent_at 설정하지 않음 (UI에서 성공으로 오인되지 않도록)
        payload: dict = {'error_msg': error_msg}
    else:
        payload = {'sent_at': datetime.now(timezone.utc).isoformat()}
    supabase.table('target_rooms').update(payload).eq('id', room_id).execute()


# ──────────────────────────────────────────────
# 예약 처리
# ──────────────────────────────────────────────

def process_schedule(schedule: dict) -> None:
    sid      = schedule['id']
    message  = schedule['message'] or ''
    image_url= schedule.get('image_url')
    is_notice= bool(schedule.get('is_notice', False))

    logger.info(f'[처리] 시작 | {sid[:8]}...')
    mark_status(sid, 'PROCESSING')

    rooms_result = supabase.table('target_rooms').select('*').eq('schedule_id', sid).execute()
    rooms = rooms_result.data or []

    if not rooms:
        logger.warning('전송할 채팅방 없음')
        mark_status(sid, 'FAILED')
        return

    if not ensure_kakao_running():
        logger.error('카카오톡 실행 불가 → FAILED')
        mark_status(sid, 'FAILED')
        return

    main_hwnd = find_kakao_hwnd()
    if not main_hwnd:
        logger.error('카카오톡 창을 찾을 수 없음 → FAILED')
        mark_status(sid, 'FAILED')
        return

    all_ok = True
    for room in rooms:
        room_name = room['room_name']
        success, err = False, ''
        try:
            success, err = send_to_room(main_hwnd, room_name, message, image_url, is_notice)
        except Exception as e:
            err = str(e)

        if success:
            mark_room_done(room['id'])
            logger.info(f'  [OK] {room_name}')
        else:
            all_ok = False
            mark_room_done(room['id'], err or '전송 실패')
            logger.error(f'  [실패] {room_name}: {err}')

        time.sleep(random.uniform(*SEND_DELAY))

    mark_status(sid, 'SUCCESS' if all_ok else 'FAILED')
    logger.info(f'완료 | {sid[:8]}... → {"SUCCESS" if all_ok else "FAILED"}')


def poll_schedules() -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        result = (
            supabase.table('schedules')
            .select('*')
            .eq('status', 'PENDING')
            .lte('reserved_at', now_iso)
            .execute()
        )
        schedules = result.data or []
        if not schedules:
            return
        logger.info(f'[폴링] 처리 대상: {len(schedules)}건')
        for s in schedules:
            try:
                process_schedule(s)
            except Exception as e:
                logger.error(f'예약 처리 오류: {e}')
                try: mark_status(s['id'], 'FAILED')
                except Exception: pass
    except Exception as e:
        logger.error(f'Supabase 조회 오류: {e}')


# ──────────────────────────────────────────────
# 진입점
# ──────────────────────────────────────────────

def main() -> None:
    logger.info('=' * 55)
    logger.info('카카오톡 예약 메시지 에이전트 v2 시작')
    logger.info(f'폴링 {POLL_INTERVAL}초 | 하트비트 {HEARTBEAT_SEC}초')
    logger.info('중단: Ctrl+C  |  마우스를 화면 모서리로 이동하면 긴급 정지')
    logger.info('=' * 55)

    # 하트비트 백그라운드 스레드 시작
    hb = threading.Thread(target=heartbeat_loop, daemon=True)
    hb.start()

    while True:
        try:
            poll_schedules()
        except KeyboardInterrupt:
            logger.info('에이전트 종료')
            break
        except Exception as e:
            logger.error(f'메인 루프 오류: {e}')
        time.sleep(POLL_INTERVAL)


if __name__ == '__main__':
    main()
