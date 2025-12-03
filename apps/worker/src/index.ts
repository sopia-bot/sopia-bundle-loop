// @ts-ignore
import { LiveMessageSocket, LivePresentSocket, LiveLikeSocket, LiveSocket, LiveUpdateSocket } from '@sopia-bot/core';
// @ts-ignore
const { ipcRenderer } = window.require('electron');

const API_BASE = 'stp://loop.sopia.dev';
const DOMAIN = 'loop.sopia.dev';

// 관리자 ID 목록
let managerIds: number[] = [];

// 메인 루프 인터벌 (1초마다 실행)
let mainLoopInterval: NodeJS.Timeout | null = null;

// 각 항목의 경과 시간 (초) 추적
const elapsedSeconds: Map<string, number> = new Map();

// 현재 설정된 항목 목록 (캐시)
let cachedItems: LoopItem[] = [];

// 현재 소켓
let currentSocket: LiveSocket | null = null;

// 반복 아이템 타입
interface LoopItem {
    id: string;
    enabled: boolean;
    intervalSeconds: number;
    message: string;
}

/**
 * 관리자 권한 체크
 */
function isAdmin(author: { id: number; is_dj?: boolean }): boolean {
    if (managerIds.includes(author.id)) {
        return true;
    }
    return author.is_dj === true;
}

/**
 * 백엔드 API 호출
 */
async function fetchApi<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const res = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...options?.headers,
        },
    });
    return res.json();
}

/**
 * 반복 목록 조회
 */
async function getLoopList(): Promise<LoopItem[]> {
    const res = await fetchApi<{ success: boolean; data: LoopItem[] }>('/loop');
    return res.success ? res.data : [];
}

/**
 * 메시지 미리보기 생성 (최대 30자, 개행 제거)
 */
function getPreview(message: string, maxLength: number = 30): string {
    const noNewlines = message.replace(/[\r\n]+/g, ' ');
    return noNewlines.length > maxLength
        ? noNewlines.substring(0, maxLength) + '...'
        : noNewlines;
}

/**
 * 메인 루프 틱 (1초마다 실행)
 */
function mainLoopTick(): void {
    if (!currentSocket) return;

    for (const item of cachedItems) {
        if (!item.enabled) continue;

        // 경과 시간 증가
        const elapsed = (elapsedSeconds.get(item.id) || 0) + 1;

        // 설정된 간격에 도달하면 메시지 전송
        if (elapsed >= item.intervalSeconds) {
            currentSocket.message(item.message);
            elapsedSeconds.set(item.id, 0); // 리셋
        } else {
            elapsedSeconds.set(item.id, elapsed);
        }
    }
}

/**
 * 메인 루프 시작
 */
function startMainLoop(): void {
    if (mainLoopInterval) return; // 이미 실행 중

    mainLoopInterval = setInterval(mainLoopTick, 1000);
    console.log('Main loop started');
}

/**
 * 메인 루프 중지
 */
function stopMainLoop(): void {
    if (mainLoopInterval) {
        clearInterval(mainLoopInterval);
        mainLoopInterval = null;
        console.log('Main loop stopped');
    }
}

/**
 * 특정 항목의 경과 시간 리셋
 */
function resetItemElapsed(itemId: string): void {
    elapsedSeconds.set(itemId, 0);
}

/**
 * 설정 동기화 (백엔드에서 최신 설정 가져오기)
 */
async function syncLoopConfig(): Promise<void> {
    const items = await getLoopList();
    const newIds = new Set(items.map((item) => item.id));

    // 삭제된 항목의 경과 시간 제거
    elapsedSeconds.forEach((_, id) => {
        if (!newIds.has(id)) {
            elapsedSeconds.delete(id);
        }
    });

    // 새 항목 초기화
    for (const item of items) {
        if (!elapsedSeconds.has(item.id)) {
            elapsedSeconds.set(item.id, 0);
        }
    }

    // 캐시 업데이트
    cachedItems = items;

    // enabled 항목이 있으면 메인 루프 시작, 없으면 중지
    const hasEnabled = items.some((item) => item.enabled);
    if (hasEnabled && !mainLoopInterval) {
        startMainLoop();
    } else if (!hasEnabled && mainLoopInterval) {
        stopMainLoop();
    }

    console.log('Loop config synced');
}

/**
 * 백엔드 알림 리스너
 */
function backgroundListener(_evt: any, msg: string, data: any): void {
    if (msg === 'notify' && data?.type === 'loop-config-changed') {
        console.log('Loop config changed, syncing...');
        syncLoopConfig();
    }
}

// IPC 리스너 등록
ipcRenderer.on(DOMAIN, backgroundListener);

/**
 * 명령어 처리
 */
async function handleCommand(message: string, socket: LiveSocket): Promise<void> {
    const trimmed = message.trim();

    // !반복 (목록 보기)
    if (trimmed === '!반복') {
        const items = await getLoopList();
        if (items.length === 0) {
            socket.message('등록된 반복이 없습니다.');
            return;
        }

        const list = items
            .map((item, idx) => {
                const status = item.enabled ? '▶' : '■';
                return `${status} ${idx + 1}. ${item.intervalSeconds}: ${getPreview(item.message)}`;
            })
            .join('\\n');

        socket.message(list);
        return;
    }

    // !반복/추가 [시간] [메시지]
    if (trimmed.startsWith('!반복/추가 ')) {
        const args = trimmed.slice('!반복/추가 '.length);
        const spaceIndex = args.indexOf(' ');

        if (spaceIndex === -1) {
            socket.message('사용법: !반복/추가 [시간(초)] [메시지]');
            return;
        }

        const intervalStr = args.slice(0, spaceIndex);
        const msg = args.slice(spaceIndex + 1);

        const intervalSeconds = parseInt(intervalStr, 10);
        if (isNaN(intervalSeconds) || intervalSeconds <= 0) {
            socket.message('시간은 1 이상의 숫자여야 합니다.');
            return;
        }

        if (msg.length === 0 || msg.length > 200) {
            socket.message('메시지는 1~200자여야 합니다.');
            return;
        }

        const res = await fetchApi<{ success: boolean; data?: LoopItem; error?: string }>('/loop', {
            method: 'POST',
            body: JSON.stringify({ intervalSeconds, message: msg }),
        });

        if (res.success) {
            socket.message(`반복이 추가되었습니다. (${intervalSeconds}초)`);
        } else {
            socket.message(`오류: ${res.error || '추가 실패'}`);
        }
        return;
    }

    // !반복/삭제 [번호] 또는 !반복/제거 [번호]
    if (trimmed.startsWith('!반복/삭제 ') || trimmed.startsWith('!반복/제거 ')) {
        const prefix = trimmed.startsWith('!반복/삭제 ') ? '!반복/삭제 ' : '!반복/제거 ';
        const indexStr = trimmed.slice(prefix.length);
        const index = parseInt(indexStr, 10);

        if (isNaN(index) || index <= 0) {
            socket.message('번호는 1 이상의 숫자여야 합니다.');
            return;
        }

        const res = await fetchApi<{ success: boolean; error?: string }>(`/loop/index/${index}`, {
            method: 'DELETE',
        });

        if (res.success) {
            socket.message(`${index}번 반복이 삭제되었습니다.`);
        } else {
            socket.message(`오류: ${res.error || '삭제 실패'}`);
        }
        return;
    }

    // !반복/시작 [번호] 또는 !반복/사용 [번호]
    if (trimmed.startsWith('!반복/시작 ') || trimmed.startsWith('!반복/사용 ')) {
        const prefix = trimmed.startsWith('!반복/시작 ') ? '!반복/시작 ' : '!반복/사용 ';
        const indexStr = trimmed.slice(prefix.length);
        const index = parseInt(indexStr, 10);

        if (isNaN(index) || index <= 0) {
            socket.message('번호는 1 이상의 숫자여야 합니다.');
            return;
        }

        const items = await getLoopList();
        if (index > items.length) {
            socket.message('해당 번호의 반복이 없습니다.');
            return;
        }

        const item = items[index - 1];

        // 백엔드에 활성화 상태 저장 (알림으로 syncLoopConfig 자동 호출됨)
        await fetchApi(`/loop/index/${index}/toggle`, {
            method: 'PUT',
            body: JSON.stringify({ enabled: true }),
        });

        // 경과 시간 리셋 (바로 시작하지 않고 intervalSeconds 후에 시작)
        resetItemElapsed(item.id);
        socket.message(`${index}번 반복을 시작합니다. (${item.intervalSeconds}초 간격)`);
        return;
    }

    // !반복/중지 [번호] 또는 !반복/중단 [번호]
    if (trimmed.startsWith('!반복/중지 ') || trimmed.startsWith('!반복/중단 ')) {
        const prefix = trimmed.startsWith('!반복/중지 ') ? '!반복/중지 ' : '!반복/중단 ';
        const indexStr = trimmed.slice(prefix.length);
        const index = parseInt(indexStr, 10);

        if (isNaN(index) || index <= 0) {
            socket.message('번호는 1 이상의 숫자여야 합니다.');
            return;
        }

        const items = await getLoopList();
        if (index > items.length) {
            socket.message('해당 번호의 반복이 없습니다.');
            return;
        }

        const item = items[index - 1];

        if (!item.enabled) {
            socket.message(`${index}번 반복은 실행 중이 아닙니다.`);
            return;
        }

        // 백엔드에 비활성화 상태 저장 (알림으로 syncLoopConfig 자동 호출됨)
        await fetchApi(`/loop/index/${index}/toggle`, {
            method: 'PUT',
            body: JSON.stringify({ enabled: false }),
        });

        socket.message(`${index}번 반복을 중지합니다.`);
        return;
    }
}

// 라이브 업데이트 핸들러 (관리자 ID 업데이트)
async function liveUpdate(evt: LiveUpdateSocket, socket: LiveSocket): Promise<void> {
    managerIds = evt.data.live.manager_ids || [];
    // 소켓 저장
    if (!currentSocket) {
        currentSocket = socket;
        // 첫 연결 시 설정 동기화
        syncLoopConfig();
    }
}

// 라이브 메시지 핸들러
async function liveMessage(evt: LiveMessageSocket, socket: LiveSocket): Promise<void> {
    // 소켓 저장
    if (!currentSocket) {
        currentSocket = socket;
        // 첫 연결 시 설정 동기화
        syncLoopConfig();
    }

    const message = evt.update_component.message.value.trim();
    const user = evt.data.user;

    // !반복 명령어 처리
    if (message.startsWith('!반복')) {
        // 관리자 권한 체크
        if (!isAdmin(user)) {
            return;
        }

        await handleCommand(message, socket);
    }
}

// 라이브 선물 핸들러
async function livePresent(evt: LivePresentSocket, socket: LiveSocket): Promise<void> {
    const user = evt.data.author;
    const combo = evt.data.combo;
    const amount = evt.data.amount;
    const totalAmount = amount * combo;
    const stickerName = evt.data.sticker || '';

    const sticker = stickerName ? window.$sopia.sticker.findSticker(stickerName) : null;
    if (!sticker) {
        socket.message('❌ 스티커를 찾을 수 없습니다.');
        return;
    }

}

// 라이브 좋아요 핸들러
async function liveLike(evt: LiveLikeSocket, socket: LiveSocket): Promise<void> {
    const user = evt.data.author;
}

// 종료 핸들러
function onAbort(): void {
    stopMainLoop();
    elapsedSeconds.clear();
    cachedItems = [];
    ipcRenderer.removeListener(DOMAIN, backgroundListener);
    currentSocket = null;
    console.log('반복 워커가 종료됩니다.');
}

export default {
    live_update: liveUpdate,
    live_message: liveMessage,
    live_present: livePresent,
    live_like: liveLike,
    onAbort,
}
