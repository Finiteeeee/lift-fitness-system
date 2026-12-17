import { createApp } from 'vue'
import { createPinia } from 'pinia'
import {
  ElButton,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElSelect,
  ElOption,
  ElTable,
  ElTableColumn,
  ElTag,
  ElAlert,
  ElPagination,
  ElDrawer,
  ElIcon,
  ElConfigProvider,
  ElLoading
} from 'element-plus'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import './style.css'
import App from './App.vue'
import router from './router'
const app = createApp(App).use(createPinia()).use(router).use(ElLoading)
for (const component of [
  ElButton,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElSelect,
  ElOption,
  ElTable,
  ElTableColumn,
  ElTag,
  ElAlert,
  ElPagination,
  ElDrawer,
  ElIcon,
  ElConfigProvider
])
  app.use(component)
app.mount('#app')
