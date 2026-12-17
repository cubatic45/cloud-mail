<template>
  <div class="preference-item">
    <div class="title">MCP</div>
    <div class="setting-row">
      <span>{{ zh ? '已授权应用' : 'Connected apps' }}</span>
      <el-button :loading="busy" @click="load">{{ zh ? '管理' : 'Manage' }}</el-button>
    </div>
    <a href="/install" target="_blank" rel="noopener noreferrer">{{ zh ? 'MCP 和 Skill 安装指南 ↗' : 'Install MCP and Skill ↗' }}</a>
    <el-dialog v-model="visible" :title="zh ? 'MCP 授权管理' : 'MCP connections'" width="min(440px, 94vw)" append-to-body>
      <p v-if="!grants.length">{{ zh ? '暂无授权应用' : 'No connected apps' }}</p>
      <div class="grant" v-for="grant in grants" :key="grant.id">
        <div><strong><bdi>{{ grant.clientName }}</bdi></strong>
          <div>{{ (grant.groups ?? ['test']).map(key => groups(zh)[key]?.[0] || key).join(zh ? '、' : ', ') }}</div>
        </div>
        <el-button type="danger" plain :disabled="busy" @click="revoke(grant.id)">
          {{ zh ? '撤销' : 'Revoke' }}
        </el-button>
      </div>
    </el-dialog>
  </div>
</template>
<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { groups } from './groups'
import http from '@/axios'
const { locale } = useI18n()
const zh = computed(() => locale.value === 'zh')
const grants = ref([])
const visible = ref(false)
const busy = ref(false)
async function load() {
  busy.value = true
  try {
    grants.value = await http.get('/agent/grants')
    visible.value = true
  } finally { busy.value = false }
}
async function revoke(id) {
  busy.value = true
  try {
    await http.post('/agent/revoke', {id})
    grants.value = grants.value.filter(g => g.id !== id)
  } finally { busy.value = false }
}
</script>
<style scoped>
.setting-row,.grant { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 0; overflow-wrap:anywhere }
</style>
