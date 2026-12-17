<template>
  <MemberTabs
    id="member-shell"
    v-if="ready"
    ref="shell"
    :initial="initial"
    :entry-path="entryPath"
    :visible="visible"
    :epoch="epoch"
    :viewport="viewport"
  />
</template>
<script setup lang="ts">
import MemberTabs from '../../components/MemberTabs.vue'
import { useMemberPage } from '../../navigation/member-tabs'
const { initial, ready, visible, epoch, viewport, shell, entryPath } = useMemberPage('action')
</script>
