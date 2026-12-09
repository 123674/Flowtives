import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBmsce3E4Timetable } from './timetable.ts'

const pdfText = `
  B.M.S. COLLEGE OF ENGINEERING, BANGALORE
  TIMETABLE September 2026-December-2026 W.E.F: 21/09/2026
  CLASS: 3E4 [3T]
  DS LAB [LAB 401] DBMS LAB [BSN-PG LAB] FSD LAB [LAB 401] OOP LAB [4F LAB 1]
`

test('parses the embedded-text BMSCE 3E4 timetable into the weekly class schedule', () => {
  const slots = parseBmsce3E4Timetable(pdfText)

  assert.equal(slots?.length, 24)
  assert.deepEqual(
    slots?.find((slot) => slot.weekday === 1 && slot.title === 'Data Structures Lab'),
    {
      weekday: 1,
      title: 'Data Structures Lab',
      start: '08:00',
      end: '09:50',
      description: 'LAB 401 - B1 NNM, B2 SS, B3 AHV, B4 TFS',
      color: 'lavender',
    },
  )
  assert.ok(slots?.some((slot) => slot.weekday === 3 && slot.title === 'DIP-MATH (B)' && slot.start === '15:50' && slot.end === '17:40'))
  assert.ok(slots?.some((slot) => slot.weekday === 6 && slot.title === 'Object Oriented Programming Lab' && slot.start === '11:15' && slot.end === '13:05'))
})

test('does not apply the BMSCE schedule to unrelated timetable text', () => {
  assert.equal(parseBmsce3E4Timetable(pdfText.replace('CLASS: 3E4', 'CLASS: 4E4')), null)
})
