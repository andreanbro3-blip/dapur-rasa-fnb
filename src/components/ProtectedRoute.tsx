import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { LoadingSpinner } from './ui';
import type { UserRole } from '../types';

export function ProtectedRoute({
  allowedRoles,
  redirectTo,
  children,
}: {
  allowedRoles: UserRole[];
  redirectTo: string;
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <LoadingSpinner label="Memeriksa hak akses..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to={redirectTo} state={{ from: location.pathname }} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-stone-50 p-6 text-center">
        <h1 className="text-xl font-bold text-stone-900">Akses Ditolak</h1>
        <p className="mt-2 max-w-md text-sm text-stone-600">
          Akun Anda ({user.email}) berperan sebagai <strong>{user.role}</strong> dan tidak memiliki izin untuk halaman ini.
        </p>
        <a
          href={user.role === 'owner' ? '/owner/dashboard' : user.role === 'admin' ? '/admin' : '/'}
          className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-stone-900 px-5 text-sm font-medium text-white hover:bg-stone-800"
        >
          Kembali ke Beranda Sesuai Peran
        </a>
      </div>
    );
  }

  return <>{children}</>;
}
