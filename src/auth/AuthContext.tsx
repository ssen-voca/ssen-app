import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as authApi from '../api/auth';
import type { Credentials, TeacherCredentials, User } from '../api/auth';
import { ApiError } from '../api/client';
import { session, SessionExpiredError } from './session';

export type AuthStatus = 'loading' | 'anonymous' | 'authenticated' | 'unreachable';

type AuthContextValue = {
  status: AuthStatus;
  user: User | null;
  login: (credentials: Credentials) => Promise<void>;
  loginTeacher: (credentials: TeacherCredentials) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  retry: () => void;
};

const AuthContext = createContext<AuthContextValue>({
  status: 'loading',
  user: null,
  login: async () => {},
  loginTeacher: async () => {},
  logout: async () => {},
  refreshUser: async () => {},
  retry: () => {},
});

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ status: AuthStatus; user: User | null }>({ status: 'loading', user: null });
  const mounted = useRef(true);
  // 오래된 부팅 확인이 나중에 도착해 최신 상태를 덮어쓰지 않도록 한다.
  const epoch = useRef(0);

  const apply = useCallback((status: AuthStatus, user: User | null = null) => {
    if (mounted.current) setState({ status, user });
  }, []);

  const boot = useCallback(async () => {
    const mine = ++epoch.current;
    const settle = (status: AuthStatus, user: User | null = null) => {
      if (epoch.current === mine) apply(status, user);
    };
    try {
      settle('authenticated', await session.call(authApi.getMe));
    } catch (error) {
      settle(error instanceof SessionExpiredError ? 'anonymous' : 'unreachable');
    }
  }, [apply]);

  useEffect(() => {
    mounted.current = true;
    void boot();
    return () => {
      mounted.current = false;
    };
  }, [boot]);

  const enter = useCallback(
    async (getTokens: () => Promise<authApi.Tokens>, teacherOnly = false) => {
      const tokens = await getTokens();
      const verified = teacherOnly ? await authApi.getMe(tokens.accessToken) : null;
      if (teacherOnly && verified?.role !== 'TEACHER') throw new ApiError(403, '선생님·조교 계정만 관리자 화면에 들어갈 수 있어요.');
      await session.setTokens(tokens);
      try {
        const user = verified ?? await session.call(authApi.getMe);
        epoch.current++;
        apply('authenticated', user);
      } catch (error) {
        await session.clear();
        throw error;
      }
    },
    [apply],
  );

  const login = useCallback((credentials: Credentials) => enter(() => authApi.login(credentials)), [enter]);
  const loginTeacher = useCallback((credentials: TeacherCredentials) => enter(() => authApi.loginTeacher(credentials), true), [enter]);

  const logout = useCallback(async () => {
    epoch.current++;
    apply('anonymous');
    await session.clear();
  }, [apply]);

  // 로그인한 상태에서 사용자 정보만 다시 읽는다. 읽는 동안 로그아웃·재로그인이 있었다면 결과를 버린다.
  const refreshUser = useCallback(async () => {
    const mine = epoch.current;
    const user = await session.call(authApi.getMe);
    if (!mounted.current || epoch.current !== mine) return;
    setState((prev) => (prev.status === 'authenticated' ? { status: 'authenticated', user } : prev));
  }, []);

  const retry = useCallback(() => {
    apply('loading');
    void boot();
  }, [apply, boot]);

  const value = useMemo(
    () => ({ ...state, login, loginTeacher, logout, refreshUser, retry }),
    [state, login, loginTeacher, logout, refreshUser, retry],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
