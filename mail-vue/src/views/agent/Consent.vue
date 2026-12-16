<template>
  <main>
    <article>
      <small>Cloud Mail · MCP</small>
      <h1>{{ zh ? '授权访问测试邮箱' : 'Connect test mailboxes' }}</h1>
      <template v-if="info">
        <bdi>{{ info.email }}</bdi>
        <p>{{ zh ? '申请应用（名称未经验证）' : 'Requesting app (unverified name)' }}</p>
        <strong><bdi>{{ info.clientName }}</bdi></strong>
        <p>{{ zh ? '授权后将返回' : 'Redirect destination' }}</p>
        <code dir="ltr">{{ info.redirectUri }}</code>
        <ul v-if="zh">
          <li>查看账户邮箱地址和配额</li>
          <li>创建、读取、清空、延期和删除测试邮箱。默认 24 小时，最长 7 天</li>
          <li>清空、删除或到期将永久清理测试邮件。无权操作普通邮件或发信。授权最长 90 天</li>
        </ul>
        <ul v-else>
          <li>View account address and quotas</li>
          <li>Create, read, clear, extend and delete test aliases (24 hours, up to 7 days)</li>
          <li>Clearing, deleting or expiry permanently removes test mail. No regular mail access or sending. Authorization lasts up to 90 days.</li>
        </ul>
        <p>{{ zh ? '仅批准你主动发起的请求。可在设置中撤销授权。' : 'Only approve a request you initiated. Revoke access in Settings.' }}</p>
        <footer>
          <el-button :disabled="busy" @click="decide(false)">{{ zh ? '拒绝' : 'Deny' }}</el-button>
          <el-button type="primary" :disabled="busy" @click="decide(true)">{{ zh ? '允许授权' : 'Allow access' }}</el-button>
        </footer>
      </template>
      <p v-else-if="failed">{{ zh ? '无法授权，请检查请求是否有效以及管理员是否已启用 MCP。' : 'Unable to connect. Check the request and ask your administrator to enable MCP.' }}</p>
      <p v-else>…</p>
    </article>
  </main>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import http from '@/axios'
const { locale } = useI18n()
const zh = computed(() => locale.value === 'zh')
const { ticket } = useRoute().query
const info = ref(null)
const failed = ref(false)
const busy = ref(false)
onMounted(async () => {
  if (window.top !== window.self || !ticket || typeof ticket !== 'string') {
    failed.value = true
    return
  }
  try {
    info.value = await http.post('/agent/consent-info', {ticket})
  } catch { failed.value = true }
})
async function decide(allow) {
  if (busy.value) return
  busy.value = true
  try {
    const {redirectUri} = await http.post('/agent/consent', {ticket, allow})
    const dest = new URL(redirectUri)
    const expected = new URL(info.value.redirectUri)
    if (!['http:', 'https:'].includes(dest.protocol) || dest.origin !== expected.origin || dest.pathname !== expected.pathname) throw Error('Invalid callback')
    window.location.replace(dest.href)
  } catch {
    info.value = null
    failed.value = true
  }
}
</script>
<style scoped>
main { height:100dvh; overflow:auto; display:grid; justify-items:center; align-items:safe center; background:var(--el-bg-color-page); color:var(--el-text-color-primary) }
article { width:min(460px,94vw); box-sizing:border-box; padding:clamp(18px,5vw,32px); background:var(--el-bg-color); border:1px solid var(--el-border-color); border-radius:18px; overflow-wrap:anywhere; font-size:15px; line-height:1.55 }
small { color:var(--el-color-primary); font-weight:700 }
h1 { font-size:24px; margin:10px 0 }
p { margin:18px 0 4px; color:var(--el-text-color-secondary); font-size:14px }
ul { padding-left:20px; list-style:disc; margin:18px 0 }
li { margin:6px 0 }
footer { display:flex; justify-content:flex-end; margin-top:22px }
</style>
