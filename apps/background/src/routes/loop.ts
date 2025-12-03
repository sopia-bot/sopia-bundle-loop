import express, { Request, Response, Router } from 'express';
import crypto from 'crypto';
import { getDataFile, saveDataFile, LoopItem, LoopConfig } from '../utils/fileManager';
import logger from '../utils/logger';
import { notifyLoopConfigChanged } from '../utils/workerNotify';

const router: Router = express.Router();

/**
 * 반복 목록 조회
 * GET /loop
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const config: LoopConfig = await getDataFile('loop');
        res.json({ success: true, data: config.items });
    } catch (error) {
        logger.error('Failed to get loop list', {
            error: error instanceof Error ? error.message : 'Unknown error',
        });
        res.status(500).json({ success: false, error: 'Failed to get loop list' });
    }
});

/**
 * 반복 추가
 * POST /loop
 * Body: { intervalSeconds: number, message: string }
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const { intervalSeconds, message } = req.body;

        if (typeof intervalSeconds !== 'number' || intervalSeconds <= 0) {
            res.status(400).json({ success: false, error: 'Invalid interval seconds' });
            return;
        }

        if (typeof message !== 'string' || message.length === 0 || message.length > 200) {
            res.status(400).json({ success: false, error: 'Message must be 1-200 characters' });
            return;
        }

        const config: LoopConfig = await getDataFile('loop');

        const newItem: LoopItem = {
            id: crypto.randomUUID(),
            enabled: false,
            intervalSeconds,
            message,
        };

        config.items.push(newItem);
        await saveDataFile('loop', config);
        notifyLoopConfigChanged();

        logger.info('Loop item added', { id: newItem.id, intervalSeconds });
        res.json({ success: true, data: newItem });
    } catch (error) {
        logger.error('Failed to add loop item', {
            error: error instanceof Error ? error.message : 'Unknown error',
        });
        res.status(500).json({ success: false, error: 'Failed to add loop item' });
    }
});

/**
 * 반복 수정
 * PUT /loop/:id
 * Body: { enabled?: boolean, intervalSeconds?: number, message?: string }
 */
router.put('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { enabled, intervalSeconds, message } = req.body;

        const config: LoopConfig = await getDataFile('loop');
        const itemIndex = config.items.findIndex((item) => item.id === id);

        if (itemIndex === -1) {
            res.status(404).json({ success: false, error: 'Loop item not found' });
            return;
        }

        const item = config.items[itemIndex];

        if (typeof enabled === 'boolean') {
            item.enabled = enabled;
        }

        if (typeof intervalSeconds === 'number' && intervalSeconds > 0) {
            item.intervalSeconds = intervalSeconds;
        }

        if (typeof message === 'string' && message.length > 0 && message.length <= 200) {
            item.message = message;
        }

        await saveDataFile('loop', config);
        notifyLoopConfigChanged();

        logger.info('Loop item updated', { id });
        res.json({ success: true, data: item });
    } catch (error) {
        logger.error('Failed to update loop item', {
            error: error instanceof Error ? error.message : 'Unknown error',
        });
        res.status(500).json({ success: false, error: 'Failed to update loop item' });
    }
});

/**
 * 반복 삭제
 * DELETE /loop/:id
 */
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const config: LoopConfig = await getDataFile('loop');
        const itemIndex = config.items.findIndex((item) => item.id === id);

        if (itemIndex === -1) {
            res.status(404).json({ success: false, error: 'Loop item not found' });
            return;
        }

        config.items.splice(itemIndex, 1);
        await saveDataFile('loop', config);
        notifyLoopConfigChanged();

        logger.info('Loop item deleted', { id });
        res.json({ success: true });
    } catch (error) {
        logger.error('Failed to delete loop item', {
            error: error instanceof Error ? error.message : 'Unknown error',
        });
        res.status(500).json({ success: false, error: 'Failed to delete loop item' });
    }
});

/**
 * 인덱스로 반복 삭제 (워커용)
 * DELETE /loop/index/:index
 */
router.delete('/index/:index', async (req: Request, res: Response) => {
    try {
        const index = parseInt(req.params.index, 10) - 1; // 1-based to 0-based

        const config: LoopConfig = await getDataFile('loop');

        if (index < 0 || index >= config.items.length) {
            res.status(404).json({ success: false, error: 'Invalid index' });
            return;
        }

        const removedItem = config.items.splice(index, 1)[0];
        await saveDataFile('loop', config);
        notifyLoopConfigChanged();

        logger.info('Loop item deleted by index', { index: index + 1, id: removedItem.id });
        res.json({ success: true, data: removedItem });
    } catch (error) {
        logger.error('Failed to delete loop item by index', {
            error: error instanceof Error ? error.message : 'Unknown error',
        });
        res.status(500).json({ success: false, error: 'Failed to delete loop item' });
    }
});

/**
 * 인덱스로 반복 활성화/비활성화 (워커용)
 * PUT /loop/index/:index/toggle
 * Body: { enabled: boolean }
 */
router.put('/index/:index/toggle', async (req: Request, res: Response) => {
    try {
        const index = parseInt(req.params.index, 10) - 1; // 1-based to 0-based
        const { enabled } = req.body;

        const config: LoopConfig = await getDataFile('loop');

        if (index < 0 || index >= config.items.length) {
            res.status(404).json({ success: false, error: 'Invalid index' });
            return;
        }

        config.items[index].enabled = enabled;
        await saveDataFile('loop', config);
        notifyLoopConfigChanged();

        logger.info('Loop item toggled by index', { index: index + 1, enabled });
        res.json({ success: true, data: config.items[index] });
    } catch (error) {
        logger.error('Failed to toggle loop item by index', {
            error: error instanceof Error ? error.message : 'Unknown error',
        });
        res.status(500).json({ success: false, error: 'Failed to toggle loop item' });
    }
});

export default router;
