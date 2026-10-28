<template>
  <div class="forbidden">
    <div class="lock">403</div>
    <h1>当前角色无权访问这个页面</h1>
    <p>
      你是 <b>{{ auth.user?.roleLabel || '未登录' }}</b>，没有访问
      <code>{{ route.query.from || '该功能' }}</code> 的权限。系统只展示你这个角色需要的任务模块。
    </p>
    <div class="actions">
      <el-button type="primary" @click="router.push('/workbench')">返回我的工作台</el-button>
      <el-button @click="switchAccount">切换账号</el-button>
    </div>
  </div>
</template>

<script setup>
import { useRoute, useRouter } from 'vue-router'
import { auth, clearAuth } from '../store'

const route = useRoute()
const router = useRouter()

function switchAccount() {
  clearAuth()
  router.push('/login')
}
</script>

<style scoped>
.forbidden {
  max-width: 520px; margin: 8vh auto 0; padding: 32px 30px; text-align: center;
  background: #fff; border: 1px solid var(--line); border-radius: 16px;
}
.lock { font-size: 46px; font-weight: 800; color: #d6e3ec; letter-spacing: 2px; }
.forbidden h1 { margin: 8px 0 10px; font-size: 20px; color: var(--ink); }
.forbidden p { margin: 0; font-size: 12px; line-height: 1.9; color: #6b7f92; }
.forbidden code { padding: 2px 6px; border-radius: 5px; background: #f3f7fa; color: #3f5a6e; }
.actions { display: flex; justify-content: center; gap: 10px; margin-top: 20px; }
</style>
