import fs from 'fs';
import path from 'path';

// 로그 레벨 정의
type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LOG_LEVELS: Record<LogLevel, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3,
};

// 로그 디렉토리 경로
const logsDir = path.join(__pkgdir, 'logs');

// 현재 설정된 최소 로그 레벨
let minLogLevel: LogLevel = 'debug';

/**
 * 현재 날짜를 YYYY-MM-DD 형식으로 반환
 */
function getDateString(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * 현재 시간을 HH:mm:ss.SSS 형식으로 반환
 */
function getTimeString(): string {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const ms = String(now.getMilliseconds()).padStart(3, '0');
    return `${hours}:${minutes}:${seconds}.${ms}`;
}

/**
 * 로그 디렉토리가 존재하는지 확인하고 없으면 생성
 */
function ensureLogsDirectory(): void {
    if (!fs.existsSync(logsDir)) {
        fs.mkdirSync(logsDir, { recursive: true });
    }
}

/**
 * 로그 메시지를 파일에 추가
 * @param level 로그 레벨
 * @param message 로그 메시지
 * @param data 추가 데이터
 */
function writeLog(level: LogLevel, message: string, data?: Record<string, any>): void {
    // 로그 레벨 체크
    if (LOG_LEVELS[level] < LOG_LEVELS[minLogLevel]) {
        return;
    }

    ensureLogsDirectory();

    const dateStr = getDateString();
    const timeStr = getTimeString();
    const logFileName = `${dateStr}.log`;
    const logFilePath = path.join(logsDir, logFileName);

    // 로그 라인 생성
    let logLine = `[${dateStr} ${timeStr}] [${level.toUpperCase()}] ${message}`;

    if (data && Object.keys(data).length > 0) {
        logLine += ` ${JSON.stringify(data)}`;
    }

    logLine += '\n';

    // 파일에 한 줄씩 추가 (동기적으로 처리하지만 파일을 점유하지 않음)
    try {
        fs.appendFileSync(logFilePath, logLine, 'utf8');
    } catch (error) {
        // 로그 작성 실패 시 콘솔에만 출력
        console.error('Failed to write log:', error);
    }

    // 콘솔에도 출력
    const consoleMethod = level === 'error' ? console.error
        : level === 'warn' ? console.warn
        : level === 'debug' ? console.debug
        : console.log;

    consoleMethod(`[${level.toUpperCase()}] ${message}`, data || '');
}

/**
 * 최소 로그 레벨 설정
 * @param level 최소 로그 레벨
 */
function setLogLevel(level: LogLevel): void {
    minLogLevel = level;
}

const logger = {
    debug: (message: string, data?: Record<string, any>) => writeLog('debug', message, data),
    info: (message: string, data?: Record<string, any>) => writeLog('info', message, data),
    warn: (message: string, data?: Record<string, any>) => writeLog('warn', message, data),
    error: (message: string, data?: Record<string, any>) => writeLog('error', message, data),
    setLogLevel,
};

export default logger;
