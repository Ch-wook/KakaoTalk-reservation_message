import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: '카카오톡 예약 메시지',
  description: '카카오톡 다중 채팅방 예약 메시지 발송 서비스',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-gray-50">
        {/* 상단 네비게이션 */}
        <header className="border-b border-gray-200 bg-white shadow-sm">
          <div className="mx-auto flex h-14 max-w-6xl items-center px-4">
            <div className="flex items-center gap-2">
              <span className="text-2xl">💬</span>
              <span className="font-bold text-gray-900">카카오톡 예약 메시지</span>
              <span className="ml-2 rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-700">
                MVP
              </span>
            </div>
          </div>
        </header>

        {/* 메인 콘텐츠 */}
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </body>
    </html>
  )
}
