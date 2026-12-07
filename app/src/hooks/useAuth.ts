import { trpc } from "@/providers/trpc";
import { useCallback, useMemo } from "react";

type UseAuthOptions = {
  redirectOnUnauthenticated?: boolean;
  redirectPath?: string;
};

export function useAuth(_options?: UseAuthOptions) {
  const utils = trpc.useUtils();

  const {
    data: user,
    isLoading,
    error,
    refetch,
  } = trpc.auth.me.useQuery(undefined, {
    staleTime: 1000 * 60 * 5,
    retry: false,
  });

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: async () => {
      await utils.invalidate();
      window.location.reload();
    },
  });

  const logout = useCallback(() => logoutMutation.mutate(), [logoutMutation]);

  const isAdmin = user?.role === "admin";
  const isResponder = user?.role === "responder" || user?.role === "admin";

  return useMemo(
    () => ({
      user: user ?? null,
      role: user?.role ?? "analyst",
      isAuthenticated: !!user,
      isLoading: isLoading || logoutMutation.isPending,
      isAdmin,
      isResponder,
      error,
      logout,
      refresh: refetch,
    }),
    [user, isLoading, logoutMutation.isPending, isAdmin, isResponder, error, logout, refetch],
  );
}
