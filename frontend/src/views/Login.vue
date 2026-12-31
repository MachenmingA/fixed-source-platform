<template>
  <div class="login-page">
    <section class="login-brand">
      <div class="brand-top">
        <div class="mark">净</div>
        <div>
          <div class="name">净源智研</div>
          <div class="sub">固定污染源企业画像与 AI 辅助研判</div>
        </div>
      </div>

      <div class="brand-copy">
        <div class="eyebrow">FIXED SOURCE INTELLIGENCE</div>
        <h1>让每一条监测异常<br /><em>都有证据、有依据、有闭环</em></h1>
        <p>从每日监测数据采集、异常线索聚合到 AI 条款级辅助研判，再把核查任务一键送达现场执行与回写归档。</p>

        <div class="feature-list">
          <div class="feature">
            <span class="feature-num">01</span>
            <div>
              <b>事件化聚合与分级排序</b>
              <p>同源异常线索自动聚合成事件，结合风险等级与可信度高亮高危排口。</p>
            </div>
          </div>
          <div class="feature">
            <span class="feature-num">02</span>
            <div>
              <b>条款级法规依据约束</b>
              <p>研判结论关联排放标准与执法法规条款，支持在线仿真推演与规则回测。</p>
            </div>
          </div>
          <div class="feature">
            <span class="feature-num">03</span>
            <div>
              <b>现场核查与证据闭环</b>
              <p>一键下发核查任务至移动端，支持照片取证、督办跟踪与核查报告生成。</p>
            </div>
          </div>
        </div>
      </div>

      <div class="brand-foot">
        <span>本地合成数据演示环境</span>
        <span>登录后可在右上角随时一键切换演示角色</span>
      </div>
    </section>

    <section class="login-panel">
      <div class="login-card">
        <div class="login-mobile-brand">
          <div class="mark">净</div>
          <div>
            <div class="name">净源智研</div>
            <div class="sub">固定污染源智能监管</div>
          </div>
        </div>

        <div class="login-head">
          <h2>登录工作台</h2>
          <p>输入账号密码，或直接点击下方演示角色快速体验</p>
        </div>

        <el-form :model="form" label-position="top" @submit.prevent="submit">
          <el-form-item label="账号">
            <el-input v-model="form.username" size="large" placeholder="请输入账号" :prefix-icon="User" />
          </el-form-item>
          <el-form-item label="密码">
            <el-input v-model="form.password" size="large" type="password" show-password placeholder="演示密码：123456" :prefix-icon="Lock" />
          </el-form-item>
          <el-button type="primary" size="large" class="login-btn" :loading="loading" @click="submit">
            进入工作台
          </el-button>
        </el-form>

        <div class="divider"><span>一键免密体验演示角色</span></div>

        <div class="role-grid">
          <button v-for="role in roles" :key="role.username" type="button" class="role-card" :disabled="loading" @click="quickLogin(role)">
            <span class="role-avatar" :style="{ background: role.bg, color: role.fg }">{{ role.short }}</span>
            <span class="role-copy">
              <b>{{ role.label }}</b>
              <span>{{ role.desc }}</span>
            </span>
          </button>
        </div>

        <div class="entry-row">
          <button type="button" class="entry-btn" @click="mobileLogin">
            <el-icon><Iphone /></el-icon>
            <span>移动 H5 核查端</span>
          </button>
          <a class="entry-btn" href="/downloads/fixed-source-mobile-debug.apk" download>
            <el-icon><Download /></el-icon>
            <span>下载 Android APK</span>
          </a>
        </div>

        <div class="login-tip">
          <el-icon><InfoFilled /></el-icon>
          <span>演示环境仅使用合成数据和公开法规条款，所有操作均自动保存至本地存储。</span>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Download, Iphone, Lock, User, InfoFilled } from '@element-plus/icons-vue'
import api from '../api'
import { setAuth } from '../store'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const form = reactive({ username: 'admin', password: '123456' })

const roles = [
  { username: 'admin', password: '123456', label: '系统管理员', desc: '全局权限 · 规则与设置', short: '管', bg: '#0f172a', fg: '#ffffff' },
  { username: 'reviewer', password: '123456', label: '审核人员', desc: '事件确认 · 下发与闭环', short: '审', bg: '#0f766e', fg: '#ffffff' },
  { username: 'analyst', password: '123456', label: '监测分析人员', desc: '企业画像 · AI 研判', short: '析', bg: '#1d4ed8', fg: '#ffffff' },
  { username: 'inspector', password: '123456', label: '现场核查人员', desc: '移动接单 · 拍照取证', short: '查', bg: '#b45309', fg: '#ffffff' }
]

async function doLogin(username, password, target) {
  loading.value = true
  try {
    const { data } = await api.post('/auth/login', { username, password })
    setAuth(data)
    ElMessage.success({ message: `欢迎回来，${data.name}`, duration: 1500 })
    router.replace(target || route.query.redirect || '/workbench')
  } finally {
    loading.value = false
  }
}

function submit() {
  if (!form.username || !form.password) {
    ElMessage.warning('请输入账号和密码')
    return
  }
  doLogin(form.username, form.password)
}

function quickLogin(role) {
  form.username = role.username
  form.password = role.password
  doLogin(role.username, role.password)
}

function mobileLogin() {
  doLogin('inspector', '123456', '/m/tasks')
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(440px, 0.95fr);
  background: #ffffff;
}

.login-brand {
  padding: 44px 56px;
  color: #f8fafc;
  background: #0f172a;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.brand-top {
  display: flex;
  align-items: center;
  gap: 12px;
}

.mark {
  width: 38px;
  height: 38px;
  border-radius: 9px;
  background: #0f766e;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  font-weight: 700;
}

.name {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.sub {
  margin-top: 2px;
  font-size: 12.5px;
  color: #94a3b8;
}

.brand-copy {
  max-width: 540px;
  padding: 28px 0;
}

.eyebrow {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 12px;
  letter-spacing: 0.08em;
  color: #5eead4;
  font-weight: 600;
}

h1 {
  margin: 16px 0 14px;
  font-size: clamp(30px, 2.8vw, 42px);
  line-height: 1.25;
  letter-spacing: -0.025em;
  font-weight: 700;
  color: #ffffff;
}

h1 em {
  font-style: normal;
  color: #99f6e4;
}

.brand-copy > p {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.75;
  color: #cbd5e1;
}

.feature-list {
  margin-top: 36px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  border-top: 1px solid rgba(148, 163, 184, 0.18);
  padding-top: 28px;
}

.feature {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.feature-num {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 12px;
  font-weight: 700;
  color: #5eead4;
  padding-top: 2px;
  flex-shrink: 0;
}

.feature b {
  display: block;
  font-size: 14px;
  font-weight: 600;
  color: #f8fafc;
}

.feature p {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.65;
  color: #94a3b8;
}

.brand-foot {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-size: 12px;
  color: #64748b;
  border-top: 1px solid rgba(148, 163, 184, 0.16);
  padding-top: 18px;
}

.login-panel {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 36px 28px;
  background: #ffffff;
}

.login-card {
  width: min(410px, 100%);
}

.login-mobile-brand {
  display: none;
  align-items: center;
  gap: 10px;
  margin-bottom: 24px;
}

.login-mobile-brand .name {
  color: #0f172a;
}

.login-head h2 {
  margin: 0;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #0f172a;
}

.login-head p {
  margin: 8px 0 24px;
  font-size: 13.5px;
  color: #64748b;
}

.login-btn {
  width: 100%;
  height: 44px;
  margin-top: 4px;
  font-size: 14px;
  font-weight: 600;
}

.divider {
  position: relative;
  text-align: center;
  margin: 24px 0 16px;
}

.divider::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 1px;
  background: #e2e8f0;
}

.divider span {
  position: relative;
  padding: 0 12px;
  background: #ffffff;
  color: #64748b;
  font-size: 12px;
}

.role-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.role-card {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 10px 12px;
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease;
}

.role-card:hover {
  border-color: #0f766e;
  background: #f0fdfa;
}

.role-avatar {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.role-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.role-copy b {
  font-size: 13px;
  font-weight: 600;
  color: #0f172a;
}

.role-copy span {
  font-size: 12px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.entry-row {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.entry-btn {
  height: 38px;
  padding: 0 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #ffffff;
  color: #334155;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease, color 0.14s ease;
}

.entry-btn:hover {
  border-color: #cbd5e1;
  background: #f8fafc;
  color: #0f172a;
}

.login-tip {
  margin-top: 20px;
  display: flex;
  gap: 8px;
  align-items: flex-start;
  font-size: 12px;
  line-height: 1.6;
  color: #64748b;
}

.login-tip .el-icon {
  margin-top: 2px;
  color: #0f766e;
  flex-shrink: 0;
}

@media (max-width: 960px) {
  .login-page { grid-template-columns: 1fr; }
  .login-brand { display: none; }
  .login-panel { min-height: 100vh; padding: 28px 20px; }
  .login-mobile-brand { display: flex; }
}
</style>
