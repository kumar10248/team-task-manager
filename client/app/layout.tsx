import { Suspense } from 'react';
import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../lib/auth-context';
import { ToastProvider } from '../components/Toast';
import { TimerProvider } from '../lib/timer-context';
import { RealtimeProvider } from '../lib/realtime-context';
import TopLoader from '../components/TopLoader';
import { getServerSession } from '../lib/serverApi';
import type { Viewport } from 'next';
import localFont from "next/font/local";
import { cn } from "@/lib/utils";
import { getSiteUrl } from '../lib/siteUrl';

const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-inter",
  display: "swap",
});
const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    template: '%s · Karyoflow',
    default: 'Karyoflow — Co-operative CRM & Project Management',
  },
  description: 'Karyoflow is the co-operative CRM and project management workspace for teams: projects, tasks, meetings, attendance and billing in one place.',
  applicationName: 'Karyoflow',
  openGraph: {
    type: 'website',
    siteName: 'Karyoflow',
    url: siteUrl,
    title: 'Karyoflow — Co-operative CRM & Project Management',
    description: 'Projects, tasks, meetings, attendance and billing for co-operative teams.',
  },
  twitter: {
    card: 'summary',
    title: 'Karyoflow',
    description: 'Projects, tasks, meetings, attendance and billing for co-operative teams.',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    shortcut: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#0F1E3D',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initialSession = await getServerSession();
  const serverDarkMode = initialSession?.user?.preferences?.darkMode;
  const hasServerTheme = typeof serverDarkMode === 'boolean';
  const initialDark = Boolean(serverDarkMode);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("font-sans", inter.variable, initialDark && "dark")}
    >
      <head>
        {!hasServerTheme && (
          <script
            dangerouslySetInnerHTML={{
              __html:
                "(function(){try{if(localStorage.getItem('karyoflow:darkMode')==='1'){document.documentElement.classList.add('dark');}}catch(e){}})();",
            }}
          />
        )}
      </head>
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