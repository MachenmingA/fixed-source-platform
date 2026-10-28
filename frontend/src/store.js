import { reactive } from 'vue'

const savedUser = (() => {
  try { return JSON.parse(localStorage.getItem('fs_user') || 'null') } catch { return null }
})()

const savedPermissions = (() => {
  try { return JSON.parse(localStorage.getItem('fs_permissions') || '[]') } catch { return [] }
})()

export const auth = reactive({
  token: localStorage.getItem('fs_token') || '',
  user: savedUser,
  permissions: Array.isArray(savedPermissions) ? savedPermissions : []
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
  localStorage.setItem('fs_token', data.token)
  localStorage.setItem('fs_user', JSON.stringify(auth.user))
  localStorage.setItem('fs_permissions', JSON.stringify(auth.permissions))
}

export function clearAuth() {
  auth.token = ''
  auth.user = null
  auth.permissions = []
  localStorage.removeItem('fs_token')
  localStorage.removeItem('fs_user')
  localStorage.removeItem('fs_permissions')
}

export function hasRole(...roles) {
  return !!auth.user && (auth.user.role === 'admin' || roles.includes(auth.user.role))
}

export function setPermissions(permissions) {
  auth.permissions = Array.isArray(permissions) ? permissions : []
  localStorage.setItem('fs_permissions', JSON.stringify(auth.permissions))
}

export function can(permission) {
  if (!auth.user) return false
  if (auth.user.role === 'admin') return true
  if (!Array.isArray(auth.permissions) || !auth.permissions.length) return true
  return auth.permissions.includes(permission)
}
