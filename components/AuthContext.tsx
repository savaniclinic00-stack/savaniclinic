'use client';

import { createContext } from 'react';

export interface SessionUser {
  username: string;
  role: 'doctor' | 'receptionist';
}

export const AuthContext = createContext<SessionUser | null>(null);
