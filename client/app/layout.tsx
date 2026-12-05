import { Suspense } from 'react';
import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../lib/auth-context';
import { ToastProvider } from '../components/Toast';
import { TimerProvider } from '../lib/timer-context';
import { RealtimeProvider } from '../lib/realtime-context';
import TopLoader from '../components/TopLoader';
import { getServerSession } from '../lib/serverApi';
import { Inter } from "next/font/google";
import { cn } from "@/lib/utils";

const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  title: 'TaskForge — Team Task Manager',
  description: 'Collaborative task management for modern teams',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico' },
    ],
    shortcut: '/icon.svg',
    apple: '/icon.svg',
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initialSession = await getServerSession();

  return (
    <html lang="en" className={cn("font-sans", inter.variable)}>
      <body>
        <Suspense fallback={null}>
          <TopLoader />
        </Suspense>
        <AuthProvider initialSession={initialSession}>
          <RealtimeProvider>
            <ToastProvider>
              <TimerProvider>
                {children}
              </TimerProvider>
            </ToastProvider>
          </RealtimeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}