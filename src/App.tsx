import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthProvider';
import { RequireAuth } from './auth/RequireAuth';
import { AppLayout } from './components/Navigation/AppLayout';
import { LibraryPage } from './pages/LibraryPage/LibraryPage';
import { LoginPage } from './pages/LoginPage/LoginPage';

// The reader and upload screens carry pdf.js (~1.5 MB); keep it off the library's critical path.
const ReaderPage = lazy(() => import('./pages/ReaderPage/ReaderPage').then((m) => ({ default: m.ReaderPage })));
const UploadPage = lazy(() => import('./pages/UploadPage/UploadPage').then((m) => ({ default: m.UploadPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={null}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<RequireAuth />}>
                <Route element={<AppLayout />}>
                  <Route index element={<LibraryPage />} />
                  <Route path="upload" element={<UploadPage />} />
                </Route>
                <Route path="read/:bookId" element={<ReaderPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
