import { NextResponse } from 'next/server'
import { getCacheStatus } from '@/lib/audio-course-gen'
import { getCourseSummary } from '@/lib/audio-course'

/**
 * GET /api/audio-course/status
 *
 * Возвращает статус генерации всех разделов и полного курса.
 * Используется UI для отображения прогресса.
 */
export async function GET() {
  const [status, summary] = await Promise.all([getCacheStatus(), getCourseSummary()])
  return NextResponse.json({
    sections: status.sections,
    fullReady: status.fullReady,
    fullSizeKb: status.fullSizeKb,
    summary: {
      totalTickets: summary.totalTickets,
      totalChunks: summary.totalChunks,
      totalMinutes6x: summary.totalMinutes6x,
      sectionCount: summary.sectionCount,
    },
  })
}
