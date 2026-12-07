import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

// .env 파일 직접 로드 및 파싱 함수
async function loadEnv() {
    try {
        // 브라우저 캐시 방지를 위해 타임스탬프 및 no-store 옵션 적용
        const response = await fetch('./.env?t=' + Date.now(), { cache: 'no-store' });
        if (!response.ok) {
            console.warn('.env 파일을 로드할 수 없습니다.');
            return {};
        }
        const text = await response.text();
        const env = {};
        text.split('\n').forEach(line => {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith('#')) {
                const [key, ...values] = trimmed.split('=');
                if (key) {
                    let val = values.join('=').trim();
                    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
                        val = val.slice(1, -1);
                    }
                    env[key.trim()] = val;
                }
            }
        });
        return env;
    } catch (error) {
        console.error('.env 파싱 실패:', error);
        return {};
    }
}

const env = await loadEnv();
const supabaseUrl = env.SUPABASE_URL || '';
const supabaseKey = env.SUPABASE_KEY || '';
const googleMapsKey = env.GOOGLE_MAPS_KEY || env.GOOGLE_MAP_KEY || '';

if (!supabaseUrl || !supabaseKey) {
    console.error('⚠️ .env 파일에 SUPABASE_URL 또는 SUPABASE_KEY가 정확히 설정되어 있지 않습니다.');
}

const supabase = createClient(supabaseUrl, supabaseKey);

// 로컬 날짜를 YYYY-MM-DD 포맷으로 변환하는 헬퍼 함수 (UTC 타임존 오프셋/하루 밀림 방지)
function formatDateToYYYYMMDD(date) {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// DOM Elements
const screens = {
    login: document.getElementById('loginScreen'),
    dashboard: document.getElementById('dashboardScreen'),
    calendar: document.getElementById('calendarScreen'),
    ledger: document.getElementById('ledgerScreen'),
    map: document.getElementById('mapScreen')
};

// Global State
let allSchedules = [];
let currentMonthDate = new Date();
let selectedDate = new Date();
let editingEventId = null;

// ==========================================
// 1. Auth & Routing (로그인 및 화면 전환)
// ==========================================
function showScreen(screenName) {
    Object.values(screens).forEach(s => s.classList.add('hidden'));
    screens[screenName].classList.remove('hidden');
}

// 세션(출입증) 감지
supabase.auth.onAuthStateChange((event, session) => {
    if (session) {
        showScreen('dashboard');
        loadDashboardData();
    } else {
        showScreen('login');
    }
});

// 로그인 버튼 클릭
document.getElementById('loginBtn').addEventListener('click', async () => {
    const email = document.getElementById('emailInput').value.trim();
    const password = document.getElementById('passwordInput').value.trim();
    const statusEl = document.getElementById('loginStatus');
    if (statusEl) statusEl.textContent = '';

    if (!email || !password) return alert("이메일과 비밀번호를 입력하세요.");

    console.log("Supabase 로그인 시도 중...", email);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
        console.error("Supabase 로그인 실패 상세 에러:", error);
        let msg = `로그인 실패: ${error.message}`;
        if (error.message.includes("Invalid login credentials")) {
            msg += "\n\n💡 등록되지 않은 계정이거나 이메일/비밀번호가 올바르지 않습니다.\n아래 [회원가입] 버튼을 눌러 먼저 계정을 생성해 보세요!";
        }
        if (statusEl) statusEl.textContent = error.message;
        alert(msg);
    } else {
        console.log("로그인 성공 세션:", data);
    }
});

// 회원가입 버튼 클릭
const signUpBtn = document.getElementById('signUpBtn');
if (signUpBtn) {
    signUpBtn.addEventListener('click', async () => {
        const email = document.getElementById('emailInput').value.trim();
        const password = document.getElementById('passwordInput').value.trim();
        const statusEl = document.getElementById('loginStatus');
        if (statusEl) statusEl.textContent = '';

        if (!email || !password) return alert("회원가입에 사용할 이메일과 비밀번호를 입력하세요.");
        if (password.length < 6) return alert("비밀번호는 최소 6자리 이상이어야 합니다.");

        console.log("Supabase 회원가입 시도 중...", email);
        const { data, error } = await supabase.auth.signUp({ email, password });

        if (error) {
            console.error("Supabase 회원가입 실패 상세 에러:", error);
            if (statusEl) statusEl.textContent = error.message;
            alert(`회원가입 실패: ${error.message}`);
        } else {
            console.log("회원가입 결과:", data);
            if (data.user && data.session) {
                alert("🎉 회원가입 성공! 로그인 되었습니다.");
            } else if (data.user && !data.session) {
                alert("🎉 회원가입 신청 완료!\n입력하신 이메일로 전송된 인증 링크를 확인하신 후 로그인해 주세요.");
            }
        }
    });
}

// 엔터키 이벤트 바인딩
const emailInput = document.getElementById('emailInput');
const passwordInput = document.getElementById('passwordInput');
if (passwordInput) {
    passwordInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') document.getElementById('loginBtn').click();
    });
}
if (emailInput) {
    emailInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') passwordInput.focus();
    });
}

// 로그아웃
document.getElementById('logoutBtn').addEventListener('click', () => supabase.auth.signOut());

// 대시보드 -> 달력 이동
document.getElementById('goToCalendarBtn').addEventListener('click', () => {
    showScreen('calendar');
    loadCalendarData();
});

// 달력 -> 대시보드 이동
document.getElementById('backToDashBtn').addEventListener('click', () => {
    showScreen('dashboard');
    loadDashboardData();
});

// ==========================================
// 2. Dashboard Logic
// ==========================================
async function loadDashboardData() {
    // 오늘 일정 가져오기
    const today = formatDateToYYYYMMDD(new Date());
    const { data } = await supabase.from('schedules').select('*').eq('date', today);

    const listEl = document.getElementById('todayScheduleList');
    listEl.innerHTML = '';

    if (!data || data.length === 0) {
        listEl.innerHTML = '<p style="color:var(--gray)">일정이 없습니다.</p>';
    } else {
        data.forEach(plan => {
            const p = document.createElement('p');
            p.textContent = `• ${plan.title}`;
            listEl.appendChild(p);
        });
    }
}

// ==========================================
// 3. Calendar Logic (달력 그리기)
// ==========================================
async function loadCalendarData() {
    const { data } = await supabase.from('schedules').select('*').order('date', { ascending: true });
    allSchedules = data || [];
    renderCalendar();
}

// 문자열을 해시값으로 변환하여 색상 생성 (Flutter의 title.hashCode와 유사한 로직)
function getColorForTitle(title) {
    let hash = 0;
    for (let i = 0; i < title.length; i++) {
        hash = title.charCodeAt(i) + ((hash << 5) - hash);
    }
    return `hsl(${Math.abs(hash) % 360}, 65%, 55%)`;
}

function renderCalendar() {
    const year = currentMonthDate.getFullYear();
    const month = currentMonthDate.getMonth(); // 0~11

    document.getElementById('currentMonthYear').textContent = `${year}. ${(month + 1).toString().padStart(2, '0')}`;

    const firstDay = new Date(year, month, 1).getDay(); // 0(일) ~ 6(토)
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const grid = document.getElementById('calendarGrid');
    grid.innerHTML = '';

    const todayStr = formatDateToYYYYMMDD(new Date());
    const selectedStr = formatDateToYYYYMMDD(selectedDate);

    // 빈 칸 채우기
    for (let i = 0; i < firstDay; i++) {
        const div = document.createElement('div');
        grid.appendChild(div);
    }

    // 날짜 셀 생성
    for (let day = 1; day <= daysInMonth; day++) {
        const cell = document.createElement('div');
        cell.className = 'cal-cell';

        const cellDate = new Date(year, month, day);
        const dateStr = formatDateToYYYYMMDD(cellDate);

        // 요일 색상 설정
        const weekDay = cellDate.getDay();
        if (weekDay === 0) cell.classList.add('sunday');
        if (weekDay === 6) cell.classList.add('saturday');

        // 선택 & 오늘 표시
        if (dateStr === todayStr) cell.classList.add('today');
        if (dateStr === selectedStr) cell.classList.add('selected');

        // 날짜 텍스트
        cell.innerHTML = `<span class="day-num">${day}</span>`;

        // 이벤트 바 그리기 (최대 2개)
        const cellEvents = allSchedules.filter(s => {
            const start = s.date;
            const end = s.end_date || s.date;
            return dateStr >= start && dateStr <= end;
        });

        let eventCount = 0;
        cellEvents.forEach(e => {
            if (eventCount >= 2) return;
            const bar = document.createElement('div');
            bar.className = 'event-bar';
            bar.style.backgroundColor = getColorForTitle(e.title);
            bar.textContent = dateStr === e.date ? e.title : ' '; // 시작일만 제목 표시
            cell.appendChild(bar);
            eventCount++;
        });

        // 클릭 이벤트
        cell.addEventListener('click', () => {
            selectedDate = cellDate;
            renderCalendar();
        });

        grid.appendChild(cell);
    }

    renderSelectedEvents();
}

function renderSelectedEvents() {
    const list = document.getElementById('eventList');
    list.innerHTML = '';

    const dateStr = formatDateToYYYYMMDD(selectedDate);
    const dayEvents = allSchedules.filter(s => {
        const end = s.end_date || s.date;
        return dateStr >= s.date && dateStr <= end;
    });

    if (dayEvents.length === 0) {
        list.innerHTML = '<li style="justify-content:center; color:#999;">일정이 없습니다.</li>';
        return;
    }

    dayEvents.forEach(e => {
        const li = document.createElement('li');
        li.innerHTML = `
            <div class="event-info">
                <h4>${e.title}</h4>
                <p>${e.context || ''}</p>
            </div>
            <button class="delete-btn" data-id="${e.id}"><i class="fa-solid fa-trash"></i></button>
        `;

        // 수정 기능 (리스트 아이템 클릭)
        li.querySelector('.event-info').addEventListener('click', () => openModal(e));

        // 삭제 기능
        li.querySelector('.delete-btn').addEventListener('click', async (evt) => {
            evt.stopPropagation();
            if (confirm('삭제하시겠습니까?')) {
                await supabase.from('schedules').delete().eq('id', e.id);
                loadCalendarData(); // 갱신
            }
        });

        list.appendChild(li);
    });
}

// 달력 좌우 버튼
document.getElementById('prevMonth').addEventListener('click', () => {
    currentMonthDate.setMonth(currentMonthDate.getMonth() - 1);
    renderCalendar();
});
document.getElementById('nextMonth').addEventListener('click', () => {
    currentMonthDate.setMonth(currentMonthDate.getMonth() + 1);
    renderCalendar();
});


// ==========================================
// 4. Modal Logic (추가 / 수정)
// ==========================================
const modal = document.getElementById('scheduleModal');
const mTitle = document.getElementById('modalTitle');
const mSub = document.getElementById('modalSubject');
const mCtx = document.getElementById('modalContext');
const mStart = document.getElementById('modalStartDate');
const mEnd = document.getElementById('modalEndDate');

function openModal(event = null) {
    modal.classList.remove('hidden');
    if (event) {
        // 수정 모드
        editingEventId = event.id;
        mTitle.textContent = "일정 수정";
        mSub.value = event.title;
        mCtx.value = event.context || '';
        mStart.value = event.date;
        mEnd.value = event.end_date || event.date;
    } else {
        // 추가 모드
        editingEventId = null;
        mTitle.textContent = "일정 추가";
        mSub.value = '';
        mCtx.value = '';
        const selStr = formatDateToYYYYMMDD(selectedDate);
        mStart.value = selStr;
        mEnd.value = selStr;
    }
}

function closeModal() { modal.classList.add('hidden'); }

document.getElementById('fabAddBtn').addEventListener('click', () => openModal());
document.getElementById('modalCancelBtn').addEventListener('click', closeModal);

document.getElementById('modalSaveBtn').addEventListener('click', async () => {
    const title = mSub.value.trim();
    if (!title) return alert('제목을 입력하세요.');

    const dataObj = {
        title: title,
        context: mCtx.value,
        date: mStart.value,
        end_date: mEnd.value
    };

    if (editingEventId) {
        await supabase.from('schedules').update(dataObj).eq('id', editingEventId);
    } else {
        await supabase.from('schedules').insert([dataObj]);
    }

    closeModal();
    loadCalendarData(); // 갱신
});

// ==========================================
// 5. Ledger (나의 가계부) Logic
// ==========================================
let allLedgerItems = [];
let ledgerCurrentDate = new Date();
let currentLedgerViewMode = 'list'; // 'list' or 'calendar'
let selectedLedgerCalendarDate = null;

const EXPENSE_CATEGORIES = [
    { value: '식비', label: '🍽️ 식비' },
    { value: '쇼핑', label: '🛍️ 쇼핑' },
    { value: '교통', label: '🚗 교통' },
    { value: '주거/통신', label: '🏠 주거/통신' },
    { value: '기타', label: '📌 기타' },
    { value: 'custom', label: '✏️ 직접 입력' }
];

const INCOME_CATEGORIES = [
    { value: '월급', label: '💰 월급' },
    { value: '부수입', label: '💵 부수입' },
    { value: '용돈', label: '🎁 용돈' },
    { value: '기타', label: '📌 기타' },
    { value: 'custom', label: '✏️ 직접 입력' }
];

document.getElementById('goToLedgerBtn').addEventListener('click', () => {
    showScreen('ledger');
    loadLedgerData();
});

document.getElementById('backFromLedgerBtn').addEventListener('click', () => {
    showScreen('dashboard');
    loadDashboardData();
});

// 가계부 뷰 전환 버튼 이벤트 (리스트 / 달력 / 나의 재산)
document.getElementById('ledgerViewListBtn').addEventListener('click', () => {
    currentLedgerViewMode = 'list';
    document.getElementById('ledgerViewListBtn').classList.add('active');
    document.getElementById('ledgerViewCalBtn').classList.remove('active');
    document.getElementById('ledgerViewAssetBtn').classList.remove('active');
    document.getElementById('ledgerListView').classList.remove('hidden');
    document.getElementById('ledgerCalendarView').classList.add('hidden');
    document.getElementById('ledgerAssetView').classList.add('hidden');
});

document.getElementById('ledgerViewCalBtn').addEventListener('click', () => {
    currentLedgerViewMode = 'calendar';
    document.getElementById('ledgerViewCalBtn').classList.add('active');
    document.getElementById('ledgerViewListBtn').classList.remove('active');
    document.getElementById('ledgerViewAssetBtn').classList.remove('active');
    document.getElementById('ledgerCalendarView').classList.remove('hidden');
    document.getElementById('ledgerListView').classList.add('hidden');
    document.getElementById('ledgerAssetView').classList.add('hidden');
    renderLedgerCalendar();
});

document.getElementById('ledgerViewAssetBtn').addEventListener('click', () => {
    currentLedgerViewMode = 'asset';
    document.getElementById('ledgerViewAssetBtn').classList.add('active');
    document.getElementById('ledgerViewListBtn').classList.remove('active');
    document.getElementById('ledgerViewCalBtn').classList.remove('active');
    document.getElementById('ledgerAssetView').classList.remove('hidden');
    document.getElementById('ledgerListView').classList.add('hidden');
    document.getElementById('ledgerCalendarView').classList.add('hidden');
    loadAssetData();
});

// 타입(지출/수입) 변경 시 카테고리 셀렉트옵션 업데이트
document.querySelectorAll('input[name="ledgerType"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
        updateCategoryDropdown(e.target.value);
    });
});

function updateCategoryDropdown(type) {
    const catSelect = document.getElementById('ledgerCategory');
    const customInput = document.getElementById('customCategoryInput');
    const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

    catSelect.innerHTML = categories.map(c => `<option value="${c.value}">${c.label}</option>`).join('');
    catSelect.value = categories[0].value;
    customInput.classList.add('hidden');
    customInput.value = '';
}

// 카테고리 직접 입력 선택 처리
document.getElementById('ledgerCategory').addEventListener('change', (e) => {
    const customInput = document.getElementById('customCategoryInput');
    if (e.target.value === 'custom') {
        customInput.classList.remove('hidden');
        customInput.focus();
    } else {
        customInput.classList.add('hidden');
        customInput.value = '';
    }
});

// 가계부 날짜 기본값 세팅
document.getElementById('ledgerDate').value = formatDateToYYYYMMDD(new Date());

async function loadLedgerData() {
    let dbItems = null;
    try {
        const { data, error } = await supabase.from('ledgers').select('*').order('date', { ascending: false });
        if (!error && data) {
            dbItems = data;
        } else if (error) {
            console.warn('Supabase ledgers 테이블 조회 실패. 로컬스토리지 병합 사용:', error.message);
        }
    } catch (e) {
        console.warn('Supabase ledgers 조회 중 예외 발생:', e);
    }

    const localItems = JSON.parse(localStorage.getItem('my_ledgers') || '[]');
    if (dbItems !== null) {
        const mergedMap = new Map();
        localItems.forEach(item => mergedMap.set(String(item.id), item));
        dbItems.forEach(item => mergedMap.set(String(item.id), item));
        allLedgerItems = Array.from(mergedMap.values()).sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
        localStorage.setItem('my_ledgers', JSON.stringify(allLedgerItems));
    } else {
        allLedgerItems = localItems;
    }

    renderLedger();
    if (currentLedgerViewMode === 'calendar') {
        renderLedgerCalendar();
    }
}

function renderLedger() {
    let income = 0;
    let expense = 0;

    const listEl = document.getElementById('ledgerList');
    listEl.innerHTML = '';

    if (allLedgerItems.length === 0) {
        listEl.innerHTML = '<li style="justify-content:center; color:#999;">가계부 내역이 없습니다.</li>';
    } else {
        allLedgerItems.forEach(item => {
            const amount = parseInt(item.amount, 10) || 0;
            if (item.type === 'income') {
                income += amount;
            } else {
                expense += amount;
            }

            const li = document.createElement('li');
            const isIncome = item.type === 'income';
            const colorClass = isIncome ? '#10B981' : '#EF4444';
            const sign = isIncome ? '+' : '-';
            const category = item.category || '기타';
            const catBadgeClass = isIncome ? 'income-cat' : 'expense-cat';

            li.innerHTML = `
                <div class="event-info">
                    <h4><span class="ledger-cat-badge ${catBadgeClass}">${category}</span> ${item.title}</h4>
                    <p style="color: ${colorClass}; font-weight: bold;">${sign}${amount.toLocaleString('ko-KR')}원 (${item.date})</p>
                </div>
                <button class="delete-btn" data-id="${item.id}"><i class="fa-solid fa-trash"></i></button>
            `;

            li.querySelector('.delete-btn').addEventListener('click', async () => {
                if (confirm('해당 내역을 삭제하시겠습니까?')) {
                    deleteLedgerItem(item.id);
                }
            });

            listEl.appendChild(li);
        });
    }

    const balance = income - expense;
    document.getElementById('totalIncome').textContent = `${income.toLocaleString('ko-KR')}원`;
    document.getElementById('totalExpense').textContent = `${expense.toLocaleString('ko-KR')}원`;
    document.getElementById('totalBalance').textContent = `${balance.toLocaleString('ko-KR')}원`;
}

document.getElementById('addLedgerBtn').addEventListener('click', async () => {
    const type = document.querySelector('input[name="ledgerType"]:checked').value;
    const title = document.getElementById('ledgerTitle').value.trim();
    const amountStr = document.getElementById('ledgerAmount').value.trim();
    const date = document.getElementById('ledgerDate').value;
    let category = document.getElementById('ledgerCategory').value;

    if (category === 'custom') {
        category = document.getElementById('customCategoryInput').value.trim() || '기타';
    }

    if (!title || !amountStr) return alert('제목과 금액을 입력해 주세요.');
    const amount = parseInt(amountStr, 10);
    if (isNaN(amount) || amount <= 0) return alert('올바른 금액을 입력해 주세요.');

    const newItem = {
        id: Date.now().toString(),
        type: type,
        category: category,
        title: title,
        amount: amount,
        date: date
    };

    // 1. 화면 및 로컬스토리지 즉시 추가 (사용자 입력 반응성 최우선)
    allLedgerItems.unshift(newItem);
    localStorage.setItem('my_ledgers', JSON.stringify(allLedgerItems));
    renderLedger();
    if (currentLedgerViewMode === 'calendar') {
        renderLedgerCalendar();
    }

    document.getElementById('ledgerTitle').value = '';
    document.getElementById('ledgerAmount').value = '';

    // 2. Supabase DB 저장 시도 및 컬럼 미존재 Fallback
    try {
        let { error } = await supabase.from('ledgers').insert([newItem]);
        
        // DB에 category 컬럼이 없는 경우 category 제거 후 2차 저 시도
        if (error && (error.message.includes('category') || error.code === 'PGRST204')) {
            console.warn('DB에 category 컬럼이 없습니다. category 없이 2차 저장 시도...');
            const fallbackItem = {
                id: newItem.id,
                type: newItem.type,
                title: newItem.title,
                amount: newItem.amount,
                date: newItem.date
            };
            const res2 = await supabase.from('ledgers').insert([fallbackItem]);
            error = res2.error;
        }

        if (error) {
            console.error('Supabase DB 저장 에러 상세:', error);
            if (error.code === '42501' || error.message.includes('row-level security')) {
                alert('⚠️ Supabase 권한(RLS) 설정으로 인해 DB 저장이 거부되었습니다.\n로컬에는 안전하게 저장되었습니다.\n\n해결 방법: Supabase SQL Editor에서 RLS를 해제하거나 정책을 추가해 주세요.');
            }
        } else {
            console.log('✅ Supabase DB 저장 성공!', newItem);
            await loadLedgerData();
        }
    } catch (e) {
        console.error('Supabase 저장 예외 발생:', e);
    }
});

async function deleteLedgerItem(id) {
    allLedgerItems = allLedgerItems.filter(item => String(item.id) !== String(id));
    localStorage.setItem('my_ledgers', JSON.stringify(allLedgerItems));
    renderLedger();
    if (currentLedgerViewMode === 'calendar') {
        renderLedgerCalendar();
    }

    try {
        const { error } = await supabase.from('ledgers').delete().eq('id', id);
        if (error) {
            console.warn('Supabase 내역 삭제 실패:', error.message);
        }
    } catch (e) {
        console.warn('Supabase 내역 삭제 예외:', e);
    }
}

// 가계부 달력 네비게이션 이벤트
document.getElementById('prevLedgerMonth').addEventListener('click', () => {
    ledgerCurrentDate.setMonth(ledgerCurrentDate.getMonth() - 1);
    renderLedgerCalendar();
});

document.getElementById('nextLedgerMonth').addEventListener('click', () => {
    ledgerCurrentDate.setMonth(ledgerCurrentDate.getMonth() + 1);
    renderLedgerCalendar();
});

function renderLedgerCalendar() {
    const year = ledgerCurrentDate.getFullYear();
    const month = ledgerCurrentDate.getMonth();

    document.getElementById('currentLedgerMonthYear').textContent = `${year}. ${String(month + 1).padStart(2, '0')}`;

    const grid = document.getElementById('ledgerCalendarGrid');
    grid.innerHTML = '';

    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();

    // 일별 수입/지출 집계
    const dailyStats = {};
    allLedgerItems.forEach(item => {
        if (!item.date) return;
        if (!dailyStats[item.date]) {
            dailyStats[item.date] = { income: 0, expense: 0 };
        }
        const amt = parseInt(item.amount, 10) || 0;
        if (item.type === 'income') {
            dailyStats[item.date].income += amt;
        } else {
            dailyStats[item.date].expense += amt;
        }
    });

    // 빈 칸 (전월)
    for (let i = 0; i < firstDay; i++) {
        const emptyCell = document.createElement('div');
        emptyCell.className = 'day-cell empty';
        grid.appendChild(emptyCell);
    }

    const todayStr = formatDateToYYYYMMDD(new Date());

    for (let d = 1; d <= lastDate; d++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const cell = document.createElement('div');
        cell.className = 'day-cell';

        if (dateStr === todayStr) cell.classList.add('today');
        if (selectedLedgerCalendarDate === dateStr) cell.classList.add('selected');

        const stat = dailyStats[dateStr] || { income: 0, expense: 0 };

        let badgesHtml = '';
        if (stat.income > 0) {
            const incText = stat.income >= 10000 ? `+${(stat.income/10000).toFixed(1)}만` : `+${stat.income.toLocaleString()}`;
            badgesHtml += `<div class="ledger-day-income" title="+${stat.income.toLocaleString()}원">${incText}</div>`;
        }
        if (stat.expense > 0) {
            const expText = stat.expense >= 10000 ? `-${(stat.expense/10000).toFixed(1)}만` : `-${stat.expense.toLocaleString()}`;
            badgesHtml += `<div class="ledger-day-expense" title="-${stat.expense.toLocaleString()}원">${expText}</div>`;
        }

        cell.innerHTML = `
            <span class="day-num">${d}</span>
            <div style="display:flex; flex-direction:column; width:100%; align-items:center;">
                ${badgesHtml}
            </div>
        `;

        cell.addEventListener('click', () => {
            selectedLedgerCalendarDate = dateStr;
            renderLedgerCalendar();
            renderSelectedLedgerDateList(dateStr);
        });

        grid.appendChild(cell);
    }
}

function renderSelectedLedgerDateList(dateStr) {
    const titleEl = document.getElementById('selectedLedgerDateTitle');
    const listEl = document.getElementById('selectedLedgerDateList');
    titleEl.textContent = `📅 ${dateStr} 내역 상세`;
    listEl.innerHTML = '';

    const itemsOnDate = allLedgerItems.filter(item => item.date === dateStr);
    if (itemsOnDate.length === 0) {
        listEl.innerHTML = '<li style="justify-content:center; color:#999;">등록된 내역이 없습니다.</li>';
        return;
    }

    itemsOnDate.forEach(item => {
        const amount = parseInt(item.amount, 10) || 0;
        const isIncome = item.type === 'income';
        const colorClass = isIncome ? '#10B981' : '#EF4444';
        const sign = isIncome ? '+' : '-';
        const category = item.category || '기타';
        const catBadgeClass = isIncome ? 'income-cat' : 'expense-cat';

        const li = document.createElement('li');
        li.innerHTML = `
            <div class="event-info">
                <h4><span class="ledger-cat-badge ${catBadgeClass}">${category}</span> ${item.title}</h4>
                <p style="color: ${colorClass}; font-weight: bold;">${sign}${amount.toLocaleString('ko-KR')}원</p>
            </div>
            <button class="delete-btn" data-id="${item.id}"><i class="fa-solid fa-trash"></i></button>
        `;

        li.querySelector('.delete-btn').addEventListener('click', async () => {
            if (confirm('해당 내역을 삭제하시겠습니까?')) {
                await deleteLedgerItem(item.id);
                renderSelectedLedgerDateList(dateStr);
            }
        });

        listEl.appendChild(li);
    });
}

// ==========================================
// 5-1. My Asset (나의 재산 & 변동 그래프) Logic
// ==========================================
let allAssetItems = [];

// 재산 기본 날짜 세팅
const assetDateInput = document.getElementById('assetDate');
if (assetDateInput) assetDateInput.value = formatDateToYYYYMMDD(new Date());

// 한글 화폐 단위 변환 헬퍼 (예: 1억 5,000만원 / 8,500만원)
function formatKoreanMoney(num) {
    if (num === null || num === undefined || isNaN(num)) return '0원';
    const isNegative = num < 0;
    const absNum = Math.abs(num);
    const uk = Math.floor(absNum / 100000000);
    const man = Math.floor((absNum % 100000000) / 10000);
    const remainder = absNum % 10000;

    let parts = [];
    if (uk > 0) parts.push(`${uk}억`);
    if (man > 0) parts.push(`${man.toLocaleString()}만`);
    if (remainder > 0 && uk === 0) parts.push(`${remainder.toLocaleString()}`);

    if (parts.length === 0) return '0원';
    return (isNegative ? '-' : '') + parts.join(' ') + '원';
}

async function loadAssetData() {
    let dbAssets = null;
    try {
        const { data, error } = await supabase.from('assets').select('*').order('date', { ascending: true });
        if (!error && data) {
            dbAssets = data;
        } else if (error) {
            console.warn('Supabase assets 테이블 조회 실패. 로컬스토리지 병합 사용:', error.message);
        }
    } catch (e) {
        console.warn('Supabase assets 조회 중 예외 발생:', e);
    }

    const localAssets = JSON.parse(localStorage.getItem('my_assets') || '[]');
    if (dbAssets !== null) {
        const mergedMap = new Map();
        localAssets.forEach(a => mergedMap.set(String(a.id), a));
        dbAssets.forEach(a => mergedMap.set(String(a.id), a));
        allAssetItems = Array.from(mergedMap.values()).sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
        localStorage.setItem('my_assets', JSON.stringify(allAssetItems));
    } else {
        allAssetItems = localAssets.sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
    }

    renderAssetView();
}

function renderAssetView() {
    const totalEl = document.getElementById('currentTotalAsset');
    const badgeEl = document.getElementById('assetTrendBadge');
    const listEl = document.getElementById('assetList');
    if (!totalEl || !listEl) return;

    listEl.innerHTML = '';

    if (allAssetItems.length === 0) {
        totalEl.textContent = '0원';
        badgeEl.className = 'asset-trend-badge flat';
        badgeEl.textContent = '기록 없음';
        listEl.innerHTML = '<li style="justify-content:center; color:#999;">등록된 재산 기록이 없습니다.</li>';
        renderAssetChart();
        return;
    }

    // 최신 기록 및 이전 기록 추출 (allAssetItems는 날짜 오름차순)
    const latestItem = allAssetItems[allAssetItems.length - 1];
    const prevItem = allAssetItems.length >= 2 ? allAssetItems[allAssetItems.length - 2] : null;

    const latestAmount = parseInt(latestItem.amount, 10) || 0;
    totalEl.textContent = formatKoreanMoney(latestAmount);

    if (prevItem) {
        const prevAmount = parseInt(prevItem.amount, 10) || 0;
        const diff = latestAmount - prevAmount;
        if (diff > 0) {
            const pct = prevAmount > 0 ? ((diff / prevAmount) * 100).toFixed(1) : '100';
            badgeEl.className = 'asset-trend-badge up';
            badgeEl.innerHTML = `<i class="fa-solid fa-arrow-trend-up"></i> ▲ +${formatKoreanMoney(diff)} (+${pct}%)`;
        } else if (diff < 0) {
            const pct = prevAmount > 0 ? ((Math.abs(diff) / prevAmount) * 100).toFixed(1) : '100';
            badgeEl.className = 'asset-trend-badge down';
            badgeEl.innerHTML = `<i class="fa-solid fa-arrow-trend-down"></i> ▼ -${formatKoreanMoney(Math.abs(diff))} (-${pct}%)`;
        } else {
            badgeEl.className = 'asset-trend-badge flat';
            badgeEl.innerHTML = `<i class="fa-solid fa-minus"></i> 변동 없음`;
        }
    } else {
        badgeEl.className = 'asset-trend-badge flat';
        badgeEl.textContent = '최초 기록';
    }

    // 리스트는 최신순(내림차순)으로 출력
    const reversedItems = [...allAssetItems].reverse();
    reversedItems.forEach((item) => {
        const amt = parseInt(item.amount, 10) || 0;
        const li = document.createElement('li');
        li.innerHTML = `
            <div class="event-info">
                <h4>${item.title || '자산 기록'}</h4>
                <p style="color: #0284c7; font-weight: bold;">💰 ${formatKoreanMoney(amt)} (${item.date})</p>
            </div>
            <button class="delete-btn" data-id="${item.id}"><i class="fa-solid fa-trash"></i></button>
        `;

        li.querySelector('.delete-btn').addEventListener('click', () => {
            if (confirm(`'${item.date}' 자산 기록을 삭제하시겠습니까?`)) {
                deleteAssetRecord(item.id);
            }
        });

        listEl.appendChild(li);
    });

    renderAssetChart();
}

// Canvas 기반 라인 차트 렌더링 엔진 (순수 JS, 무의존성)
function renderAssetChart() {
    const canvas = document.getElementById('assetChartCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const container = canvas.parentElement;
    const width = container.clientWidth || 340;
    const height = 200;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, width, height);

    if (allAssetItems.length === 0) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('재산 기록을 추가하면 변동 그래프가 나타납니다.', width / 2, height / 2);
        return;
    }

    const paddingLeft = 35;
    const paddingRight = 35;
    const paddingTop = 35;
    const paddingBottom = 35;

    const chartW = width - paddingLeft - paddingRight;
    const chartH = height - paddingTop - paddingBottom;

    const amounts = allAssetItems.map(a => parseInt(a.amount, 10) || 0);
    let minVal = Math.min(...amounts);
    let maxVal = Math.max(...amounts);

    if (minVal === maxVal) {
        minVal = Math.max(0, minVal * 0.9);
        maxVal = maxVal === 0 ? 1000000 : maxVal * 1.1;
    }

    const valRange = maxVal - minVal || 1;

    // 그리드 가로선
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
        const y = paddingTop + (chartH / 3) * i;
        ctx.beginPath();
        ctx.moveTo(paddingLeft, y);
        ctx.lineTo(width - paddingRight, y);
        ctx.stroke();
    }

    // 좌표 포인트 계산
    const points = allAssetItems.map((item, idx) => {
        const amt = parseInt(item.amount, 10) || 0;
        const x = allAssetItems.length === 1 
            ? paddingLeft + chartW / 2 
            : paddingLeft + (chartW / (allAssetItems.length - 1)) * idx;
        const y = paddingTop + chartH - ((amt - minVal) / valRange) * chartH;
        return { x, y, item, amount: amt };
    });

    // 영역 채우기 그라데이션
    if (points.length > 1) {
        const grad = ctx.createLinearGradient(0, paddingTop, 0, paddingTop + chartH);
        grad.addColorStop(0, 'rgba(16, 185, 129, 0.25)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0.0)');

        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
            ctx.lineTo(points[i].x, points[i].y);
        }
        ctx.lineTo(points[points.length - 1].x, paddingTop + chartH);
        ctx.lineTo(points[0].x, paddingTop + chartH);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
    }

    // 꺾은선 그리기
    ctx.beginPath();
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (points.length === 1) {
        ctx.arc(points[0].x, points[0].y, 2, 0, Math.PI * 2);
    } else {
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
            ctx.lineTo(points[i].x, points[i].y);
        }
    }
    ctx.stroke();

    // 포인트 원 및 라벨 그리기
    points.forEach((pt) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#10B981';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        // X축 날짜 라벨 (MM-DD)
        const dateStr = pt.item.date ? pt.item.date.slice(5) : '';
        ctx.fillStyle = '#64748b';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(dateStr, pt.x, height - 10);

        // Y축 금액 라벨
        const shortAmt = formatKoreanMoney(pt.amount);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(shortAmt, pt.x, pt.y - 10);
    });
}

const addAssetBtn = document.getElementById('addAssetBtn');
if (addAssetBtn) {
    addAssetBtn.addEventListener('click', async () => {
        const amountStr = document.getElementById('assetAmount').value.trim();
        const date = document.getElementById('assetDate').value;
        const title = document.getElementById('assetTitle').value.trim() || '자산 기록';

        if (!amountStr || !date) return alert('금액과 날짜를 입력해 주세요.');
        const amount = parseInt(amountStr, 10);
        if (isNaN(amount) || amount < 0) return alert('올바른 자산 금액을 입력해 주세요.');

        const newAsset = {
            id: Date.now().toString(),
            amount: amount,
            date: date,
            title: title
        };

        allAssetItems.push(newAsset);
        allAssetItems.sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
        localStorage.setItem('my_assets', JSON.stringify(allAssetItems));
        renderAssetView();

        document.getElementById('assetAmount').value = '';
        document.getElementById('assetTitle').value = '';

        try {
            const { error } = await supabase.from('assets').insert([newAsset]);
            if (error) {
                console.error('Supabase assets DB 저장 실패:', error);
                if (error.code === '42501' || error.message.includes('row-level security')) {
                    alert('⚠️ Supabase assets RLS 권한 설정으로 인해 DB 저장이 거부되었습니다.\n로컬에는 안전하게 저장되었습니다.');
                }
            } else {
                console.log('✅ Supabase assets DB 저장 성공!', newAsset);
                await loadAssetData();
            }
        } catch (e) {
            console.error('Supabase assets 저장 예외:', e);
        }
    });
}

async function deleteAssetRecord(id) {
    allAssetItems = allAssetItems.filter(a => String(a.id) !== String(id));
    localStorage.setItem('my_assets', JSON.stringify(allAssetItems));
    renderAssetView();

    try {
        const { error } = await supabase.from('assets').delete().eq('id', id);
        if (error) {
            console.warn('Supabase assets 삭제 실패:', error.message);
        }
    } catch (e) {
        console.warn('Supabase assets 삭제 예외:', e);
    }
}

// Window resize 시 차트 재렌더링
window.addEventListener('resize', () => {
    if (currentLedgerViewMode === 'asset') {
        renderAssetChart();
    }
});

// ==========================================
// 6. Map / Drawer (나의 장소 서랍장) Logic
// ==========================================
let savedPlaces = [];
let currentTagFilter = 'all';

// 도시별 서랍 개폐 상태 관리 (기본적으로 모두 펼침)
const drawerOpenState = {
    '부산': true,
    '서울': true,
    '제주': true,
    '강원': true,
    '기타': true
};

const REGION_ICONS = {
    '부산': '🌊',
    '서울': '🏙️',
    '제주': '🌴',
    '강원': '⛰️',
    '기타': '📍'
};

const TAG_ICONS = {
    '음식점': '🍽️',
    '카페': '☕',
    '명소': '🏞️',
    '숙소': '🏨',
    '기타': '📌'
};

document.getElementById('goToMapBtn').addEventListener('click', () => {
    showScreen('map');
    loadMapData();
});

document.getElementById('backFromMapBtn').addEventListener('click', () => {
    showScreen('dashboard');
    loadDashboardData();
});

// 태그 필터 칩 클릭 이벤트
document.querySelectorAll('#tagFilterBar .cat-chip').forEach(chip => {
    chip.addEventListener('click', (e) => {
        document.querySelectorAll('#tagFilterBar .cat-chip').forEach(c => c.classList.remove('active'));
        e.target.classList.add('active');
        currentTagFilter = e.target.getAttribute('data-tag');
        renderDrawers();
    });
});

async function loadMapData() {
    let dbPlaces = null;
    try {
        const { data, error } = await supabase.from('places').select('*').order('created_at', { ascending: false });
        if (!error && data) {
            dbPlaces = data;
        } else if (error) {
            console.warn('Supabase places 테이블 미생성 또는 조회 실패. 로컬스토리지 병합 사용:', error.message);
        }
    } catch (e) {
        console.warn('Supabase places 조회 중 예외 발생:', e);
    }

    const localPlaces = JSON.parse(localStorage.getItem('my_places') || '[]');
    if (dbPlaces !== null) {
        const mergedMap = new Map();
        localPlaces.forEach(p => mergedMap.set(String(p.id), p));
        dbPlaces.forEach(p => mergedMap.set(String(p.id), p));
        savedPlaces = Array.from(mergedMap.values());
        localStorage.setItem('my_places', JSON.stringify(savedPlaces));
    } else {
        savedPlaces = localPlaces;
    }

    renderDrawers();
}

function renderDrawers() {
    const container = document.getElementById('drawersContainer');
    container.innerHTML = '';

    const regions = ['부산', '서울', '제주', '강원', '기타'];

    regions.forEach(region => {
        // 해당 도시의 장소들 추출 (태그 필터 적용)
        let placesInRegion = savedPlaces.filter(p => (p.region || p.category || '기타') === region);
        if (currentTagFilter !== 'all') {
            placesInRegion = placesInRegion.filter(p => (p.tag || '기타') === currentTagFilter);
        }

        const isOpened = drawerOpenState[region] !== false;
        const icon = REGION_ICONS[region] || '📍';

        const drawerCard = document.createElement('div');
        drawerCard.className = 'drawer-card';

        drawerCard.innerHTML = `
            <div class="drawer-header" data-region="${region}">
                <div class="drawer-title-group">
                    <span>${icon} ${region}</span>
                    <span class="drawer-count-badge">${placesInRegion.length}개</span>
                </div>
                <i class="fa-solid ${isOpened ? 'fa-chevron-up' : 'fa-chevron-down'}" style="color: #64748b;"></i>
            </div>
            <div class="drawer-body ${isOpened ? '' : 'hidden'}" id="drawerBody_${region}">
            </div>
        `;

        const bodyEl = drawerCard.querySelector(`#drawerBody_${region}`);

        if (placesInRegion.length === 0) {
            bodyEl.innerHTML = `<div style="text-align:center; color:#94a3b8; font-size:13px; padding:10px 0;">등록된 장소가 없습니다.</div>`;
        } else {
            placesInRegion.forEach(place => {
                const itemEl = document.createElement('div');
                itemEl.className = 'place-item';

                const tag = place.tag || '기타';
                const tagIcon = TAG_ICONS[tag] || '📌';

                itemEl.innerHTML = `
                    <div class="event-info" style="flex:1;">
                        <h4>
                            <span class="tag-badge tag-${tag}">${tagIcon} ${tag}</span>
                            ${place.title}
                        </h4>
                        <p style="margin-top: 4px;">${place.notes || place.address || '메모 없음'}</p>
                    </div>
                    <div style="display:flex; gap:6px; align-items:center;">
                        <button class="map-link-btn" title="구글 맵에서 위치 확인 및 길찾기">
                            <i class="fa-solid fa-map-location-dot"></i> 위치 확인
                        </button>
                        <button class="delete-btn" data-id="${place.id}"><i class="fa-solid fa-trash"></i></button>
                    </div>
                `;

                itemEl.querySelector('.map-link-btn').addEventListener('click', (e) => {
                    e.stopPropagation();
                    const searchQuery = `${region} ${place.title}`.trim();
                    const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(searchQuery)}`;
                    window.open(googleMapsUrl, '_blank');
                });

                itemEl.querySelector('.delete-btn').addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (confirm(`'${place.title}' 장소를 삭제하시겠습니까?`)) {
                        deletePlace(place.id);
                    }
                });

                bodyEl.appendChild(itemEl);
            });
        }

        // 헤더 토글 이벤트
        drawerCard.querySelector('.drawer-header').addEventListener('click', () => {
            drawerOpenState[region] = !drawerOpenState[region];
            renderDrawers();
        });

        container.appendChild(drawerCard);
    });
}

document.getElementById('addPlaceBtn').addEventListener('click', async () => {
    const region = document.getElementById('placeRegion').value;
    const tag = document.getElementById('placeTag').value;
    const title = document.getElementById('placeTitle').value.trim();
    const notes = document.getElementById('placeNotes').value.trim();

    if (!title) return alert('장소/가게 이름을 입력해 주세요.');

    const newPlace = {
        id: Date.now().toString(),
        region: region,
        category: region, // 하위 호환성 유지
        tag: tag,
        title: title,
        notes: notes || '등록된 장소',
        address: notes || '등록된 장소',
        created_at: new Date().toISOString()
    };

    // 1. 화면 즉시 반영
    savedPlaces.unshift(newPlace);
    localStorage.setItem('my_places', JSON.stringify(savedPlaces));
    drawerOpenState[region] = true;
    renderDrawers();

    document.getElementById('placeTitle').value = '';
    document.getElementById('placeNotes').value = '';

    // 2. Supabase DB 저장
    try {
        const { error } = await supabase.from('places').insert([newPlace]);
        if (error) {
            console.error('Supabase places DB 저장 실패:', error.message);
        } else {
            console.log('✅ Supabase places DB 저장 성공!');
            await loadMapData();
        }
    } catch (e) {
        console.error('Supabase places 저장 예외:', e);
    }
});

async function deletePlace(id) {
    savedPlaces = savedPlaces.filter(p => String(p.id) !== String(id));
    localStorage.setItem('my_places', JSON.stringify(savedPlaces));
    renderDrawers();

    try {
        const { error } = await supabase.from('places').delete().eq('id', id);
        if (error) {
            console.warn('Supabase places 삭제 실패:', error.message);
        }
    } catch (e) {
        console.warn('Supabase places 삭제 예외:', e);
    }
}