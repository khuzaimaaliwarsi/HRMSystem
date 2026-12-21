import React, { useState, useMemo, useEffect, useRef } from 'react'
import { AuthContext } from './authContextDef'
import { authService } from '@/services/authService'
import { onSessionExpired } from '@/services/apiClient'
import { syncAllModules } from '@/services/backendSync'
import { DEMO_USERS } from '@/mocks/demoUsers'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => authService.getCurrentUser())
  const [loading, setLoading] = useState(() => typeof window !== 'undefined')

  const sessionGeneration = useRef(0)
  const pendingLogout = useRef(null)

  // Verify session on application mount with PostgreSQL backend (/api/v1/auth/me)
  useEffect(() => {
    let isMounted = true
    const generation = sessionGeneration.current

    async function initSession() {
      if (typeof window === 'undefined') {
        setLoading(false)
        return
      }

      try {
        const currentUser = await authService.getMe()
        if (isMounted && generation === sessionGeneration.current) {
          setUser(currentUser)
          if (currentUser) {
            syncAllModules()
          }
        }
      } catch {
        if (isMounted && generation === sessionGeneration.current) {
          setUser(null)
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    initSession()

    // Listen for automatic session expiry when refresh token fails
    const unsubscribe = onSessionExpired(() => {
      if (isMounted) {
        setUser(null)
      }
    })

    return () => {
      isMounted = false
      unsubscribe()
    }
  }, [])

  const login = async (identifier, password) => {
    if (pendingLogout.current) await pendingLogout.current
    sessionGeneration.current += 1
    const session = await authService.login(identifier, password)
    setUser(session)
    if (session) {
      syncAllModules()
    }
    return session
  }

  // Hide protected content immediately while the server revokes the session.
  // A subsequent login waits for revocation to avoid cookie races.
  const endSession = (all = false) => {
    if (pendingLogout.current) return pendingLogout.current
    sessionGeneration.current += 1
    setUser(null)
    const request = all ? authService.logoutAll() : authService.logout()
    const pending = Promise.resolve(request).finally(() => {
      if (pendingLogout.current === pending) pendingLogout.current = null
    })
    pendingLogout.current = pending
    return pending
  }

  const logout = () => endSession(false)
  const logoutAll = () => endSession(true)

  const changePassword = async (currentPassword, newPassword) => {
    return authService.changePassword(currentPassword, newPassword)
  }

  const switchRole = (role) => {
    if (typeof window !== 'undefined') {
      console.warn('Unauthorized role switch attempt blocked by security policy.')
      return null
    }
    const session = authService.switchDemoRole(role)
    if (session) {
      setUser(session)
    }
    return session
  }

  const demoUsers = useMemo(() => {
    if (typeof window !== 'undefined') return []
    try {
      return authService.getQuickDemoAccounts()
    } catch {
      return DEMO_USERS
    }
  }, [user])

  const value = {
    user,
    currentUser: user,
    role: user?.role || null,
    isAuthenticated: !!user,
    loading,
    login,
    logout,
    logoutAll,
    changePassword,
    switchRole,
    demoUsers
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export { useAuth } from './useAuth'
export default AuthProvider
