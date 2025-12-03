import type { LoopItem } from '../types/loop';

const API_BASE = 'stp://loop.sopia.dev';

interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
}

export async function getLoopList(): Promise<LoopItem[]> {
    const res = await fetch(`${API_BASE}/loop`);
    const data: ApiResponse<LoopItem[]> = await res.json();
    return data.success ? data.data || [] : [];
}

export async function addLoopItem(intervalSeconds: number, message: string): Promise<LoopItem | null> {
    const res = await fetch(`${API_BASE}/loop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intervalSeconds, message }),
    });
    const data: ApiResponse<LoopItem> = await res.json();
    return data.success ? data.data || null : null;
}

export async function updateLoopItem(
    id: string,
    updates: Partial<Pick<LoopItem, 'enabled' | 'intervalSeconds' | 'message'>>
): Promise<LoopItem | null> {
    const res = await fetch(`${API_BASE}/loop/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
    });
    const data: ApiResponse<LoopItem> = await res.json();
    return data.success ? data.data || null : null;
}

export async function deleteLoopItem(id: string): Promise<boolean> {
    const res = await fetch(`${API_BASE}/loop/${id}`, {
        method: 'DELETE',
    });
    const data: ApiResponse<void> = await res.json();
    return data.success;
}
