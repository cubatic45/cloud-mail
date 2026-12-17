<template>
  <main>
    <article>
      <small>Cloud Mail · MCP</small>
      <h1>{{ zh ? '授权应用访问' : 'Authorize app' }}</h1>
      <template v-if="info">
        <bdi>{{ info.email }}</bdi>
        <p>{{ zh ? '申请应用（名称未经验证）' : 'Requesting app (unverified name)' }}</p>
        <strong><bdi>{{ info.clientName }}</bdi></strong>
        <p>{{ zh ? '授权后将返回' : 'Redirect destination' }}</p>
        <code dir="ltr">{{ info.redirectUri }}</code>
        <fieldset v-if="info.isRoot">
          <legend>{{ zh ? '为此连接选择权限' : 'Choose permissions for this connection' }}</legend>
          <label v-for="([title, description], key) in options" :key="key">
            <input type="checkbox" v-model="selected" :value="key"/>
            <span><strong>{{ title }}</strong><span class="detail">{{ description }}</span></span>
          </label>
        </fieldset>
        <p v-else>{{ options.test[1] }}</p>
        <p>{{ zh ? '授权最长 90 天。无权发信、删除普通邮件或修改密码。' : 'Access lasts up to 90 days. No sending, deleting regular mail or changing passwords.' }}</p>
        <p>{{ zh ? '仅批准你主动发起的请求。可在设置中撤销授权。' : 'Only approve a request you initiated. Revoke access in Settings.' }}</p>
        <footer>
          <el-button :disabled="busy" @click="decide(false)">{{ zh ? '拒绝' : 'Deny' }}</el-button>
          <el-button type="primary" :disabled="busy || !selected.length" @click="decide(true)">{{ zh ? '允许授权' : 'Allow access' }}</el-button>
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
import { groups } from './groups'
const options = computed(() => groups(zh.value))
const selected = ref(['test'])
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
    const {redirectUri} = await http.post('/agent/consent', {ticket, allow, groups: info.value.isRoot ? selected.value : ['test']})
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
article { width:min(520px,94vw); box-sizing:border-box; padding:clamp(18px,5vw,32px); background:var(--el-bg-color); border:1px solid var(--el-border-color); border-radius:18px; overflow-wrap:anywhere; font-size:15px; line-height:1.55 }
small { color:var(--el-color-primary); font-weight:700 }
h1 { font-size:24px; margin:10px 0 }
p { margin:18px 0 4px; color:var(--el-text-color-secondary); font-size:14px }
fieldset { min-width:0; border:0; margin:20px 0 0; padding:0 }
legend { font-weight:600; margin-bottom:8px }
label { display:flex; align-items:flex-start; gap:10px; padding:10px; border:1px solid var(--el-border-color); border-radius:10px; margin-bottom:6px; cursor:pointer }
label:has(:checked) { background:var(--el-color-primary-light-9); border-color:var(--el-color-primary) }
input { flex:none; width:18px; height:18px; margin:3px 0; accent-color:var(--el-color-primary) }
.detail { display:block; color:var(--el-text-color-regular); font-size:14px }
footer { display:flex; justify-content:flex-end; margin-top:22px }
</style>
