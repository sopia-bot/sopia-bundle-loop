import fs from 'fs';
import path from 'path';
import logger from './logger';

// 데이터 디렉토리 경로
const dataDir = path.join(__pkgdir, 'data');

// 파일별 작업 큐를 관리하는 맵
const fileOperationQueues = new Map<string, Promise<any>>();

/**
 * 파일 작업을 큐에 추가하여 순차적으로 실행
 * @param filename 파일명
 * @param operation 실행할 작업
 * @returns 작업 결과
 */
async function queueFileOperation<T>(filename: string, operation: () => T | Promise<T>): Promise<T> {
    // 해당 파일의 마지막 작업 가져오기
    const lastOperation = fileOperationQueues.get(filename) || Promise.resolve();

    // 새 작업을 체이닝
    const newOperation = lastOperation
        .then(() => operation())
        .catch((error) => {
            // 이전 작업의 에러는 로깅만 하고 현재 작업은 계속 진행
            logger.warn('Previous file operation failed', {
                filename,
                error: error?.message || 'Unknown error'
            });
            return operation();
        });

    // 큐에 새 작업 저장
    fileOperationQueues.set(filename, newOperation);

    // 작업 완료 후 큐에서 제거 (메모리 관리)
    newOperation.finally(() => {
        if (fileOperationQueues.get(filename) === newOperation) {
            fileOperationQueues.delete(filename);
        }
    });

    return newOperation;
}

// 반복 채팅 설정 타입
export interface LoopItem {
    id: string;
    enabled: boolean;
    intervalSeconds: number;
    message: string;
}

export interface LoopConfig {
    items: LoopItem[];
}

// 기본 데이터 정의
export const defaultData = {
    loop: {
        items: [],
    } as LoopConfig,
};

/**
 * 데이터 디렉토리가 존재하는지 확인하고 없으면 생성
 */
export function ensureDataDirectory(): void {
    if (!fs.existsSync(dataDir)) {
        logger.info('Creating data directory', { dataDir });
        fs.mkdirSync(dataDir, { recursive: true });
    }
}

/**
 * 파일이 존재하는지 확인하고, 없으면 기본 데이터로 초기화
 * @param filename 파일명 (확장자 포함)
 * @param defaultContent 기본 데이터
 * @returns 파일이 존재했는지 여부
 */
export function ensureDataFile(filename: string, defaultContent: any): boolean {
    const filePath = path.join(dataDir, filename);

    if (!fs.existsSync(filePath)) {
        logger.info('Initializing data file with default content', {
            filename,
            filePath
        });

        try {
            fs.writeFileSync(filePath, JSON.stringify(defaultContent, null, 2), 'utf8');
            logger.info('Data file initialized successfully', { filename });
            return false; // 새로 생성됨
        } catch (error) {
            logger.error('Failed to initialize data file', {
                filename,
                filePath,
                error: error instanceof Error ? error.message : 'Unknown error',
                stack: error instanceof Error ? error.stack : undefined
            });
            throw error;
        }
    }

    return true; // 이미 존재함
}

/**
 * JSON 파일을 안전하게 읽기 (큐 사용)
 * @param filename 파일명
 * @returns 파싱된 JSON 데이터
 */
export async function readJsonFile(filename: string): Promise<any> {
    return queueFileOperation(filename, () => {
        const filePath = path.join(dataDir, filename);

        try {
            const content = fs.readFileSync(filePath, 'utf8');
            return JSON.parse(content);
        } catch (error) {
            logger.error('Failed to read JSON file', {
                filename,
                filePath,
                error: error instanceof Error ? error.message : 'Unknown error',
                stack: error instanceof Error ? error.stack : undefined
            });
            throw error;
        }
    });
}

/**
 * JSON 파일을 안전하게 쓰기 (큐 사용)
 * @param filename 파일명
 * @param data 저장할 데이터
 */
export async function writeJsonFile(filename: string, data: any): Promise<void> {
    return queueFileOperation(filename, () => {
        const filePath = path.join(dataDir, filename);

        try {
            fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
            logger.debug('JSON file written successfully', { filename });
        } catch (error) {
            logger.error('Failed to write JSON file', {
                filename,
                filePath,
                error: error instanceof Error ? error.message : 'Unknown error',
                stack: error instanceof Error ? error.stack : undefined
            });
            throw error;
        }
    });
}

/**
 * 모든 데이터 파일 초기화
 */
export function initializeAllDataFiles(): void {
    logger.info('Initializing all data files');

    ensureDataDirectory();

    // 각 데이터 파일 초기화
    Object.entries(defaultData).forEach(([key, value]) => {
        const filename = key.includes('-') ? `${key}.json` : `${key}.json`;
        ensureDataFile(filename, value);
    });

    logger.info('All data files initialized');
}

/**
 * 특정 데이터 파일 가져오기 (없으면 초기화)
 * @param dataType 데이터 타입
 * @returns JSON 데이터
 */
export async function getDataFile(dataType: keyof typeof defaultData): Promise<any> {
    const filename = dataType.includes('-') ? `${dataType}.json` : `${dataType}.json`;

    // 파일이 없으면 기본 데이터로 초기화
    ensureDataFile(filename, defaultData[dataType]);

    // 파일 읽기 (큐 사용)
    return readJsonFile(filename);
}

/**
 * 특정 데이터 파일 저장
 * @param dataType 데이터 타입
 * @param data 저장할 데이터
 */
export async function saveDataFile(dataType: keyof typeof defaultData, data: any): Promise<void> {
    const filename = dataType.includes('-') ? `${dataType}.json` : `${dataType}.json`;
    return writeJsonFile(filename, data);
}
