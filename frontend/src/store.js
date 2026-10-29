import { reactive } from 'vue'

const savedUser = (() => {
  try { return JSON.parse(localStorage.getItem('fs_user') || 'null') } catch { return null }
})()

const savedPermissions = (() => {
  const raw = localStorage.getItem('fs_permissions')
  if (raw == null) return null
  try { return JSON.parse(raw) } catch { return null }
})()

export const auth = reactive({
  token: localStorage.getItem('fs_token') || '',
  user: savedUser,
  permissions: Array.isArray(savedPermissions) ? savedPermissions : [],
  permissionsLoaded: Array.isArray(savedPermissions)
})

export function setAuth(data) {
  auth.token = data.token
  auth.user = {
    username: data.username,
    name: data.name,
    role: data.role,
    roleLabel: data.roleLabel
  }
  auth.permissions = Array.isArray(data.permissions) ? data.permissions : []
  auth.permissionsLoaded = true
  localStorage.setItem('fs_token', data.token)
  localStorage.setItem('fs_user', JSON.stringify(auth.user))
  localStorage.setItem('fs_permissions', JSON.stringify(auth.permissions))
}

export function clearAuth() {
  auth.token = ''
  auth.user = null
  auth.permissions = []
  auth.permissionsLoaded = false
  localStorage.removeItem('fs_token')
  localStorage.removeItem('fs_user')
  localStorage.removeItem('fs_permissions')
}

export function hasRole(...roles) {
  return !!auth.user && (auth.user.role === 'admin' || roles.includes(auth.user.role))
}

export function setPermissions(permissions) {
  auth.permissions = Array.isArray(permissions) ? permissions : []
  auth.permissionsLoaded = true
  localStorage.setItem('fs_permissions', JSON.stringify(auth.permissions))
}

export function can(permission) {
  if (!auth.user || !auth.permissionsLoaded) return false
  if (auth.user.role === 'admin') return true
  return Array.isArray(auth.permissions) && auth.permissions.includes(permission)
}
