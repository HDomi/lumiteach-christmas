// 추첨 결과를 .xlsx 로 내려받는다. 라이브러리는 누를 때만 불러온다.
import type { DrawState } from './api'
import type { Gift } from './types'

interface Owner {
  nickname: string
  realName: string
}

const HEAD = { fontWeight: 'bold', backgroundColor: '#E8EEF8' } as const

function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

export async function exportDrawResults(draw: DrawState, gifts: Gift[], ownerOf: (giftId: string) => Owner | null) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const giftById = new Map(gifts.map((g) => [g.id, g]))
  const nameById = new Map(draw.participants.map((p) => [p.id, p.name]))
  const winners = new Set(draw.results.map((r) => r.participantId))
  const results = [...draw.results].sort((a, b) => a.round - b.round)

  const resultRows = [
    ['회차', '당첨자', '선물', '구매가(원)', '선물 등록자', '추첨 시각', '상품 링크'].map((value) => ({ value, ...HEAD })),
    ...results.map((r) => {
      const g = giftById.get(r.giftId)
      const o = ownerOf(r.giftId)
      return [
        { value: r.round, type: Number },
        nameById.get(r.participantId) ?? '(빠진 사람)',
        g?.name ?? '(삭제된 선물)',
        g ? { value: g.purchasedPrice ?? g.price, type: Number, format: '#,##0' } : null,
        o ? o.realName || o.nickname : '',
        { value: new Date(r.drawnAt), type: Date, format: 'yyyy-mm-dd hh:mm' },
        g?.url ?? '',
      ]
    }),
  ]

  const peopleRows = [
    ['이름', '당첨 여부'].map((value) => ({ value, ...HEAD })),
    ...draw.participants.map((p) => [p.name, winners.has(p.id) ? '당첨' : '']),
  ]

  await writeXlsxFile([
    {
      sheet: '추첨 결과',
      data: resultRows,
      columns: [{ width: 6 }, { width: 14 }, { width: 32 }, { width: 12 }, { width: 14 }, { width: 18 }, { width: 48 }],
      stickyRowsCount: 1,
    },
    { sheet: '추첨 명단', data: peopleRows, columns: [{ width: 16 }, { width: 10 }], stickyRowsCount: 1 },
  ]).toFile(`루미의소원트리_추첨결과_${stamp()}.xlsx`)
}
