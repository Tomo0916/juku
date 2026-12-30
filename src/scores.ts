/** 成績アップ（ScoreUp / AdminScores）で共通に使うもの */
/** 定期テストの5教科（成績アップのシート） */
export const SCORE_SUBJECTS = ['国語', '社会', '数学', '理科', '英語'] as const
/** ミスの原因（紙の「成績アップシート」と同じ6つ） */
export const CAUSES: { id: string; label: string }[] = [
  { id: 'calc', label: '計算ミス' },
  { id: 'read', label: '問題の読みまちがい' },
  { id: 'memory', label: '暗記不足' },
  { id: 'method', label: '解き方が分からない' },
  { id: 'time', label: '時間が足りない' },
  { id: 'check', label: '見直し不足' },
]

export type Points = Record<string, number>
export type Sheet = {
  test_id: number
  name: string
  test_date: string | null
  target: Points | null
  predicted: Points | null
  feel: string | null
  actual: Points | null
  causes: Points | null
  keep_text: string | null
  change_text: string | null
  practice_text: string | null
  next_goal: number | null
  paper: Record<string, boolean> | null
  teacher_comment: string | null
  updated_at: string | null
}

export const total = (p: Points | null | undefined) => {
  const v = SCORE_SUBJECTS.map((s) => p?.[s]).filter((x): x is number => typeof x === 'number')
  return v.length ? v.reduce((a, b) => a + b, 0) : null
}
export const filled = (p: Points | null | undefined) => SCORE_SUBJECTS.some((s) => typeof p?.[s] === 'number')
/** ①〜④のどこまで書いたか */
export function stepsDone(s: Partial<Sheet> | null | undefined) {
  return {
    1: filled(s?.target),
    2: filled(s?.predicted) || !!s?.feel,
    3: filled(s?.actual),
    4: !!(s?.keep_text || s?.change_text || s?.practice_text || s?.next_goal != null),
  } as Record<1 | 2 | 3 | 4, boolean>
}
