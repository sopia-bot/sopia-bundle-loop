import { useState, useEffect } from 'react';
import type { LoopItem } from '../types/loop';
import { getLoopList, addLoopItem, updateLoopItem, deleteLoopItem } from '../api/loop';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Switch } from './ui/switch';
import { Textarea } from './ui/textarea';
import { Settings, Plus, Clock, Hash, Pencil, Trash2, Check, X } from 'lucide-react';

interface EditForm {
    intervalSeconds: string;
    message: string;
}

function encodeNewlines(text: string): string {
    return text.replace(/\n/g, '\\n');
}

function decodeNewlines(text: string): string {
    return text.replace(/\\n/g, '\n');
}

export function LoopList() {
    const [items, setItems] = useState<LoopItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState<EditForm>({ intervalSeconds: '', message: '' });
    const [isAdding, setIsAdding] = useState(false);
    const [newForm, setNewForm] = useState<EditForm>({ intervalSeconds: '30', message: '' });

    const fetchItems = async () => {
        setLoading(true);
        const data = await getLoopList();
        setItems(data);
        setLoading(false);
    };

    useEffect(() => {
        fetchItems();
    }, []);

    const handleAdd = async () => {
        const intervalSeconds = parseInt(newForm.intervalSeconds, 10);
        if (isNaN(intervalSeconds) || intervalSeconds <= 0) {
            alert('시간은 1 이상의 숫자여야 합니다.');
            return;
        }
        if (!newForm.message || newForm.message.length > 200) {
            alert('메시지는 1~200자여야 합니다.');
            return;
        }

        const newItem = await addLoopItem(intervalSeconds, encodeNewlines(newForm.message));
        if (newItem) {
            setItems([...items, newItem]);
            setIsAdding(false);
            setNewForm({ intervalSeconds: '30', message: '' });
        }
    };

    const handleUpdate = async (id: string) => {
        const intervalSeconds = parseInt(form.intervalSeconds, 10);
        if (isNaN(intervalSeconds) || intervalSeconds <= 0) {
            alert('시간은 1 이상의 숫자여야 합니다.');
            return;
        }
        if (!form.message || form.message.length > 200) {
            alert('메시지는 1~200자여야 합니다.');
            return;
        }

        const updated = await updateLoopItem(id, {
            intervalSeconds,
            message: encodeNewlines(form.message),
        });

        if (updated) {
            setItems(items.map((item) => (item.id === updated.id ? updated : item)));
            setEditingId(null);
            setForm({ intervalSeconds: '', message: '' });
        }
    };

    const handleToggle = async (item: LoopItem) => {
        const updated = await updateLoopItem(item.id, { enabled: !item.enabled });
        if (updated) {
            setItems(items.map((i) => (i.id === updated.id ? updated : i)));
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('정말 삭제하시겠습니까?')) return;

        const success = await deleteLoopItem(id);
        if (success) {
            setItems(items.filter((item) => item.id !== id));
        }
    };

    const startEdit = (item: LoopItem) => {
        setEditingId(item.id);
        setForm({
            intervalSeconds: String(item.intervalSeconds),
            message: decodeNewlines(item.message),
        });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setForm({ intervalSeconds: '', message: '' });
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-32">
                <span className="text-gray-400">로딩 중...</span>
            </div>
        );
    }

    return (
        <div className="p-6 max-w-2xl mx-auto">
            {/* 헤더 */}
            <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                        <Settings className="w-5 h-5 text-gray-600" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-gray-900">반복 번들</h1>
                        <p className="text-sm text-gray-500">{items.length}개의 설정</p>
                    </div>
                </div>
                <Button
                    onClick={() => setIsAdding(true)}
                    className="bg-emerald-500 hover:bg-emerald-600 text-white"
                >
                    <Plus className="w-4 h-4 mr-1" />
                    추가
                </Button>
            </div>

            {/* 카드 리스트 */}
            <div className="space-y-4">
                {items.map((item, index) => (
                    <div
                        key={item.id}
                        className="bg-white rounded-xl border border-gray-200 shadow-sm p-5"
                    >
                        {editingId === item.id ? (
                            /* 편집 모드 */
                            <>
                                <div className="flex items-center gap-3 mb-4">
                                    <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
                                        <Hash className="w-4 h-4 text-white" />
                                    </div>
                                    <span className="font-semibold text-gray-900">#{index + 1}</span>
                                    <div className="flex items-center gap-2 ml-2">
                                        <Clock className="w-4 h-4 text-gray-400" />
                                        <Input
                                            type="number"
                                            min="1"
                                            value={form.intervalSeconds}
                                            onChange={(e) => setForm({ ...form, intervalSeconds: e.target.value })}
                                            className="w-20 h-8 text-center"
                                        />
                                        <span className="text-gray-500 text-sm">초</span>
                                    </div>
                                </div>
                                <div className="relative mb-4">
                                    <Textarea
                                        placeholder="텍스트를 입력하세요..."
                                        maxLength={200}
                                        rows={3}
                                        value={form.message}
                                        onChange={(e) => setForm({ ...form, message: e.target.value })}
                                        className="resize-none pr-16"
                                    />
                                    <span className="absolute bottom-2 right-3 text-xs text-gray-400">
                                        {form.message.length}/200
                                    </span>
                                </div>
                                <div className="flex gap-2">
                                    <Button
                                        size="sm"
                                        onClick={() => handleUpdate(item.id)}
                                        className="bg-gray-100 hover:bg-gray-200 text-gray-700"
                                    >
                                        <Check className="w-4 h-4 mr-1" />
                                        저장
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={cancelEdit}
                                        className="text-gray-500 hover:text-gray-700"
                                    >
                                        <X className="w-4 h-4 mr-1" />
                                        취소
                                    </Button>
                                </div>
                            </>
                        ) : (
                            /* 보기 모드 */
                            <>
                                <div className="flex items-center justify-between mb-3">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
                                            <Hash className="w-4 h-4 text-white" />
                                        </div>
                                        <span className="font-semibold text-gray-900">#{index + 1}</span>
                                        <div className="flex items-center gap-2 ml-2 bg-gray-100 px-3 py-1 rounded-full">
                                            <Clock className="w-4 h-4 text-gray-400" />
                                            <span className="text-gray-700 text-sm">{item.intervalSeconds}</span>
                                            <span className="text-gray-500 text-sm">초</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className={`text-sm ${item.enabled ? 'text-emerald-600' : 'text-gray-400'}`}>
                                            {item.enabled ? '사용중' : '중단'}
                                        </span>
                                        <Switch
                                            checked={item.enabled}
                                            onCheckedChange={() => handleToggle(item)}
                                            className="data-[state=checked]:bg-emerald-500"
                                        />
                                    </div>
                                </div>
                                <p className="text-gray-600 text-sm whitespace-pre-wrap break-words mb-3">
                                    {decodeNewlines(item.message)}
                                </p>
                                <div className="flex items-center justify-between">
                                    <div className="flex gap-2">
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => startEdit(item)}
                                            className="text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                                        >
                                            <Pencil className="w-4 h-4 mr-1" />
                                            수정
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => handleDelete(item.id)}
                                            className="text-red-500 hover:text-red-600 hover:bg-red-50"
                                        >
                                            <Trash2 className="w-4 h-4 mr-1" />
                                            삭제
                                        </Button>
                                    </div>
                                    <span className="text-xs text-gray-400">
                                        {decodeNewlines(item.message).length}/200
                                    </span>
                                </div>
                            </>
                        )}
                    </div>
                ))}

                {/* 새 항목 추가 카드 */}
                {isAdding && (
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
                                <Hash className="w-4 h-4 text-white" />
                            </div>
                            <span className="font-semibold text-gray-900">#{items.length + 1}</span>
                            <div className="flex items-center gap-2 ml-2">
                                <Clock className="w-4 h-4 text-gray-400" />
                                <Input
                                    type="number"
                                    min="1"
                                    value={newForm.intervalSeconds}
                                    onChange={(e) => setNewForm({ ...newForm, intervalSeconds: e.target.value })}
                                    className="w-20 h-8 text-center"
                                />
                                <span className="text-gray-500 text-sm">초</span>
                            </div>
                        </div>
                        <div className="relative mb-4">
                            <Textarea
                                placeholder="텍스트를 입력하세요..."
                                maxLength={200}
                                rows={3}
                                value={newForm.message}
                                onChange={(e) => setNewForm({ ...newForm, message: e.target.value })}
                                className="resize-none pr-16"
                            />
                            <span className="absolute bottom-2 right-3 text-xs text-gray-400">
                                {newForm.message.length}/200
                            </span>
                        </div>
                        <div className="flex gap-2">
                            <Button
                                size="sm"
                                onClick={handleAdd}
                                className="bg-gray-100 hover:bg-gray-200 text-gray-700"
                            >
                                <Check className="w-4 h-4 mr-1" />
                                저장
                            </Button>
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                    setIsAdding(false);
                                    setNewForm({ intervalSeconds: '30', message: '' });
                                }}
                                className="text-gray-500 hover:text-gray-700"
                            >
                                <X className="w-4 h-4 mr-1" />
                                취소
                            </Button>
                        </div>
                    </div>
                )}

                {/* 빈 상태 */}
                {items.length === 0 && !isAdding && (
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-8">
                        <p className="text-center text-gray-400">등록된 반복이 없습니다.</p>
                    </div>
                )}
            </div>
        </div>
    );
}
