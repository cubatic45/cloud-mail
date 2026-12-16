<template>
  <el-dialog v-model="visible" title="MCP" width="min(380px,94vw)" append-to-body>
    <el-form label-position="top">
      <el-form-item :label="email">
        <el-switch v-model="policy.enabled" :active-text="zh ? '允许 MCP 访问' : 'Enable MCP access'"/>
      </el-form-item>
      <el-form-item :label="zh ? '同时有效的测试别名上限' : 'Active alias limit'">
        <el-input-number v-model="policy.activeLimit" :min="1" :max="50" :precision="0"/>
      </el-form-item>
      <el-form-item :label="zh ? '每日创建上限（UTC）' : 'Daily creation limit (UTC)'">
        <el-input-number v-model="policy.dailyLimit" :min="1" :max="100" :precision="0"/>
      </el-form-item>
      <el-button type="primary" :loading="busy" @click="save">{{ $t('save') }}</el-button>
    </el-form>
  </el-dialog>
</template>
<script setup>
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import http from '@/axios'
const { locale } = useI18n()
const zh = computed(() => locale.value === 'zh')
const visible = ref(false)
const busy = ref(false)
const policy = ref({})
const email = ref('')
async function open({userId,email:address}) {
  if (busy.value) return
  busy.value = true
  try {
    const data = await http.get('/agent/policy',{params:{userId}})
    policy.value = {userId,enabled:!!data.enabled,activeLimit:data.activeLimit,dailyLimit:data.dailyLimit}
    email.value = address
    visible.value = true
  } finally { busy.value = false }
}
async function save() {
  busy.value = true
  try {
    await http.post('/agent/policy',policy.value)
    visible.value = false
  } finally { busy.value = false }
}
defineExpose({open})
</script>
