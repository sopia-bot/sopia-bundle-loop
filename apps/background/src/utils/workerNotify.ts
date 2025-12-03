import { BrowserWindow } from 'electron';
import logger from './logger';

const DOMAIN = 'loop.sopia.dev';

export type WorkerNotifyType = 'loop-config-changed';

export interface WorkerNotifyPayload {
    type: WorkerNotifyType;
    data?: any;
}

/**
 * 워커에게 알림 메시지를 보냅니다.
 * @param payload 알림 페이로드
 */
export function notifyWorker(payload: WorkerNotifyPayload): void {
    try {
        const windows = BrowserWindow.getAllWindows();
        if (windows.length === 0) {
            logger.warn('No browser window found to notify worker');
            return;
        }

        const window = windows[0];
        window.webContents.send(DOMAIN, 'notify', payload);
        logger.debug('Worker notified', { type: payload.type });
    } catch (error) {
        logger.error('Failed to notify worker', {
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
}

/**
 * 설정 변경 알림을 워커에게 보냅니다.
 */
export function notifyLoopConfigChanged(): void {
    notifyWorker({ type: 'loop-config-changed' });
}
